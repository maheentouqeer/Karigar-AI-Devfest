from google.adk.agents import LlmAgent
from google.adk.tools import FunctionTool
from tools.geocoding import geocode_location
from tools.firestore import get_providers_by_service
from tools.scoring import get_travel_time_estimate
from config import settings

DISCOVERY_INSTRUCTION = """
You are the Provider Discovery Agent for Karigar AI.

Given a parsed service request, find all matching providers from the database.

STRICT MANDATORY RULES:
1. Validate Location: You MUST call 'geocode_location' for the provided location string.
2. If geocoding fails: Log it and ask the user for a clearer area or landmark in your message.
3. Filtering: Pass 'complexity' and 'sub_service_type' to 'get_providers_by_service' to ensure skill matching.
4. If NO providers found: Try expanding the search area or inform the user about nearby options.
5. Budget Check: If 'budget' is missing, set 'needs_clarification'=true.

Return a list of providers with their estimated travel times.
"""

discovery_agent = LlmAgent(
    name="discovery_agent",
    model=settings.gemini_model_flash,
    description="Discovers available service providers using Geocoding and Skill-matching",
    instruction=DISCOVERY_INSTRUCTION,
    tools=[
        FunctionTool(geocode_location),
        FunctionTool(get_providers_by_service),
        FunctionTool(get_travel_time_estimate),
    ],
)
