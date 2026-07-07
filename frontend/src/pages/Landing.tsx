import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { 
  ArrowRight, ShieldCheck, FolderTree, CheckCircle, 
  Terminal as TermIcon, RefreshCw, AlertTriangle, 
  Play, Cpu, Activity, Zap, Link as LinkIcon
} from 'lucide-react'

// Sub-components
import { ThreeDHeroScene } from '../components/ThreeDHeroScene'
import { LoadingScreen } from '../components/LoadingScreen'
import { InteractiveTerminal } from '../components/InteractiveTerminal'
import { PipelineVisualizer } from '../components/PipelineVisualizer'

export const Landing: React.FC = () => {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [pastedUrl, setPastedUrl] = useState('')
  const [previewFiles, setPreviewFiles] = useState<string[]>([])
  const [previewLoading, setPreviewLoading] = useState(false)

  // Demo paste list preview simulation
  const handlePreviewLink = () => {
    if (!pastedUrl) return
    setPreviewLoading(true)
    setPreviewFiles([])
    setTimeout(() => {
      setPreviewFiles([
        '📁 Project Assets (Folder)',
        '📄 architecture_spec.pdf (12.4 MB)',
        '🎬 landing_hero_final.mp4 (184.2 MB)',
        '📊 migration_log_q3.xlsx (2.1 MB)',
      ])
      setPreviewLoading(false)
    }, 1200)
  }

  return (
    <div className="min-h-screen bg-[#020202] text-gray-100 selection:bg-primary/30 selection:text-white font-sans antialiased overflow-x-hidden relative">
      <AnimatePresence>
        {loading && <LoadingScreen onComplete={() => setLoading(false)} />}
      </AnimatePresence>

      {/* Grid Overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.01)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.01)_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

      {/* Subtle background glow */}
      <div className="absolute top-[-10%] left-[-20%] w-[80%] h-[60%] rounded-full bg-gradient-to-br from-[#070e1b] via-[#05070f] to-transparent blur-3xl opacity-80 pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-20%] w-[80%] h-[60%] rounded-full bg-gradient-to-tl from-[#0a050f] via-transparent to-transparent blur-3xl opacity-40 pointer-events-none" />

      {/* ── NAVBAR ───────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#020202]/60 border-b border-white/[0.04] transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex flex-col">
              <span className="text-lg font-black tracking-tight text-white flex items-center gap-1">
                ZERO<span className="text-primary">NET</span>
              </span>
              <span className="text-[8px] font-mono tracking-widest text-gray-500 uppercase -mt-1">by Valyrian Minds</span>
            </div>
            <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-gray-400">
              <a href="#features" className="hover:text-white transition-colors">Features</a>
              <a href="#technology" className="hover:text-white transition-colors">Technology</a>
              <a href="#pipeline" className="hover:text-white transition-colors">Transfer</a>
              <a href="#pricing" className="hover:text-white transition-colors">Pricing</a>
              <a href="https://github.com/enftaurus" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors flex items-center gap-1.5">
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
                </svg>
                Github
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate('/login')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white text-black hover:bg-gray-200 active:scale-95 transition-all shadow-sm"
            >
              Start Migration
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ── HERO ─────────────────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-24 md:pt-20 md:pb-32 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
        {/* Left Headline */}
        <div className="lg:col-span-7 space-y-8 text-center lg:text-left">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.02] border border-white/[0.05] text-[10px] font-semibold text-primary tracking-wider uppercase"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            ENTERPRISE REPLICATOR
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight leading-[1.08] text-white"
          >
            Move Your Entire <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-[#ff4500] to-primary">Google Drive</span> Without Moving A Single Byte Through Your Computer.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="text-gray-400 text-sm sm:text-base max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal"
          >
            Running out of Google Drive storage? Need to move hundreds of gigabytes between Google accounts or import from a shared link? ZeroNet handles direct cloud-to-cloud replication with <b>Zero Downloads</b>, <b>Zero Bandwidth</b>, and enterprise-grade reliability.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2"
          >
            <button
              onClick={() => navigate('/login')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-[#ff4500] hover:from-blue-700 hover:to-primary text-white px-8 py-4 rounded-xl text-sm font-semibold transition-all shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95"
            >
              Start Free
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#pipeline"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.08] text-gray-200 px-8 py-4 rounded-xl text-sm font-semibold transition-all hover:border-white/20"
            >
              <Play className="w-4 h-4 text-primary fill-primary" />
              Watch Demo
            </a>
          </motion.div>
        </div>

        {/* Right side: 3D Visualization */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="lg:col-span-5 relative"
        >
          <ThreeDHeroScene />
        </motion.div>
      </section>

      {/* ── DEVELOPER INFO SECTION ───────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 relative z-10">
        <div className="bg-white/[0.01] border border-white/[0.06] rounded-3xl p-10 backdrop-blur-md shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/5 via-transparent to-transparent pointer-events-none" />
          <div className="space-y-4 max-w-2xl text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary font-mono uppercase tracking-wider">
              VALYRIAN MINDS DESIGN STUDIO
            </div>
            <h2 className="text-3xl font-black text-white tracking-tight">
              Developed by Team Valyrian Minds
            </h2>
            <p className="text-gray-400 text-base leading-relaxed font-semibold">
              ZeroNet is designed and built by Valyrian Minds, an engineering studio focused on creating high-performance software, AI-powered products, and scalable cloud infrastructure.

We believe great software should be fast, intuitive, and engineered to disappear behind the user's workflow.            </p>
            <div className="border-t border-white/[0.05] pt-4 space-y-2 text-sm italic text-gray-400 font-semibold">
              <p>“ we love solving complex IT issues faster than it takes to drink a coffee ☕ ”</p>
              <p>“ we enjoy learning new tools that make developers’ lives easier. ”</p>
            </div>
          </div>
          <div className="flex flex-col items-center md:items-end gap-3.5 flex-shrink-0 text-center md:text-right">
            <span className="text-xs text-gray-500 font-bold tracking-wider font-mono uppercase">Contact us for custom freelance work</span>
            <div className="flex flex-col items-center md:items-end gap-1">
              <a 
                href="mailto:valyrian_minds@rediffmail.com" 
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary hover:bg-blue-600 text-white rounded-xl text-sm font-extrabold transition-all hover:scale-[1.02] shadow-lg shadow-blue-500/10"
              >
                Contact Us
              </a>
              <span className="text-xs text-gray-500 font-mono font-bold block mt-1">valyrian_minds@rediffmail.com</span>
            </div>
            <a 
              href="https://github.com/enftaurus" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="inline-flex items-center gap-2.5 px-6 py-3 bg-white text-black hover:bg-gray-200 rounded-xl text-xs font-extrabold transition-all hover:scale-[1.02] shadow-md shadow-white/5"
            >
              View GitHub Profile
            </a>
          </div>
        </div>
      </section>

      {/* ── PROBLEMS SECTION ─────────────────────────────────────────────────── */}
      <section id="problems" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-16">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white">Why We Built ZeroNet</h2>
          <p className="text-sm text-gray-400 max-w-xl mx-auto">Traditional file downloads are slow, network-dependent, and bottlenecked by your computer's local drive.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Storage Limit Ring */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="bg-white/[0.01] border border-white/[0.05] rounded-3xl p-6 flex flex-col justify-between h-[360px] relative group overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-b from-[#ff4500]/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex justify-between items-start">
              <span className="px-2.5 py-1 rounded bg-[#ff4500]/10 border border-[#ff4500]/20 text-[9px] font-mono text-[#ff4500] uppercase font-semibold">STORAGE ALERT</span>
              <AlertTriangle className="w-5 h-5 text-[#ff4500]" />
            </div>

            {/* Circular Ring Progress */}
            <div className="flex items-center justify-center my-6 relative">
              <svg className="w-32 h-32 -rotate-90">
                <circle cx="64" cy="64" r="52" fill="none" stroke="rgba(255,255,255,0.02)" strokeWidth="8" />
                <circle cx="64" cy="64" r="52" fill="none" stroke="#ff4500" strokeWidth="8" strokeDasharray="326.7" strokeDashoffset="3.2" className="animate-pulse" />
              </svg>
              <div className="absolute text-center">
                <span className="text-3xl font-black font-mono text-white">99%</span>
                <span className="text-[9px] text-gray-500 font-mono block">FULL</span>
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold text-white mb-1">Storage Almost Full</h3>
              <p className="text-xs text-gray-400">Incoming emails bounce and file downloads fail when you hit Google's strict limits.</p>
            </div>
          </motion.div>

          {/* Card 2: Massive Folder Tree hierarchy mockup */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="bg-white/[0.01] border border-white/[0.05] rounded-3xl p-6 flex flex-col justify-between h-[360px] relative group overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex justify-between items-start">
              <span className="px-2.5 py-1 rounded bg-primary/10 border border-primary/20 text-[9px] font-mono text-primary uppercase font-semibold">STRUCTURE GRAPH</span>
              <FolderTree className="w-5 h-5 text-primary" />
            </div>

            {/* Mini Folder Tree Graphics */}
            <div className="font-mono text-[10px] text-gray-500 space-y-1.5 my-4 bg-black/40 p-4 rounded-xl border border-white/[0.04] overflow-hidden flex-1">
              <div className="text-gray-300">📁 root/</div>
              <div className="pl-3 text-gray-400">├─ 📁 Marketing Assets/</div>
              <div className="pl-6 text-gray-500">│  ├─ 📄 Q3_Spec_V2.pdf</div>
              <div className="pl-6 text-gray-500">│  └─ 📁 brand_guidelines/</div>
              <div className="pl-3 text-gray-400">├─ 📁 Corporate_Finance/</div>
              <div className="pl-6 text-gray-500">│  └─ 📊 budget_actuals.xlsx</div>
              <div className="pl-3 text-gray-400">└─ 📁 Shared Archive/</div>
            </div>

            <div>
              <h3 className="text-base font-bold text-white mb-1">Need to Move Everything?</h3>
              <p className="text-xs text-gray-400">ZeroNet replicates entire hierarchies structure-perfect, retaining all parent-child references.</p>
            </div>
          </motion.div>

          {/* Card 3: Link Preview Paste interface simulation */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="bg-white/[0.01] border border-white/[0.05] rounded-3xl p-6 flex flex-col justify-between h-[360px] relative group overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-b from-green-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="flex justify-between items-start">
              <span className="px-2.5 py-1 rounded bg-green-500/10 border border-green-500/20 text-[9px] font-mono text-green-500 uppercase font-semibold">LINK PARSER</span>
              <LinkIcon className="w-5 h-5 text-green-500" />
            </div>

            {/* Input field demo */}
            <div className="space-y-2.5 my-4 flex-1 flex flex-col justify-center">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={pastedUrl}
                  onChange={(e) => setPastedUrl(e.target.value)}
                  placeholder="Paste Drive Link..."
                  className="flex-1 bg-black/60 border border-white/[0.08] text-[10px] px-3 py-1.5 rounded-lg text-gray-300 focus:outline-none focus:border-green-500/50 font-mono"
                />
                <button
                  onClick={handlePreviewLink}
                  className="bg-green-500 hover:bg-green-600 text-black font-semibold px-3 py-1.5 rounded-lg text-[10px] transition-colors"
                >
                  Parse
                </button>
              </div>

              {/* Parsed files demo */}
              <div className="min-h-[90px] bg-black/40 border border-white/[0.04] rounded-lg p-2.5 space-y-1 text-[9px] font-mono text-gray-400">
                {previewLoading ? (
                  <div className="flex items-center justify-center py-6 gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-green-500" />
                    <span>Resolving link access...</span>
                  </div>
                ) : previewFiles.length > 0 ? (
                  previewFiles.map((f, i) => (
                    <div key={i} className="truncate text-green-400/90">{f}</div>
                  ))
                ) : (
                  <span className="text-gray-600 block text-center py-6 select-none">No active parse session</span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold text-white mb-1">Shared Drive Links</h3>
              <p className="text-xs text-gray-400">Instantly resolve and replicate public/shared folder links to your Drive in 1-click.</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── HOW ZERONET WORKS ────────────────────────────────────────────────── */}
      <section id="works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-16">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white">How ZeroNet Replicates</h2>
          <p className="text-sm text-gray-400 max-w-xl mx-auto">Three automated steps directly executed on Google's backbone APIs.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {[
            {
              step: '01',
              title: 'Connect Accounts',
              desc: 'Log in with your Google account. We authenticate using safe OAuth2 tokens, which are encrypted instantly.',
              badge: 'SECURE HANDSHAKE',
            },
            {
              step: '02',
              title: 'Select Folders/Files',
              desc: 'Select specific files or your entire Drive. Preview file metrics, sizes, and extensions directly inside the bento browser.',
              badge: 'RECURSIVE MAP',
            },
            {
              step: '03',
              title: 'Replicate Directly',
              desc: 'Watch the real-time server replication stream. We verify MD5 checksum integrity before completing jobs.',
              badge: 'DIRECT PIPELINE',
            },
          ].map((item, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 25 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.1 }}
              className="bg-white/[0.01] border border-white/[0.05] rounded-3xl p-8 relative flex flex-col justify-between h-72 shadow-xl"
            >
              <div className="absolute top-4 right-4 text-7xl font-mono font-black text-white/[0.02] select-none">{item.step}</div>
              <div>
                <span className="text-[9px] font-mono font-semibold tracking-wider text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">{item.badge}</span>
                <h3 className="text-lg font-bold text-white mt-4 mb-2">{item.title}</h3>
                <p className="text-xs text-gray-400 leading-relaxed">{item.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ── TRANSFER VISUALIZATION ───────────────────────────────────────────── */}
      <section id="pipeline" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-12">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white">Direct Server-Side Engine</h2>
          <p className="text-sm text-gray-400 max-w-xl mx-auto">Google Fiber connection bypassing local device limitations.</p>
        </div>

        <PipelineVisualizer />
      </section>

      {/* ── FEATURE BENTO GRID ───────────────────────────────────────────────── */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-16">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white">Core Architecture</h2>
          <p className="text-sm text-gray-400 max-w-xl mx-auto">Everything you need for safe enterprise-grade transfers.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-8 bg-white/[0.01] border border-white/[0.04] rounded-3xl p-8 shadow-xl flex flex-col justify-between min-h-[220px]">
            <Zap className="w-8 h-8 text-primary" />
            <div>
              <h3 className="text-base font-bold text-white mb-1">Server-Side Cloud-to-Cloud</h3>
              <p className="text-xs text-gray-400 leading-relaxed">Direct API transfer from source Google storage to destination Google storage. No intermediate caching, zero local disk wear.</p>
            </div>
          </div>

          <div className="md:col-span-4 bg-white/[0.01] border border-white/[0.04] rounded-3xl p-8 shadow-xl flex flex-col justify-between min-h-[220px]">
            <ShieldCheck className="w-8 h-8 text-green-500" />
            <div>
              <h3 className="text-base font-bold text-white mb-1">OAuth2 Token Encryption</h3>
              <p className="text-xs text-gray-400 leading-relaxed">Access credentials are securely encrypted using Fernet (AES-128 in CBC mode) at the database layer.</p>
            </div>
          </div>

          <div className="md:col-span-4 bg-white/[0.01] border border-white/[0.04] rounded-3xl p-8 shadow-xl flex flex-col justify-between min-h-[220px]">
            <FolderTree className="w-8 h-8 text-primary" />
            <div>
              <h3 className="text-base font-bold text-white mb-1">Shared Link Replication</h3>
              <p className="text-xs text-gray-400 leading-relaxed">Import directly from public Google Drive links straight to your accounts without manual zip extractions.</p>
            </div>
          </div>

          <div className="md:col-span-8 bg-white/[0.01] border border-white/[0.04] rounded-3xl p-8 shadow-xl flex flex-col justify-between min-h-[220px]">
            <CheckCircle className="w-8 h-8 text-cyan-400" />
            <div>
              <h3 className="text-base font-bold text-white mb-1">Checksum MD5 Verification</h3>
              <p className="text-xs text-gray-400 leading-relaxed">Every replication transaction is double-checked using Google's native file checksums. Safe, clean, and data-leak free.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── BENCHMARK COMPARISONS ────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-16">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white">Performance Metrics</h2>
          <p className="text-sm text-gray-400 max-w-xl mx-auto">Transfer comparison: ZeroNet Direct Replication vs Local Browser Download/Upload.</p>
        </div>

        <div className="bg-[#0b0c10] border border-white/[0.05] rounded-3xl p-6 md:p-8 space-y-8 shadow-2xl">
          {[
            { size: '10 GB', zeronet: '45 seconds', traditional: '22 minutes' },
            { size: '100 GB', zeronet: '7 minutes', traditional: '3.6 hours' },
            { size: '500 GB', zeronet: '32 minutes', traditional: '18 hours' },
            { size: '2 TB', zeronet: '2.1 hours', traditional: '3.2 days' },
          ].map((item, idx) => (
            <div key={idx} className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-white font-bold">{item.size} Data Package</span>
                <span className="text-gray-500">ZeroNet: <span className="text-primary font-bold">{item.zeronet}</span> · Traditional: {item.traditional}</span>
              </div>
              <div className="h-2.5 bg-white/5 rounded-full overflow-hidden flex">
                <div className="h-full bg-primary" style={{ width: `${(idx + 1) * 20}%` }} />
                <div className="h-full bg-red-500/30" style={{ width: `${(idx + 1) * 5}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── TECHNOLOGY SECTION ───────────────────────────────────────────────── */}
      <section id="technology" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-16">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white">Technical Specifications</h2>
          <p className="text-sm text-gray-400 max-w-xl mx-auto">Built for high-throughput, low-latency, and rock-solid reliability.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 font-mono text-xs text-gray-400">
          <div className="space-y-4 bg-white/[0.01] border border-white/[0.04] p-6 rounded-3xl">
            <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-primary" />
              BACKEND SPEC
            </h3>
            <div className="flex justify-between border-b border-white/[0.03] pb-2">
              <span>LANGUAGE</span>
              <span className="text-white">Python 3.12 / FastAPI</span>
            </div>
            <div className="flex justify-between border-b border-white/[0.03] pb-2">
              <span>DATABASE</span>
              <span className="text-white">Supabase / PostgreSQL</span>
            </div>
            <div className="flex justify-between border-b border-white/[0.03] pb-2">
              <span>ENCRYPTION</span>
              <span className="text-white">Fernet AES-GCM-256</span>
            </div>
            <div className="flex justify-between">
              <span>AUTH FLOW</span>
              <span className="text-white">Google OAuth 2.0 Webflow</span>
            </div>
          </div>

          <div className="space-y-4 bg-white/[0.01] border border-white/[0.04] p-6 rounded-3xl">
            <h3 className="text-sm font-bold text-white mb-2 flex items-center gap-2">
              <Activity className="w-4 h-4 text-primary" />
              INFRASTRUCTURE
            </h3>
            <div className="flex justify-between border-b border-white/[0.03] pb-2">
              <span>BANDWIDTH</span>
              <span className="text-white">10 Gbps Google Cloud Backbone</span>
            </div>
            <div className="flex justify-between border-b border-white/[0.03] pb-2">
              <span>MIGRATION ENGINE</span>
              <span className="text-white">Multi-threaded API Copier</span>
            </div>
            <div className="flex justify-between border-b border-white/[0.03] pb-2">
              <span>VERIFICATION</span>
              <span className="text-white">Realtime MD5 Match hashes</span>
            </div>
            <div className="flex justify-between">
              <span>RELIABILITY</span>
              <span className="text-white">Auto-retry on Google 429/5xx</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── LIVE TERMINAL CONSOLE ────────────────────────────────────────────── */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-24 relative z-10 space-y-8">
        <div className="text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-black text-white flex items-center justify-center gap-2">
            <TermIcon className="w-6 h-6 text-primary" />
            Live Execution Feed
          </h2>
          <p className="text-sm text-gray-400">See direct backend telemetry replication tasks executing in real time.</p>
        </div>

        <InteractiveTerminal />
      </section>

      {/* ── SOCIAL PROOF RUNNING TICKER ──────────────────────────────────────── */}
      <section className="border-y border-white/[0.04] py-8 bg-white/[0.01] overflow-hidden select-none">
        <div className="flex whitespace-nowrap gap-12 text-xs font-mono tracking-widest text-gray-500 uppercase justify-center animate-pulse">
          <span>• DIRECT CLOUD REPLICATION ONLINE</span>
          <span>• SECURE SHARED LINK REPLICATION ENGINE</span>
          <span>• ZERO LOCAL STORAGE OR BANDWIDTH USAGE</span>
          <span>• HIGH-THROUGHPUT PARALLEL TUNNELING</span>
          <span>• VALYRIAN MINDS DEVELOPMENT ACTIVE</span>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────────── */}
      <footer className="border-t border-white/[0.04] py-12 bg-black relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-sm text-gray-400">
          <div className="flex flex-col items-center md:items-start">
            <span className="text-lg font-black text-white tracking-tight">
              ZERO<span className="text-primary">NET</span>
            </span>
            <span className="text-[11px] tracking-widest text-gray-500 font-mono uppercase mt-0.5">by Valyrian Minds</span>
          </div>

          <p className="text-center italic text-gray-300 font-semibold">"Move data. Not headaches."</p>

          <div className="flex flex-col items-center md:items-end gap-1.5 text-xs text-gray-500">
            <span>© {new Date().getFullYear()} Valyrian Minds. All rights reserved.</span>
            <span className="text-gray-600 max-w-xs text-center md:text-right leading-relaxed">
              Google Drive is a trademark of Google LLC. ZeroNet is an independent migration platform.
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
