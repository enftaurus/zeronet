"""
core/database.py — DB client factory.

Returns a Supabase client or a local Postgres adapter depending on DB_MODE.
All repositories receive the same interface either way — no repo changes needed.
"""

from functools import lru_cache
from app.core.config import get_settings


@lru_cache
def get_db():
    """
    Return a singleton DB client.

    - DB_MODE=local  → LocalDBClient (psycopg2 wrapper, talks to Docker Postgres)
    - DB_MODE=supabase → supabase.Client (original behaviour)
    """
    settings = get_settings()

    if settings.db_mode.lower() == "local":
        from app.core.local_db import LocalDBClient
        return LocalDBClient(settings.database_url)

    from supabase import create_client
    return create_client(settings.supabase_url, settings.supabase_key)
