-- DriveShift — Supabase SQL Schema
-- Run this once in the Supabase SQL editor.

-- ─── users ───────────────────────────────────────────────────────────────────
-- One row per person. Email here is the "primary" Google account email used
-- on first login. google_accounts.user_id FK links all connected accounts back.

CREATE TABLE IF NOT EXISTS users (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email       TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    picture_url TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── google_accounts ─────────────────────────────────────────────────────────
-- One row per connected Google email. Many rows can share the same user_id.
-- Tokens are always stored encrypted — plaintext is never written to the DB.

CREATE TABLE IF NOT EXISTS google_accounts (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    google_email            TEXT NOT NULL UNIQUE,
    google_name             TEXT NOT NULL,
    picture_url             TEXT,
    encrypted_access_token  TEXT NOT NULL,
    encrypted_refresh_token TEXT NOT NULL,
    token_expiry            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_google_accounts_email   ON google_accounts (google_email);
CREATE INDEX IF NOT EXISTS idx_google_accounts_user_id ON google_accounts (user_id);

-- ─── migration_jobs ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS migration_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_account_id UUID NOT NULL REFERENCES google_accounts(id),
    destination_account_id UUID NOT NULL REFERENCES google_accounts(id),
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN (
                'PENDING',
                'RUNNING',
                'PAUSED',
                'COMPLETED',
                'FAILED',
                'CANCELLED'
            )
        ),
    total_files INTEGER DEFAULT 0,
    completed_files INTEGER DEFAULT 0,
    failed_files INTEGER DEFAULT 0,
    total_size BIGINT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

-- ─── migration_files ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS migration_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES migration_jobs(id) ON DELETE CASCADE,
    google_file_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT,
    size BIGINT DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN (
                'PENDING',
                'UPLOADING',
                'UPLOADED',
                'VERIFIED',
                'DELETED',
                'FAILED',
                'SKIPPED'
            )
        ),
    retry_count INTEGER DEFAULT 0,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── connections ───────────────────────────────────────────────────────────────
CREATE TABLE connections (
  source_id uuid NOT NULL,
  destination_id uuid NOT NULL,
  CONSTRAINT connections_pkey PRIMARY KEY (source_id, destination_id),
  CONSTRAINT connections_source_id_fkey FOREIGN KEY (source_id) REFERENCES google_accounts(id),
  CONSTRAINT connections_destination_id_fkey FOREIGN KEY (destination_id) REFERENCES google_accounts(id)
);
