"use client"

import { motion } from "framer-motion"
import { Trophy } from "lucide-react"

interface FocusCompletionBannerProps {
  completedMinutes: number
}

export function FocusCompletionBanner({ completedMinutes }: FocusCompletionBannerProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-success/10 border-success/30 border-t p-5"
    >
      <div className="flex items-center justify-center gap-3">
        <div className="bg-success flex h-10 w-10 items-center justify-center rounded-full">
          <Trophy className="h-5 w-5 text-white" />
        </div>
        <div className="text-center">
          <p className="text-success font-semibold">
            Excellent work! You've completed today's goals!
          </p>
          <p className="text-success/70 text-sm">{completedMinutes} minutes of focused practice</p>
        </div>
      </div>
    </motion.div>
  )
}
