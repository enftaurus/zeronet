"""
repositories/google_account_repository.py

All SQL against google_accounts goes through this class.
Services never execute queries directly.

Schema: see schema.sql — google_accounts has a user_id FK to users.id
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional
from loguru import logger
from supabase import Client

TABLE = "google_accounts"


class GoogleAccountRepository:
    def __init__(self, db: Client) -> None:
        self._db = db

    # ── Read ──────────────────────────────────────────────────────────────────

    def get_by_email(self, google_email: str) -> Optional[dict]:
        """Return the full row for the given google_email, or None."""
        result = (
            self._db.table(TABLE)
            .select("*")
            .eq("google_email", google_email)
            .limit(1)
            .execute()
        )
        if result and result.data:
            return result.data[0]
        return None

    def get_by_id(self, account_id: str) -> Optional[dict]:
        result = (
            self._db.table(TABLE)
            .select("*")
            .eq("id", account_id)
            .limit(1)
            .execute()
        )
        if result and result.data:
            return result.data[0]
        return None

    def get_all_for_user(self, user_id: str) -> list[dict]:
        """Return all Google accounts connected to a user."""
        result = (
            self._db.table(TABLE)
            .select("*")
            .eq("user_id", user_id)
            .execute()
        )
        return result.data or []

    # ── Write ─────────────────────────────────────────────────────────────────

    def upsert(
        self,
        *,
        user_id: str,
        google_email: str,
        google_name: str,
        picture_url: Optional[str],
        encrypted_access_token: str,
        encrypted_refresh_token: str,
        token_expiry: Optional[datetime],
    ) -> dict:
        """
        Insert a new google_account row, or update tokens + profile if the
        email already exists (re-authentication scenario).
        """
        payload = {
            "user_id": user_id,
            "google_email": google_email,
            "google_name": google_name,
            "picture_url": picture_url,
            "encrypted_access_token": encrypted_access_token,
            "encrypted_refresh_token": encrypted_refresh_token,
            "token_expiry": token_expiry.isoformat() if token_expiry else None,
        }

        result = (
            self._db.table(TABLE)
            .upsert(payload, on_conflict="google_email")
            .execute()
        )

        row = result.data[0]
        logger.info("google_accounts upsert succeeded for {} (user: {})", google_email, user_id)
        return row

    def update_tokens(
        self,
        google_email: str,
        *,
        encrypted_access_token: str,
        encrypted_refresh_token: str,
        token_expiry: Optional[datetime],
    ) -> dict:
        """Update tokens only (used after a token refresh)."""
        payload = {
            "encrypted_access_token": encrypted_access_token,
            "encrypted_refresh_token": encrypted_refresh_token,
            "token_expiry": token_expiry.isoformat() if token_expiry else None,
        }
        result = (
            self._db.table(TABLE)
            .update(payload)
            .eq("google_email", google_email)
            .execute()
        )
        return result.data[0]

    def add_connection(self, source_id: str, destination_id: str) -> None:
        """Insert or update a connection between a source and a destination Google account."""
        payload = {
            "source_id": source_id,
            "destination_id": destination_id
        }
        self._db.table("connections").upsert(payload).execute()

    def get_connections_for_source(self, source_id: str) -> list[dict]:
        """Fetch all connection rows for a given source account ID."""
        result = (
            self._db.table("connections")
            .select("destination_id")
            .eq("source_id", source_id)
            .execute()
        )
        return result.data or []

    def get_connected_accounts(self, source_id: str) -> list[dict]:
        """Fetch all google_account records connected to the given source account ID."""
        connections = self.get_connections_for_source(source_id)
        if not connections:
            return []
        dest_ids = [c["destination_id"] for c in connections]
        result = (
            self._db.table(TABLE)
            .select("*")
            .in_("id", dest_ids)
            .execute()
        )
        return result.data or []

