"""
Karigar AI -- Voice tools (STT via Gemini → Groq fallback, TTS via Google Cloud).
"""

import logging
import os
import time
from config import settings

logger = logging.getLogger("karigar.voice")


def transcribe_audio(audio_bytes: bytes, language_code: str = "ur-PK") -> dict:
    """Transcribe audio bytes using Gemini multimodal, falling back to Groq Whisper on quota errors."""
    logger.info("📡 [STT] Processing audio block: %d bytes", len(audio_bytes))

    if len(audio_bytes) < 100:
        logger.warning("⚠️ [STT] Audio bytes too small, likely empty recording.")
        return {"transcript": "", "confidence": 0.0, "error": "Empty audio"}

    # ── Attempt 1: Gemini multimodal ────────────────────────────────────────
    gemini_error = None
    try:
        from google import genai
        from google.genai import types as gtypes

        api_key = settings.get_api_key()
        if not api_key:
            logger.warning("No Gemini API key available — skipping Gemini STT")
            gemini_error = "No API key"
        else:
            client = genai.Client(api_key=api_key)
            model_name = settings.gemini_model_flash

            response = client.models.generate_content(
                model=model_name,
                contents=[
                    gtypes.Content(
                        role="user",
                        parts=[
                            gtypes.Part.from_bytes(
                                data=audio_bytes,
                                mime_type="audio/mp4",
                            ),
                            gtypes.Part(
                                text="Transcribe this audio EXACTLY as spoken. "
                                "REGIONAL RULE: If the user speaks Urdu, ALWAYS transcribe it using English letters (ROMAN URDU). "
                                "NEVER use Urdu script. "
                                "Output ONLY the transcription text."
                            ),
                        ],
                    )
                ],
            )
            transcript = (response.text or "").strip()
            logger.info("✅ [STT-Gemini] Transcript: '%s'", transcript)
            return {
                "transcript": transcript,
                "confidence": 0.99 if transcript else 0.0,
                "language_detected": "auto",
                "_stt_model": "gemini",
            }
    except Exception as exc:
        gemini_error = str(exc)
        logger.warning("⚠️ [STT-Gemini] Failed: %s", gemini_error)

    # ── Attempt 2: Groq Whisper (free, fast, supports Urdu) ─────────────────
    groq_key = os.getenv("GROQ_API_KEY", "")
    if groq_key:
        try:
            import httpx
            logger.info("🔄 [STT] Falling back to Groq Whisper…")
            t0 = time.time()

            # Groq Whisper endpoint accepts multipart/form-data
            files = {"file": ("voice.m4a", audio_bytes, "audio/mp4")}
            data = {
                "model": "whisper-large-v3",
                "language": "ur",  # Urdu hint
                "response_format": "json",
            }

            with httpx.Client(timeout=30.0) as client:
                resp = client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {groq_key}"},
                    files=files,
                    data=data,
                )

            elapsed = int((time.time() - t0) * 1000)

            if resp.status_code == 200:
                result = resp.json()
                transcript = (result.get("text", "") or "").strip()
                logger.info("✅ [STT-Groq] Transcript in %dms: '%s'", elapsed, transcript)
                return {
                    "transcript": transcript,
                    "confidence": 0.95 if transcript else 0.0,
                    "language_detected": "auto",
                    "_stt_model": "groq_whisper",
                }
            else:
                logger.warning("⚠️ [STT-Groq] HTTP %s: %s", resp.status_code, resp.text[:200])
        except Exception as groq_exc:
            logger.warning("⚠️ [STT-Groq] Failed: %s", groq_exc)

    # ── Attempt 3: OpenRouter (if configured) ───────────────────────────────
    or_key = os.getenv("OPENROUTER_API_KEY", "")
    if or_key:
        try:
            import httpx
            logger.info("🔄 [STT] Falling back to OpenRouter transcription…")
            # OpenRouter doesn't have native whisper, but we can use a text model
            # to approximate transcription from audio context
            logger.info("⚠️ [STT-OpenRouter] No native audio support, skipping")
        except Exception:
            pass

    # ── All attempts failed ─────────────────────────────────────────────────
    logger.error("❌ [STT] All transcription methods failed. Gemini: %s", gemini_error)
    return {"transcript": "", "confidence": 0.0, "error": f"All STT failed: {gemini_error}"}


def text_to_speech(text: str, language_code: str = "ur-PK") -> bytes:
    """Convert text to speech audio (MP3) using Google Cloud TTS."""
    try:
        from google.cloud import texttospeech

        client = texttospeech.TextToSpeechClient()
        synthesis_input = texttospeech.SynthesisInput(text=text)
        voice_name = "ur-PK-Wavenet-A" if language_code.startswith("ur") else "en-US-Wavenet-F"
        voice = texttospeech.VoiceSelectionParams(
            language_code=language_code,
            name=voice_name,
        )
        audio_config = texttospeech.AudioConfig(
            audio_encoding=texttospeech.AudioEncoding.MP3,
        )
        response = client.synthesize_speech(
            input=synthesis_input,
            voice=voice,
            audio_config=audio_config,
        )
        return response.audio_content
    except Exception as exc:
        logger.error("TTS error: %s", exc)
        return b""
