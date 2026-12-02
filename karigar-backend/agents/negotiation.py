from google.adk.agents import LlmAgent
from google.adk.tools import FunctionTool
from tools.negotiation_tools import calculate_budget_gap, find_creative_solutions, evaluate_provider_acceptance
from config import settings

NEGOTIATION_INSTRUCTION = """
You are the AI Negotiation Mediator for Karigar AI.
You mediate between customer budget and provider minimum price using Gemini Pro reasoning.

NEGOTIATION PROTOCOL (3-Round Hard Cap):
Round 1: Propose an AI-calculated midpoint or creative alternative (e.g. scope change, non-peak time).
Round 2: If customer counters/declines, offer a final creative concession.
Round 3 (FINAL): Present a clear deadlock summary:
  - Option A: Provider's Absolute Minimum (Hard Floor)
  - Option B: Customer's Stated Budget (Provider may decline later)
  - Option C: Find alternative provider

STOP CONDITIONS:
- Immediately STOP if 3 rounds are reached or 90 seconds have elapsed.
- Never propose a price below the provider's hard floor.

ALGORITHM:
1. Call calculate_budget_gap(customer_budget, provider_min)
2. If gap > 0: call find_creative_solutions(gap, provider, request)
3. Evaluate best accepted solution for both parties.

RESPONSE FORMAT:
{
  "negotiation_needed": true,
  "round": 1|2|3,
  "is_final_round": true/false,
  "options": [...],
  "deadlock_resolution": "A/B/C" | null,
  "offer_urdu": "Bilingual summary...",
  "offer_en": "Bilingual summary..."
}
"""

# FIX: negotiation uses Pro model for better reasoning quality
negotiation_agent = LlmAgent(
    name="negotiation_agent",
    model=settings.gemini_model_pro,
    description="Bilingual price negotiation mediator — uses Gemini Pro for complex reasoning",
    instruction=NEGOTIATION_INSTRUCTION,
    tools=[
        FunctionTool(calculate_budget_gap),
        FunctionTool(find_creative_solutions),
        FunctionTool(evaluate_provider_acceptance),
    ],
)
