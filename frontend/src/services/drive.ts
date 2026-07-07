// services/drive.ts — Drive API calls (all cookies sent automatically via api client)
import { api } from './api'

export interface DriveFile {
  id: string
  name: string
  mimeType: string
  size?: string
  webViewLink?: string
  webContentLink?: string
  modifiedTime?: string
  starred?: boolean
  parents?: string[]
}

export interface FilesResponse {
  files: DriveFile[]
  nextPageToken?: string
}

export interface StorageQuota {
  limit: string
  usage: string
  usageInDrive?: string
  usageInDriveTrash?: string
}

export interface StorageInfo {
  quota: StorageQuota
  breakdown: Record<string, number>
  file_counts: Record<string, number>
  total_files: number
}

export type SortBy = 'name' | 'size' | 'modifiedTime'
export type SortDir = 'asc' | 'desc'

export interface LinkPreviewResult {
  accessible: boolean
  folder_id: string
  folder_name: string | null
  files: DriveFile[]
  nextPageToken?: string
  error: string | null
}

export const driveApi = {
  getStorage: () => api.get<StorageInfo>('/drive/storage'),

  getFiles: (params: {
    page_token?: string
    search?: string
    mime_filter?: string
    page_size?: number
    folder_id?: string
    order_by?: SortBy
    order_dir?: SortDir
  } = {}) => {
    const q = new URLSearchParams()
    if (params.page_token) q.set('page_token', params.page_token)
    if (params.search) q.set('search', params.search)
    if (params.mime_filter) q.set('mime_filter', params.mime_filter)
    if (params.page_size) q.set('page_size', String(params.page_size))
    if (params.folder_id) q.set('folder_id', params.folder_id)
    if (params.order_by) q.set('order_by', params.order_by)
    if (params.order_dir) q.set('order_dir', params.order_dir)
    const qs = q.toString()
    return api.get<FilesResponse>(`/drive/files${qs ? `?${qs}` : ''}`)
  },

  getTopFiles: (limit = 5) =>
    api.get<DriveFile[]>(`/drive/top-files?limit=${limit}`),

  previewDriveLink: (folder_url: string, page_token?: string) =>
    api.post<LinkPreviewResult>('/drive/link-preview', { folder_url, page_token }),
}


// ── Helpers ─────────────────────────────────────────────────────────────────

export const formatBytes = (bytes?: string | number): string => {
  const n = Number(bytes ?? 0)
  if (!n) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let v = n
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(1)} ${units[i]}`
}

export const getMimeLabel = (mimeType: string): string => {
  const map: Record<string, string> = {
    'application/vnd.google-apps.folder': 'Folder',
    'application/vnd.google-apps.document': 'Doc',
    'application/vnd.google-apps.spreadsheet': 'Sheet',
    'application/vnd.google-apps.presentation': 'Slide',
    'application/pdf': 'PDF',
  }
  if (map[mimeType]) return map[mimeType]
  if (mimeType.startsWith('image/')) return 'Image'
  if (mimeType.startsWith('video/')) return 'Video'
  if (mimeType.startsWith('audio/')) return 'Audio'
  return 'File'
}

export const getMimeColor = (mimeType: string): string => {
  if (mimeType.includes('folder')) return 'text-yellow-500'
  if (mimeType.includes('document')) return 'text-blue-500'
  if (mimeType.includes('spreadsheet')) return 'text-green-500'
  if (mimeType.includes('presentation')) return 'text-orange-500'
  if (mimeType.includes('pdf')) return 'text-red-500'
  if (mimeType.startsWith('image/')) return 'text-purple-500'
  if (mimeType.startsWith('video/')) return 'text-pink-500'
  return 'text-gray-500'
}
