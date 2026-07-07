"""
services/drive_service.py — Google Drive API integration.
Uses synchronous googleapiclient; FastAPI runs these in a threadpool via def endpoints.
"""

from __future__ import annotations
from typing import Optional

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request as GoogleRequest
from googleapiclient.discovery import build
from loguru import logger

from app.core.config import get_settings

settings = get_settings()

FOLDER_MIME = "application/vnd.google-apps.folder"

# ── orderBy mapping ───────────────────────────────────────────────────────────

_ORDER_BY_MAP = {
    "name": "name",
    "size": "quotaBytesUsed",
    "modifiedTime": "modifiedTime",
}


def _build_credentials(access_token: str, refresh_token: str) -> Credentials:
    return Credentials(
        token=access_token,
        refresh_token=refresh_token,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        token_uri=settings.google_token_url,
    )


def _get_service(access_token: str, refresh_token: str):
    creds = _build_credentials(access_token, refresh_token)
    if creds.expired and creds.refresh_token:
        creds.refresh(GoogleRequest())
        logger.info("Access token refreshed via Google")
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def list_files(
    access_token: str,
    refresh_token: str,
    page_token: Optional[str] = None,
    search: str = "",
    mime_filter: str = "",
    page_size: int = 50,
    folder_id: str = "root",
    order_by: str = "modifiedTime",
    order_dir: str = "desc",
) -> dict:
    service = _get_service(access_token, refresh_token)

    q_parts = ["trashed = false"]

    # Scope to a specific folder (root or user-navigated subfolder)
    parent = folder_id if folder_id else "root"
    q_parts.append(f"'{parent}' in parents")

    if search:
        q_parts.append(f"name contains '{search}'")
    if mime_filter:
        q_parts.append(f"mimeType contains '{mime_filter}'")

    # Map frontend key → Drive API field; fall back to modifiedTime
    drive_order_field = _ORDER_BY_MAP.get(order_by, "modifiedTime")
    # Drive API appends ' desc' suffix; ascending is default (no suffix needed)
    order_clause = f"{drive_order_field} desc" if order_dir == "desc" else drive_order_field

    # Folders always float first for better UX when not sorting by name
    if drive_order_field != "name":
        order_clause = f"folder, {order_clause}"

    kwargs: dict = {
        "pageSize": min(page_size, 100),
        "fields": (
            "nextPageToken, files("
            "id, name, mimeType, size, webViewLink, webContentLink,"
            "parents, modifiedTime, iconLink, starred)"
        ),
        "q": " and ".join(q_parts),
        "orderBy": order_clause,
    }
    if page_token:
        kwargs["pageToken"] = page_token

    resp = service.files().list(**kwargs).execute()
    return {
        "files": resp.get("files", []),
        "nextPageToken": resp.get("nextPageToken"),
    }


def get_folder_name(access_token: str, refresh_token: str, folder_id: str) -> str:
    """Return the name of a folder by ID (for breadcrumb reconstruction)."""
    if folder_id == "root":
        return "My Drive"
    service = _get_service(access_token, refresh_token)
    try:
        f = service.files().get(fileId=folder_id, fields="name").execute()
        return f.get("name", folder_id)
    except Exception:
        return folder_id


def get_top_files(
    access_token: str,
    refresh_token: str,
    limit: int = 5,
) -> list[dict]:
    """Return the top N largest non-Google-Docs files in Drive."""
    service = _get_service(access_token, refresh_token)
    resp = service.files().list(
        pageSize=limit,
        fields="files(id, name, mimeType, size, webViewLink)",
        q="trashed = false and mimeType != 'application/vnd.google-apps.folder'",
        orderBy="quotaBytesUsed desc",
    ).execute()
    return resp.get("files", [])


def get_storage_info(access_token: str, refresh_token: str) -> dict:
    service = _get_service(access_token, refresh_token)

    # Quota
    about = service.about().get(fields="storageQuota").execute()
    quota = about.get("storageQuota", {})

    # Fetch all non-trashed files for breakdown (size + mimeType only)
    all_files: list[dict] = []
    page_token = None
    max_pages = 5
    pages_fetched = 0
    
    while True:
        resp = service.files().list(
            pageSize=1000,
            fields="nextPageToken, files(mimeType, size)",
            q="trashed = false",
            **({  "pageToken": page_token} if page_token else {}),
        ).execute()
        all_files.extend(resp.get("files", []))
        page_token = resp.get("nextPageToken")
        pages_fetched += 1
        
        if not page_token or pages_fetched >= max_pages:
            break

    breakdown = {
        "documents": 0,
        "spreadsheets": 0,
        "presentations": 0,
        "images": 0,
        "videos": 0,
        "audio": 0,
        "pdfs": 0,
        "other": 0,
    }
    file_counts = {k: 0 for k in breakdown}

    for f in all_files:
        mime: str = f.get("mimeType", "")
        size = int(f.get("size", 0) or 0)
        if "google-apps.document" in mime:
            breakdown["documents"] += size; file_counts["documents"] += 1
        elif "google-apps.spreadsheet" in mime:
            breakdown["spreadsheets"] += size; file_counts["spreadsheets"] += 1
        elif "google-apps.presentation" in mime:
            breakdown["presentations"] += size; file_counts["presentations"] += 1
        elif mime.startswith("image/"):
            breakdown["images"] += size; file_counts["images"] += 1
        elif mime.startswith("video/"):
            breakdown["videos"] += size; file_counts["videos"] += 1
        elif mime.startswith("audio/"):
            breakdown["audio"] += size; file_counts["audio"] += 1
        elif mime == "application/pdf":
            breakdown["pdfs"] += size; file_counts["pdfs"] += 1
        else:
            breakdown["other"] += size; file_counts["other"] += 1

    return {
        "quota": quota,
        "breakdown": breakdown,
        "file_counts": file_counts,
        "total_files": len(all_files),
    }


# ── Drive Link Import ─────────────────────────────────────────────────────────

import re
from urllib.parse import urlparse, parse_qs


def extract_folder_id(folder_url: str) -> Optional[str]:
    """
    Extract a Google Drive folder ID from various URL formats or return the raw ID.

    Supported formats:
      - https://drive.google.com/drive/folders/FOLDER_ID
      - https://drive.google.com/drive/u/0/folders/FOLDER_ID
      - https://drive.google.com/open?id=FOLDER_ID
      - https://drive.google.com/drive/folders/FOLDER_ID?usp=sharing
      - Raw folder ID (33-char alphanumeric)
    """
    url = folder_url.strip()

    # Try /folders/<id> pattern
    m = re.search(r"/folders/([a-zA-Z0-9_-]{10,})", url)
    if m:
        return m.group(1)

    # Try ?id=<id> pattern (open?id=...)
    try:
        qs = parse_qs(urlparse(url).query)
        if "id" in qs:
            return qs["id"][0]
    except Exception:
        pass

    # If looks like a bare folder ID (no slashes, reasonable length)
    if re.fullmatch(r"[a-zA-Z0-9_-]{15,}", url):
        return url

    return None


def check_folder_access(
    access_token: str,
    refresh_token: str,
    folder_id: str,
) -> dict:
    """
    Verify that the user can access the given folder ID.
    Returns {"accessible": bool, "folder_name": str, "error": str|None}.
    """
    service = _get_service(access_token, refresh_token)
    try:
        meta = service.files().get(
            fileId=folder_id,
            fields="id, name, mimeType",
            supportsAllDrives=True,
            includeItemsFromAllDrives=True,
        ).execute()

        if meta.get("mimeType") != FOLDER_MIME:
            return {
                "accessible": False,
                "folder_name": None,
                "error": "The provided link does not point to a Drive folder.",
            }

        return {
            "accessible": True,
            "folder_name": meta.get("name", folder_id),
            "error": None,
        }
    except Exception as exc:
        msg = str(exc)
        if "403" in msg or "forbidden" in msg.lower():
            return {
                "accessible": False,
                "folder_name": None,
                "error": "You don't have permission to access this folder.",
            }
        if "404" in msg or "not found" in msg.lower():
            return {
                "accessible": False,
                "folder_name": None,
                "error": "Folder not found. Check the link and try again.",
            }
        logger.warning("check_folder_access error for {}: {}", folder_id, exc)
        return {
            "accessible": False,
            "folder_name": None,
            "error": "Could not access the folder. It may be private or the link may be invalid.",
        }


def list_external_folder(
    access_token: str,
    refresh_token: str,
    folder_id: str,
    page_token: Optional[str] = None,
    page_size: int = 100,
) -> dict:
    """
    List files inside an external (shared/public) Drive folder using the
    caller's own credentials.  Folders within are also listed so the user
    can see the structure.
    """
    service = _get_service(access_token, refresh_token)

    kwargs: dict = {
        "pageSize": min(page_size, 200),
        "fields": (
            "nextPageToken, files("
            "id, name, mimeType, size, webViewLink, modifiedTime)"
        ),
        "q": f"'{folder_id}' in parents and trashed = false",
        "orderBy": "folder, name",
        "supportsAllDrives": True,
        "includeItemsFromAllDrives": True,
    }
    if page_token:
        kwargs["pageToken"] = page_token

    resp = service.files().list(**kwargs).execute()
    return {
        "files": resp.get("files", []),
        "nextPageToken": resp.get("nextPageToken"),
    }


def get_fresh_access_token(db, account: dict) -> str:
    """
    Check if the account's access token is expired, and if so, refresh it and update it in the database.
    """
    from app.core.security import decrypt_token, encrypt_token
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request as GoogleRequest
    from datetime import datetime
    from app.repositories.google_account_repository import GoogleAccountRepository

    access_token = decrypt_token(account["encrypted_access_token"])
    refresh_token = decrypt_token(account["encrypted_refresh_token"]) if account.get("encrypted_refresh_token") else None

    # Check expiry
    expiry = None
    if account.get("token_expiry"):
        if isinstance(account["token_expiry"], str):
            expiry = datetime.fromisoformat(account["token_expiry"])
        else:
            expiry = account["token_expiry"]
        
        # Convert to timezone naive UTC because google-auth library's `expired` check compares 
        # self.expiry to timezone-naive datetime.datetime.utcnow(), causing TypeError on timezone-aware objects.
        if expiry and expiry.tzinfo is not None:
            from datetime import timezone
            expiry = expiry.astimezone(timezone.utc).replace(tzinfo=None)

    creds = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        token_uri=settings.google_token_url,
        expiry=expiry,
    )

    if creds.expired and creds.refresh_token:
        logger.info("Refreshing expired token for email: {}", account["google_email"])
        creds.refresh(GoogleRequest())
        
        # Save refreshed token to DB
        repo = GoogleAccountRepository(db)
        repo.update_tokens(
            google_email=account["google_email"],
            encrypted_access_token=encrypt_token(creds.token),
            encrypted_refresh_token=encrypt_token(creds.refresh_token) if creds.refresh_token else account["encrypted_refresh_token"],
            token_expiry=creds.expiry,
        )
        return creds.token

    return access_token

