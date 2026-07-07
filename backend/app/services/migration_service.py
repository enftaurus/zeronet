"""
services/migration_service.py — Core migration engine.

Strategy per file:
  - Regular files      → download bytes via get_media → upload to destination
  - Google Workspace   → export to Office format → upload to destination
  - Folders            → skipped (flat migration for MVP)
  - Other Google types → skipped

Runs synchronously (called via BackgroundTasks → thread pool).
Updates migration_jobs and migration_files tables in real-time.
"""

from __future__ import annotations

import io
import time
from typing import Optional

from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request as GoogleRequest
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload, MediaIoBaseUpload
from loguru import logger

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import decrypt_token
from app.repositories.migration_repository import MigrationRepository

settings = get_settings()

# Google Workspace → (export_mime, file_extension)
EXPORT_MAP: dict[str, tuple[str, str]] = {
    "application/vnd.google-apps.document":
        ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"),
    "application/vnd.google-apps.spreadsheet":
        ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"),
    "application/vnd.google-apps.presentation":
        ("application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx"),
    "application/vnd.google-apps.drawing":
        ("image/png", ".png"),
}

SKIP_TYPES = {
    "application/vnd.google-apps.folder",
    "application/vnd.google-apps.form",
    "application/vnd.google-apps.site",
    "application/vnd.google-apps.shortcut",
    "application/vnd.google-apps.map",
}


def _build_service(access_token: str, refresh_token: Optional[str]):
    creds = Credentials(
        token=access_token,
        refresh_token=refresh_token,
        client_id=settings.google_client_id,
        client_secret=settings.google_client_secret,
        token_uri=settings.google_token_url,
    )
    if creds.expired and creds.refresh_token:
        creds.refresh(GoogleRequest())
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def _copy_file(
    *,
    src_service,
    dst_service,
    google_file_id: str,
    filename: str,
    mime_type: str,
    dst_email: str,
) -> bool:
    """
    Copy one file from source Drive to destination Drive using server-side copy.
    Returns True on success, False on failure.
    """
    if mime_type in SKIP_TYPES:
        logger.debug("Skipping unsupported type: {} ({})", filename, mime_type)
        return False

    try:
        # 1. Grant the destination account editor access to the source file
        src_service.permissions().create(
            fileId=google_file_id,
            body={
                "type": "user",
                "role": "writer",
                "emailAddress": dst_email
            },
            sendNotificationEmail=False,
        ).execute()

        # 2. Have the destination account copy the file. 
        # The copy will be owned by the destination account.
        dst_service.files().copy(
            fileId=google_file_id,
            body={"name": filename}
        ).execute()

        return True
    except Exception as exc:
        logger.error("Failed server-side copy for {}: {}", filename, exc)
        raise exc


def _delete_file(src_service, google_file_id: str) -> None:
    src_service.files().delete(fileId=google_file_id).execute()


def run_migration(job_id: str) -> None:
    """
    Main migration worker. Runs in a background thread.

    Flow:
      1. Load job + decrypt source/destination tokens
      2. List pending migration_files
      3. For each: copy source→destination, update status
      4. Mark job COMPLETED or FAILED
    """
    db = get_db()
    repo = MigrationRepository(db)

    job = repo.get_job(job_id)
    if not job:
        logger.error("Migration job {} not found", job_id)
        return

    repo.update_job_status(job_id, "RUNNING")
    logger.info("Migration job {} started", job_id)

    # Load accounts
    from app.repositories.google_account_repository import GoogleAccountRepository
    account_repo = GoogleAccountRepository(db)

    src_account = account_repo.get_by_id(job["source_account_id"])
    dst_account = account_repo.get_by_id(job["destination_account_id"])

    if not src_account or not dst_account:
        repo.update_job_status(job_id, "FAILED")
        logger.error("Job {} — could not load source/destination accounts", job_id)
        return

    # Ensure fresh tokens before starting background transfer
    from app.services.drive_service import get_fresh_access_token
    try:
        get_fresh_access_token(db, src_account)
        src_account = account_repo.get_by_id(src_account["id"])
    except Exception as exc:
        logger.error("Job {} — failed to refresh source token in background: {}", job_id, exc)

    try:
        get_fresh_access_token(db, dst_account)
        dst_account = account_repo.get_by_id(dst_account["id"])
    except Exception as exc:
        logger.error("Job {} — failed to refresh destination token in background: {}", job_id, exc)

    src_service = _build_service(
        decrypt_token(src_account["encrypted_access_token"]),
        decrypt_token(src_account["encrypted_refresh_token"]),
    )
    dst_service = _build_service(
        decrypt_token(dst_account["encrypted_access_token"]),
        decrypt_token(dst_account["encrypted_refresh_token"]),
    )

    pending = repo.get_pending_files(job_id)
    logger.info("Job {} — {} files to migrate", job_id, len(pending))

    completed = 0
    failed = 0

    for file_row in pending:
        file_id = file_row["id"]
        gfile_id = file_row["google_file_id"]
        filename = file_row["filename"]
        mime_type = file_row["mime_type"] or ""

        repo.update_file_status(file_id, "UPLOADING")

        try:
            success = _copy_file(
                src_service=src_service,
                dst_service=dst_service,
                google_file_id=gfile_id,
                filename=filename,
                mime_type=mime_type,
                dst_email=dst_account["google_email"],
            )
            if success:
                repo.update_file_status(file_id, "UPLOADED")
                repo.increment_job_counts(job_id, completed=1)
                completed += 1
            else:
                repo.update_file_status(file_id, "SKIPPED")
        except Exception as exc:
            err = str(exc)[:500]
            logger.warning("Job {} — failed to copy {}: {}", job_id, filename, err)
            repo.update_file_status(file_id, "FAILED", error_message=err)
            repo.increment_job_counts(job_id, failed=1)
            failed += 1

        time.sleep(0.1)  # Be polite to Google's rate limits

    final_status = "COMPLETED" if failed == 0 or completed > 0 else "FAILED"
    repo.update_job_status(job_id, final_status)
    logger.info("Job {} — done. Completed: {}, Failed: {}", job_id, completed, failed)


def delete_source_files(job_id: str) -> dict:
    """
    After migration is verified complete, delete all UPLOADED files from source Drive.
    Called explicitly by the user from the frontend.
    """
    db = get_db()
    repo = MigrationRepository(db)

    job = repo.get_job(job_id)
    if not job or job["status"] != "COMPLETED":
        raise ValueError("Job is not in COMPLETED state")

    from app.repositories.google_account_repository import GoogleAccountRepository
    account_repo = GoogleAccountRepository(db)
    src_account = account_repo.get_by_id(job["source_account_id"])

    src_service = _build_service(
        decrypt_token(src_account["encrypted_access_token"]),
        decrypt_token(src_account["encrypted_refresh_token"]),
    )

    all_files = repo.get_files_for_job(job_id, limit=10000)
    deleted = 0
    errors = 0

    for f in all_files:
        if f["status"] not in ("UPLOADED", "VERIFIED"):
            continue
        try:
            _delete_file(src_service, f["google_file_id"])
            repo.update_file_status(f["id"], "DELETED")
            deleted += 1
        except Exception as exc:
            logger.warning("Delete failed for {}: {}", f["filename"], exc)
            errors += 1

    logger.info("Job {} — deleted {} files from source ({} errors)", job_id, deleted, errors)
    return {"deleted": deleted, "errors": errors}


def run_link_migration(job_id: str) -> None:
    """
    Migration worker for link-based jobs (external shared/public folder → user's own Drive).

    Flow:
      1. Load job; destination_account_id is the logged-in user's account (also used to READ the external folder).
      2. For each pending file: use the destination account's token to copy the file into their Drive.
         - For public/shared files, `files().copy()` works directly without granting extra permissions.
      3. Mark job COMPLETED or FAILED.
    """
    db = get_db()
    repo = MigrationRepository(db)

    job = repo.get_job(job_id)
    if not job:
        logger.error("Link migration job {} not found", job_id)
        return

    repo.update_job_status(job_id, "RUNNING")
    logger.info("Link migration job {} started", job_id)

    from app.repositories.google_account_repository import GoogleAccountRepository
    account_repo = GoogleAccountRepository(db)

    # For link migrations, destination account = the logged-in user who owns the job
    dst_account = account_repo.get_by_id(job["destination_account_id"])
    if not dst_account:
        repo.update_job_status(job_id, "FAILED")
        logger.error("Job {} — could not load destination account", job_id)
        return

    # Ensure fresh token before starting background transfer
    from app.services.drive_service import get_fresh_access_token
    try:
        get_fresh_access_token(db, dst_account)
        dst_account = account_repo.get_by_id(dst_account["id"])
    except Exception as exc:
        logger.error("Link job {} — failed to refresh destination token in background: {}", job_id, exc)

    # Build a single service — the user's token can read the public/shared source AND write to their own Drive
    service = _build_service(
        decrypt_token(dst_account["encrypted_access_token"]),
        decrypt_token(dst_account["encrypted_refresh_token"]),
    )

    pending = repo.get_pending_files(job_id)
    logger.info("Link job {} — {} files to copy", job_id, len(pending))

    completed = 0
    failed = 0

    for file_row in pending:
        file_id = file_row["id"]
        gfile_id = file_row["google_file_id"]
        filename = file_row["filename"]
        mime_type = file_row["mime_type"] or ""

        if mime_type in SKIP_TYPES:
            repo.update_file_status(file_id, "SKIPPED")
            continue

        repo.update_file_status(file_id, "UPLOADING")
        try:
            service.files().copy(
                fileId=gfile_id,
                body={"name": filename},
                supportsAllDrives=True,
            ).execute()
            repo.update_file_status(file_id, "UPLOADED")
            repo.increment_job_counts(job_id, completed=1)
            completed += 1
        except Exception as exc:
            err = str(exc)[:500]
            logger.warning("Link job {} — failed to copy {}: {}", job_id, filename, err)
            repo.update_file_status(file_id, "FAILED", error_message=err)
            repo.increment_job_counts(job_id, failed=1)
            failed += 1

        time.sleep(0.1)

    final_status = "COMPLETED" if failed == 0 or completed > 0 else "FAILED"
    repo.update_job_status(job_id, final_status)
    logger.info("Link job {} — done. Completed: {}, Failed: {}", job_id, completed, failed)

