"""
Karigar AI -- Geocoding and Location tools.
"""

import logging
import httpx
from config import settings

logger = logging.getLogger("karigar.geocoding")

# Faster local lookup for common Islamabad sectors (Priority 6)
ISLAMABAD_SECTORS = {
    "G-6": (33.7215, 73.0649), "G-7": (33.7127, 73.0721),
    "G-8": (33.7028, 73.0741), "G-9": (33.6942, 73.0755),
    "G-10": (33.6854, 73.0668), "G-11": (33.6754, 73.0573),
    "G-12": (33.6651, 73.0488), "G-13": (33.6547, 73.0479),
    "F-6": (33.7269, 73.0817), "F-7": (33.7206, 73.0579),
    "F-8": (33.7143, 73.0461), "F-10": (33.7011, 73.0313),
    "I-8": (33.6841, 73.1023), "I-10": (33.6713, 73.1060),
    "Bahria Town": (33.5327, 73.1076), "DHA": (33.5102, 73.1234),
    "Blue Area": (33.7255, 73.0961), "Saddar": (33.7269, 73.0868),
}

async def geocode_location(location_text: str) -> dict:
    """
    Validate location via local lookup or Google Maps Geocoding API.
    Returns {lat, lng, formatted, valid: True}
    """
    if not location_text:
        return {"valid": False, "error": "Location text is empty"}

    # 1. Try fast local lookup first (Islamabad only)
    for sector, coords in ISLAMABAD_SECTORS.items():
        if sector.lower() in location_text.lower():
            logger.info("📍 [GEO] Local lookup hit for '%s' -> %s", sector, coords)
            return {
                "lat": coords[0],
                "lng": coords[1],
                "formatted": f"{sector}, Islamabad, Pakistan",
                "valid": True
            }

    # 2. Call Google Geocoding API (External)
    api_key = settings.google_maps_api_key
    if not api_key:
        logger.warning("⚠️ [GEO] No Google Maps API key provided. Skipping geocoding.")
        return {"valid": False, "error": "No API key"}

    try:
        url = "https://maps.googleapis.com/maps/api/geocode/json"
        params = {"address": f"{location_text}, Pakistan", "key": api_key}
        
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, params=params)
            data = resp.json()

        if data.get("status") == "OK":
            result = data["results"][0]
            coords = result["geometry"]["location"]
            formatted = result["formatted_address"]
            logger.info("📍 [GEO] API hit: %s -> %s", location_text, coords)
            return {
                "lat": coords["lat"],
                "lng": coords["lng"],
                "formatted": formatted,
                "valid": True
            }
        else:
            logger.warning("📍 [GEO] API failed for %s: %s", location_text, data.get("status"))
            return {"valid": False, "error": f"API Status: {data.get('status')}"}

    except Exception as e:
        logger.error("📍 [GEO] Error geocoding %s: %s", location_text, e)
        return {"valid": False, "error": str(e)}
