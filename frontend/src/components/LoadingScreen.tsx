import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2 } from 'lucide-react'

interface LoadingScreenProps {
  onComplete: () => void
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ onComplete }) => {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const duration = 2000 // 2 seconds
    const intervalTime = 40
    const steps = duration / intervalTime
    const stepAmount = 100 / steps

    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + stepAmount
        if (next >= 100) {
          clearInterval(timer)
          setTimeout(onComplete, 400)
          return 100
        }
        return next
      })
    }, intervalTime)

    return () => clearInterval(timer)
  }, [onComplete])

  return (
    <div className="fixed inset-0 bg-[#020202] z-50 flex flex-col items-center justify-center px-4 overflow-hidden">
      {/* Immersive background particles */}
      <div className="absolute inset-0 opacity-20 pointer-events-none">
        <div className="absolute w-96 h-96 bg-primary/20 rounded-full blur-3xl top-1/4 left-1/4 animate-pulse" />
        <div className="absolute w-96 h-96 bg-red-500/10 rounded-full blur-3xl bottom-1/4 right-1/4 animate-pulse" />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.05 }}
        transition={{ duration: 0.5 }}
        className="text-center relative max-w-sm w-full z-10 space-y-6"
      >
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight text-white font-mono">
              ZERO<span className="text-primary font-sans font-black">NET</span>
            </h1>
            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20 rounded font-mono">v1.0</span>
          </div>
          <span className="text-xs tracking-wider text-gray-500 uppercase font-mono">by Valyrian Minds</span>
        </div>

        {/* Cinematic bar loading indicator */}
        <div className="space-y-2">
          <div className="h-[2px] w-full bg-white/5 rounded-full overflow-hidden relative">
            <motion.div 
              className="h-full bg-gradient-to-r from-primary via-[#ff4500] to-primary"
              style={{ width: `${progress}%` }}
              transition={{ ease: "easeOut" }}
            />
          </div>
          <div className="flex justify-between text-[10px] text-gray-500 font-mono">
            <span>CONNECTING NODES...</span>
            <span>{Math.round(progress)}%</span>
          </div>
        </div>

        <div className="text-[10px] text-gray-600 font-mono flex items-center justify-center gap-1.5">
          <Loader2 className="w-3 h-3 animate-spin text-primary" />
          <span>ESTABLISHING DIRECT TUNNEL</span>
        </div>
      </motion.div>
    </div>
  )
}
