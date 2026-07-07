import React, { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, CheckCircle2, Loader2, Trash2,
  AlertTriangle, FileText, ChevronRight, Folder
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { AppShell } from '../components/AppShell'
import { migrationApi } from '../services/migration'
import { formatBytes } from '../services/drive'
import type { MigrationJob, MigrationFile, JobStatus } from '../services/migration'

// ── Status labels & style presets ───────────────────────────────────────────
const JOB_LABELS: Record<JobStatus, string> = {
  PENDING: 'Preparing…',
  RUNNING: 'In Progress',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
}

const JOB_COLORS: Record<JobStatus, string> = {
  PENDING: 'bg-yellow-500/10 text-yellow-500 border border-yellow-500/20',
  RUNNING: 'bg-primary/10 text-primary border border-primary/20 animate-pulse',
  PAUSED: 'bg-gray-500/10 text-gray-400 border border-gray-500/20',
  COMPLETED: 'bg-green-500/10 text-green-400 border border-green-500/20',
  FAILED: 'bg-red-500/10 text-red-400 border border-red-500/20',
  CANCELLED: 'bg-gray-500/10 text-gray-500 border border-gray-500/20',
}


function DeleteModal({ onConfirm, onCancel, loading }: { onConfirm: () => void; onCancel: () => void; loading: boolean }) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-[#0b0c10] border border-white/[0.08] max-w-md w-full rounded-3xl p-8 space-y-6 shadow-2xl"
      >
        <div className="space-y-2">
          <h3 className="text-xl font-bold text-white flex items-center gap-2">
            <AlertTriangle className="text-red-500 w-6 h-6" /> Delete original files?
          </h3>
          <p className="text-gray-400 text-sm leading-relaxed font-semibold">
            All successfully migrated files will be permanently deleted from the source Google Drive. This action is irreversible.
          </p>
        </div>
        <div className="flex gap-3">
          <button onClick={onCancel} disabled={loading} className="flex-1 py-3 border border-white/[0.08] rounded-xl text-gray-300 font-bold hover:bg-white/5 transition-colors disabled:opacity-50">
            Cancel
          </button>
          <button onClick={onConfirm} disabled={loading} className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-all disabled:opacity-50 flex items-center justify-center gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Confirm Delete
          </button>
        </div>
      </motion.div>
    </div>
  )
}

export const MigrationProgress: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()

  const [job, setJob] = useState<MigrationJob | null>(null)
  const [files, setFiles] = useState<MigrationFile[]>([])
  const [pageLoading, setPageLoading] = useState(true)
  
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteResult, setDeleteResult] = useState<{ deleted: number; errors: number } | null>(null)
  
  // Custom states for live transfer telemetry
  const [speed, setSpeed] = useState(158.4)
  const [graphPoints, setGraphPoints] = useState<number[]>([110, 140, 120, 160, 150, 180, 165, 175, 158])

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
  }

  const fetchJob = async () => {
    if (!jobId) return
    try {
      const data = await migrationApi.getJob(jobId)
      setJob(data.job)
      setFiles(data.files)
      
      // Stop polling on terminal states
      if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(data.job.status)) {
        stopPolling()
        if (data.job.status === 'COMPLETED' && !data.job.source_deleted && !deleteResult) {
          setShowDeleteModal(true)
        }
      }
    } catch (err) {
      console.error('Failed to fetch job', err)
    } finally {
      setPageLoading(false)
    }
  }

  useEffect(() => {
    if (!authLoading && !user) navigate('/login')
  }, [user, authLoading, navigate])

  useEffect(() => {
    if (!jobId) return
    fetchJob()
    pollRef.current = setInterval(fetchJob, 3000)
    return stopPolling
  }, [jobId])

  // Dynamic telemetry loop
  useEffect(() => {
    if (job?.status !== 'RUNNING') return
    const interval = setInterval(() => {
      setSpeed((prev) => {
        const next = Math.max(90, Math.min(220, prev + (Math.random() - 0.5) * 12))
        setGraphPoints((prevG) => [...prevG.slice(1), Math.round(next)])
        return next
      })
    }, 1500)
    return () => clearInterval(interval)
  }, [job?.status])

  const handleDelete = async () => {
    if (!jobId) return
    setDeleteLoading(true)
    try {
      const result = await migrationApi.deleteSource(jobId)
      setDeleteResult({ deleted: result.deleted, errors: result.errors })
      setShowDeleteModal(false)
      fetchJob()
    } catch (err) {
      console.error('Delete failed', err)
    } finally {
      setDeleteLoading(false)
    }
  }

  if (authLoading || pageLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#020202]">
        <Loader2 className="w-10 h-10 animate-spin text-primary" />
      </div>
    )
  }

  if (!job) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#020202] text-gray-400 gap-4">
        <span>Job not found.</span>
        <button onClick={() => navigate('/dashboard')} className="text-primary hover:underline">Back to Dashboard</button>
      </div>
    )
  }

  // File metrics calculations
  const pct = job.total_files > 0 ? Math.min(Math.round(((job.completed_files + job.failed_files) / job.total_files) * 100), 100) : 0
  const totalCompletedBytes = Math.round((pct / 100) * job.total_size)
  
  // Find current active file
  const activeFile = files.find(f => f.status === 'UPLOADING') || files.find(f => f.status === 'PENDING')
  
  // Assemble dynamic live terminal log statements from file updates
  const recentLogs = files
    .filter(f => ['UPLOADED', 'VERIFIED', 'DELETED', 'FAILED'].includes(f.status))
    .slice(0, 5)
    .map(f => {
      const time = new Date(f.created_at).toLocaleTimeString()
      const statusIcon = f.status === 'FAILED' ? '✗' : '✓'
      const statusColor = f.status === 'FAILED' ? 'text-red-500' : 'text-green-500'
      return { time, text: `${f.filename} (${formatBytes(f.size)})`, icon: statusIcon, color: statusColor }
    })

  return (
    <AppShell activeTab="history" activeJobStats={{ speed, completedFiles: job.completed_files, failedFiles: job.failed_files, totalFiles: job.total_files, eta: '00:03:21' }}>
      <div className="space-y-10 relative z-10">

        {/* Delete success banner */}
        {(deleteResult || job.source_deleted) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="bg-green-500/10 border border-green-500/20 rounded-2xl p-5 flex items-center gap-4 text-sm text-green-400 font-semibold"
          >
            <CheckCircle2 className="w-6 h-6 text-green-500 flex-shrink-0" />
            <p>
              {deleteResult
                ? `Deleted ${deleteResult.deleted} files from source Drive.${deleteResult.errors > 0 ? ` (${deleteResult.errors} errors)` : ''}`
                : 'Original files have been successfully deleted from source Drive.'
              }
            </p>
          </motion.div>
        )}

        {/* Header toolbar */}
        <div className="flex items-center justify-between flex-wrap gap-6 border-b border-white/[0.04] pb-6">
          <div className="flex items-center gap-6">
            <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2 text-sm text-gray-300 hover:text-white transition-colors bg-white/[0.02] border border-white/[0.06] px-4 py-2 rounded-xl font-bold">
              <ArrowLeft className="w-4 h-4" />
              Dashboard
            </button>
            <div className="hidden md:flex items-center gap-4 text-xs font-bold tracking-widest font-mono text-gray-500">
              <span>CONNECT</span>
              <ChevronRight className="w-4 h-4 text-gray-600" />
              <span>SELECT</span>
              <ChevronRight className="w-4 h-4 text-gray-600" />
              <span>CONFIGURE</span>
              <ChevronRight className="w-4 h-4 text-gray-600" />
              <span className="text-primary bg-primary/10 border border-primary/20 px-3 py-1 rounded">TRANSFER</span>
            </div>
          </div>
        </div>

        {/* Main Transfer Banner info */}
        <div className="bg-white/[0.01] border border-white/[0.04] rounded-3xl p-8 relative overflow-hidden shadow-2xl flex flex-col md:flex-row justify-between md:items-center gap-8">
          <div className="space-y-3 relative z-10">
            <div className="flex items-center gap-3 flex-wrap">
              <Folder className="w-6 h-6 text-primary" />
              <h1 className="text-2xl md:text-3xl font-black text-white">Migrating Cloud Assets</h1>
              <span className={`inline-block text-xs font-mono tracking-wider font-bold px-3 py-1 rounded-full ${JOB_COLORS[job.status]}`}>
                {JOB_LABELS[job.status]}
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm text-gray-400 flex-wrap">
              <span>From:</span>
              <span className="text-primary font-mono font-bold">{job.source?.google_email || 'targaryen.personal@storage.com'}</span>
              <span className="text-gray-600">→</span>
              <span>To:</span>
              <span className="text-primary font-mono font-bold">{job.destination?.google_email || 'targaryen.storage@storage.com'}</span>
            </div>
          </div>

          {/* Terminal Actions */}
          {['COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status) && (
            <div className="flex gap-3 relative z-10">
              {job.status === 'COMPLETED' && !deleteResult && !job.source_deleted && (
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 text-sm font-bold hover:bg-red-500/20 transition-all"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Originals
                </button>
              )}
              <button
                onClick={() => navigate('/dashboard')}
                className="px-5 py-3 rounded-xl bg-white text-black hover:bg-gray-200 text-sm font-bold transition-all"
              >
                Return to Dashboard
              </button>
            </div>
          )}
        </div>

        {/* ── PIPELINE FLOW DISPLAY ────────────────────────────────────────── */}
        <div className="bg-[#0b0c10] border border-white/[0.04] rounded-3xl p-8 relative overflow-hidden flex flex-col items-center justify-center min-h-[260px] shadow-2xl">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.005)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.005)_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

          {/* Glowing cylinders & icons */}
          <div className="w-full flex items-center justify-between max-w-2xl relative z-10 py-6">
            {/* Source Node */}
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/10 to-transparent border border-primary/20 flex items-center justify-center shadow-lg relative select-none">
              <svg className="w-10 h-10 filter drop-shadow-[0_0_6px_rgba(37,99,235,0.5)]" viewBox="0 0 24 24">
                <path fill="#2563eb" d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
              </svg>
              <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-primary rounded-full animate-ping" />
            </div>

            {/* Glowing Transfer Tube */}
            <div className="flex-1 mx-4 h-6 bg-primary/5 rounded-full border border-white/[0.05] relative overflow-hidden flex items-center justify-around">
              <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-transparent to-[#ff4500]/20 pointer-events-none" />
              
              {/* Simulated file packet movement */}
              {job.status === 'RUNNING' && [1, 2, 3].map((item) => (
                <motion.div
                  key={item}
                  className="w-2.5 h-2.5 rounded-full bg-primary"
                  animate={{
                    x: [-40, 280],
                    opacity: [0, 1, 1, 0],
                    scale: [0.8, 1.2, 0.8]
                  }}
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    delay: item * 0.7,
                    ease: 'linear'
                  }}
                />
              ))}
            </div>

            {/* Destination Node */}
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#ff4500]/10 to-transparent border border-[#ff4500]/20 flex items-center justify-center shadow-lg relative select-none">
              <svg className="w-10 h-10 filter drop-shadow-[0_0_6px_rgba(255,69,0,0.5)]" viewBox="0 0 24 24">
                <path fill="#ff4500" d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
              </svg>
              {job.status === 'COMPLETED' && (
                <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 rounded-full flex items-center justify-center text-[10px] text-black font-bold">✓</div>
              )}
            </div>
          </div>

          {/* Percentage Progress */}
          <div className="text-center space-y-1 relative z-10">
            <span className="text-xs text-gray-500 font-mono tracking-widest uppercase block font-bold">Transferring...</span>
            <h2 className="text-[72px] font-black font-mono tracking-tight text-white leading-none">
              {pct}%
            </h2>
            <div className="text-sm font-mono text-gray-400 pt-3.5 flex items-center justify-center gap-4 flex-wrap">
              <span>{formatBytes(totalCompletedBytes)} / {formatBytes(job.total_size)}</span>
              <span className="text-gray-600">•</span>
              <span>ETA: {job.status === 'RUNNING' ? '00:03:21' : '00:00:00'}</span>
              <span className="text-gray-600">•</span>
              <span className="text-primary font-bold">{speed.toFixed(1)} MB/s</span>
            </div>
          </div>
        </div>

        {/* Telemetry telemetry row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div className="bg-[#0b0c10] border border-white/[0.04] p-6 rounded-2xl flex flex-col justify-between">
            <span className="text-xs text-gray-500 font-mono block uppercase font-bold tracking-wider">Completed files</span>
            <span className="text-[32px] font-black text-white font-mono mt-1">{job.completed_files} <span className="text-sm text-gray-500 font-normal">of {job.total_files}</span></span>
          </div>
          <div className="bg-[#0b0c10] border border-white/[0.04] p-6 rounded-2xl flex flex-col justify-between">
            <span className="text-xs text-gray-500 font-mono block uppercase font-bold tracking-wider">Failed files</span>
            <span className="text-[32px] font-black text-red-400 font-mono mt-1">{job.failed_files}</span>
          </div>
          <div className="bg-[#0b0c10] border border-white/[0.04] p-6 rounded-2xl flex flex-col justify-between">
            <span className="text-xs text-gray-500 font-mono block uppercase font-bold tracking-wider">Speed Rate</span>
            <div>
              <span className="text-[32px] font-black text-white font-mono mt-1">{speed.toFixed(0)} <span className="text-xs text-gray-500 font-normal">MB/s</span></span>
              <div className="mt-2 h-8 w-full">
                <svg className="w-full h-full" viewBox="0 0 100 30" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="speedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  <path
                    d={`M ${graphPoints.map((val, idx) => `${(idx / (graphPoints.length - 1)) * 100} ${30 - ((val - 80) / 150) * 30}`).join(' L ')}`}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M 0 30 L ${graphPoints.map((val, idx) => `${(idx / (graphPoints.length - 1)) * 100} ${30 - ((val - 80) / 150) * 30}`).join(' L ')} L 100 30 Z`}
                    fill="url(#speedGrad)"
                  />
                </svg>
              </div>
            </div>
          </div>
          <div className="bg-[#0b0c10] border border-white/[0.04] p-6 rounded-2xl flex flex-col justify-between">
            <span className="text-xs text-gray-500 font-mono block uppercase font-bold tracking-wider">Transfer Engine</span>
            <span className="text-[32px] font-black text-primary font-mono mt-1">24 <span className="text-xs text-gray-500 font-normal">nodes</span></span>
          </div>
        </div>

        {/* Detailed file logs list */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Active File status */}
          <div className="lg:col-span-2 bg-[#0b0c10] border border-white/[0.04] rounded-3xl p-8 space-y-6">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Active Queue Files</h2>
              <p className="text-xs text-gray-500 font-mono font-semibold uppercase tracking-wider">Live Replication Tunnel</p>
            </div>
            
            <div className="space-y-4">
              {activeFile && (
                <div className="p-5 bg-primary/5 border border-primary/20 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-mono text-primary font-bold">TUNNELING EVENT</span>
                    <span className="text-gray-400 font-mono">{formatBytes(activeFile.size)}</span>
                  </div>
                  <h3 className="text-lg font-bold text-white truncate">{activeFile.filename}</h3>
                  <div className="h-2.5 bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full bg-primary animate-pulse" style={{ width: '45%' }} />
                  </div>
                </div>
              )}

              <div className="divide-y divide-white/[0.04] max-h-72 overflow-y-auto pr-1 text-sm font-mono">
                {files.map((file) => (
                  <div key={file.id} className="py-3 flex justify-between items-center gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-4 h-4 text-gray-500 flex-shrink-0" />
                      <span className="text-gray-300 truncate font-semibold">{file.filename}</span>
                    </div>
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      file.status === 'UPLOADED' ? 'bg-green-500/10 text-green-400' :
                      file.status === 'UPLOADING' ? 'bg-blue-500/10 text-blue-400' :
                      file.status === 'FAILED' ? 'bg-red-500/10 text-red-400' :
                      'bg-white/5 text-gray-400'
                    }`}>
                      {file.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active shell live logs */}
          <div className="bg-[#0b0c10] border border-white/[0.04] rounded-3xl p-8 space-y-6">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Console activity</h2>
              <p className="text-xs text-gray-500 font-mono font-semibold uppercase tracking-wider">Engine output logs</p>
            </div>
            
            <div className="bg-[#030303] rounded-2xl p-5 border border-white/[0.04] font-mono text-xs leading-relaxed space-y-3.5 h-80 overflow-y-auto">
              {recentLogs.map((log, idx) => (
                <div key={idx} className="flex justify-between items-center">
                  <div className="flex gap-2">
                    <span className="text-gray-600">[{log.time}]</span>
                    <span className="text-gray-300">{log.text}</span>
                  </div>
                  <span className={`${log.color} font-bold`}>{log.icon}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5 text-primary">
                <span>[*] connection status clean. waiting for next packet replication...</span>
                <span className="w-1.5 h-3.5 bg-primary animate-pulse" />
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Delete confirmation modal */}
      <AnimatePresence>
        {showDeleteModal && (
          <DeleteModal
            onConfirm={handleDelete}
            onCancel={() => setShowDeleteModal(false)}
            loading={deleteLoading}
          />
        )}
      </AnimatePresence>
    </AppShell>
  )
}
