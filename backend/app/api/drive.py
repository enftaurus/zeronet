"""
api/drive.py — Protected Drive API endpoints.
All routes require a valid driveshift_token cookie (JWT containing user_id).
"""

from typing import Optional
from fastapi import APIRouter, Cookie, Depends, HTTPException, status
from loguru import logger

from app.core.database import get_db
from app.core.jwt_handler import verify_token
from app.core.security import decrypt_token
from app.repositories.google_account_repository import GoogleAccountRepository
from app.services import drive_service

router = APIRouter(prefix="/drive", tags=["drive"])


# ── Dependency: extract + decrypt tokens from cookie ─────────────────────────

def get_source_tokens(driveshift_token: Optional[str] = Cookie(None)) -> dict:
    """
    Read JWT cookie → user_id & google_account_id → get logged in source account → decrypted tokens.
    """
    if not driveshift_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")

    session = verify_token(driveshift_token)
    if not session:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session")

    user_id = session["user_id"]
    google_account_id = session["google_account_id"]

    db = get_db()
    repo = GoogleAccountRepository(db)
    source = repo.get_by_id(google_account_id) if google_account_id else None

    if not source:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Logged in Google account not found")

    return {
        "user_id": user_id,
        "account_id": source["id"],
        "google_email": source["google_email"],
        "access_token": decrypt_token(source["encrypted_access_token"]),
        "refresh_token": decrypt_token(source["encrypted_refresh_token"])
        if source.get("encrypted_refresh_token")
        else None,
    }


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("/files")
def files(
    page_token: Optional[str] = None,
    search: str = "",
    mime_filter: str = "",
    page_size: int = 50,
    folder_id: str = "root",
    order_by: str = "modifiedTime",
    order_dir: str = "desc",
    ctx: dict = Depends(get_source_tokens),
):
    """List Drive files with optional search, MIME filter, folder scope, sort, and pagination."""
    try:
        result = drive_service.list_files(
            ctx["access_token"],
            ctx["refresh_token"],
            page_token=page_token,
            search=search,
            mime_filter=mime_filter,
            page_size=min(page_size, 100),
            folder_id=folder_id,
            order_by=order_by,
            order_dir=order_dir,
        )
        return result
    except Exception as exc:
        logger.error("Drive list_files failed: {}", str(exc))
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to fetch Drive files")


@router.get("/top-files")
def top_files(limit: int = 5, ctx: dict = Depends(get_source_tokens)):
    """Return the top N largest files in Drive for analytics."""
    try:
        return drive_service.get_top_files(
            ctx["access_token"], ctx["refresh_token"], limit=min(limit, 10)
        )
    except Exception as exc:
        logger.error("Drive top_files failed: {}", str(exc))
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to fetch top files")


@router.get("/storage")
def storage(ctx: dict = Depends(get_source_tokens)):
    """Return storage quota and per-type breakdown."""
    try:
        return drive_service.get_storage_info(ctx["access_token"], ctx["refresh_token"])
    except Exception as exc:
        logger.error("Drive storage failed: {}", str(exc))
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to fetch storage info")


@router.get("/me")
def me(ctx: dict = Depends(get_source_tokens)):
    """Return the connected source account email (lightweight auth check)."""
    return {"google_email": ctx["google_email"], "account_id": ctx["account_id"]}


# ── POST /drive/link-preview ──────────────────────────────────────────────────

from pydantic import BaseModel


class LinkPreviewRequest(BaseModel):
    folder_url: str
    page_token: Optional[str] = None


@router.post("/link-preview")
def link_preview(body: LinkPreviewRequest, ctx: dict = Depends(get_source_tokens)):
    """
    Parse a Google Drive folder URL, verify the logged-in user can access it,
    and return the first page of files inside it.
    """
    folder_id = drive_service.extract_folder_id(body.folder_url)
    if not folder_id:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Could not extract a folder ID from the provided URL. "
            "Please paste a valid Google Drive folder link.",
        )

    # Check access
    access = drive_service.check_folder_access(
        ctx["access_token"], ctx["refresh_token"], folder_id
    )
    if not access["accessible"]:
        return {
            "accessible": False,
            "folder_id": folder_id,
            "folder_name": None,
            "files": [],
            "nextPageToken": None,
            "error": access["error"],
        }

    # List files
    try:
        result = drive_service.list_external_folder(
            ctx["access_token"],
            ctx["refresh_token"],
            folder_id,
            page_token=body.page_token,
        )
    except Exception as exc:
        logger.error("link_preview list failed for {}: {}", folder_id, exc)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to list folder contents")

    return {
        "accessible": True,
        "folder_id": folder_id,
        "folder_name": access["folder_name"],
        "files": result["files"],
        "nextPageToken": result.get("nextPageToken"),
        "error": None,
    }
