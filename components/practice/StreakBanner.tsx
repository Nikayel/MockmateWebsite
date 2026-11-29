"use client"

import { Flame, Target } from "lucide-react"

interface StreakBannerProps {
  streakDays: number
  dailyGoal: number
  dailyProgress: number
  longestStreak?: number
  isLoading?: boolean
}

export function StreakBanner({
  streakDays,
  dailyGoal,
  dailyProgress,
  longestStreak = 0,
  isLoading = false,
}: StreakBannerProps) {
  const progressPercentage = Math.min((dailyProgress / dailyGoal) * 100, 100)
  const isGoalComplete = dailyProgress >= dailyGoal

  if (isLoading) {
    return (
      <div className="flex animate-pulse items-center justify-between py-4">
        <div className="bg-foreground/5 h-8 w-24 rounded" />
        <div className="bg-foreground/5 h-8 w-32 rounded" />
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      {/* Streak */}
      <div className="flex items-center gap-3">
        <div className={`rounded-lg p-2 ${streakDays > 0 ? "bg-orange-500/10" : "bg-muted"}`}>
          <Flame
            className={`h-5 w-5 ${streakDays > 0 ? "text-orange-400" : "text-muted-foreground"}`}
          />
        </div>
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-foreground text-2xl font-bold">{streakDays}</span>
            <span className="text-muted-foreground text-sm">day streak</span>
          </div>
          {longestStreak > streakDays && (
            <p className="text-muted-foreground text-xs">Best: {longestStreak} days</p>
          )}
        </div>
      </div>

      {/* Daily Goal */}
      <div className="flex items-center gap-3">
        <div className={`rounded-lg p-2 ${isGoalComplete ? "bg-success/10" : "bg-muted"}`}>
          <Target
            className={`h-5 w-5 ${isGoalComplete ? "text-success" : "text-muted-foreground"}`}
          />
        </div>
        <div className="min-w-[100px]">
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-muted-foreground text-sm">Today</span>
            <span className="text-foreground text-sm font-medium">
              {dailyProgress}/{dailyGoal}
            </span>
          </div>
          <div className="bg-muted h-1.5 overflow-hidden rounded-full">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isGoalComplete ? "bg-success" : "bg-card"
              }`}
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>
      </div>

      {/* Streak at risk */}
      {streakDays > 0 && dailyProgress === 0 && (
        <div className="bg-warning/5 border-warning/10 text-warning flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm">
          <Flame className="h-4 w-4" />
          <span>Practice now to keep your streak</span>
        </div>
      )}
    </div>
  )
}
