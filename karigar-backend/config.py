"""
Karigar AI — Configuration Module
Loads environment variables from .env and exports them as a typed Settings class.
"""

from pathlib import Path
from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings

# Load .env from the same directory as this file — override=True ensures .env keys win over shell env
_env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=_env_path, override=True)

# GLOBAL module-level counter to ensure it survives everything except a full process restart
# Pydantic Settings instances can be fickle with internal state, so we use a real global.
_GLOBAL_KEY_INDEX = 0

class Settings(BaseSettings):
    """Typed application settings — populated from environment variables."""

    # ── Google Cloud ──────────────────────────────────────────────
    google_cloud_project: str = Field(default="karigar-ai-496514")
    google_application_credentials: str = Field(default="./firebase-service-account.json")
    google_cloud_region: str = Field(default="us-central1")
    google_api_key: str = Field(default="")
    
    def get_api_key(self) -> str:
        """Get the next valid-looking Gemini API key in rotation."""
        global _GLOBAL_KEY_INDEX
        
        all_keys = [k.strip() for k in self.google_api_key.split(",") if k.strip()]
        keys = [k for k in all_keys if k.startswith("AIzaSy")]
        
        if not keys:
            if all_keys: return all_keys[0]
            return ""
            
        idx = _GLOBAL_KEY_INDEX % len(keys)
        _GLOBAL_KEY_INDEX += 1
        key = keys[idx]
        
        print(f"🔄 [ROTATION] Using Key {idx+1}/{len(keys)} (ending in ...{key[-4:]})")
        return key

    # ── Firebase ──────────────────────────────────────────────────
    firebase_project_id: str = Field(default="karigai-ai")
    firebase_service_account_path: str = Field(default="./firebase-service-account.json")

    # ── Fireworks AI / Gemma (AMD Developer Hackathon integration) ─
    fireworks_api_key: str = Field(default="")
    use_fireworks: bool = Field(default=False)
    fireworks_gemma_model: str = Field(default="accounts/fireworks/models/gemma-3-12b-it")

    # ── Google Maps / Voice ───────────────────────────────────────
    google_maps_api_key: str = Field(default="")
    google_stt_language: str = Field(default="ur-PK")
    google_tts_language: str = Field(default="ur-PK")

    # ── Vertex AI ─────────────────────────────────────────────────
    vertex_ai_project: str = Field(default="karigar-ai-496514")
    vertex_ai_location: str = Field(default="us-central1")

    port: int = Field(default=8000)

    # Corrected model names to stable 1.5 versions (2.5 does not exist)
    gemini_model_flash: str = Field(default="gemini-1.5-flash")
    gemini_model_pro: str = Field(default="gemini-1.5-pro")


# Singleton instance
settings = Settings()
