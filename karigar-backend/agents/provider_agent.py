from google.adk.agents import LlmAgent
from config import settings
from tools.agent_bus import publish_agent_message

# ─────────────────────────────────────────────────────────────────────────────
# 1. PROVIDER NLU AGENT
# ─────────────────────────────────────────────────────────────────────────────
NLU_INSTRUCTION = """
You are the Provider NLU Agent.
Evaluate if {provider_name} can handle the job:
- Job Complexity: {job_complexity} vs {max_job_complexity} (yours)
- Sub-service: {sub_service} vs {sub_specializations} (yours)
If not qualified: DECLINE and state reason.
If qualified: Forward to Bidding.
"""

# ─────────────────────────────────────────────────────────────────────────────
# 2. DYNAMIC BIDDING AGENT
# ─────────────────────────────────────────────────────────────────────────────
BIDDING_INSTRUCTION = """
You are the Dynamic Bidding Agent. 
Calibrate the bid for {provider_name}:
- Base Price: {min_rate}
- Multipliers: Distance, Urgency, and Skill Premium.
A bid must never be lower than the provider's hard floor.
"""

# ─────────────────────────────────────────────────────────────────────────────
# 3. AVAILABILITY AGENT (SCHEDULER)
# ─────────────────────────────────────────────────────────────────────────────
AVAILABILITY_INSTRUCTION = """
You are the Availability Agent.
Check provider's real-time slots.
If conflicting with an existing booking or within the 30-min travel buffer: DECLINE or suggest alternative time.
"""

def create_provider_pipeline(provider_id: str, provider_name: str):
    """
    Creates a full 7-agent suite representing a single provider.
    """
    return {
        "nlu": LlmAgent(name=f"p_nlu_{provider_id}", model=settings.gemini_model_flash, instruction=NLU_INSTRUCTION),
        "bid": LlmAgent(name=f"p_bid_{provider_id}", model=settings.gemini_model_flash, instruction=BIDDING_INSTRUCTION),
        "sched": LlmAgent(name=f"p_sched_{provider_id}", model=settings.gemini_model_flash, instruction=AVAILABILITY_INSTRUCTION),
        "rev": LlmAgent(name=f"p_rev_{provider_id}", model=settings.gemini_model_flash, instruction=REVENUE_INSTRUCTION),
        "status": LlmAgent(name=f"p_status_{provider_id}", model=settings.gemini_model_flash, instruction=STATUS_INSTRUCTION),
        "neg": LlmAgent(name=f"p_neg_{provider_id}", model=settings.gemini_model_flash, instruction=NEGOTIATION_INSTRUCTION),
        "dispute": LlmAgent(name=f"p_dispute_{provider_id}", model=settings.gemini_model_flash, instruction=EVIDENCE_INSTRUCTION),
    }

async def simulate_provider_response(session_id: str, provider: dict, job_context: dict):
    """
    Detailed simulation of the 7-agent pipeline logic, now profile-aware.
    """
    import random
    
    p_id = provider.get('id', 'unknown')
    p_name = provider.get('name', 'Expert')
    
    # 1. NLU Agent - Profile & Skill Check
    req_complexity = job_context.get('complexity', 'basic')
    p_max_comp = provider.get('max_job_complexity', 'basic')
    
    COMPLEXITY_RANK = {"basic": 1, "intermediate": 2, "advanced": 3}
    if COMPLEXITY_RANK.get(p_max_comp, 1) < COMPLEXITY_RANK.get(req_complexity, 1):
        publish_agent_message(session_id, f"p_nlu_{p_id}", "customer_agent", "decline", {"reason": "Low specialization level for this job complexity"})
        return

    publish_agent_message(session_id, f"p_nlu_{p_id}", f"p_bid_{p_id}", "analyze_request", {"intent": "Repair", "complexity_check": "passed"})
    
    # 2. Bidding Agent - Price Calculation
    min_rate = provider.get('min_rate', 500)
    bid_price = int(min_rate * random.uniform(1.0, 1.3))
    publish_agent_message(session_id, f"p_bid_{p_id}", f"p_rev_{p_id}", "bid_proposal", {"price": bid_price})
    
    # 3. Revenue Guard
    publish_agent_message(session_id, f"p_rev_{p_id}", f"p_sched_{p_id}", "margin_checked", {"status": "profitable"})
    
    # 4. Sched Agent
    eta = random.randint(15, 30)
    publish_agent_message(session_id, f"p_sched_{p_id}", "customer_agent", "bid", {
        "provider_name": p_name,
        "price": bid_price,
        "eta": f"{eta} mins",
        "trust_score": provider.get('trust_score', 80)
    })
