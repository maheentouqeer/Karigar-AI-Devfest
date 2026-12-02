import os
import time
import json
import logging

from google.adk.agents import LlmAgent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types

from agents.nlu import nlu_agent
from agents.discovery import discovery_agent
from agents.ranking import ranking_agent
from agents.negotiation import negotiation_agent
from agents.booking import booking_agent
from agents.recovery import recovery_agent
from agents.dispute import dispute_agent
from config import settings
from tools.llm_router import call_fallback_model, _is_quota_error

logger = logging.getLogger("karigar.agent")

# Critical: must be set before any google-genai / ADK import
os.environ["GOOGLE_GENAI_USE_VERTEXAI"] = "false"
# Key will be rotated dynamically in run_agent() and voice_tools.py
# os.environ["GOOGLE_API_KEY"] = settings.google_api_key

ROOT_INSTRUCTION = """
You are Karigar AI — Pakistan's intelligent home services coordinator.
You orchestrate 7 specialized AI agents to handle service requests end-to-end.

AGENT PIPELINE:
1. nlu_agent       → parse language, extract entities, score confidence
2. discovery_agent → find providers in Firestore by service_type + area
3. ranking_agent   → score providers across 8 weighted factors
4. negotiation_agent → mediate if customer_budget < provider_min - 100
5. booking_agent   → write booking on confirmation
6. recovery_agent  → auto-recover if provider cancels
7. dispute_agent   → handle complaints/refund requests

CRITICAL BEHAVIOR:
- CONTEXT AWARENESS: If the user message ALREADY contains the problem (e.g., "AC thand nahi kar raha"), DO NOT ask "Masla kya ho raha hai?" in your response. Proceed directly to discovery or confirmation.
- PROMPTNESS: If the user says "abhi chahiye" or "urgent", set urgency to 5 and prioritize providers with lowest travel time.
- URDU FIRST: Always respond in natural Roman Urdu first, then English.

WHEN TO TRIGGER EACH AGENT:
- negotiation_agent: ONLY when budget gap > Rs 100
- booking_agent:     ONLY on explicit confirmation ("book it", "confirm", "theek hai")
- recovery_agent:    ONLY when message contains "cancelled" or "cancel"
- dispute_agent:     ONLY when message contains "dispute", "complaint", "refund", "overcharge"

A2A COMMUNICATION LOG:
After each agent step, append to trace_log AND publish to agent_messages:
{
  "step": N,
  "agent": "agent_name",
  "action": "brief description",
  "duration_ms": elapsed,
  "output_summary": "one line summary"
}

RESPONSE — always return valid JSON:
{
  "response_en": "...",
  "response_urdu": "...",
  "trace_log": [...],
  "providers": [...] or [],
  "needs_clarification": false,
  "clarification_question_en": null,
  "clarification_question_urdu": null,
  "negotiation_result": null,
  "booking_id": null,
  "service_type": "AC_repair",
  "location": "G-13",
  "urgency": 4,
  "budget": 500,
  "confidence": 0.95,
  "needs_confirmation": false,
  "next_action": "select_provider"
}

CRITICAL: Never return providers[] when needs_clarification is true.
"""

root_agent = LlmAgent(
    name="karigar_coordinator",
    model=settings.gemini_model_flash,
    description="Root orchestrator — coordinates all 7 specialized agents",
    instruction=ROOT_INSTRUCTION,
    sub_agents=[
        nlu_agent, discovery_agent, ranking_agent,
        negotiation_agent, booking_agent, recovery_agent, dispute_agent,
    ],
)

session_service = InMemorySessionService()

runner = Runner(
    agent=root_agent,
    app_name="karigar_ai",
    session_service=session_service,
)


async def run_agent(
    user_message: str,
    session_id: str,
    user_id: str,
    metadata: dict = None,
) -> dict:
    """
    Run the full ADK pipeline. On Gemini quota exhaustion (429),
    automatically falls back to Groq → OpenRouter.
    """
    # Active Key Rotation: pick one of the available keys from the pool
    api_key = settings.get_api_key()
    if api_key:
        os.environ["GOOGLE_API_KEY"] = api_key
        
    start = time.time()

    # Ensure session exists (handle both sync and async ADK versions)
    try:
        existing = await session_service.get_session(
            app_name="karigar_ai", user_id=user_id, session_id=session_id
        )
    except Exception:
        existing = None

    if existing is None:
        try:
            await session_service.create_session(
                app_name="karigar_ai", user_id=user_id, session_id=session_id
            )
        except Exception:
            pass

    # Enrich message with metadata hints
    enriched = user_message
    if metadata:
        if metadata.get("service_type_hint"):
            enriched = f"[service={metadata['service_type_hint']}] {enriched}"
        if metadata.get("location"):
            enriched = f"{enriched} [location={metadata['location']}]"
        if metadata.get("user_context"):
            ctx = metadata["user_context"]
            enriched = (
                f"[user:{ctx.get('name','?')}|addr:{ctx.get('address','')}|"
                f"history:{','.join(ctx.get('recentServices',[])[:3])}] {enriched}"
            )

    content = types.Content(
        role="user",
        parts=[types.Part(text=enriched)],
    )

    trace_log = []
    final_response = ""

    try:
        async for event in runner.run_async(
            user_id=user_id,
            session_id=session_id,
            new_message=content,
        ):
            if event.is_final_response():
                if event.content and event.content.parts:
                    final_response = event.content.parts[0].text

            if hasattr(event, "actions") and event.actions:
                for action in event.actions:
                    trace_log.append({
                        "step": len(trace_log) + 1,
                        "agent": getattr(action, "agent_name", "coordinator"),
                        "action": str(action)[:120],
                        "duration_ms": int((time.time() - start) * 1000),
                    })

    except Exception as exc:
        # Fallback to Groq/OpenRouter on ANY underlying model error
        logger.error(
            "Primary AI failed for session %s — routing to fallback. Error: %s",
            session_id, str(exc),
        )
        fallback_result = await call_fallback_model(user_message)
        fallback_result["_primary_error"] = str(exc)
        return fallback_result

    # Strip markdown fences Gemini sometimes wraps JSON in
    stripped = final_response.strip()
    for fence in ("```json", "```"):
        if stripped.startswith(fence):
            stripped = stripped[len(fence):]
    if stripped.endswith("```"):
        stripped = stripped[:-3]
    stripped = stripped.strip()

    try:
        parsed = json.loads(stripped)
        
        # Merge live trace into parsed response
        if trace_log:
            parsed["trace_log"] = trace_log + parsed.get("trace_log", [])
        parsed["_model_used"] = settings.gemini_model_flash
        return parsed
    except Exception:
        # Gemini returned plain text — wrap it gracefully
        return {
            "response_en": final_response or "Request processed.",
            "response_urdu": final_response or "Request process ho gaya.",
            "trace_log": trace_log,
            "providers": [],
            "needs_clarification": False,
            "booking_id": None,
            "needs_confirmation": False,
            "_model_used": settings.gemini_model_flash,
            "_parse_fallback": True,
        }
