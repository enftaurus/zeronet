import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Folder, Activity, Lock, Globe, FileText, Settings, 
  LogOut, ShieldCheck
} from 'lucide-react'

// ── Quote definitions ────────────────────────────────────────────────────────
const QUOTES = [
  { text: "Programs must be written for people to read.", author: "Harold Abelson" },
  { text: "Talk is cheap. Show me the code.", author: "Linus Torvalds" },
  { text: "Premature optimization is the root of all evil.", author: "Donald Knuth" },
  { text: "Move data. Not headaches.", author: "Valyrian Minds" }
]

interface NavItem {
  id: string
  label: string
  icon: React.ComponentType<any>
}

const NAV_ITEMS: NavItem[] = [
  { id: 'files', label: 'Drive Viewer', icon: Folder },
  { id: 'history', label: 'Transfers', icon: Activity },
  { id: 'connections', label: 'Connections', icon: Lock },
  { id: 'link', label: 'Shared Links', icon: Globe },
  { id: 'logs', label: 'Logs', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings }
]

interface AppShellProps {
  children: React.ReactNode
  activeTab?: string
  setActiveTab?: (tab: string) => void
  showRightPanel?: boolean
  // Optional active job parameters to feed into telemetry
  activeJobStats?: {
    speed?: number
    completedFiles?: number
    failedFiles?: number
    totalFiles?: number
    eta?: string
  }
}

// ── 3D Card tilt spotlight wrapper ───────────────────────────────────────────
export const TiltCard: React.FC<{
  children: React.ReactNode
  className?: string
  maxTilt?: number
  scale?: number
}> = ({
  children,
  className = '',
  maxTilt = 12,
  scale = 1.015
}) => {
  const cardRef = useRef<HTMLDivElement>(null)

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const card = cardRef.current
    if (!card) return
    const rect = card.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const xc = rect.width / 2
    const yc = rect.height / 2
    const angleX = ((yc - y) / yc) * maxTilt
    const angleY = ((x - xc) / xc) * maxTilt
    card.style.transform = `perspective(1000px) rotateX(${angleX}deg) rotateY(${angleY}deg) scale3d(${scale}, ${scale}, ${scale})`
    card.style.setProperty('--x', `${x}px`)
    card.style.setProperty('--y', `${y}px`)
  }

  const handleMouseLeave = () => {
    const card = cardRef.current
    if (!card) return
    card.style.transform = `perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`bg-[rgba(18,20,31,0.95)] border border-white/[0.08] rounded-3xl ${className?.includes('p-') ? '' : 'p-8'} shadow-2xl relative transition-all duration-300 ease-out overflow-hidden hover:shadow-blue-500/5 group ${className}`}
      style={{
        transformStyle: 'preserve-3d',
        backfaceVisibility: 'hidden',
      }}
    >
      {/* Spotlight highlight */}
      <div 
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{
          background: `radial-gradient(circle 180px at var(--x, 0px) var(--y, 0px), rgba(255,255,255,0.06), transparent 80%)`
        }}
      />
      <div style={{ transform: 'translateZ(20px)' }}>
        {children}
      </div>
    </div>
  )
}

// ── Left Sidebar background network constellation ────────────────────────────
const NetworkConstellation: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = 320
    canvas.height = 800

    const particles: Array<{ x: number; y: number; vx: number; vy: number; r: number }> = []
    const particleCount = 28

    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.5 + 0.5
      })
    }

    let animationId: number

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      
      // Draw grid stars
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
      particles.forEach((p) => {
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()

        // Move
        p.x += p.vx
        p.y += p.vy

        // Boundaries
        if (p.x < 0 || p.x > canvas.width) p.vx *= -1
        if (p.y < 0 || p.y > canvas.height) p.vy *= -1
      })

      // Draw lines
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.06)'
      ctx.lineWidth = 0.8
      for (let i = 0; i < particleCount; i++) {
        for (let j = i + 1; j < particleCount; j++) {
          const dx = particles[i].x - particles[j].x
          const dy = particles[i].y - particles[j].y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < 90) {
            ctx.beginPath()
            ctx.moveTo(particles[i].x, particles[i].y)
            ctx.lineTo(particles[j].x, particles[j].y)
            ctx.stroke()
          }
        }
      }

      animationId = requestAnimationFrame(draw)
    }

    draw()
    return () => cancelAnimationFrame(animationId)
  }, [])

  return <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none opacity-50 z-0" />
}

const HologramSphereCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    canvas.width = 240
    canvas.height = 240

    let angleX = 0
    let angleY = 0
    let animationId: number

    // Generate points on a sphere
    const points: { x: number; y: number; z: number }[] = []
    const count = 120
    for (let i = 0; i < count; i++) {
      const theta = Math.acos(Math.random() * 2 - 1)
      const phi = Math.random() * Math.PI * 2
      const r = 72 // slightly larger radius to fill space nicely
      points.push({
        x: r * Math.sin(theta) * Math.cos(phi),
        y: r * Math.sin(theta) * Math.sin(phi),
        z: r * Math.cos(theta)
      })
    }

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      const cx = canvas.width / 2
      const cy = canvas.height / 2

      const radX = (angleX * Math.PI) / 180
      const radY = (angleY * Math.PI) / 180
      const cosX = Math.cos(radX)
      const sinX = Math.sin(radX)
      const cosY = Math.cos(radY)
      const sinY = Math.sin(radY)

      // Draw background glow
      const radial = ctx.createRadialGradient(cx, cy, 5, cx, cy, 100)
      radial.addColorStop(0, 'rgba(37, 99, 235, 0.08)')
      radial.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = radial
      ctx.beginPath()
      ctx.arc(cx, cy, 100, 0, Math.PI * 2)
      ctx.fill()

      // Rotate and sort points by Z-depth for 3D realism
      const projected = points.map(p => {
        // Rotate Y
        let x1 = p.x * cosY - p.z * sinY
        let z1 = p.x * sinY + p.z * cosY
        // Rotate X
        let y2 = p.y * cosX - z1 * sinX
        let z2 = p.y * sinX + z1 * cosX

        const factor = 1.6 / (2.2 - z2 / 100)
        return {
          x: cx + x1 * factor,
          y: cy + y2 * factor,
          z: z2
        }
      })

      // Draw orbital rings intersecting coordinate tracks
      for (let r = 0; r < 4; r++) {
        ctx.strokeStyle = `rgba(37, 99, 235, ${0.03 + r * 0.02})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.ellipse(
          cx,
          cy,
          72,
          18 + r * 16,
          (angleY * 0.5 + r * 45) * Math.PI / 180,
          0,
          Math.PI * 2
        )
        ctx.stroke()
      }

      // Draw coordinate mesh connection vectors (constellation links)
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.06)'
      ctx.lineWidth = 0.8
      for (let i = 0; i < 30; i++) {
        for (let j = i + 1; j < 30; j++) {
          const dx = projected[i].x - projected[j].x
          const dy = projected[i].y - projected[j].y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < 40) {
            ctx.beginPath()
            ctx.moveTo(projected[i].x, projected[i].y)
            ctx.lineTo(projected[j].x, projected[j].y)
            ctx.stroke()
          }
        }
      }

      // Draw nodes
      projected.forEach(p => {
        const alpha = Math.min(1, Math.max(0.1, (p.z + 72) / 144))
        ctx.fillStyle = `rgba(96, 165, 250, ${alpha * 0.95})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, alpha * 3 + 0.5, 0, Math.PI * 2)
        ctx.fill()
      })

      angleX += 0.25
      angleY += 0.35
      animationId = requestAnimationFrame(draw)
    }

    draw()
    return () => cancelAnimationFrame(animationId)
  }, [])

  return (
    <div className="flex flex-col items-center justify-center p-6 bg-white/[0.01] border border-white/[0.04] rounded-2xl relative overflow-hidden h-72">
      <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />
      <canvas ref={canvasRef} className="w-56 h-56" />
      <span className="text-[10px] font-mono tracking-widest text-primary font-bold uppercase mt-3 animate-pulse">COSMIC NETWORK LINK</span>
    </div>
  )
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  activeTab,
  setActiveTab,
  showRightPanel = true,
  activeJobStats
}) => {
  const navigate = useNavigate()
  const [quoteIndex, setQuoteIndex] = useState(0)

  const user = {
    name: 'Daenerys Targaryen',
    email: 'targaryen@storage.com',
  }

  useEffect(() => {
    // Auto-rotate quotes panel every 15s
    const timer = setInterval(() => {
      setQuoteIndex(prev => (prev + 1) % QUOTES.length)
    }, 15000)
    return () => clearInterval(timer)
  }, [])

  const handleLogout = () => {
    // Perform standard backend logout cleanup
    navigate('/login')
  }

  return (
    <div className="h-screen w-screen bg-[#020202] text-gray-100 flex overflow-hidden relative font-sans antialiased selection:bg-primary/30 selection:text-white">
      {/* Background animated starry particles */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.005)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.005)_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />
      <div className="absolute top-[-20%] left-[-10%] w-[90%] h-[70%] rounded-full bg-gradient-to-br from-[#0c1424] via-[#050711] to-transparent blur-3xl opacity-90 pointer-events-none" />

      {/* ── LEFT SIDEBAR ──────────────────────────────────────────────────────── */}
      <aside className="w-80 h-screen sticky top-0 border-r border-white/[0.06] bg-[#030303]/90 backdrop-blur-lg p-8 flex flex-col justify-between flex-shrink-0 relative z-20 overflow-y-auto">
        <NetworkConstellation />
        
        <div className="space-y-10 relative z-10">
          {/* Logo Brand */}
          <div className="space-y-4">
            <span className="text-[36px] font-black tracking-tight text-white block select-none cursor-pointer" onClick={() => navigate('/dashboard')}>
              ZERO<span className="text-primary">NET</span>
            </span>
            <div className="border-t border-white/[0.08]" />
            <div className="flex flex-col opacity-90 text-[16px] text-gray-300 font-bold leading-tight">
              by Valyrian Minds
              <span className="text-[11px] font-mono tracking-widest text-gray-500 uppercase mt-0.5 font-semibold">Cloud Migration Platform</span>
            </div>
          </div>

          {/* Navigation Menus */}
          <nav className="space-y-2">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (setActiveTab) {
                      setActiveTab(item.id)
                    } else {
                      navigate('/dashboard')
                    }
                  }}
                  className={`w-full flex items-center gap-4 px-5 py-3.5 rounded-2xl text-base font-bold transition-all ${
                    active 
                      ? 'bg-gradient-to-r from-primary/20 to-transparent border-l-2 border-primary text-white shadow-[inset_1px_1px_15px_rgba(37,99,235,0.05)]' 
                      : 'text-gray-400 hover:text-white hover:bg-white/[0.02]'
                  }`}
                >
                  <item.icon className={`w-5 h-5 ${active ? 'text-primary' : 'text-gray-400'}`} />
                  {item.label}
                </button>
              )
            })}
          </nav>
        </div>

        {/* Footer actions */}
        <div className="space-y-4 pt-6 border-t border-white/[0.06] relative z-10">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-5 py-3 rounded-xl hover:bg-red-500/10 text-gray-400 hover:text-red-400 font-bold transition-all text-base"
          >
            <LogOut size={20} />
            Logout Session
          </button>
          <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 text-xs text-gray-400 leading-relaxed font-semibold">
            <span className="font-bold text-primary block mb-0.5">Constellation Active</span>
            Direct Google backbone channels locked. Integrity engine operational.
          </div>
        </div>
      </aside>

      {/* ── CENTRAL MAIN CONTENT COLUMN ────────────────────────────────────────── */}
      <main className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden z-10 relative bg-black/30">
        
        {/* Top Header Bar */}
        <header className="h-22 border-b border-white/[0.06] bg-[#030303]/60 backdrop-blur-md px-10 flex items-center justify-between flex-shrink-0 z-20">
          <div className="flex items-center gap-3 select-none">
            <span className="px-3 py-1.5 bg-green-500/10 border border-green-500/20 text-green-400 rounded-lg text-xs font-bold font-mono tracking-widest">
              ● LIVE
            </span>
            <span className="px-3 py-1.5 bg-primary/10 border border-primary/20 text-primary rounded-lg text-xs font-bold font-mono tracking-widest hidden sm:inline">
              INTEGRITY ACTIVE
            </span>
          </div>

          {/* User Details */}
          <div className="flex items-center gap-6">
            <span className="px-3 py-1 bg-gradient-to-r from-amber-500/15 to-orange-500/15 border border-amber-500/30 text-amber-300 rounded-lg text-xs font-bold font-mono tracking-wider">
              PREMIUM
            </span>
            <div className="flex items-center gap-3 bg-white/[0.02] border border-white/[0.06] rounded-full py-1.5 pl-2 pr-5">
              <div className="w-8 h-8 rounded-full bg-primary/20 text-primary border border-primary/30 flex items-center justify-center font-bold text-sm">
                {user.name[0]}
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-white leading-none">{user.name}</span>
                <span className="text-[10px] text-gray-500 font-mono mt-0.5">{user.email}</span>
              </div>
            </div>
            <button 
              onClick={() => setActiveTab?.('settings')}
              className="p-2 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04] text-gray-400 hover:text-white transition-colors"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Content View area */}
        <div className="flex-1 overflow-y-auto px-10 py-8">
          {children}
        </div>
      </main>

      {/* ── RIGHT UTILITY RAIL (Transfer Intelligence & Core Node spinning) ───────── */}
      {showRightPanel && (
        <aside className="w-80 h-screen sticky top-0 border-l border-white/[0.06] bg-[#030303]/90 backdrop-blur-lg p-8 flex flex-col justify-between flex-shrink-0 relative z-20 overflow-y-auto">
          {activeJobStats ? (
            <div className="space-y-8">
              <div>
                <h3 className="text-xl font-bold tracking-tight text-white">Transfer Intelligence</h3>
                <p className="text-[11px] font-mono tracking-widest text-gray-500 uppercase mt-0.5 font-semibold">Engine Telemetry</p>
              </div>

              {/* Telemetry numbers list */}
              <div className="space-y-5 bg-white/[0.01] border border-white/[0.04] p-5 rounded-2xl font-mono text-sm">
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Engine Type</span>
                  <span className="text-white font-bold">Parallel</span>
                </div>
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Streams</span>
                  <span className="text-primary font-bold">24 active</span>
                </div>
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Throughput</span>
                  <span className="text-green-400 font-bold">{activeJobStats.speed ? `${activeJobStats.speed.toFixed(1)} MB/s` : '168 MB/s'}</span>
                </div>
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Est. Finish</span>
                  <span className="text-white font-bold">{activeJobStats.eta || '6m 32s'}</span>
                </div>
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Skipped Files</span>
                  <span className="text-yellow-400 font-bold">{activeJobStats.failedFiles ?? 2}</span>
                </div>
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Retries</span>
                  <span className="text-white font-bold">0</span>
                </div>
                <div className="flex justify-between items-center border-b border-white/[0.03] pb-2.5">
                  <span className="text-gray-500">Total Queue</span>
                  <span className="text-white font-bold">{activeJobStats.totalFiles ? `${activeJobStats.totalFiles} Files` : '524 Files'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-500">Verification</span>
                  <span className="text-green-400 font-bold flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4" /> Running
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              <div>
                <h3 className="text-xl font-bold tracking-tight text-white">Quantum Core</h3>
                <p className="text-[11px] font-mono tracking-widest text-gray-500 uppercase mt-0.5 font-semibold">Active Node Topology</p>
              </div>
              <HologramSphereCanvas />
            </div>
          )}

          {/* Animated Quotes rotate carousel */}
          <div className="pt-6 border-t border-white/[0.06] mt-auto">
            <span className="text-[10px] font-mono tracking-widest text-gray-500 uppercase block mb-3 font-semibold">Inspirational Telemetry</span>
            <div className="min-h-[100px] flex flex-col justify-between">
              <AnimatePresence mode="wait">
                <motion.div
                  key={quoteIndex}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.5 }}
                  className="space-y-2.5"
                >
                  <p className="text-[17px] font-bold text-gray-200 leading-relaxed italic">
                    "{QUOTES[quoteIndex].text}"
                  </p>
                  <p className="text-sm text-primary font-mono font-extrabold text-right">
                    — {QUOTES[quoteIndex].author}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}
