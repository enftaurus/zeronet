"""
services/google_service.py

Responsible for all communication with Google APIs:
  - Fetching user profile (userinfo endpoint)
  - Future: Drive file listing, download, upload
"""

from __future__ import annotations

import httpx
from loguru import logger
from app.core.config import get_settings

settings = get_settings()


async def fetch_userinfo(access_token: str) -> dict:
    
    headers = {"Authorization": f"Bearer {access_token}"}

    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(settings.google_userinfo_url, headers=headers)

    if response.status_code != 200:
        logger.error(
            "Google userinfo returned {} — body: {}",
            response.status_code,
            response.text,
        )
        response.raise_for_status()

    profile = response.json()
    logger.debug("Fetched userinfo for {}", profile.get("email", "<unknown>"))
    return profile
