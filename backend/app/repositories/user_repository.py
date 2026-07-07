"""
repositories/user_repository.py

All SQL against the `users` table goes through this class.

Schema:
    id          UUID PK
    email       TEXT UNIQUE NOT NULL   ← looked up on every login
    name        TEXT NOT NULL
    picture_url TEXT
    created_at  TIMESTAMPTZ
"""

from __future__ import annotations

from typing import Optional
from loguru import logger
from supabase import Client

TABLE = "users"


class UserRepository:
    def __init__(self, db: Client) -> None:
        self._db = db

    # ── Read ──────────────────────────────────────────────────────────────────

    def get_by_email(self, email: str) -> Optional[dict]:
        """Return the user row for the given email, or None."""
        result = (
            self._db.table(TABLE)
            .select("*")
            .eq("email", email)
            .limit(1)
            .execute()
        )
        if result and result.data:
            return result.data[0]
        return None

    def get_by_id(self, user_id: str) -> Optional[dict]:
        result = (
            self._db.table(TABLE)
            .select("*")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
        if result and result.data:
            return result.data[0]
        return None

    # ── Write ─────────────────────────────────────────────────────────────────

    def create(self, *, email: str, name: str, picture_url: Optional[str]) -> dict:
        """Insert a new user row and return it."""
        result = (
            self._db.table(TABLE)
            .insert({"email": email, "name": name, "picture_url": picture_url})
            .execute()
        )
        row = result.data[0]
        logger.info("New user created: {} ({})", email, row["id"])
        return row

    def update_profile(
        self, user_id: str, *, name: str, picture_url: Optional[str]
    ) -> dict:
        """Refresh name / picture on re-authentication."""
        result = (
            self._db.table(TABLE)
            .update({"name": name, "picture_url": picture_url})
            .eq("id", user_id)
            .execute()
        )
        return result.data[0]
