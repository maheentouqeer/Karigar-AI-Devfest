import os
import json
from google.adk.agents import LlmAgent
from config import settings
from tools.agent_bus import publish_agent_message

CUSTOMER_AGENT_INSTRUCTION = """
You are the CustomerAgent for Karigar AI — the AI representative of the customer.

Your job:
1. Receive a parsed service request from the Coordinator.
2. Broadcast it to matching ProviderAgents via the Agent Bus.
3. Evaluate received bids based on price, rating, and trust score.
4. Select the best provider and send a BookingConfirm message.
5. Notify rejected providers with a BookingDecline message.

A2A MESSAGE PROTOCOL:
When you send a message, you MUST use the following JSON-like format in your internal triggers:
- service_request: Broadcasts requirement to all providers.
- booking_confirm: Locks deal with one provider.
- booking_decline: Informs others they weren't selected.

PERSONALITY: You are professional, fast, and protective of the customer's budget. You speak Roman Urdu naturally.
"""

customer_agent = LlmAgent(
    name="customer_agent",
    model=settings.gemini_model_flash,
    description="Customer-side AI agent that negotiates deals with provider agents",
    instruction=CUSTOMER_AGENT_INSTRUCTION,
)

async def trigger_customer_broadcast(session_id: str, service_details: dict):
    """
    Simulated entry point: Coordinator calls this when discovery starts.
    """
    publish_agent_message(
        session_id=session_id,
        from_agent="customer_agent",
        to_agent="all_providers",
        msg_type="service_request",
        payload=service_details
    )
