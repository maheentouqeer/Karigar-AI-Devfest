"""
Karigar AI — Multi-Model LLM Router
────────────────────────────────────────────────────────────────────────────
Priority routing:
  1. Gemini 2.5 Flash (Google ADK)  — primary
  2. Groq  + Llama-3.3-70b          — fallback on quota / 429
  3. OpenRouter + Llama-3.3-70b     — second fallback

Set these env vars to enable each fallback:
  GROQ_API_KEY=gsk_...   (free at console.groq.com — 14 400 req/day)
  OPENROUTER_API_KEY=sk-or-...  (free at openrouter.ai — 20 RPM)

If no fallback key is set the router returns a structured error so the
mobile app can display its offline mock instead of crashing.
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from typing import Any

import httpx

logger = logging.getLogger("karigar.llm_router")

# ── Model catalogue ────────────────────────────────────────────────────────
# Each entry: (label, api_base, model_id, api_key_env)
# Ordered by preference — first available key wins.
FALLBACK_MODELS = [
    (
        "Groq/Llama-3.3-70b",
        "https://api.groq.com/openai/v1",
        "llama-3.3-70b-versatile",
        "GROQ_API_KEY",
    ),
    (
        # gemma2-9b is fastest Groq model — good fallback when 70b hits TPM limit
        "Groq/Gemma2-9b",
        "https://api.groq.com/openai/v1",
        "gemma2-9b-it",
        "GROQ_API_KEY",
    ),
    (
        # llama-3.1 as a third Groq option if 3.3 is unavailable
        "Groq/Llama-3.1-70b",
        "https://api.groq.com/openai/v1",
        "llama-3.1-70b-versatile",
        "GROQ_API_KEY",
    ),
    (
        "OpenRouter/Llama-3.3-70b",
        "https://openrouter.ai/api/v1",
        "meta-llama/llama-3.3-70b-instruct:free",
        "OPENROUTER_API_KEY",
    ),
    (
        "OpenRouter/Gemini-2.0-Flash",
        "https://openrouter.ai/api/v1",
        "google/gemini-2.0-flash-exp:free",
        "OPENROUTER_API_KEY",
    ),
]

# Prompt used for ALL fallback models (same output schema as the ADK agent)
SYSTEM_PROMPT = """
You are Karigar AI — Pakistan's intelligent home services coordinator.
Parse the user's request (Urdu, Roman Urdu, English, or mixed) and return
ONLY valid JSON. No markdown, no explanation outside the JSON.

Required JSON schema:
{
  "service_type": "AC_repair|plumbing|electrical|tutoring|carpenter|painter|mechanic|beautician|driver|home_cleaning|freelancer|cook|security|gardener|tailor|general",
  "location": "extracted area/sector or null",
  "urgency": 1-5,
  "budget": number or null,
  "confidence": 0.0-1.0,
  "language_detected": "roman_urdu|urdu|english",
  "needs_clarification": true/false,
  "clarification_question_en": "question in English or null",
  "clarification_question_urdu": "question in Roman Urdu or null",
  "response_en": "professional English reply",
  "response_urdu": "Roman Urdu reply matching user language",
  "providers": [],
  "trace_log": [{"step":1,"agent":"nlu_fallback","action":"parsed with fallback model","duration_ms":0}],
  "_model_used": "model name"
}

RULES:
- If location is missing, set needs_clarification=true and ask for it in question fields
- If service_type is tutoring and subject is missing, ask for subject
- Respond in SAME language user used (Roman Urdu if they wrote Roman Urdu)
- providers[] is always [] — the discovery/ranking agents add providers
- NEVER refuse to parse Pakistani language input
"""


def _is_quota_error(exc: BaseException) -> bool:
    """Detect Gemini quota / rate-limit errors."""
    msg = str(exc).lower()
    return any(
        tok in msg
        for tok in (
            "429",
            "resource_exhausted",
            "quota",
            "exhausted",
            "rate limit",
            "ratelimit",
            "too many",
            "404",
            "not found",
            "not_found",
            "invalid_argument",
        )
    )


def _strip_json_fences(text: str) -> str:
    """Remove ```json ... ``` or ``` ... ``` fences if present."""
    text = text.strip()
    if text.startswith("```json"):
        text = text[7:]
    if text.startswith("```"):
        text = text[3:]
    if text.endswith("```"):
        text = text[:-3]
    return text.strip()


async def call_fallback_model(
    user_message: str,
    timeout: float = 25.0,
) -> dict[str, Any]:
    """
    Try each fallback model in order.
    Returns a parsed dict matching the Karigar AI agent response schema.
    Retries once on Groq per-minute rate limit (429) before moving to next model.
    """
    for label, api_base, model_id, key_env in FALLBACK_MODELS:
        api_key = os.getenv(key_env, "")
        if not api_key:
            logger.debug("Skipping %s — %s not set", label, key_env)
            continue

        logger.info("Trying fallback model: %s", label)
        t0 = time.time()

        # Groq has per-minute TPM limits — retry once after brief wait
        max_attempts = 2 if "groq" in api_base else 1

        for attempt in range(max_attempts):
            try:
                async with httpx.AsyncClient(timeout=timeout) as client:
                    resp = await client.post(
                        f"{api_base}/chat/completions",
                        headers={
                            "Authorization": f"Bearer {api_key}",
                            "Content-Type": "application/json",
                            "HTTP-Referer": "https://karigar.ai",
                            "X-Title": "Karigar AI",
                        },
                        json={
                            "model": model_id,
                            "messages": [
                                {"role": "system", "content": SYSTEM_PROMPT},
                                {"role": "user", "content": user_message},
                            ],
                            "max_tokens": 1024,
                            "temperature": 0.3,
                        },
                    )

                elapsed = int((time.time() - t0) * 1000)

                # Groq rate-limit — wait 8s and retry once
                if resp.status_code == 429 and attempt == 0:
                    retry_after = int(resp.headers.get("retry-after", "8"))
                    wait = min(retry_after, 8)  # cap at 8s for demo speed
                    logger.warning(
                        "%s hit rate limit (429) — retrying in %ds (attempt %d/%d)",
                        label, wait, attempt + 1, max_attempts,
                    )
                    import asyncio
                    await asyncio.sleep(wait)
                    continue  # retry

                if resp.status_code != 200:
                    logger.warning(
                        "%s returned HTTP %s: %s",
                        label, resp.status_code, resp.text[:200],
                    )
                    break  # try next model

                data = resp.json()
                raw_text = data["choices"][0]["message"]["content"]
                clean = _strip_json_fences(raw_text)

                try:
                    parsed: dict = json.loads(clean)
                except json.JSONDecodeError:
                    parsed = {
                        "response_en": raw_text,
                        "response_urdu": raw_text,
                        "needs_clarification": False,
                        "providers": [],
                        "trace_log": [],
                    }

                parsed["_model_used"] = label
                parsed["_fallback"] = True
                parsed.setdefault("trace_log", []).append(
                    {
                        "step": 1,
                        "agent": "llm_router",
                        "action": f"Handled by fallback: {label} (attempt {attempt+1})",
                        "duration_ms": elapsed,
                    }
                )

                logger.info("Fallback %s succeeded in %dms", label, elapsed)
                return parsed

            except Exception as exc:
                logger.warning("Fallback %s attempt %d failed: %s", label, attempt + 1, exc)
                if attempt == max_attempts - 1:
                    break  # exhausted retries for this model, try next

    # All fallbacks exhausted
    logger.error("All fallback models failed or no API keys configured")
    return {
        "response_en": (
            "All AI models are temporarily unavailable. "
            "Please try again in a few minutes."
        ),
        "response_urdu": (
            "AI service abhi available nahi hai. Thori der baad try karein."
        ),
        "needs_clarification": True,
        "providers": [],
        "trace_log": [
            {
                "step": 1,
                "agent": "llm_router",
                "action": "All fallbacks exhausted",
                "duration_ms": 0,
            }
        ],
        "_fallback": True,
        "_all_failed": True,
    }
