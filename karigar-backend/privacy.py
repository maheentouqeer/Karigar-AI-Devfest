"""
Karigar AI Privacy & Safety Middleware
- PII redaction before messages reach any LLM
- Content safety (profanity/explicit content filter)
- Selective redaction: keeps locations (needed for matching), masks phone/CNIC/email
"""

from __future__ import annotations
import re
import logging

logger = logging.getLogger("karigar.privacy")

# ── PII patterns ────────────────────────────────────────────────────────────
# Pakistani phone: 0300-1234567 | 03001234567 | +923001234567
_PHONE_RE = re.compile(
    r'(?<!\d)(?:\+92|0092|0)[-\s]?[0-9]{2,3}[-\s]?[0-9]{7}(?!\d)'
)
# Pakistani CNIC: 12345-1234567-1
_CNIC_RE = re.compile(r'\b\d{5}-?\d{7}-?\d{1}\b')
# Standard email
_EMAIL_RE = re.compile(r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}')

# ── Content safety ──────────────────────────────────────────────────────────
_BLOCKED_WORDS = frozenset([
    'madarchod', 'behenchod', 'harami', 'kameena', 'kutti', 'randi',
    'gaandu', 'chutiya', 'bhosdike',
    'fuck', 'shit', 'bitch', 'asshole', 'bastard',
])


def redact_pii(text: str) -> tuple[str, list[str]]:
    """
    Mask phone numbers, CNICs, and email addresses.
    Locations (G-13, Islamabad, etc.) are deliberately preserved
    because the matching algorithm needs them.
    Returns: (redacted_text, list_of_pii_types_found)
    """
    found: list[str] = []
    out = text
    if _PHONE_RE.search(out):
        out = _PHONE_RE.sub('[PHONE]', out)
        found.append('phone_number')
    if _CNIC_RE.search(out):
        out = _CNIC_RE.sub('[CNIC]', out)
        found.append('cnic')
    if _EMAIL_RE.search(out):
        out = _EMAIL_RE.sub('[EMAIL]', out)
        found.append('email')
    if found:
        logger.info("PII redacted from message: %s", found)
    return out, found


def check_safety(text: str) -> str | None:
    """
    Returns a block reason string if prohibited content found, else None.
    """
    lower = text.lower()
    for word in _BLOCKED_WORDS:
        if word in lower:
            logger.warning("Content safety block triggered")
            return (
                "Message blocked: inappropriate language detected. "
                "Please keep communication professional."
            )
    return None


def sanitize_for_llm(text: str) -> dict:
    """
    Full pipeline: safety check then PII redaction.
    Returns {clean, pii_found, pii_types, blocked, block_reason}
    """
    block_reason = check_safety(text)
    if block_reason:
        return {
            "clean": text,
            "pii_found": False,
            "pii_types": [],
            "blocked": True,
            "block_reason": block_reason,
        }
    clean, pii_types = redact_pii(text)
    return {
        "clean": clean,
        "pii_found": len(pii_types) > 0,
        "pii_types": pii_types,
        "blocked": False,
        "block_reason": None,
    }
