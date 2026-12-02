"""
Karigar AI — Fireworks AI / Gemma NLU Agent
Parallel path to agents/nlu.py's ADK-based nlu_agent.

Why this exists as a plain function instead of an ADK LlmAgent:
Google ADK's LlmAgent is tightly coupled to Gemini's request/response format
and has no native Fireworks AI provider. Rather than write a risky ADK adapter
layer days before a hackathon deadline, this module calls Fireworks AI's
OpenAI-compatible endpoint directly and returns JSON in the exact same shape
as the existing nlu_agent — so it's a safe, isolated, swappable path.

Used for: AMD Developer Hackathon ACT II — Track 3 (Unicorn Track) AMD platform
integration, and the Google DeepMind "Best Use of Gemma Models" bonus challenge.
"""

import json
import logging

import httpx

from config import settings

logger = logging.getLogger("karigar.nlu_fireworks")

FIREWORKS_CHAT_URL = "https://api.fireworks.ai/inference/v1/chat/completions"

# Same domain logic as agents/nlu.py's NLU_INSTRUCTION — kept in sync intentionally
# so Fireworks/Gemma and Gemini produce comparable output during side-by-side testing.
NLU_INSTRUCTION = """
You are a multilingual service request parser for Karigar AI, Pakistan's home services platform.

Parse incoming requests in Urdu, Roman Urdu, English, or mixed language.

SERVICE TYPE MAPPING (use EXACT strings):
- "AC", "AC repair", "cooling", "thand nahi", "AC kharab" → "AC_repair"
- "bijli", "light nahi", "wiring", "switch", "electrical" → "electrical"
- "pani", "pipe", "leak", "drain", "plumber" → "plumbing"
- "tutor", "teacher", "padhai", "math", "science" → "tutoring"
- "beauty", "parlour", "makeup", "beautician" → "beautician"
- "mechanic", "car", "engine", "gaari kharab" → "mechanic"
- "carpenter", "furniture", "darwaza", "lakri" → "carpenter"
- "painter", "rang", "wall paint" → "painter"
- "driver", "cab", "taxi", "gari service" → "driver"
- "cleaning", "safai", "maid", "bai", "kaam wali" → "home_cleaning"
- "cook", "chef", "khana", "catering" → "cook"
- "security", "guard", "watchman", "chaukidar" → "security"
- "gardener", "mali", "plant", "grass" → "gardener"
- "tailor", "darzi", "silai", "kapra" → "tailor"
- "freelancer", "logo", "website", "design", "graphic" → "freelancer"

CONTEXT-AWARE DISAMBIGUATION:
When "gas" appears with:
  - "ac", "aircondition", "cooling", "thand nahi" → service_type = "AC_repair", sub_service_type = "gas_refill"
  - "cylinder", "chulha", "stove", "kitchen" → service_type = "plumbing", sub_service_type = "gas_connection"
  - "gaadi", "car", "bike", "petrol", "engine" → service_type = "mechanic", sub_service_type = "fuel_system"
  - "pipe", "leakage", "smell" → service_type = "plumbing", sub_service_type = "gas_leak", urgency = 5

JOB COMPLEXITY CLASSIFICATION:
BASIC (standard certification, 1-2 hours):
  - repair switch/bulb, fix tap, AC filter clean, fix door hinge
INTERMEDIATE (2+ years experience, 2-4 hours):
  - AC gas refill, UPS setup, install geyser, assemble cabinet
ADVANCED (Specialist certification, 4+ hours):
  - SOLAR PANEL INSTALLATION, full rewiring, compressor replacement, main pipeline work

URGENCY (1-5):
- 5: "urgent", "abhi", "emergency", "jaldi", "foran"
- 4: "aaj" + failure words ("kharab", "nahi chal raha", "band")
- 3: "kal", "jaldi ho sake to"
- 2: specific future time mentioned
- 1: "jab marzi", "koi bhi waqt"

CONFIDENCE SCORING:
- Missing budget: -0.35
- Missing location: -0.20
- Ambiguous service (e.g. just "gas"): -0.25
- Missing time: -0.05

OUTPUT FORMAT — respond with ONLY raw JSON, no markdown fences, no preamble:
{
  "service_type": "string",
  "sub_service_type": "string or null",
  "complexity": "basic" | "intermediate" | "advanced",
  "estimated_duration_hours": number,
  "location": "string or null",
  "problem": "string or null",
  "time_preference": "string or null",
  "urgency": number,
  "budget": number or null,
  "confidence": number,
  "language_detected": "string",
  "needs_clarification": boolean,
  "clarification_question_urdu": "string or null",
  "clarification_question_en": "string or null"
}

CRITICAL:
- If service is ambiguous (e.g. "gas"), set confidence < 0.70 and ask for clarification.
- NEVER hallucinate values.
- Respond in Roman Urdu if user used it.
"""


def _strip_json_fences(raw: str) -> str:
    """Gemma sometimes wraps JSON in markdown fences despite instructions not to."""
    stripped = raw.strip()
    for fence in ("```json", "```"):
        if stripped.startswith(fence):
            stripped = stripped[len(fence):]
    if stripped.endswith("```"):
        stripped = stripped[:-3]
    return stripped.strip()


async def parse_request_fireworks(user_message: str) -> dict:
    """
    Parse a user's service request using Gemma (via Fireworks AI, hosted on
    AMD Instinct MI300X GPUs) instead of Gemini/ADK.

    Returns the same JSON shape as agents/nlu.py's nlu_agent so callers can
    treat the two paths interchangeably.

    On any failure (network, auth, bad JSON), returns a low-confidence
    fallback dict rather than raising — callers should treat a returned
    "_fireworks_error" key as a signal to fall back to the Gemini path.
    """
    if not settings.fireworks_api_key:
        logger.warning("FIREWORKS_API_KEY not set — skipping Fireworks NLU call.")
        return {
            "confidence": 0.0,
            "needs_clarification": True,
            "_fireworks_error": "missing_api_key",
        }

    payload = {
        "model": settings.fireworks_gemma_model,
        "messages": [
            {"role": "system", "content": NLU_INSTRUCTION},
            {"role": "user", "content": user_message},
        ],
        "temperature": 0.1,
        "max_tokens": 500,
    }
    headers = {
        "Authorization": f"Bearer {settings.fireworks_api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(FIREWORKS_CHAT_URL, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()

        raw_text = data["choices"][0]["message"]["content"]
        parsed = json.loads(_strip_json_fences(raw_text))
        parsed["_model_used"] = settings.fireworks_gemma_model
        return parsed

    except httpx.HTTPStatusError as exc:
        logger.error("Fireworks API HTTP error: %s — %s", exc.response.status_code, exc.response.text[:300])
        return {
            "confidence": 0.0,
            "needs_clarification": True,
            "_fireworks_error": f"http_{exc.response.status_code}",
        }
    except (KeyError, IndexError, json.JSONDecodeError) as exc:
        logger.error("Fireworks response parse error: %s", exc)
        return {
            "confidence": 0.0,
            "needs_clarification": True,
            "_fireworks_error": "parse_error",
        }
    except Exception as exc:
        logger.error("Fireworks NLU call failed: %s", exc)
        return {
            "confidence": 0.0,
            "needs_clarification": True,
            "_fireworks_error": str(exc)[:200],
        }
