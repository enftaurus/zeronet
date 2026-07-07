"""
repositories/migration_repository.py — All SQL for migration_jobs and migration_files.
"""

from __future__ import annotations
from datetime import datetime, timezone
from typing import Optional
from loguru import logger
from supabase import Client

JOBS = "migration_jobs"
FILES = "migration_files"


class MigrationRepository:
    def __init__(self, db: Client) -> None:
        self._db = db

    # ── Jobs ──────────────────────────────────────────────────────────────────

    def create_job(
        self,
        *,
        user_id: str,
        source_account_id: str,
        destination_account_id: str,
        external_source_folder_id: Optional[str] = None,
    ) -> dict:
        payload: dict = {
            "user_id": user_id,
            "source_account_id": source_account_id,
            "destination_account_id": destination_account_id,
            "status": "PENDING",
        }
        if external_source_folder_id:
            payload["external_source_folder_id"] = external_source_folder_id
        result = self._db.table(JOBS).insert(payload).execute()
        row = result.data[0]
        logger.info("Migration job created: {}", row["id"])
        return row


    def get_job(self, job_id: str) -> Optional[dict]:
        result = self._db.table(JOBS).select("*").eq("id", job_id).limit(1).execute()
        return result.data[0] if result and result.data else None

    def get_jobs_for_user(self, user_id: str) -> list[dict]:
        result = (
            self._db.table(JOBS)
            .select(
                "*, "
                "source:source_account_id(google_email), "
                "destination:destination_account_id(google_email)"
            )
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
        return result.data or []

    def update_job_status(self, job_id: str, status: str, **extra) -> dict:
        payload: dict = {"status": status}
        now = datetime.now(tz=timezone.utc).isoformat()
        if status == "RUNNING" and "started_at" not in extra:
            payload["started_at"] = now
        if status in ("COMPLETED", "FAILED", "CANCELLED") and "completed_at" not in extra:
            payload["completed_at"] = now
        payload.update(extra)
        result = self._db.table(JOBS).update(payload).eq("id", job_id).execute()
        return result.data[0]

    def increment_job_counts(self, job_id: str, *, completed: int = 0, failed: int = 0) -> None:
        job = self.get_job(job_id)
        if not job:
            return
        self._db.table(JOBS).update({
            "completed_files": (job.get("completed_files") or 0) + completed,
            "failed_files": (job.get("failed_files") or 0) + failed,
        }).eq("id", job_id).execute()

    def mark_source_deleted(self, job_id: str) -> None:
        self._db.table(JOBS).update({"source_deleted": True}).eq("id", job_id).execute()

    # ── Files ─────────────────────────────────────────────────────────────────

    def bulk_insert_files(self, rows: list[dict]) -> None:
        """Insert migration_files rows in chunks to avoid payload limits."""
        chunk_size = 100
        for i in range(0, len(rows), chunk_size):
            self._db.table(FILES).insert(rows[i:i + chunk_size]).execute()

    def get_files_for_job(self, job_id: str, limit: int = 100) -> list[dict]:
        result = (
            self._db.table(FILES).select("*")
            .eq("job_id", job_id)
            .order("created_at")
            .limit(limit)
            .execute()
        )
        return result.data or []

    def get_pending_files(self, job_id: str) -> list[dict]:
        result = (
            self._db.table(FILES).select("*")
            .eq("job_id", job_id)
            .eq("status", "PENDING")
            .order("created_at")
            .execute()
        )
        return result.data or []

    def update_file_status(
        self,
        file_id: str,
        status: str,
        error_message: Optional[str] = None,
    ) -> None:
        payload: dict = {"status": status}
        if error_message:
            payload["error_message"] = error_message
        self._db.table(FILES).update(payload).eq("id", file_id).execute()
