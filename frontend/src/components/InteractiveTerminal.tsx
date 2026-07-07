import React, { useEffect, useState, useRef } from 'react'
import { motion } from 'framer-motion'

const LOG_LINES = [
  { text: 'initializing zeronet core engine...', delay: 200, type: 'info' },
  { text: 'verifying credentials and token encryption keys...', delay: 300, type: 'info' },
  { text: 'google oauth handshake established successfully.', delay: 400, type: 'success' },
  { text: 'session token decrypt: AES-GCM-256 integrity checks OK.', delay: 300, type: 'success' },
  { text: 'connecting source drive: source_account_id=src_9ed84ff4...', delay: 500, type: 'info' },
  { text: 'scanning folder: "My Drive" (files=13,248, size=412.86 GB)', delay: 600, type: 'info' },
  { text: 'generating server-side replication graph...', delay: 400, type: 'info' },
  { text: 'direct cloud tunnel pipeline status: CONNECTED (10 Gbps)', delay: 500, type: 'success' },
  { text: 'migrating: [██████████████████████████████] 100% | 412.86 GB / 412.86 GB', delay: 800, type: 'warn' },
  { text: 'verifying copy checksum integrity... MD5 match: OK', delay: 450, type: 'success' },
  { text: 'marking source files status: DELETED', delay: 400, type: 'info' },
  { text: 'operation completed. all headaches successfully moved. 0 errors.', delay: 500, type: 'success' }
]

export const InteractiveTerminal: React.FC = () => {
  const [lines, setLines] = useState<string[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (currentIndex >= LOG_LINES.length) return

    const line = LOG_LINES[currentIndex]
    const timer = setTimeout(() => {
      let prefix = '[+] '
      if (line.type === 'success') prefix = '[✓] '
      if (line.type === 'warn') prefix = '[!] '
      
      setLines((prev) => [...prev, `${prefix}${line.text}`])
      setCurrentIndex((prev) => prev + 1)
    }, line.delay)

    return () => clearTimeout(timer)
  }, [currentIndex])

  // Infinite loop effect to restart after completion
  useEffect(() => {
    if (currentIndex >= LOG_LINES.length) {
      const timer = setTimeout(() => {
        setLines([])
        setCurrentIndex(0)
      }, 5000)
      return () => clearTimeout(timer)
    }
  }, [currentIndex])

  // Scroll to bottom
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [lines])

  return (
    <div className="bg-[#0b0c10]/80 border border-white/[0.05] rounded-2xl overflow-hidden shadow-2xl backdrop-blur-md">
      {/* Terminal Title Bar */}
      <div className="bg-white/[0.02] px-4 py-3 border-b border-white/[0.05] flex items-center justify-between">
        <div className="flex gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500/60" />
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/60" />
          <span className="w-2.5 h-2.5 rounded-full bg-green-500/60" />
        </div>
        <span className="text-[10px] text-gray-500 font-mono tracking-widest uppercase">zeronet_console_log</span>
        <span className="w-10" />
      </div>

      {/* Terminal Content */}
      <div 
        ref={containerRef}
        className="p-6 h-64 overflow-y-auto font-mono text-xs text-gray-300 space-y-2 bg-[#030303]/90 scrollbar-none"
      >
        {lines.map((line, idx) => {
          let color = 'text-gray-400'
          if (line.startsWith('[✓]')) color = 'text-green-500 font-semibold'
          if (line.startsWith('[!]')) color = 'text-primary font-bold'
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -5 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
              className={`${color} leading-relaxed`}
            >
              {line}
            </motion.div>
          )
        })}

        {currentIndex < LOG_LINES.length && (
          <div className="flex items-center gap-1.5 text-primary">
            <span>[*] processing...</span>
            <span className="w-2 h-4 bg-primary animate-pulse inline-block" />
          </div>
        )}
      </div>
    </div>
  )
}
