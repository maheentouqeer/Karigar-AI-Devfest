"""
Karigar AI — FastAPI Backend (National Finals build)
7 ADK agents · Gemini 2.5 Flash/Pro · Groq/OpenRouter fallback · Privacy guardrails
"""

import logging
import os
import time
import uuid
from datetime import datetime
from contextlib import asynccontextmanager
from pathlib import Path

import firebase_admin
from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from firebase_admin import credentials, firestore
from firebase_init import get_db
from pydantic import BaseModel

from config import settings
from privacy import sanitize_for_llm

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s │ %(levelname)s │ %(message)s",
)
logger = logging.getLogger("karigar")

# ── Firebase init ──────────────────────────────────────────────────────────
_firebase_app: firebase_admin.App | None = None
_firestore_client = None


def _init_firebase() -> None:
    global _firebase_app, _firestore_client
    sa_path = Path(settings.firebase_service_account_path)
    if not sa_path.exists():
        raise FileNotFoundError(f"Service account not found: {sa_path.resolve()}")
    cred = credentials.Certificate(str(sa_path))
    _firebase_app = firebase_admin.initialize_app(
        cred, {"projectId": settings.firebase_project_id}
    )
    _firestore_client = firestore.client()
    logger.info("✅ Firebase Admin SDK initialized  (project: %s)", settings.firebase_project_id)


# ── Lifespan ───────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Starting Karigar AI backend …")
    _init_firebase()
    logger.info("🟢 Backend ready on port %s", settings.port)
    yield
    logger.info("🛑 Shutting down Karigar AI backend …")


# ── App ────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Karigar AI",
    description="7-agent AI backend — Pakistan home services",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Late import after Firebase init
from agent import run_agent, root_agent
from tools.firestore import (
    get_all_providers, get_booking,
    update_provider_trust_score, write_booking,
)
from tools.voice_tools import transcribe_audio


# ── Helper: persist interaction to Firestore ───────────────────────────────
def _save_interaction(session_id: str, user_msg: str, result: dict) -> None:
    try:
        db = get_db()
        ref = db.collection("conversations").document(session_id)
        record = {
            "timestamp": firestore.SERVER_TIMESTAMP,
            "user_message": user_msg,
            "ai_response_en": result.get("response_en", ""),
            "ai_response_urdu": result.get("response_urdu", ""),
            "trace_log": result.get("trace_log", []),
            "model_used": result.get("_model_used", settings.gemini_model_flash),
            "fallback_used": result.get("_fallback", False),
        }
        doc = ref.get()
        if doc.exists:
            ref.update(
                {
                    "interactions": firestore.ArrayUnion([record]),
                    "updated_at": firestore.SERVER_TIMESTAMP,
                }
            )
        else:
            ref.set(
                {
                    "created_at": firestore.SERVER_TIMESTAMP,
                    "updated_at": firestore.SERVER_TIMESTAMP,
                    "interactions": [record],
                }
            )
    except Exception as fb_err:
        logger.error("Firestore sync failed: %s", fb_err)


# ── A2A: publish a message to the agent_messages collection ───────────────
def _publish_a2a(
    session_id: str,
    from_agent: str,
    to_agent: str,
    msg_type: str,
    payload: dict,
) -> dict:
    msg = {
        "id": f"MSG-{uuid.uuid4().hex[:8].upper()}",
        "from": from_agent,
        "to": to_agent,
        "type": msg_type,
        "payload": payload,
        "session_id": session_id,
        "visible": True,
    }
    try:
        db = get_db()
        db.collection("agent_messages").document(session_id).collection(
            "messages"
        ).add({**msg, "timestamp": firestore.SERVER_TIMESTAMP})
        logger.info("📡 [A2A BUS] %s -> %s: %s", from_agent, to_agent, msg_type)
    except Exception as exc:
        logger.warning("❌ [A2A BUS] Publish failed: %s", exc)
    return msg


# ══════════════════════════════════════════════════════════════════
#  ENDPOINTS
# ══════════════════════════════════════════════════════════════════

@app.get("/health")
async def health_check():
    return {
        "status": "ok",
        "project": settings.firebase_project_id,
        "firebase": "connected" if _firebase_app else "disconnected",
        "gemini_model": settings.gemini_model_flash,
        "fallbacks_configured": {
            "groq": bool(os.getenv("GROQ_API_KEY")),
            "openrouter": bool(os.getenv("OPENROUTER_API_KEY")),
        },
    }


@app.post("/api/request")
async def handle_request(body: dict):
    """
    Main pipeline endpoint.
    1. Privacy: block profanity, redact PII
    2. Route to Gemini ADK agents
    3. On quota error, auto-fallback to Groq / OpenRouter
    4. Persist interaction to Firestore
    5. Publish A2A messages for the agent-swarm visualization
    """
    raw_message: str = body.get("message", "")
    session_id: str = body.get("session_id", "default")
    user_id: str = body.get("user_id", "anonymous")

    # ── Step 1: Privacy guardrails ──────────────────────────────
    privacy = sanitize_for_llm(raw_message)

    if privacy["blocked"]:
        return {
            "response_en": privacy["block_reason"],
            "response_urdu": "Aap ka message inappropriate language ki wajah se block ho gaya.",
            "blocked": True,
            "pii_types": [],
            "providers": [],
            "trace_log": [
                {
                    "step": 1,
                    "agent": "privacy_guard",
                    "action": "Content safety block triggered",
                    "duration_ms": 0,
                }
            ],
        }

    # Message sent to LLM (PII-clean); original shown in UI
    safe_message: str = privacy["clean"]

    # ── Step 2: Run agent pipeline ──────────────────────────────
    metadata = {
        "location": body.get("location"),
        "service_type_hint": body.get("service_type"),
        "user_context": body.get("user_context"),
    }

    try:
        result = await run_agent(
            user_message=safe_message,
            session_id=session_id,
            user_id=user_id,
            metadata=metadata,
        )
    except Exception as exc:
        import traceback

        tb = traceback.format_exc()
        logger.error("run_agent unhandled error: %s\n%s", exc, tb)
        return {
            "response_en": "A temporary error occurred. Please try again.",
            "response_urdu": "Ek waqti error aaya hai. Thori der baad try karein.",
            "providers": [],
            "trace_log": [],
            "needs_clarification": True,
            "_error": str(exc),
        }

    # ── Step 3: Tag privacy info in response ────────────────────
    result["is_privacy_masked"] = privacy["pii_found"]
    result["pii_types_redacted"] = privacy["pii_types"]

    # ── Step 4: A2A — publish service_request message ───────────
    if result.get("service_type") and not result.get("needs_clarification"):
        _publish_a2a(
            session_id,
            from_agent="customer_agent",
            to_agent="all_providers",
            msg_type="service_request",
            payload={
                "service": result.get("service_type"),
                "location": result.get("location") or "Customer Area",
                "urgency": result.get("urgency", 3),
                "budget": result.get("budget", 500),
            },
        )
        # Simulate provider bids (realistic demo data)
        providers = result.get("providers", [])
        for i, prov in enumerate(providers[:3]):
            _publish_a2a(
                session_id,
                from_agent=f"provider_agent_{prov.get('id', i)}",
                to_agent="customer_agent",
                msg_type="bid",
                payload={
                    "provider_name": prov.get("name"),
                    "price": prov.get("base_rate_pkr", 800),
                    "eta": f"{prov.get('travel_time_minutes', 8 + i * 4)} mins",
                    "trust_score": prov.get("trust_score", 85 - i * 5),
                },
            )
        # Ranking agent selects best bid
        if providers:
            best = providers[0]
            _publish_a2a(
                session_id,
                from_agent="customer_agent",
                to_agent=f"provider_agent_{best.get('id', 0)}",
                msg_type="booking_confirm",
                payload={
                    "provider_name": best.get("name"),
                    "agreed_price": result.get("budget", best.get("base_rate_pkr")),
                    "slot": "ASAP",
                    "reason": best.get("rank_reason_urdu", "Best score"),
                },
            )
            for prov in providers[1:3]:
                _publish_a2a(
                    session_id,
                    from_agent="customer_agent",
                    to_agent=f"provider_agent_{prov.get('id')}",
                    msg_type="booking_decline",
                    payload={"provider_name": prov.get("name"), "reason": "Lower score"},
                )

    # ── Step 5: Persist ─────────────────────────────────────────
    _save_interaction(session_id, raw_message, result)

    return result


@app.get("/api/agent-messages/{session_id}")
async def get_agent_messages(session_id: str, limit: int = 30):
    """
    Returns the A2A message stream for a session.
    Polled every 2 seconds by the mobile agent-swarm screen.
    """
    try:
        db = get_db()
        docs = (
            db.collection("agent_messages")
            .document(session_id)
            .collection("messages")
            .order_by("timestamp", direction=firestore.Query.ASCENDING)
            .limit_to_last(limit)
            .get()
        )
        messages = []
        for d in docs:
            m = d.to_dict()
            # Convert Firestore timestamp to ISO string for JSON serialization
            if "timestamp" in m and m["timestamp"]:
                try:
                    m["timestamp"] = m["timestamp"].isoformat()
                except:
                    m["timestamp"] = datetime.utcnow().isoformat()
            messages.append(m)
        return {"messages": messages, "count": len(messages), "session_id": session_id}
    except Exception as exc:
        logger.warning("agent_messages fetch failed: %s", exc)
        return {"messages": [], "count": 0, "session_id": session_id}


@app.get("/api/model-status")
async def model_status():
    """
    Returns which models are available (for the mobile status badge).
    """
    groq_ok = bool(os.getenv("GROQ_API_KEY"))
    or_ok = bool(os.getenv("OPENROUTER_API_KEY"))
    return {
        "primary": settings.gemini_model_flash,
        "fallbacks": [
            {"name": "Groq/Llama-3.3-70b", "available": groq_ok},
            {"name": "OpenRouter/Llama-3.3-70b", "available": or_ok},
        ],
        "any_fallback": groq_ok or or_ok,
    }


@app.post("/api/simulate/cancel/{booking_id}")
async def simulate_cancellation(booking_id: str):
    start = time.time()
    try:
        # Publish A2A cancellation event
        session_id = f"recovery-{booking_id}"
        _publish_a2a(
            session_id,
            from_agent="provider_agent_ali",
            to_agent="customer_agent",
            msg_type="cancellation",
            payload={"booking_id": booking_id, "reason": "Provider unavailable"},
        )
        result = await run_agent(
            user_message=f"Provider cancelled booking {booking_id}. Run recovery workflow.",
            session_id=session_id,
            user_id="system",
        )
        result["recovery_time_ms"] = int((time.time() - start) * 1000)
        # Publish recovery result to A2A
        _publish_a2a(
            session_id,
            from_agent="recovery_agent",
            to_agent="customer_agent",
            msg_type="recovery_complete",
            payload={
                "compensation_credit_pkr": 50,
                "recovery_time_ms": result["recovery_time_ms"],
            },
        )
        return result
    except Exception as exc:
        import traceback
        return {"error": str(exc), "trace": traceback.format_exc()}


@app.get("/api/providers")
async def api_providers():
    return get_all_providers()


@app.get("/api/booking/{booking_id}")
async def api_booking(booking_id: str):
    return get_booking(booking_id)


@app.post("/api/booking/{booking_id}/dispute")
async def api_dispute(booking_id: str, body: dict):
    session_id = f"dispute-{booking_id}"
    try:
        _publish_a2a(
            session_id,
            from_agent="customer_agent",
            to_agent="dispute_agent",
            msg_type="dispute_filed",
            payload={
                "booking_id": booking_id,
                "reason": body.get("reason", ""),
                "category": body.get("category", "quality"),
                "evidence_count": len(body.get("evidence_uris", [])),
            },
        )
        result = await run_agent(
            user_message=(
                f"Customer disputes booking {booking_id}. "
                f"Category: {body.get('category', 'quality')}. "
                f"Complaint: {body.get('reason', 'Quality issues')}."
            ),
            session_id=session_id,
            user_id=body.get("user_id", "customer"),
        )
        _publish_a2a(
            session_id,
            from_agent="dispute_agent",
            to_agent="customer_agent",
            msg_type="dispute_resolved",
            payload={
                "resolution": result.get("resolution", "refund_25_percent"),
                "refund_amount": result.get("refund_amount", 0),
            },
        )
        return result
    except Exception as exc:
        import traceback
        return {"error": str(exc), "trace": traceback.format_exc()}


@app.post("/api/booking/{booking_id}/dispute/respond")
async def api_dispute_respond(booking_id: str, body: dict):
    """
    Handles the provider's response to a dispute.
    Triggers the Bilateral Review logic in the Dispute Agent.
    """
    session_id = f"dispute-{booking_id}"
    try:
        _publish_a2a(
            session_id,
            from_agent="provider_agent",
            to_agent="dispute_agent",
            msg_type="dispute_response",
            payload={
                "booking_id": booking_id,
                "response": body.get("response", ""),
                "evidence_count": len(body.get("evidence_uris", [])),
            },
        )
        # Run agent with both contexts (Autonomous Mediation)
        result = await run_agent(
            user_message=(
                f"Provider responds to dispute on booking {booking_id}. "
                f"Response: {body.get('response', 'Work was completed correctly.')}. "
                f"Evidence: {body.get('evidence_uris', [])}. "
                "Perform Bilateral Review and decide final resolution."
            ),
            session_id=session_id,
            user_id="system_mediator",
        )
        _publish_a2a(
            session_id,
            from_agent="dispute_agent",
            to_agent="all_parties",
            msg_type="bilateral_resolution",
            payload={
                "winner": result.get("winner", "split"),
                "reason": result.get("resolution_reason_urdu", "Bilateral review complete. Decision issued."),
                "refund_amount": result.get("refund_amount", 0),
            },
        )
        return result
    except Exception as exc:
        logger.error("Dispute response failed: %s", exc)
        return {"error": str(exc)}


@app.post("/api/voice/transcribe")
async def api_voice_transcribe(audio: UploadFile = File(...)):
    audio_bytes = await audio.read()
    result = transcribe_audio(audio_bytes)
    transcript = (
        result.get("transcript", "") if isinstance(result, dict) else str(result)
    )
    confidence = result.get("confidence", 0) if isinstance(result, dict) else 0
    return {"text": transcript, "transcript": transcript, "confidence": confidence}


@app.get("/api/tts")
async def api_tts(text: str, lang: str = "ur-PK"):
    from tools.voice_tools import text_to_speech
    audio_bytes = text_to_speech(text, lang)
    from fastapi.responses import Response
    return Response(content=audio_bytes, media_type="audio/mpeg")


@app.get("/api/health/agents")
async def health_agents():
    return {
        "status": "ok",
        "model": settings.gemini_model_flash,
        "agents": [a.name for a in root_agent.sub_agents],
        "count": len(root_agent.sub_agents),
    }


@app.get("/api/provider/requests")
async def api_provider_requests(provider_id: str = None):
    return {
        "requests": [
            {
                "id": "REQ-001", "service_type": "AC_repair",
                "location": "G-13/1, Islamabad", "budget": 800,
                "urgency": 5, "minutes_ago": 2, "status": "pending",
                "customerName": "Ahmad Ali", "customerTrustScore": 82,
                "distance_km": 1.2,
            },
            {
                "id": "REQ-002", "service_type": "plumbing",
                "location": "F-10/2, Islamabad", "budget": 600,
                "urgency": 3, "minutes_ago": 11, "status": "pending",
                "customerName": "Sarah K.", "customerTrustScore": 91,
                "distance_km": 2.8,
            },
        ]
    }


@app.post("/api/provider/{provider_id}/review")
async def api_provider_review(provider_id: str, body: dict):
    rating = int(body.get("rating", 3))
    delta = 2 if rating >= 4 else (-3 if rating <= 2 else 0)
    new_score = update_provider_trust_score(provider_id, delta)
    return {
        "success": True,
        "provider_id": provider_id,
        "rating": rating,
        "score_change": delta,
        "new_score": new_score,
    }


@app.get("/api/provider/{provider_id}/slots")
async def api_provider_slots(provider_id: str, date: str = None):
    return {
        "provider_id": provider_id,
        "slots": [
            {"time": "ASAP", "available": True},
            {"time": "Today 4:00 PM", "available": True},
            {"time": "Today 6:00 PM", "available": True},
            {"time": "Tomorrow Morning", "available": True},
            {"time": "Tomorrow 2:00 PM", "available": False},
        ],
    }


@app.put("/api/users/{user_id}")
async def api_upsert_user(user_id: str, body: dict):
    try:
        db = get_db()
        db.collection("users").document(user_id).set(
            {
                "name": body.get("name"),
                "email": body.get("email"),
                "role": body.get("role", "customer"),
                "address": body.get("address", ""),
                "updated_at": firestore.SERVER_TIMESTAMP,
            },
            merge=True,
        )
        return {"success": True, "user_id": user_id}
    except Exception as exc:
        return {"success": False, "error": str(exc)}


