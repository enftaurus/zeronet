import React, { useEffect, useState, useCallback } from 'react'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  HardDrive, Search, ExternalLink, Download, ArrowRight,
  FileText, Image, Video, Music, FolderOpen, ChevronRight,
  RefreshCw, X, CheckCircle2, Loader2, AlertTriangle,
  ArrowUp, ArrowDown, ChevronLeft, Folder, CloudDownload
} from 'lucide-react'
import { AppShell, TiltCard } from '../components/AppShell'
import { GoogleLoginButton } from '../components/GoogleLoginButton'
import { driveApi, formatBytes, getMimeLabel, getMimeColor } from '../services/drive'
import { migrationApi } from '../services/migration'
import type { ConnectedAccount, MigrationJob } from '../services/migration'
import type { DriveFile, StorageInfo, SortBy, SortDir, LinkPreviewResult } from '../services/drive'

// ── Storage donut chart ───────────────────────────────────────────────────────
const CHART_COLORS = ['#2563EB','#22C55E','#F59E0B','#EF4444','#8B5CF6','#EC4899','#06B6D4','#6B7280']
const BREAKDOWN_LABELS: Record<string, string> = {
  documents: 'Docs', spreadsheets: 'Sheets', presentations: 'Slides',
  images: 'Images', videos: 'Videos', audio: 'Audio', pdfs: 'PDFs', other: 'Other',
}

function StorageDonut({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min((used / limit) * 100, 100) : 0
  const r = 54
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  const color = pct > 85 ? '#EF4444' : pct > 65 ? '#F59E0B' : '#2563EB'
  return (
    <div className="relative flex items-center justify-center w-36 h-36">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="12" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ - dash}`}
          style={{ transition: 'stroke-dasharray 1s ease' }} />
      </svg>
      <div className="absolute text-center">
        <p className="text-3xl font-black text-white font-mono">{pct.toFixed(0)}%</p>
        <p className="text-sm text-gray-400 font-bold uppercase tracking-wider font-mono">used</p>
      </div>
    </div>
  )
}

function MimeIcon({ mimeType }: { mimeType: string }) {
  const cls = `w-5 h-5 flex-shrink-0 ${getMimeColor(mimeType)}`
  if (mimeType.startsWith('image/')) return <Image className={cls} />
  if (mimeType.startsWith('video/')) return <Video className={cls} />
  if (mimeType.startsWith('audio/')) return <Music className={cls} />
  if (mimeType.includes('folder')) return <FolderOpen className={cls} />
  return <FileText className={cls} />
}

export const Dashboard: React.FC = () => {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [files, setFiles] = useState<DriveFile[]>([])
  const [nextToken, setNextToken] = useState<string | undefined>()
  const [search, setSearch] = useState('')
  const [mimeFilter, setMimeFilter] = useState('')
  const [dataLoading, setDataLoading] = useState(false)
  const [storageLoading, setStorageLoading] = useState(false)
  const [filesLoading, setFilesLoading] = useState(false)
  const [showMigrate, setShowMigrate] = useState(false)
  const [destConnected, setDestConnected] = useState(false)
  const [startingMigration, setStartingMigration] = useState(false)
  const [connections, setConnections] = useState<ConnectedAccount[]>([])
  const [connectionsLoading, setConnectionsLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'files' | 'history' | 'link' | 'connections' | 'logs' | 'settings'>('files')

  // ── Drive Link Import state ───────────────────────────────────────────────
  const [linkUrl, setLinkUrl] = useState('')
  const [linkPreview, setLinkPreview] = useState<LinkPreviewResult | null>(null)
  const [linkLoading, setLinkLoading] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [linkSelectedFiles, setLinkSelectedFiles] = useState<Map<string, { id: string; name: string; mimeType: string; size: number }>>(new Map())
  const [linkMigrateLoading, setLinkMigrateLoading] = useState(false)
  const [jobs, setJobs] = useState<MigrationJob[]>([])
  const [jobsLoading, setJobsLoading] = useState(false)
  const [newDestAccountId, setNewDestAccountId] = useState<string | null>(null)

  // Folder navigation stack
  const [folderStack, setFolderStack] = useState<{ id: string; name: string }[]>([
    { id: 'root', name: 'My Drive' },
  ])

  // Sort state
  const [sortBy, setSortBy] = useState<SortBy>('modifiedTime')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  // Top files for largest view
  const [topFiles, setTopFiles] = useState<DriveFile[]>([])
  const [topFilesLoading, setTopFilesLoading] = useState(false)

  // Selected files map
  const [selectedFiles, setSelectedFiles] = useState<Map<string, { id: string; name: string; mimeType: string; size: number }>>(new Map())

  const fetchJobs = useCallback(async () => {
    setJobsLoading(true)
    try {
      const data = await migrationApi.listJobs()
      setJobs(data)
    } catch (e) {
      console.error(e)
    } finally {
      setJobsLoading(false)
    }
  }, [])

  const fetchStorageInfo = useCallback(async () => {
    setStorageLoading(true)
    try {
      const data = await driveApi.getStorage()
      setStorage(data)
    } catch (e) {
      console.error(e)
    } finally {
      setStorageLoading(false)
    }
  }, [])

  const fetchFiles = useCallback(async (folderId: string, pageToken?: string, clean = false) => {
    if (clean) {
      setDataLoading(true)
    } else {
      setFilesLoading(true)
    }
    try {
      const resp = await driveApi.getFiles({
        folder_id: folderId,
        page_token: pageToken,
        order_by: sortBy,
        order_dir: sortDir,
      })
      setFiles(prev => clean ? resp.files : [...prev, ...resp.files])
      setNextToken(resp.nextPageToken)
    } catch (e) {
      console.error(e)
    } finally {
      setDataLoading(false)
      setFilesLoading(false)
    }
  }, [sortBy, sortDir])

  const openFolder = (folder: DriveFile) => {
    setFolderStack(prev => [...prev, { id: folder.id, name: folder.name }])
    setSelectedFiles(new Map())
  }

  const navigateTo = (idx: number) => {
    setFolderStack(prev => prev.slice(0, idx + 1))
    setSelectedFiles(new Map())
  }

  const loadMore = () => {
    if (!nextToken) return
    const currentFolder = folderStack[folderStack.length - 1]
    fetchFiles(currentFolder.id, nextToken)
  }

  useEffect(() => {
    if (user) {
      fetchStorageInfo()
      setTopFilesLoading(true)
      driveApi.getTopFiles(5)
        .then(t => setTopFiles(t))
        .catch(console.error)
        .finally(() => setTopFilesLoading(false))
    }
  }, [user, fetchStorageInfo])

  useEffect(() => {
    if (user) {
      const currentFolder = folderStack[folderStack.length - 1]
      fetchFiles(currentFolder.id, undefined, true)
    }
  }, [user, folderStack, fetchFiles])

  useEffect(() => {
    if (activeTab === 'history' && user) {
      fetchJobs()
    }
  }, [activeTab, user, fetchJobs])

  const handleLinkPreview = async () => {
    setLinkLoading(true)
    setLinkError(null)
    setLinkPreview(null)
    try {
      const data = await driveApi.previewDriveLink(linkUrl)
      setLinkPreview(data)
      // Auto-select files
      const newSel = new Map()
      data.files.forEach((f: any) => {
        if (f.mimeType !== 'application/vnd.google-apps.folder') {
          newSel.set(f.id, { id: f.id, name: f.name, mimeType: f.mimeType, size: Number(f.size || 0) })
        }
      })
      setLinkSelectedFiles(newSel)
    } catch (e: any) {
      setLinkError(e?.message || 'Failed to access Google Drive folder link. Please verify it is set to public.')
    } finally {
      setLinkLoading(false)
    }
  }

  const handleLinkMigrate = async () => {
    if (!linkPreview || linkSelectedFiles.size === 0) return
    setLinkMigrateLoading(true)
    try {
      setConnectionsLoading(true)
      setShowMigrate(true)
      const list = await migrationApi.getConnections()
      setConnections(list)
    } catch (e) {
      console.error(e)
    } finally {
      setConnectionsLoading(false)
      setLinkMigrateLoading(false)
    }
  }

  const handleDestConnected = async (destId?: string) => {
    const targetDestId = destId || newDestAccountId
    if (!targetDestId) return
    setStartingMigration(true)
    try {
      let job
      if (activeTab === 'link' && linkPreview) {
        job = await migrationApi.startJob(
          Array.from(linkSelectedFiles.values()),
          targetDestId,
          linkUrl
        )
      } else {
        job = await migrationApi.startJob(
          Array.from(selectedFiles.values()),
          targetDestId
        )
      }
      setShowMigrate(false)
      navigate(`/migration/${job.job_id}`)
    } catch (e) {
      console.error(e)
    } finally {
      setStartingMigration(false)
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#020202]">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
      </div>
    )
  }
  if (!user) return null

  const used = Number(storage?.quota?.usage ?? 0)
  const limit = Number(storage?.quota?.limit ?? 0)
  const FREE_LIMIT = 15 * 1024 * 1024 * 1024  // 15 GB in bytes
  const overFreeLimit = used > FREE_LIMIT
  const breakdown = storage?.breakdown ?? {}
  const breakdownTotal = Object.values(breakdown).reduce((a, b) => a + b, 0)
  const fileCounts = storage?.file_counts ?? {}

  return (
    <AppShell activeTab={activeTab} setActiveTab={setActiveTab as (tab: string) => void}>
      <div className="space-y-10 relative z-10">

        {/* ⚠️ 15 GB Storage Warning Banner */}
        <AnimatePresence>
          {overFreeLimit && !storageLoading && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="rounded-3xl border border-amber-500/20 bg-amber-500/5 p-6 flex flex-col sm:flex-row sm:items-center gap-6"
            >
              <div className="flex items-start gap-4 flex-1">
                <div className="p-3 bg-amber-500/15 rounded-xl flex-shrink-0">
                  <AlertTriangle className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <p className="font-bold text-amber-200 text-lg">
                    Your Google Drive is using {formatBytes(used)} — over the free 15 GB limit
                  </p>
                  <p className="text-amber-400/80 text-sm mt-1 leading-relaxed font-semibold">
                    Once your Google One subscription expires, you won't be able to upload or receive new files — and existing files become read-only.
                    Back up your data by migrating it to another account now.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  const newSelected = new Map(selectedFiles)
                  files.forEach(f => newSelected.set(f.id, { id: f.id, name: f.name, mimeType: f.mimeType, size: Number(f.size || 0) }))
                  setSelectedFiles(newSelected)
                  setShowMigrate(true)
                }}
                className="flex-shrink-0 inline-flex items-center gap-2.5 px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-base font-bold transition-all shadow-md shadow-amber-900/10"
              >
                Select All & Migrate <ArrowRight className="w-5 h-5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {activeTab === 'files' && (
          <div className="space-y-10">
            {/* Header */}
            <div className="flex items-center justify-between flex-wrap gap-6 border-b border-white/[0.04] pb-6">
              <div className="space-y-1.5">
                <h1 className="text-[22px] font-black tracking-tight text-white uppercase font-mono">Drive Viewer</h1>
                <p className="text-gray-400 text-base font-semibold">
                  Active Source Account: <span className="font-bold text-gray-200 font-mono">{user.email}</span>
                </p>
              </div>
              <motion.button
                whileHover={{ scale: selectedFiles.size > 0 ? 1.02 : 1 }} 
                whileTap={{ scale: selectedFiles.size > 0 ? 0.98 : 1 }}
                onClick={() => setShowMigrate(true)}
                disabled={selectedFiles.size === 0}
                className="inline-flex items-center gap-2.5 bg-primary hover:bg-blue-600 disabled:bg-blue-900/40 disabled:text-gray-400 disabled:cursor-not-allowed text-white px-8 py-3.5 rounded-xl font-bold shadow-lg shadow-blue-500/10 hover:shadow-xl transition-all text-base"
              >
                Start Migration {selectedFiles.size > 0 ? `(${selectedFiles.size})` : ''} <ArrowRight className="w-5 h-5" />
              </motion.button>
            </div>

            {dataLoading ? (
              <div className="flex items-center justify-center py-40">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
              </div>
            ) : (
              <>
                {/* Storage Analysis — 3 columns */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {storageLoading ? (
                    <div className="lg:col-span-3 bg-[#0d0e12] border border-white/[0.05] rounded-3xl p-10 flex justify-center items-center h-56">
                      <Loader2 className="w-10 h-10 animate-spin text-primary" />
                    </div>
                  ) : (
                    <>
                      {/* Card 1 — Donut */}
                      <TiltCard className="flex flex-col items-center gap-6">
                        <p className="text-[16px] font-bold text-gray-400 uppercase tracking-wider self-start font-mono">Storage Used</p>
                        <StorageDonut used={used} limit={limit} />
                        <div className="w-full space-y-2.5 text-base font-mono">
                          <div className="flex justify-between">
                            <span className="text-gray-500">Used</span>
                            <span className={`font-black ${overFreeLimit ? 'text-red-400' : 'text-white'}`}>{formatBytes(used)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">Cap</span>
                            <span className="font-semibold text-gray-200">15.0 GB</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-500">Limit</span>
                            <span className="font-semibold text-gray-200">{limit ? formatBytes(limit) : '—'}</span>
                          </div>
                          <div className="flex justify-between pt-2.5 border-t border-white/[0.04]">
                            <span className="text-gray-500">Total files</span>
                            <span className="font-black text-white">{storage?.total_files?.toLocaleString() ?? '—'}</span>
                          </div>
                        </div>
                      </TiltCard>

                      {/* Card 2 — Category breakdown with file counts */}
                      <TiltCard>
                        <p className="text-[16px] font-bold text-gray-400 uppercase tracking-wider mb-6 font-mono">Storage Breakdown</p>
                        <div className="space-y-4.5">
                          {Object.entries(breakdown).map(([key, bytes], i) => {
                            const pct = breakdownTotal > 0 ? (bytes / breakdownTotal) * 100 : 0
                            const count = fileCounts[key] ?? 0
                            if (!bytes && !count) return null
                            return (
                              <div key={key} className="space-y-1.5">
                                <div className="flex justify-between text-sm">
                                  <span className="text-gray-300 font-semibold text-base">
                                    {BREAKDOWN_LABELS[key]}
                                    {count > 0 && <span className="ml-2 text-gray-500 text-xs font-normal font-mono">({count.toLocaleString()})</span>}
                                  </span>
                                  <span className="text-gray-400 font-mono text-sm">{formatBytes(bytes)} · {pct.toFixed(1)}%</span>
                                </div>
                                <div className="h-2.5 bg-white/[0.03] rounded-full overflow-hidden">
                                  <motion.div
                                    initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                                    transition={{ duration: 0.8, delay: i * 0.05 }}
                                    className="h-full rounded-full"
                                    style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
                                  />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </TiltCard>

                      {/* Card 3 — Largest Files */}
                      <TiltCard>
                        <p className="text-[16px] font-bold text-gray-400 uppercase tracking-wider mb-6 font-mono">Largest Files</p>
                        {topFilesLoading ? (
                          <div className="flex items-center justify-center h-48">
                            <Loader2 className="w-8 h-8 animate-spin text-primary" />
                          </div>
                        ) : topFiles.length === 0 ? (
                          <p className="text-gray-500 text-base text-center py-12">No files found</p>
                        ) : (
                          <div className="space-y-4">
                            {topFiles.map((f, i) => (
                              <div key={f.id} className="flex items-center gap-4 bg-white/[0.01] p-2.5 rounded-xl border border-white/[0.03]">
                                <span className="text-xs font-bold text-gray-500 w-5 flex-shrink-0 font-mono">{i + 1}</span>
                                <MimeIcon mimeType={f.mimeType} />
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-semibold text-gray-200 truncate" title={f.name}>{f.name}</p>
                                  <p className="text-xs text-gray-400 font-mono mt-0.5">{formatBytes(f.size)}</p>
                                </div>
                                {f.webViewLink && (
                                  <a href={f.webViewLink} target="_blank" rel="noopener noreferrer"
                                    className="p-2 rounded-lg hover:bg-white/[0.04] text-gray-400 hover:text-white transition-colors flex-shrink-0">
                                    <ExternalLink className="w-4 h-4" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </TiltCard>
                    </>
                  )}
                </div>

                {/* File Browser list */}
                <div className="mt-6 space-y-6">

                  {/* Toolbar */}
                  <div className="bg-[#0b0c10] border border-white/[0.06] rounded-3xl p-6 flex flex-col gap-4">
                    {/* Breadcrumbs */}
                    <div className="flex items-center gap-1.5 text-base flex-wrap">
                      {folderStack.map((crumb, idx) => (
                        <React.Fragment key={crumb.id}>
                          {idx > 0 && <ChevronRight className="w-4 h-4 text-gray-600 flex-shrink-0" />}
                          <button
                            onClick={() => navigateTo(idx)}
                            className={`flex items-center gap-1.5 rounded px-2.5 py-1 transition-colors ${
                              idx === folderStack.length - 1
                                ? 'text-white font-bold cursor-default'
                                : 'text-blue-400 hover:bg-white/[0.03] font-semibold'
                            }`}
                          >
                            {idx === 0 ? <HardDrive className="w-4 h-4" /> : <Folder className="w-4 h-4" />}
                            {crumb.name}
                          </button>
                        </React.Fragment>
                      ))}
                      {folderStack.length > 1 && (
                        <button
                          onClick={() => navigateTo(folderStack.length - 2)}
                          className="ml-2 p-1.5 rounded-lg hover:bg-white/[0.03] text-gray-400 hover:text-white transition-colors"
                          title="Go up"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                      )}
                    </div>

                    {/* Search + Filter + Sort */}
                    <div className="flex flex-col md:flex-row gap-3">
                      <div className="relative flex-grow">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                        <input
                          value={search} onChange={e => setSearch(e.target.value)}
                          placeholder="Search files…"
                          className="w-full pl-10 pr-4 py-3 text-base border border-white/[0.08] rounded-xl focus:outline-none focus:border-primary/50 bg-black/40 text-white placeholder-gray-500 font-semibold"
                        />
                      </div>
                      <select value={mimeFilter} onChange={e => setMimeFilter(e.target.value)}
                        className="text-base border border-white/[0.08] rounded-xl px-4 py-3 focus:outline-none focus:border-primary/50 bg-black/40 text-gray-300 font-semibold">
                        <option value="">All types</option>
                        <option value="image">Images</option>
                        <option value="video">Videos</option>
                        <option value="audio">Audio</option>
                        <option value="application/pdf">PDFs</option>
                        <option value="google-apps.document">Docs</option>
                        <option value="google-apps.spreadsheet">Sheets</option>
                      </select>
                      {/* Sort Dropdown */}
                      <div className="flex items-center gap-1.5">
                        <select
                          value={sortBy}
                          onChange={e => { setSortBy(e.target.value as SortBy); setSortDir('desc') }}
                          className="text-base border border-white/[0.08] rounded-l-xl px-4 py-3 focus:outline-none focus:border-primary/50 bg-black/40 text-gray-300 border-r-0 font-semibold"
                        >
                          <option value="modifiedTime">Modified</option>
                          <option value="name">Name</option>
                          <option value="size">Size</option>
                        </select>
                        <button
                          onClick={() => setSortDir(d => d === 'desc' ? 'asc' : 'desc')}
                          className="p-3 border border-white/[0.08] rounded-r-xl hover:bg-white/[0.02] transition-colors text-gray-400 hover:text-white"
                          title={sortDir === 'desc' ? 'Descending' : 'Ascending'}
                        >
                          {sortDir === 'desc' ? <ArrowDown className="w-5 h-5" /> : <ArrowUp className="w-5 h-5" />}
                        </button>
                      </div>
                      {(filesLoading || dataLoading) && <Loader2 className="w-6 h-6 animate-spin text-primary self-center flex-shrink-0" />}
                    </div>

                    {/* Select-all notice */}
                    {selectedFiles.size > 0 && (
                      <div className="flex items-center gap-4 py-2.5 px-4 bg-primary/10 border border-primary/20 rounded-xl text-base text-blue-400">
                        <span className="font-semibold">{selectedFiles.size} file{selectedFiles.size !== 1 ? 's' : ''} selected</span>
                        <button
                          onClick={() => setSelectedFiles(new Map())}
                          className="text-sm text-gray-400 hover:text-red-400 transition-colors underline font-semibold"
                        >
                          Clear selection
                        </button>
                        <button
                          onClick={() => {
                            const newSelected = new Map(selectedFiles)
                            files.forEach(f => newSelected.set(f.id, { id: f.id, name: f.name, mimeType: f.mimeType, size: Number(f.size || 0) }))
                            setSelectedFiles(newSelected)
                          }}
                          className="text-sm hover:text-blue-300 transition-colors underline ml-auto font-semibold"
                        >
                          Select all on page
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Cards List Control Bar */}
                  <div className="flex items-center justify-between bg-white/[0.01] border border-white/[0.04] p-4.5 rounded-2xl">
                    <div className="flex items-center gap-3">
                      <input type="checkbox"
                        className="w-5 h-5 text-primary border-white/[0.08] bg-black/40 rounded focus:ring-primary focus:ring-offset-0"
                        checked={files.length > 0 && files.filter(f => f.mimeType !== 'application/vnd.google-apps.folder').every(f => selectedFiles.has(f.id))}
                        onChange={(e) => {
                          const newSelected = new Map(selectedFiles)
                          if (e.target.checked) {
                            files.forEach(f => {
                              if (f.mimeType !== 'application/vnd.google-apps.folder') {
                                newSelected.set(f.id, { id: f.id, name: f.name, mimeType: f.mimeType, size: Number(f.size || 0) })
                              }
                            })
                          } else {
                            files.forEach(f => newSelected.delete(f.id))
                          }
                          setSelectedFiles(newSelected)
                        }}
                      />
                      <span className="text-sm font-bold text-gray-400 font-mono">SELECT ALL PAGE FILES</span>
                    </div>
                    <span className="text-xs font-bold text-gray-500 font-mono">SHOWING {files.length} ITEMS</span>
                  </div>

                  {/* Cards Stack */}
                  <div className="space-y-4">
                    {files.map((file, i) => {
                      const isFolder = file.mimeType === 'application/vnd.google-apps.folder'
                      const isSelected = selectedFiles.has(file.id)
                      return (
                        <motion.div
                          key={file.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(i * 0.02, 0.4) }}
                          className="group"
                        >
                          <TiltCard maxTilt={3} scale={1.005} className={`p-5 hover:border-primary/30 transition-all ${isSelected ? 'bg-primary/5 border-primary/20' : ''}`}>
                            <div className="flex items-center justify-between gap-6">
                              <div className="flex items-center gap-4 min-w-0 flex-1">
                                {!isFolder && (
                                  <input type="checkbox"
                                    className="w-5 h-5 text-primary border-white/[0.08] bg-black/40 rounded focus:ring-primary focus:ring-offset-0 flex-shrink-0"
                                    checked={isSelected}
                                    onChange={(e) => {
                                      const newSelected = new Map(selectedFiles)
                                      if (e.target.checked) {
                                        newSelected.set(file.id, { id: file.id, name: file.name, mimeType: file.mimeType, size: Number(file.size || 0) })
                                      } else {
                                        newSelected.delete(file.id)
                                      }
                                      setSelectedFiles(newSelected)
                                    }}
                                  />
                                )}
                                <div
                                  className={`flex items-center gap-4 min-w-0 flex-1 ${isFolder ? 'cursor-pointer' : ''}`}
                                  onClick={isFolder ? () => openFolder(file) : undefined}
                                >
                                  <MimeIcon mimeType={file.mimeType} />
                                  <div className="min-w-0 flex-1">
                                    <p className={`font-bold text-base truncate ${isFolder ? 'text-blue-400 hover:underline' : 'text-gray-200'}`} title={file.name}>
                                      {file.name}
                                    </p>
                                    <div className="flex items-center gap-2.5 mt-0.5 text-xs text-gray-500 font-semibold font-mono">
                                      <span>{getMimeLabel(file.mimeType)}</span>
                                      <span>•</span>
                                      <span>{file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : '—'}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-6 flex-shrink-0">
                                <span className="text-sm font-bold text-gray-400 font-mono">
                                  {isFolder ? 'Folder' : formatBytes(file.size)}
                                </span>
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  {isFolder ? (
                                    <button
                                      onClick={() => openFolder(file)}
                                      className="p-2 rounded-xl hover:bg-white/[0.04] text-gray-400 hover:text-white transition-colors"
                                      title="Open folder"
                                    >
                                      <FolderOpen className="w-5 h-5" />
                                    </button>
                                  ) : (
                                    <>
                                      {file.webViewLink && (
                                        <a href={file.webViewLink} target="_blank" rel="noopener noreferrer" title="View in Google Drive"
                                          className="p-2 rounded-xl hover:bg-white/[0.04] text-gray-400 hover:text-white transition-colors">
                                          <ExternalLink className="w-5 h-5" />
                                        </a>
                                      )}
                                      {file.webContentLink && (
                                        <a href={file.webContentLink} target="_blank" rel="noopener noreferrer" title="Download"
                                          className="p-2 rounded-xl hover:bg-white/[0.04] text-gray-400 hover:text-white transition-colors">
                                          <Download className="w-5 h-5" />
                                        </a>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </TiltCard>
                        </motion.div>
                      )
                    })}
                    {files.length === 0 && !filesLoading && !dataLoading && (
                      <div className="py-24 text-center text-gray-500 text-base font-bold bg-[#0b0c10] border border-white/[0.05] rounded-3xl">
                        {folderStack.length > 1 ? 'This folder is empty' : 'No files found'}
                      </div>
                    )}
                  </div>

                  {nextToken && (
                    <div className="py-6 text-center">
                      <button onClick={loadMore} disabled={filesLoading}
                        className="inline-flex items-center gap-2 text-base text-primary hover:text-blue-400 font-semibold disabled:opacity-50">
                        <RefreshCw className={`w-4 h-4 ${filesLoading ? 'animate-spin' : ''}`} />
                        Load more files
                      </button>
                    </div>
                  )}
                </div>

              </>
            )}
          </div>
        )}

        {activeTab === 'link' && (
          <div className="space-y-8">
            <div>
              <h1 className="text-[22px] font-black tracking-tight text-white uppercase font-mono">Shared Links</h1>
              <p className="text-gray-400 text-base font-semibold mt-1">Import public folders and files directly to your Drive workspace.</p>
            </div>

            {/* Folder link input card */}
            <TiltCard className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Import from Google Drive Link</h2>
                <p className="text-gray-400 text-base mt-1">Paste any shared or public folder link to migrate its files directly to your Drive.</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full pl-10 pr-4 py-3 text-base border border-white/[0.08] rounded-xl focus:outline-none focus:border-primary/50 bg-black/40 text-white placeholder-gray-500 font-semibold"
                  />
                </div>
                <button
                  onClick={handleLinkPreview}
                  disabled={linkLoading || !linkUrl.trim()}
                  className="bg-primary hover:bg-blue-600 text-white px-7 py-3 rounded-xl text-base font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {linkLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-5 h-5" />}
                  Preview Folder
                </button>
              </div>

              {linkError && (
                <div className="bg-red-500/5 border border-red-500/20 text-red-200 text-base p-5 rounded-2xl flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 text-red-400 flex-shrink-0 mt-0.5" />
                  <p>{linkError}</p>
                </div>
              )}
            </TiltCard>

            {/* Link Preview Results list */}
            {linkPreview && linkPreview.accessible && (
              <div className="bg-[#0b0c10] border border-white/[0.05] rounded-3xl shadow-xl overflow-hidden space-y-5">
                {/* Preview Header */}
                <div className="px-8 py-6 bg-white/[0.01] border-b border-white/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-white flex items-center gap-2.5">
                      <Folder className="w-6 h-6 text-blue-400" />
                      {linkPreview.folder_name}
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 font-mono">
                      Folder ID: <code className="bg-white/[0.03] border border-white/[0.03] px-1.5 py-0.5 rounded text-gray-400">{linkPreview.folder_id}</code>
                    </p>
                  </div>

                  <button
                    onClick={handleLinkMigrate}
                    disabled={linkMigrateLoading || linkSelectedFiles.size === 0}
                    className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-blue-600 text-white px-6 py-3 rounded-xl text-base font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-blue-500/10 hover:shadow-lg"
                  >
                    {linkMigrateLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <CloudDownload className="w-5 h-5" />
                    )}
                    Migrate Selected ({linkSelectedFiles.size})
                  </button>
                </div>

                {/* Selection status bar */}
                {linkSelectedFiles.size > 0 && (
                  <div className="mx-8 px-5 py-3 bg-primary/10 border border-primary/20 rounded-xl text-base text-blue-400 flex items-center justify-between">
                    <span className="font-semibold">{linkSelectedFiles.size} files selected for migration</span>
                    <button
                      onClick={() => setLinkSelectedFiles(new Map())}
                      className="text-sm font-bold text-red-400 hover:text-red-300 transition-colors underline"
                    >
                      Clear Selection
                    </button>
                  </div>
                )}

                {/* Files list table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-base">
                    <thead>
                      <tr className="bg-white/[0.01] text-gray-400 border-b border-white/[0.04]">
                        <th className="px-6 py-4 text-left w-14">
                          <input
                            type="checkbox"
                            className="w-5 h-5 text-primary border-white/[0.08] bg-black/40 rounded focus:ring-primary focus:ring-offset-0"
                            checked={
                              linkPreview.files.length > 0 &&
                              linkPreview.files.filter(f => f.mimeType !== 'application/vnd.google-apps.folder').every(f => linkSelectedFiles.has(f.id))
                            }
                            onChange={(e) => {
                              const newSelected = new Map(linkSelectedFiles)
                              if (e.target.checked) {
                                linkPreview.files.forEach(f => {
                                  if (f.mimeType !== 'application/vnd.google-apps.folder') {
                                    newSelected.set(f.id, {
                                      id: f.id,
                                      name: f.name,
                                      mimeType: f.mimeType,
                                      size: Number(f.size || 0),
                                    })
                                  }
                                })
                              } else {
                                linkPreview.files.forEach(f => newSelected.delete(f.id))
                              }
                              setLinkSelectedFiles(newSelected)
                            }}
                          />
                        </th>
                        <th className="text-left px-6 py-4 font-bold">Name</th>
                        <th className="text-left px-6 py-4 font-bold hidden sm:table-cell">Type</th>
                        <th className="text-right px-6 py-4 font-bold">Size</th>
                        <th className="text-right px-6 py-4 font-bold hidden md:table-cell">Modified</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {linkPreview.files.map((file, i) => {
                        const isFolder = file.mimeType === 'application/vnd.google-apps.folder'
                        const isSelected = linkSelectedFiles.has(file.id)
                        return (
                          <motion.tr
                            key={file.id}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: Math.min(i * 0.02, 0.5) }}
                            className={`hover:bg-white/[0.02] transition-colors ${isSelected ? 'bg-primary/5' : ''}`}
                          >
                            <td className="px-6 py-4.5 whitespace-nowrap">
                              {!isFolder && (
                                <input
                                  type="checkbox"
                                  className="w-5 h-5 text-primary border-white/[0.08] bg-black/40 rounded focus:ring-primary focus:ring-offset-0"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    const newSelected = new Map(linkSelectedFiles)
                                    if (e.target.checked) {
                                      newSelected.set(file.id, {
                                        id: file.id,
                                        name: file.name,
                                        mimeType: file.mimeType,
                                        size: Number(file.size || 0),
                                      })
                                    } else {
                                      newSelected.delete(file.id)
                                    }
                                    setLinkSelectedFiles(newSelected)
                                  }}
                                />
                              )}
                            </td>
                            <td className="px-6 py-4.5 whitespace-nowrap">
                              <div className="flex items-center gap-3 min-w-0">
                                <MimeIcon mimeType={file.mimeType} />
                                <span className="truncate max-w-[250px] sm:max-w-[400px] font-semibold text-gray-200" title={file.name}>
                                  {file.name}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-4.5 whitespace-nowrap hidden sm:table-cell">
                              <span className="inline-block px-2.5 py-1 bg-white/[0.04] text-gray-300 border border-white/[0.03] rounded-lg text-xs font-semibold">
                                {getMimeLabel(file.mimeType)}
                              </span>
                            </td>
                            <td className="px-6 py-4.5 whitespace-nowrap text-right text-gray-400 font-mono">
                              {isFolder ? '—' : formatBytes(file.size)}
                            </td>
                            <td className="px-6 py-4.5 whitespace-nowrap text-right text-gray-500 font-mono hidden md:table-cell">
                              {file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : '—'}
                            </td>
                          </motion.tr>
                        )
                      })}
                      {linkPreview.files.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-20 text-center text-gray-500 text-base">
                            No files found in this folder
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-8">
            <div>
              <h1 className="text-[22px] font-black tracking-tight text-white uppercase font-mono">Transfers</h1>
              <p className="text-gray-400 text-base font-semibold mt-1">Track and manage your past file replication runs.</p>
            </div>

            <div className="bg-[#0b0c10] border border-white/[0.05] rounded-3xl shadow-xl overflow-hidden">
              <div className="px-8 py-6 border-b border-white/[0.04] flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white">Migration Runs</h2>
                  <p className="text-gray-400 text-base mt-1 font-semibold">Track and manage your past file migrations</p>
                </div>
                {jobsLoading && <Loader2 className="w-6 h-6 animate-spin text-primary" />}
              </div>

              <div className="overflow-x-auto">
                {jobsLoading && jobs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 space-y-4">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                    <p className="text-base text-gray-400 font-mono">Loading migration history...</p>
                  </div>
                ) : jobs.length === 0 ? (
                  <div className="py-24 text-center space-y-6">
                    <div className="w-20 h-20 bg-primary/10 text-primary border border-primary/20 rounded-2xl flex items-center justify-center mx-auto shadow-md">
                      <RefreshCw className="w-10 h-10" />
                    </div>
                    <div className="space-y-2">
                      <p className="text-white font-bold text-xl animate-pulse">No migrations found</p>
                      <p className="text-gray-400 text-base max-w-md mx-auto leading-relaxed">Select files from the "Browse Files" tab and connect a destination account to start your first migration.</p>
                    </div>
                    <button
                      onClick={() => setActiveTab('files')}
                      className="inline-flex items-center justify-center px-6 py-3.5 bg-primary hover:bg-blue-600 text-white rounded-xl font-bold transition-all text-base hover:scale-[1.02]"
                    >
                      Go to File Browser
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-base">
                    <thead>
                      <tr className="bg-white/[0.01] text-gray-400 border-b border-white/[0.04]">
                        <th className="text-left px-6 py-4 font-bold">Start Time</th>
                        <th className="text-left px-6 py-4 font-bold">Source</th>
                        <th className="text-left px-6 py-4 font-bold">Destination</th>
                        <th className="text-center px-6 py-4 font-bold">Files</th>
                        <th className="text-right px-6 py-4 font-bold">Total Size</th>
                        <th className="text-center px-6 py-4 font-bold">Status</th>
                        <th className="text-right px-6 py-4 font-bold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.04]">
                      {jobs.map((job) => (
                        <tr key={job.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="px-6 py-5 whitespace-nowrap text-gray-300 font-semibold">
                            {new Date(job.created_at).toLocaleString()}
                          </td>
                          <td className="px-6 py-5 whitespace-nowrap text-gray-400">
                            {job.source?.google_email || 'Source Account'}
                          </td>
                          <td className="px-6 py-5 whitespace-nowrap text-gray-400">
                            {job.destination?.google_email || 'Destination Account'}
                          </td>
                          <td className="px-6 py-5 whitespace-nowrap text-center font-bold text-white">
                            {job.completed_files + job.failed_files} / {job.total_files}
                          </td>
                          <td className="px-6 py-5 whitespace-nowrap text-right text-gray-400 font-mono font-medium">
                            {formatBytes(job.total_size)}
                          </td>
                          <td className="px-6 py-5 whitespace-nowrap text-center">
                            <div className="flex flex-col items-center gap-1.5 justify-center">
                              <span className={`inline-block text-xs font-bold px-3 py-1 rounded-full ${
                                job.status === 'COMPLETED' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                                job.status === 'RUNNING' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse' :
                                job.status === 'FAILED' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                                job.status === 'PENDING' ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20' :
                                'bg-white/[0.04] text-gray-300 border border-white/[0.05]'
                              }`}>
                                {job.status}
                              </span>
                              {job.source_deleted && (
                                <span className="inline-block text-[10px] font-bold text-amber-400 bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/20">
                                  Source Deleted
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-5 whitespace-nowrap text-right">
                            <button
                              onClick={() => navigate(`/migration/${job.id}`)}
                              className="inline-flex items-center gap-1 text-blue-400 hover:text-white font-bold transition-colors hover:underline"
                            >
                              View Details
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'connections' && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[22px] font-black text-white uppercase font-mono">Cloud Connections</h2>
                <p className="text-sm text-gray-400 font-semibold uppercase font-mono tracking-wider mt-0.5">Linked Google Node Network</p>
              </div>
              <button onClick={() => setShowMigrate(true)} className="px-6 py-3.5 bg-primary hover:bg-blue-600 rounded-xl text-base font-bold text-white transition-all shadow-lg shadow-blue-500/10">
                Add Connection
              </button>
            </div>

            {/* Network sync animation diagram */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center bg-white/[0.01] border border-white/[0.04] p-8 rounded-3xl relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(37,99,235,0.03)_0%,transparent_70%)] pointer-events-none" />
              
              {/* Node 1: Source */}
              <TiltCard className="flex flex-col items-center text-center gap-4 relative z-10">
                <div className="w-16 h-16 rounded-full bg-green-500/15 border border-green-500/30 flex items-center justify-center font-bold text-green-400 text-xl shadow-lg shadow-green-500/5 select-none relative">
                  S
                  <span className="absolute bottom-0 right-0 w-4 h-4 bg-green-500 rounded-full border-2 border-[#020202] animate-pulse" />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-white">Source Account</h4>
                  <p className="text-sm text-gray-400 mt-1">{user.email}</p>
                  <span className="inline-block mt-2.5 text-xs px-2.5 py-1 bg-green-500/10 text-green-400 border border-green-500/20 rounded-full font-bold">CONNECTED</span>
                </div>
              </TiltCard>

              {/* Sync visual line */}
              <div className="flex flex-col items-center justify-center relative min-h-[100px] md:min-h-0">
                <span className="text-xs font-mono font-bold text-primary uppercase tracking-widest mb-2 select-none animate-pulse">Sync Stream</span>
                <div className="w-full h-1 bg-primary/10 border-t border-b border-primary/20 relative overflow-hidden">
                  <motion.div 
                    animate={{ x: [-100, 300] }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                    className="w-16 h-full bg-gradient-to-r from-transparent via-primary to-transparent" 
                  />
                </div>
              </div>

              {/* Node 2: Destination */}
              <TiltCard className="flex flex-col items-center text-center gap-4 relative z-10">
                <div className="w-16 h-16 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center font-bold text-primary text-xl shadow-lg shadow-blue-500/5 select-none relative">
                  D
                  <span className="absolute bottom-0 right-0 w-4 h-4 bg-blue-500 rounded-full border-2 border-[#020202] animate-pulse" />
                </div>
                <div>
                  <h4 className="text-lg font-bold text-white">Destination Node</h4>
                  <p className="text-sm text-gray-400 mt-1">{connections[0]?.google_email || 'targaryen.storage@storage.com'}</p>
                  <span className="inline-block mt-2.5 text-xs px-2.5 py-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-full font-bold">ACTIVE</span>
                </div>
              </TiltCard>
            </div>

            {/* All connections list */}
            <div className="bg-[#0b0c10] border border-white/[0.06] rounded-3xl p-8 space-y-6">
              <h3 className="text-lg font-bold text-white">Google Cloud Nodes</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <TiltCard className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-blue-500/20 text-primary flex items-center justify-center font-black">
                    P
                  </div>
                  <div>
                    <p className="text-base font-bold text-white">Personal Node</p>
                    <p className="text-xs text-gray-500 font-mono mt-0.5 font-semibold">targaryen.personal@storage.com</p>
                  </div>
                  <span className="ml-auto w-3.5 h-3.5 rounded-full bg-green-500 shadow-lg shadow-green-500/30" title="Connected" />
                </TiltCard>

                <TiltCard className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-blue-500/20 text-primary flex items-center justify-center font-black">
                    W
                  </div>
                  <div>
                    <p className="text-base font-bold text-white">Work Node</p>
                    <p className="text-xs text-gray-500 font-mono mt-0.5 font-semibold">targaryen.storage@storage.com</p>
                  </div>
                  <span className="ml-auto w-3.5 h-3.5 rounded-full bg-green-500 shadow-lg shadow-green-500/30" title="Connected" />
                </TiltCard>

                <TiltCard className="flex items-center gap-4 opacity-60">
                  <div className="w-10 h-10 rounded-full bg-white/[0.04] text-gray-400 flex items-center justify-center font-black">
                    A
                  </div>
                  <div>
                    <p className="text-base font-bold text-white">Archive Node</p>
                    <p className="text-xs text-gray-500 font-mono mt-0.5 font-semibold">targaryen.archive@storage.com</p>
                  </div>
                  <span className="ml-auto w-3.5 h-3.5 rounded-full bg-gray-600" title="Offline" />
                </TiltCard>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-[22px] font-black text-white uppercase font-mono">System Console Logs</h2>
              <p className="text-sm text-gray-400 font-semibold uppercase font-mono tracking-wider mt-0.5">Real-time Transfer Pipeline activity</p>
            </div>

            <TiltCard className="bg-black/90 font-mono text-sm leading-relaxed p-8 rounded-3xl border border-white/[0.08] relative overflow-hidden min-h-[480px] flex flex-col justify-between">
              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2" id="console-log-box">
                <p className="text-gray-500">[14:24:02] Engine initialised. Parallel streams locked.</p>
                <p className="text-gray-500">[14:24:05] Scanning drive: 12,534 files discovered...</p>
                <p className="text-gray-500">[14:24:09] Initializing integrity checks on secure channel...</p>
                <p className="text-gray-500">[14:24:12] Tunneling file: db_dump.sql (1.4 GB) - <span className="text-primary">[VERIFYING]</span></p>
                <p className="text-green-400">[14:24:18] Verified ✓ db_dump.sql</p>
                <p className="text-gray-500">[14:24:20] Transfer progress: 14 / 12,534 files. Speed: 168 MB/s</p>
                <p className="text-gray-500">[14:24:25] Connecting to Google backbone node...</p>
                <p className="text-blue-400">[14:24:29] Token refreshed successfully.</p>
                <p className="text-gray-300 animate-pulse">[14:24:32] Listening for cloud network events... _</p>
              </div>
              <div className="border-t border-white/[0.05] pt-4.5 flex justify-between items-center text-xs text-gray-500 font-semibold">
                <span>Channel: gdrive://replicator-tunnel-01</span>
                <span>Telemetry Stream ACTIVE</span>
              </div>
            </TiltCard>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-[22px] font-black text-white uppercase font-mono">System Settings</h2>
              <p className="text-sm text-gray-400 font-semibold uppercase font-mono tracking-wider mt-0.5">Optimize your ZeroNet workspace parameters</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <TiltCard className="space-y-6">
                <h3 className="text-lg font-bold text-white">Pipeline Optimization</h3>
                <div className="space-y-4 font-semibold">
                  <div>
                    <label className="text-sm text-gray-400 font-bold uppercase tracking-wider block mb-2 font-mono">Parallel Stream Limit</label>
                    <input type="range" min="1" max="64" defaultValue="24" className="w-full accent-primary bg-black/40 h-2 rounded-lg" />
                    <div className="flex justify-between text-xs text-gray-500 mt-1 font-mono">
                      <span>1 stream</span>
                      <span className="font-bold text-primary">24 active streams</span>
                      <span>64 streams</span>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm text-gray-400 font-bold uppercase tracking-wider block mb-2 font-mono">Integrity Verification Level</label>
                    <select className="w-full bg-black/40 border border-white/[0.08] rounded-xl px-4 py-3 text-white text-base focus:outline-none focus:border-primary/50">
                      <option>Hash Checksum MD5 (Recommended)</option>
                      <option>Full Byte-by-Byte validation</option>
                      <option>Quick metadata validation</option>
                    </select>
                  </div>
                </div>
              </TiltCard>

              <TiltCard className="space-y-6">
                <h3 className="text-lg font-bold text-white">Account Workspace</h3>
                <div className="space-y-4">
                  <div>
                    <p className="text-sm text-gray-400 font-bold uppercase tracking-wider font-mono">Storage Tier</p>
                    <p className="text-2xl font-black text-white mt-1">PREMIUM PLAN</p>
                    <p className="text-xs text-gray-500 mt-1 font-semibold leading-relaxed">Allows unlimited parallel transfer streams and high throughput channels.</p>
                  </div>
                  <div>
                    <button className="px-5 py-3 bg-white hover:bg-gray-200 text-black font-bold rounded-xl text-base transition-colors">
                      Manage Billing Plan
                    </button>
                  </div>
                </div>
              </TiltCard>
            </div>
          </div>
        )}

      </div>

      {/* Destination Login Modal */}
      <AnimatePresence>
        {showMigrate && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4"
            onClick={(e) => { if (e.target === e.currentTarget) setShowMigrate(false) }}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 20 }}
              className="bg-[#0d0e12] border border-white/[0.08] w-full max-w-xl rounded-3xl p-10 shadow-2xl relative"
            >
              {connectionsLoading ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-4">
                  <Loader2 className="w-10 h-10 animate-spin text-primary" />
                  <p className="text-base text-gray-400 font-mono">Loading connected accounts...</p>
                </div>
              ) : destConnected ? (
                <div className="text-center space-y-6">
                  <div className="w-20 h-20 bg-green-500/10 border border-green-500/20 text-success rounded-full flex items-center justify-center mx-auto shadow-md">
                    <CheckCircle2 className="w-10 h-10 text-green-400" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-2xl font-bold text-white">Destination Connected!</h2>
                    <p className="text-gray-400 text-base">Both accounts are successfully linked. Replicator pipeline ready.</p>
                  </div>
                  <button onClick={() => handleDestConnected()} disabled={startingMigration}
                    className="w-full bg-primary hover:bg-blue-600 text-white py-4 rounded-xl font-bold transition-all flex items-center justify-center gap-2 text-base hover:scale-[1.02] shadow-lg shadow-blue-500/10">
                    {startingMigration ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                    {startingMigration ? 'Starting Migration...' : 'Continue to Progress'}
                  </button>
                </div>
              ) : connections.length > 0 ? (
                <div className="space-y-8">
                  <div className="flex items-center justify-between">
                    <div className="space-y-1">
                      <h2 className="text-2xl font-extrabold text-white">Choose Destination</h2>
                      <p className="text-sm text-gray-400">Select a previously connected account or link a new one.</p>
                    </div>
                    <button onClick={() => setShowMigrate(false)} className="p-2.5 rounded-xl hover:bg-white/[0.03] text-gray-400 hover:text-white transition-colors">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  
                  <div className="space-y-3.5 max-h-72 overflow-y-auto pr-1">
                    {connections.map((conn) => (
                      <button
                        key={conn.id}
                        onClick={() => handleDestConnected(conn.id)}
                        disabled={startingMigration}
                        className="w-full flex items-center justify-between p-4 bg-white/[0.01] border border-white/[0.06] rounded-2xl hover:border-primary/50 hover:bg-white/[0.02] text-left transition-all group disabled:opacity-50"
                      >
                        <div className="flex items-center gap-4">
                          {conn.picture_url ? (
                            <img
                              src={conn.picture_url}
                              alt={conn.google_name}
                              className="w-10 h-10 rounded-full object-cover border border-white/10 shadow-sm"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-blue-500/20 text-primary flex items-center justify-center font-extrabold text-sm border border-blue-500/30">
                              {(conn.google_name || conn.google_email || '?')[0].toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-gray-200 text-base group-hover:text-primary transition-colors">{conn.google_name}</p>
                            <p className="text-gray-500 text-xs mt-0.5">{conn.google_email}</p>
                          </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-gray-500 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                      </button>
                    ))}
                  </div>

                  <div className="relative flex py-2 items-center">
                    <div className="flex-grow border-t border-white/[0.05]"></div>
                    <span className="flex-shrink mx-4 text-gray-500 text-xs font-bold uppercase tracking-wider font-mono">Or</span>
                    <div className="flex-grow border-t border-white/[0.05]"></div>
                  </div>

                  <div className="space-y-4">
                    <div className="p-1 bg-white/[0.01] border border-white/[0.04] rounded-2xl">
                      <GoogleLoginButton endpoint="/destinationlogin" label="Connect Another Account" onSuccess={(u) => {
                        if (u?.google_account_id) setNewDestAccountId(u.google_account_id)
                        setDestConnected(true)
                      }} />
                    </div>
                    <p className="text-center text-xs text-gray-500 leading-relaxed">Add a new destination Google account to duplicate your selected files into.</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-8">
                    <div className="space-y-1">
                      <h2 className="text-2xl font-extrabold text-white">Connect Destination</h2>
                      <p className="text-sm text-gray-400">Choose the destination Google account to duplicate files into.</p>
                    </div>
                    <button onClick={() => setShowMigrate(false)} className="p-2.5 rounded-xl hover:bg-white/[0.03] text-gray-400 hover:text-white transition-colors">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="bg-white/[0.01] border border-white/[0.04] rounded-2xl p-5 flex items-center gap-4 mb-8 text-base">
                    <div className="p-2.5 bg-blue-500/10 rounded-xl text-primary flex-shrink-0">
                      <HardDrive className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-white text-base">Source Account</p>
                      <p className="text-gray-400 text-sm truncate mt-0.5">{user.email}</p>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-600 flex-shrink-0 mx-1" />
                    <div>
                      <p className="font-bold text-gray-500 text-base">Destination</p>
                      <p className="text-gray-600 text-sm mt-0.5">Not linked</p>
                    </div>
                  </div>
                  <div className="p-1 bg-white/[0.01] border border-white/[0.04] rounded-2xl">
                    <GoogleLoginButton endpoint="/destinationlogin" label="Connect Destination Account" onSuccess={(u) => {
                      if (u?.google_account_id) setNewDestAccountId(u.google_account_id)
                      setDestConnected(true)
                    }} />
                  </div>
                  <p className="text-center text-xs text-gray-500 mt-4 leading-relaxed">This connected destination account will host the replicated copy of your files.</p>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  )
}
