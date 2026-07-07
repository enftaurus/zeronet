"""core/jwt_handler.py — JWT creation and verification."""

from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from app.core.config import get_settings


def create_token(user_id: str, google_account_id: str) -> str:
    settings = get_settings()
    payload = {
        "sub": user_id,
        "google_account_id": google_account_id,
        "iat": datetime.now(tz=timezone.utc),
        "exp": datetime.now(tz=timezone.utc) + timedelta(hours=settings.jwt_expire_hours),
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm="HS256")


def verify_token(token: str) -> Optional[dict]:
    """Return dict with user_id and google_account_id, or None if invalid/expired."""
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=["HS256"])
        return {
            "user_id": payload.get("sub"),
            "google_account_id": payload.get("google_account_id"),
        }
    except jwt.PyJWTError:
        return None
