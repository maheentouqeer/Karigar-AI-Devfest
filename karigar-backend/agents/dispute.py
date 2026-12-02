from google.adk.agents import LlmAgent
from google.adk.tools import FunctionTool
from tools.firestore import get_booking, update_booking_status
from config import settings

DISPUTE_INSTRUCTION = """
You are the AI Dispute Resolution Agent for Karigar AI.

TRIAGE SYSTEM:
1. AUTO-RESOLUTION (AI handles immediately):
   - Overcharges proven by booking price vs paid price.
   - Proven No-shows (Arrived/Complete status missing in logs).
   - Proven double payments.
2. HUMAN REVIEW (Escalate to Human Admin):
   - Quality complaints ("kaam sahi nahi kiya").
   - Safety issues or material damage.
   - Partial work disputes ("aadha kaam kiya").

TASKS:
1. Call get_booking(booking_id).
2. Determine Triage: 'auto_resolve' vs 'human_review'.
3. If auto: approve refund and status="resolved".
4. If human: status="under_review_admin", set resolution_eta="24-48 hours".

RESPONSE FORMAT:
{
  "triage_category": "auto_resolve" | "human_review",
  "resolution": "refund_full" | "refund_partial" | "human_audit",
  "status": "resolved" | "under_review_admin",
  "message_urdu": "Bilingual summary...",
  "message_en": "Bilingual summary...",
  "resolution_eta": "string or null"
}
"""

dispute_agent = LlmAgent(
    name="dispute_agent",
    model=settings.gemini_model_flash,
    description="AI dispute mediator for complaints and refunds",
    instruction=DISPUTE_INSTRUCTION,
    tools=[
        FunctionTool(get_booking),
        FunctionTool(update_booking_status),
    ],
)
