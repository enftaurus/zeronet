"""
schemas/__init__.py — Pydantic request / response models for the API layer.
No SQLAlchemy ORM is used; Supabase client handles DB access directly.
"""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr


# ── Request bodies ────────────────────────────────────────────────────────────

class OAuthCodeRequest(BaseModel):
    """Body sent by the frontend for both /sourcelogin and /destinationlogin."""
    code: str


# ── Nested response objects ───────────────────────────────────────────────────

class UserOut(BaseModel):
    """Safe user fields returned to the frontend — no tokens, no secrets."""
    id: str
    google_account_id: Optional[str] = None
    email: str
    name: str
    picture: Optional[str] = None


# ── Top-level responses ───────────────────────────────────────────────────────

class LoginResponse(BaseModel):
    success: bool
    user: UserOut


class ErrorResponse(BaseModel):
    success: bool = False
    detail: str


class SelectedFile(BaseModel):
    id: str
    name: str
    mimeType: str
    size: int = 0

class MigrationJobCreate(BaseModel):
    files: list[SelectedFile]
    destination_account_id: Optional[str] = None
    # Set for link-based migrations (external shared folder → user's own Drive)
    external_source_folder_id: Optional[str] = None
