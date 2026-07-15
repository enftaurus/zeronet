"""
main.py — FastAPI application entry point.

Startup order:
  1. Settings are validated (raises on missing env vars).
  2. Loguru is configured.
  3. Routers are registered.
  4. CORS is applied.
"""

import sys
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from app.core.config import get_settings
from app.api.auth import router as auth_router
from app.api.drive import router as drive_router
from app.api.migration import router as migration_router

# ── Logging ───────────────────────────────────────────────────────────────────
# Remove the default Loguru handler and configure our own.
logger.remove()
logger.add(
    sys.stderr,
    level="INFO",
    format=(
        "<green>{time:YYYY-MM-DD HH:mm:ss}</green> | "
        "<level>{level: <8}</level> | "
        "<cyan>{name}</cyan>:<cyan>{line}</cyan> — <level>{message}</level>"
    ),
    # IMPORTANT: never log access_token, refresh_token, or client_secret.
    colorize=True,
)

# ── Validate settings at startup (fail fast on misconfiguration) ──────────────
settings = get_settings()

# ── Application ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="ZeroNet API",
    version="1.0.0",
    description=(
        "Backend for ZeroNet — Google Drive migration manager. "
        "Handles OAuth, token storage, and Drive operations."
    ),
)

# ── CORS ──────────────────────────────────────────────────────────────────────
# Adjust origins for production.
allowed_origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth_router)
app.include_router(drive_router)
app.include_router(migration_router)


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "version": "1.0.0"}
from fastapi import Response

@app.head("/health")
async def health_head():
    return Response(status_code=200)
