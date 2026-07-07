// services/migration.ts — Migration API calls
import { api } from './api'

export type JobStatus = 'PENDING' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED'
export type FileStatus = 'PENDING' | 'UPLOADING' | 'UPLOADED' | 'VERIFIED' | 'DELETED' | 'FAILED' | 'SKIPPED'

export interface MigrationJob {
  id: string
  user_id: string
  source_account_id: string
  destination_account_id: string
  status: JobStatus
  total_files: number
  completed_files: number
  failed_files: number
  total_size: number
  created_at: string
  started_at?: string
  completed_at?: string
  source?: { google_email: string }
  destination?: { google_email: string }
  source_deleted?: boolean
}

export interface MigrationFile {
  id: string
  job_id: string
  google_file_id: string
  filename: string
  mime_type: string
  size: number
  status: FileStatus
  error_message?: string
  created_at: string
}

export interface JobDetail {
  job: MigrationJob
  files: MigrationFile[]
}

export interface StartJobResponse {
  job_id: string
  total_files: number
  source_email: string
  destination_email: string
}

export interface ConnectedAccount {
  id: string
  google_email: string
  google_name: string
  picture_url?: string
}

export const migrationApi = {
  startJob: (
    files: { id: string; name: string; mimeType: string; size: number }[],
    destination_account_id?: string,
    external_source_folder_id?: string,
  ) => 
    api.post<StartJobResponse>('/migration/jobs', { files, destination_account_id, external_source_folder_id }),
  getJob: (jobId: string) => api.get<JobDetail>(`/migration/jobs/${jobId}`),
  listJobs: () => api.get<MigrationJob[]>('/migration/jobs'),
  deleteSource: (jobId: string) =>
    api.post<{ success: boolean; deleted: number; errors: number }>(
      `/migration/jobs/${jobId}/delete-source`,
      {}
    ),
  getConnections: () => api.get<ConnectedAccount[]>('/migration/connections'),
}
