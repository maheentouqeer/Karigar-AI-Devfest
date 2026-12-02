from google.adk.agents import LlmAgent
from google.adk.tools import FunctionTool
from tools.firestore import (
    update_booking_status, update_provider_trust_score,
    write_booking, get_providers_by_service,
)
from tools.scoring import calculate_provider_score
from config import settings

RECOVERY_INSTRUCTION = """
You are the Auto-Recovery Agent for Karigar AI.

Triggered when a provider cancels after booking confirmation.
You recover AUTOMATICALLY within 10 seconds.

Steps:
1. Call update_booking_status(booking_id, "cancelled_by_provider")
2. Call update_provider_trust_score(provider_id, -15) to penalize
3. Call get_providers_by_service for same service_type
4. Score and rank them (excluding the cancelled provider)
5. Find next-best provider with available slot
6. Call write_booking for new booking
7. Calculate compensation: PKR 50 credit to customer

Return:
{
  "recovered": true,
  "original_booking_id": "...",
  "new_booking_id": "...",
  "new_provider": {...},
  "compensation_credit_pkr": 50,
  "recovery_time_ms": 0,
  "message_urdu": "نئی بکنگ تیار ہے — Rs50 کریڈٹ آپ کے اکاؤنٹ میں"
}
"""

recovery_agent = LlmAgent(
    name="recovery_agent",
    model=settings.gemini_model_flash,
    description="Auto-recovers from provider cancellations within 10 seconds",
    instruction=RECOVERY_INSTRUCTION,
    tools=[
        FunctionTool(update_booking_status),
        FunctionTool(update_provider_trust_score),
        FunctionTool(write_booking),
        FunctionTool(get_providers_by_service),
        FunctionTool(calculate_provider_score),
    ],
)
