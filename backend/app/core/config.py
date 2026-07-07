"""
core/config.py — Singleton settings loaded from .env via Pydantic BaseSettings.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Google OAuth
    google_client_id: str
    google_client_secret: str
    google_redirect_uri: str
    google_token_url: str = "https://oauth2.googleapis.com/token"
    google_userinfo_url: str = "https://www.googleapis.com/oauth2/v2/userinfo"

    # Database mode: "local" (Docker/Postgres) or "supabase"
    db_mode: str = "supabase"

    # Local Postgres connection URL (used when db_mode=local)
    database_url: str = "postgresql://postgres:password@localhost:5432/migrator"

    # Supabase (used when db_mode=supabase)
    supabase_url: str = ""
    supabase_key: str = ""

    # Encryption
    token_encryption_key: str

    # JWT
    jwt_secret_key: str
    jwt_expire_hours: int = 24

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"



@lru_cache
def get_settings() -> Settings:
    return Settings()
