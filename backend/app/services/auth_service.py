"""
services/auth_service.py

Full OAuth login flow:
  1. Exchange authorization code → tokens (plaintext, in-memory only)
  2. Fetch Google user profile (email, name, picture)
  3. Encrypt tokens immediately
  4. Lookup user by email in `users`
       └─ Found  → reuse user_id, optionally refresh profile fields
       └─ Not found → INSERT into users (email, name, picture_url)
  5. Upsert google_account linked to that user_id
  6. Return safe UserOut dict — no tokens, no secrets

One user can own many google_accounts (source + destination + future accounts).
users.id is the stable identity anchor across all of them.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from loguru import logger

from app.core.config import get_settings
from app.core.security import encrypt_token
from app.repositories.google_account_repository import GoogleAccountRepository
from app.repositories.user_repository import UserRepository
from app.services.google_service import fetch_userinfo

settings = get_settings()


async def exchange_code_for_tokens(code: str) -> dict:
    """
    Exchange the frontend's authorization code for Google OAuth tokens.
    Raises httpx.HTTPStatusError or ValueError on failure.
    """
    payload = {
        "code": code,
        "client_id": settings.google_client_id,
        "client_secret": settings.google_client_secret,
        "redirect_uri": settings.google_redirect_uri,
        "grant_type": "authorization_code",
    }

    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(settings.google_token_url, data=payload)

    if response.status_code != 200:
        logger.error("Token exchange failed ({}) — {}", response.status_code, response.text)
        response.raise_for_status()

    token_data = response.json()

    if "error" in token_data:
        logger.error("Google token error: {}", token_data)
        raise ValueError(token_data.get("error_description", token_data["error"]))

    logger.info("OAuth token exchange successful")
    return token_data


async def handle_login(
    code: str,
    account_repo: GoogleAccountRepository,
    user_repo: UserRepository,
) -> dict:
    """
    Full login flow. Returns a safe profile dict for UserOut.

    Flow:
      code → tokens → userinfo
        → lookup users by email
            ├─ found  → reuse user_id
            └─ new    → INSERT users row
        → upsert google_accounts with user_id + encrypted tokens
        → return {id: users.id, email, name, picture}
    """
    # ── Step 1: Exchange code for tokens ──────────────────────────────────────
    token_data = await exchange_code_for_tokens(code)

    access_token: str = token_data["access_token"]
    refresh_token: Optional[str] = token_data.get("refresh_token")
    expires_in: Optional[int] = token_data.get("expires_in")

    # ── Step 2: Fetch Google profile ──────────────────────────────────────────
    profile = await fetch_userinfo(access_token)
    google_email: str = profile["email"]
    google_name: str = profile.get("name", google_email)
    picture_url: Optional[str] = profile.get("picture")

    # ── Step 3: Encrypt tokens immediately ────────────────────────────────────
    enc_access = encrypt_token(access_token)

    token_expiry: Optional[datetime] = None
    if expires_in:
        token_expiry = datetime.now(tz=timezone.utc) + timedelta(seconds=expires_in)

    # ── Step 4: Find or create the user record ────────────────────────────────
    user = user_repo.get_by_email(google_email)

    if user:
        user_id = user["id"]
        logger.info("Existing user login: {} ({})", google_email, user_id)
        # Keep profile fields fresh (name or picture may have changed)
        user_repo.update_profile(user_id, name=google_name, picture_url=picture_url)
    else:
        logger.info("New user: {}", google_email)
        user = user_repo.create(
            email=google_email,
            name=google_name,
            picture_url=picture_url,
        )
        user_id = user["id"]

    # ── Step 5: Upsert google_account ────────────────────────────────────────
    existing_account = account_repo.get_by_email(google_email)

    if refresh_token:
        enc_refresh = encrypt_token(refresh_token)
    elif existing_account:
        # Google only sends refresh_token on first authorization;
        # preserve the one we already have stored.
        logger.warning("No refresh_token in re-auth for {} — keeping stored token", google_email)
        enc_refresh = existing_account["encrypted_refresh_token"]
    else:
        raise ValueError(
            "No refresh_token received for a new account. "
            "Revoke access at https://myaccount.google.com/permissions and try again."
        )

    row = account_repo.upsert(
        user_id=user_id,
        google_email=google_email,
        google_name=google_name,
        picture_url=picture_url,
        encrypted_access_token=enc_access,
        encrypted_refresh_token=enc_refresh,
        token_expiry=token_expiry,
    )

    # ── Step 6: Return safe profile ───────────────────────────────────────────
    return {
        "id": user_id,
        "google_account_id": row["id"],
        "email": row["google_email"],
        "name": row["google_name"],
        "picture": row.get("picture_url"),
    }


async def handle_destination_login(
    code: str,
    user_id: str,
    account_repo: GoogleAccountRepository,
) -> dict:
    """
    Destination login: same OAuth exchange but links the account to an
    EXISTING user (user_id read from the JWT cookie — no new user created).
    """
    token_data = await exchange_code_for_tokens(code)

    access_token: str = token_data["access_token"]
    refresh_token: Optional[str] = token_data.get("refresh_token")
    expires_in: Optional[int] = token_data.get("expires_in")

    profile = await fetch_userinfo(access_token)
    google_email: str = profile["email"]
    google_name: str = profile.get("name", google_email)
    picture_url: Optional[str] = profile.get("picture")

    enc_access = encrypt_token(access_token)

    token_expiry: Optional[datetime] = None
    if expires_in:
        token_expiry = datetime.now(tz=timezone.utc) + timedelta(seconds=expires_in)

    existing = account_repo.get_by_email(google_email)

    if refresh_token:
        enc_refresh = encrypt_token(refresh_token)
    elif existing:
        logger.warning("No refresh_token for destination re-auth {} — keeping stored", google_email)
        enc_refresh = existing["encrypted_refresh_token"]
    else:
        raise ValueError(
            "No refresh_token received. Revoke access at "
            "https://myaccount.google.com/permissions and try again."
        )

    row = account_repo.upsert(
        user_id=user_id,
        google_email=google_email,
        google_name=google_name,
        picture_url=picture_url,
        encrypted_access_token=enc_access,
        encrypted_refresh_token=enc_refresh,
        token_expiry=token_expiry,
    )

    logger.info("Destination account connected: {} (user: {})", google_email, user_id)
    return {
        "id": user_id,
        "google_account_id": row["id"],
        "email": row["google_email"],
        "name": row["google_name"],
        "picture": row.get("picture_url"),
    }
