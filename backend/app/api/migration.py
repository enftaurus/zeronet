"""
api/migration.py — Migration job endpoints.

POST  /migration/jobs                    — create job + enqueue migration
GET   /migration/jobs/{job_id}           — job status + file list
POST  /migration/jobs/{job_id}/delete-source — delete originals after completion
"""

from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Cookie, HTTPException, status
from loguru import logger

from app.core.database import get_db
from app.core.jwt_handler import verify_token
from app.core.security import decrypt_token
from app.repositories.google_account_repository import GoogleAccountRepository
from app.repositories.migration_repository import MigrationRepository
from app.services import drive_service
from app.services import migration_service as svc

router = APIRouter(prefix="/migration", tags=["migration"])


def _get_user_id(driveshift_token: Optional[str]) -> str:
    if not driveshift_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    session = verify_token(driveshift_token)
    if not session or not session.get("user_id"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session")
    return session["user_id"]


def _get_source_account_id(driveshift_token: Optional[str]) -> str:
    if not driveshift_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    session = verify_token(driveshift_token)
    if not session or not session.get("google_account_id"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired session")
    return session["google_account_id"]


from app.schemas import MigrationJobCreate


# ── GET /migration/connections ────────────────────────────────────────────────

@router.get("/connections")
def get_connections(driveshift_token: Optional[str] = Cookie(None)):
    """Return all previous destination accounts connected to the user's source account."""
    src_account_id = _get_source_account_id(driveshift_token)
    db = get_db()
    account_repo = GoogleAccountRepository(db)
    
    # Get connected destination accounts directly connected to this source account
    connected_accounts = account_repo.get_connected_accounts(src_account_id)
    
    return [
        {
            "id": acc["id"],
            "google_email": acc["google_email"],
            "google_name": acc["google_name"],
            "picture_url": acc.get("picture_url"),
        }
        for acc in connected_accounts
    ]


# ── POST /migration/jobs ──────────────────────────────────────────────────────

@router.post("/jobs", status_code=201)
def create_job(
    body: MigrationJobCreate,
    background_tasks: BackgroundTasks,
    driveshift_token: Optional[str] = Cookie(None),
):
    """
    Create a migration job and start it in the background.
    Supports two modes:
      1. Account-to-account: source (logged-in) → destination (another Google account)
      2. Link-based: external shared Drive folder → user's own Drive
    """
    user_id = _get_user_id(driveshift_token)
    src_account_id = _get_source_account_id(driveshift_token)

    db = get_db()
    account_repo = GoogleAccountRepository(db)
    migration_repo = MigrationRepository(db)

    if not body.files:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No files selected for migration")

    # ── Link-based mode ───────────────────────────────────────────────────────
    if body.external_source_folder_id:
        # Source and destination are both the logged-in user (reading public/shared → own Drive)
        own_account = account_repo.get_by_id(src_account_id)
        if not own_account:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Your Google account was not found")

        job = migration_repo.create_job(
            user_id=user_id,
            source_account_id=own_account["id"],
            destination_account_id=own_account["id"],
            external_source_folder_id=body.external_source_folder_id,
        )
        job_id = job["id"]

        try:
            file_rows = [
                {
                    "job_id": job_id,
                    "google_file_id": f.id,
                    "filename": f.name,
                    "mime_type": f.mimeType,
                    "size": f.size,
                    "status": "PENDING",
                }
                for f in body.files
            ]
            migration_repo.bulk_insert_files(file_rows)
            total_size = sum(r["size"] for r in file_rows)
            migration_repo.update_job_status(
                job_id, "PENDING",
                total_files=len(file_rows),
                total_size=total_size,
            )
            logger.info("Link job {} — {} files queued", job_id, len(file_rows))
        except Exception as exc:
            migration_repo.update_job_status(job_id, "FAILED")
            logger.error("Link job {} — file queue failed: {}", job_id, exc)
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to queue selected files")

        background_tasks.add_task(svc.run_link_migration, job_id)

        return {
            "job_id": job_id,
            "total_files": len(file_rows),
            "source_email": f"External folder ({body.external_source_folder_id[:8]}…)",
            "destination_email": own_account["google_email"],
        }

    # ── Account-to-account mode ───────────────────────────────────────────────
    src = account_repo.get_by_id(src_account_id)
    if not src:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Logged in source account not found")

    if not body.destination_account_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Destination account is required")

    # Try lookup by ID first, and fallback to email lookup
    dst = None
    if "@" in body.destination_account_id:
        dst = account_repo.get_by_email(body.destination_account_id)
    else:
        dst = account_repo.get_by_id(body.destination_account_id)
        if not dst:
            dst = account_repo.get_by_email(body.destination_account_id)

    if not dst:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Selected destination account not found")

    # Allow access if the account is owned by the user OR is connected to this source account
    connections = account_repo.get_connected_accounts(src["id"])
    allowed_ids = [c["id"] for c in connections]
    if dst["user_id"] != user_id and dst["id"] not in allowed_ids:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Destination account does not belong to user")

    # Refresh tokens immediately if expired
    from app.services.drive_service import get_fresh_access_token
    try:
        get_fresh_access_token(db, src)
        src = account_repo.get_by_id(src["id"])
    except Exception as exc:
        logger.error("Failed to refresh source token: {}", exc)

    try:
        get_fresh_access_token(db, dst)
        dst = account_repo.get_by_id(dst["id"])
    except Exception as exc:
        logger.error("Failed to refresh destination token: {}", exc)

    if src["id"] == dst["id"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Source and destination must be different accounts")

    # Create the job record
    job = migration_repo.create_job(
        user_id=user_id,
        source_account_id=src["id"],
        destination_account_id=dst["id"],
    )
    job_id = job["id"]

    # Bulk-insert selected files into migration_files
    try:
        file_rows = [
            {
                "job_id": job_id,
                "google_file_id": f.id,
                "filename": f.name,
                "mime_type": f.mimeType,
                "size": f.size,
                "status": "PENDING",
            }
            for f in body.files
        ]

        migration_repo.bulk_insert_files(file_rows)

        # Update total counts on job
        total_size = sum(r["size"] for r in file_rows)
        migration_repo.update_job_status(
            job_id, "PENDING",
            total_files=len(file_rows),
            total_size=total_size,
        )

        logger.info("Job {} — {} files queued ({} bytes total)", job_id, len(file_rows), total_size)
    except Exception as exc:
        migration_repo.update_job_status(job_id, "FAILED")
        logger.error("Job {} — file enumeration failed: {}", job_id, exc)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to queue selected files")

    # Start the migration in background
    background_tasks.add_task(svc.run_migration, job_id)

    return {
        "job_id": job_id,
        "total_files": len(file_rows),
        "source_email": src["google_email"],
        "destination_email": dst["google_email"],
    }


# ── GET /migration/jobs/{job_id} ──────────────────────────────────────────────

@router.get("/jobs/{job_id}")
def get_job(job_id: str, driveshift_token: Optional[str] = Cookie(None)):
    """Return job status, progress counters, and recent files."""
    user_id = _get_user_id(driveshift_token)
    db = get_db()
    repo = MigrationRepository(db)

    job = repo.get_job(job_id)
    if not job:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    if job["user_id"] != user_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Access denied")

    files = repo.get_files_for_job(job_id, limit=200)
    return {"job": job, "files": files}


# ── GET /migration/jobs ───────────────────────────────────────────────────────

@router.get("/jobs")
def list_jobs(driveshift_token: Optional[str] = Cookie(None)):
    """Return all migration jobs for the current user."""
    user_id = _get_user_id(driveshift_token)
    db = get_db()
    repo = MigrationRepository(db)
    return repo.get_jobs_for_user(user_id)


# ── POST /migration/jobs/{job_id}/delete-source ───────────────────────────────

@router.post("/jobs/{job_id}/delete-source")
def delete_source(job_id: str, driveshift_token: Optional[str] = Cookie(None)):
    """
    Delete all successfully migrated files from the source Drive.
    Only valid when the job status is COMPLETED.
    User explicitly triggers this from the frontend confirmation prompt.
    """
    user_id = _get_user_id(driveshift_token)
    db = get_db()
    repo = MigrationRepository(db)

    job = repo.get_job(job_id)
    if not job:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    if job["user_id"] != user_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Access denied")
    if job["status"] != "COMPLETED":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Job must be COMPLETED before deleting source files")

    try:
        result = svc.delete_source_files(job_id)
        repo.mark_source_deleted(job_id)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc))
    except Exception as exc:
        logger.error("delete-source failed for job {}: {}", job_id, exc)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Failed to delete source files")

    return {"success": True, **result}
