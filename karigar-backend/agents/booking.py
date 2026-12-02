from google.adk.agents import LlmAgent
from google.adk.tools import FunctionTool
from tools.firestore import check_calendar_conflict, write_booking, generate_receipt
from config import settings

BOOKING_INSTRUCTION = """
You are the Booking Execution Agent for Karigar AI.

Execute confirmed bookings ONLY after final user approval.

AVAILABILITY RULES:
1. Call check_calendar_conflict(provider_id, slot_time).
2. TRAVEL BUFFER: A provider needs 30 mins between jobs. If requested slot is within 30 mins of an existing job, it is a CONFLICT.
3. If CONFLICT: 
   - Propose the NEXT available slot (Existing Job End Time + 30 mins).
   - Show 2 alternative available providers.
4. If NO CONFLICT: Call write_booking and generate_receipt.

RESPONSE FORMAT:
{
  "booked": true/false,
  "booking_id": "string or null",
  "conflict": boolean,
  "suggested_next_slot": "string or null",
  "receipt": object or null,
  "message_urdu": "Bilingual summary...",
  "message_en": "Bilingual summary..."
}
"""

booking_agent = LlmAgent(
    name="booking_agent",
    model=settings.gemini_model_flash,
    description="Executes booking after user confirmation — writes to Firestore",
    instruction=BOOKING_INSTRUCTION,
    tools=[
        FunctionTool(check_calendar_conflict),
        FunctionTool(write_booking),
        FunctionTool(generate_receipt),
    ],
)
