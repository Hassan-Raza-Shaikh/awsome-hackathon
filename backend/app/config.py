"""Settings read from the environment / .env (see .env.example)."""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]

# Fixed IDs so `.env` stays valid across `seed --reset`.
DEFAULT_SHOP_ID = "00000000-0000-4000-8000-000000000001"
DEFAULT_OWNER_ID = "00000000-0000-4000-8000-000000000002"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), ".env"), extra="ignore"
    )

    database_url: str = "postgresql+psycopg://udhaar:udhaar@localhost:5432/udhaaros"
    demo_shop_id: str = ""
    demo_owner_id: str = ""
    app_timezone: str = "Asia/Karachi"
    max_txn_amount: int = 500_000
    cors_origins: str = "http://localhost:5173"
    public_base_url: str = "http://localhost:8000"

    aws_region: str = "us-east-1"
    aws_profile: str = ""
    bedrock_model_id: str = ""
    bedrock_timeout_s: int = 15
    s3_bucket: str = ""

    # Fallback LLM (Groq, OpenAI-compatible API). Used only when the primary provider fails.
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_timeout_s: int = 15
    # Hands-free: save an entry straight to the ledger when the customer match is certain and every
    # check passes. Anything unsure still waits for the owner. Every auto entry has Undo.
    auto_post: bool = True
    ai_primary: str = "bedrock"  # "bedrock" (default, AWS-first) or "groq"

    @field_validator("groq_api_key", mode="before")
    @classmethod
    def _clean_groq_key(cls, v):
        # Common .env slips: quotes, spaces, or "Bearer " pasted in with the key.
        v = (v or "").strip().strip("'\"").strip()
        return v[7:].strip() if v.lower().startswith("bearer ") else v

    @property
    def groq_key_looks_valid(self) -> bool:
        return self.groq_api_key.startswith("gsk_") and len(self.groq_api_key) > 20

    whisper_model: str = "small"
    # Speed: load the model when the server starts (not on the first voice note) and decode in one
    # greedy pass. Language: "" = auto-detect (default; Urdu, English or a mix). The app's Urdu/English
    # toggle overrides it per voice note; set "ur" or "en" here to force one for every note.
    whisper_preload: bool = True
    whisper_beam_size: int = 1
    whisper_language: str = ""

    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_whatsapp_from: str = "whatsapp:+14155238886"
    owner_whatsapp: str = ""

    @property
    def shop_id(self) -> str:
        return self.demo_shop_id or DEFAULT_SHOP_ID

    @property
    def owner_id(self) -> str:
        return self.demo_owner_id or DEFAULT_OWNER_ID

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
