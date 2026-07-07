import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { HardDrive, Server, FileText, Image, Video, Music } from 'lucide-react'

const PACKET_TYPES = [
  { icon: FileText, color: 'text-blue-500 bg-blue-500/10 border-blue-500/20', label: 'document.docx' },
  { icon: Image, color: 'text-purple-500 bg-purple-500/10 border-purple-500/20', label: 'photo.jpg' },
  { icon: Video, color: 'text-red-500 bg-red-500/10 border-red-500/20', label: 'video.mp4' },
  { icon: Music, color: 'text-pink-500 bg-pink-500/10 border-pink-500/20', label: 'audio.mp3' },
]

export const PipelineVisualizer: React.FC = () => {
  const [packets, setPackets] = useState<{ id: number; type: typeof PACKET_TYPES[0]; left: number }[]>([])
  const [speed, setSpeed] = useState(128.5)
  const [latency, setLatency] = useState(14)
  const [integrity] = useState(100)
  const [points, setPoints] = useState<number[]>([40, 50, 45, 60, 55, 70, 65, 80, 75, 90, 85, 95])

  // Packet generation loop
  useEffect(() => {
    let id = 0
    const interval = setInterval(() => {
      const type = PACKET_TYPES[Math.floor(Math.random() * PACKET_TYPES.length)]
      setPackets((prev) => [...prev, { id: id++, type, left: 0 }])
    }, 1200)

    return () => clearInterval(interval)
  }, [])

  // Graph/speed variations loop
  useEffect(() => {
    const interval = setInterval(() => {
      setSpeed((prev) => {
        const diff = (Math.random() - 0.5) * 8
        const next = Math.max(90, Math.min(250, prev + diff))
        // update chart points
        setPoints((prevPoints) => [...prevPoints.slice(1), Math.round((next / 250) * 100)])
        return next
      })
      setLatency((prev) => Math.max(8, Math.min(22, prev + (Math.random() - 0.5) * 3)))
    }, 1500)

    return () => clearInterval(interval)
  }, [])

  return (
    <div className="bg-[#0b0c10] border border-white/[0.05] rounded-3xl p-6 md:p-8 space-y-6 shadow-2xl relative overflow-hidden">
      {/* Absolute grid decoration */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.01)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.01)_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

      {/* Header metrics */}
      <div className="grid grid-cols-3 gap-4 border-b border-white/[0.05] pb-6 relative z-10">
        <div>
          <span className="text-[10px] text-gray-500 font-mono block">TRANSFER SPEED</span>
          <span className="text-xl md:text-2xl font-bold text-white font-mono tracking-tight">{speed.toFixed(1)} <span className="text-xs text-primary font-sans">MB/s</span></span>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 font-mono block">API LATENCY</span>
          <span className="text-xl md:text-2xl font-bold text-white font-mono tracking-tight">{latency.toFixed(0)} <span className="text-xs text-primary font-sans">ms</span></span>
        </div>
        <div>
          <span className="text-[10px] text-gray-500 font-mono block">INTEGRITY RATE</span>
          <span className="text-xl md:text-2xl font-bold text-green-500 font-mono tracking-tight">{integrity.toFixed(2)}<span className="text-xs font-sans">%</span></span>
        </div>
      </div>

      {/* Pipeline stream */}
      <div className="py-12 relative flex items-center justify-between z-10">
        {/* Source Drive icon */}
        <div className="flex flex-col items-center gap-2 group cursor-pointer">
          <div className="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/[0.08] hover:border-primary/50 transition-all flex items-center justify-center relative shadow-lg">
            <HardDrive className="w-6 h-6 text-gray-400 group-hover:text-primary transition-colors" />
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-primary rounded-full animate-ping" />
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-primary rounded-full" />
          </div>
          <span className="text-[10px] font-mono text-gray-400 font-semibold tracking-wider">SOURCE</span>
        </div>

        {/* Pipeline line */}
        <div className="flex-1 mx-4 h-[2px] bg-gradient-to-r from-primary/30 via-white/5 to-blue-500/30 relative">
          {/* Animated flowing elements */}
          {packets.map((pkt) => {
            const Icon = pkt.type.icon
            return (
              <motion.div
                key={pkt.id}
                initial={{ left: '0%', scale: 0.8, opacity: 0 }}
                animate={{ left: '100%', scale: [0.8, 1, 0.8], opacity: [0, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 4, ease: 'linear' }}
                onAnimationComplete={() => {
                  setPackets((prev) => prev.filter((p) => p.id !== pkt.id))
                }}
                className={`absolute top-1/2 -translate-y-1/2 p-2 rounded-xl border flex items-center gap-1.5 backdrop-blur-sm z-20 ${pkt.type.color}`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[9px] font-mono whitespace-nowrap hidden md:inline">{pkt.type.label}</span>
              </motion.div>
            )
          })}

          {/* Engine block in middle */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30">
            <div className="w-10 h-10 rounded-xl bg-[#030303] border border-white/[0.1] flex items-center justify-center shadow-lg relative animate-spin-slow">
              <Server className="w-5 h-5 text-primary" />
              <div className="absolute inset-0 rounded-xl border border-primary/20 animate-pulse" />
            </div>
          </div>
        </div>

        {/* Destination Drive icon */}
        <div className="flex flex-col items-center gap-2 group cursor-pointer">
          <div className="w-14 h-14 rounded-2xl bg-white/[0.03] border border-white/[0.08] hover:border-blue-500/50 transition-all flex items-center justify-center relative shadow-lg">
            <HardDrive className="w-6 h-6 text-gray-400 group-hover:text-blue-500 transition-colors" />
            <div className="absolute -bottom-1 -right-1 w-3 h-3 bg-green-500 rounded-full animate-pulse" />
          </div>
          <span className="text-[10px] font-mono text-gray-400 font-semibold tracking-wider">DESTINATION</span>
        </div>
      </div>

      {/* Speed chart graph */}
      <div className="pt-4 border-t border-white/[0.05] space-y-3 relative z-10">
        <span className="text-[10px] text-gray-500 font-mono block uppercase">Live Bandwidth Utilization</span>
        <div className="h-16 flex items-end gap-1 select-none">
          {points.map((pt, i) => (
            <motion.div
              key={i}
              className="flex-1 bg-gradient-to-t from-primary/10 to-primary/80 rounded-t-[2px]"
              animate={{ height: `${pt}%` }}
              transition={{ type: 'spring', stiffness: 200, damping: 20 }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
