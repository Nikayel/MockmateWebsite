"use client"

import Link from "next/link"
import { ArrowRight, CheckCircle2, Flame, Target, CalendarDays } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import type { AccountOverviewPractice } from "@/lib/account/overview"

interface PracticeMomentumCardProps {
  practice: AccountOverviewPractice
  weeklyGoal: number
  sessionsExhausted: boolean
}

export function PracticeMomentumCard({
  practice,
  weeklyGoal,
  sessionsExhausted,
}: PracticeMomentumCardProps) {
  const safeDailyGoal = Math.max(1, practice.dailyGoal)
  const safeWeeklyGoal = Math.max(1, weeklyGoal)
  const dailyPct = Math.min((practice.todayCount / safeDailyGoal) * 100, 100)
  const weeklyPct = Math.min((practice.weeklyCount / safeWeeklyGoal) * 100, 100)
  const dailyDone = practice.todayCount >= safeDailyGoal
  const weeklyDone = practice.weeklyCount >= safeWeeklyGoal
  const streakAtRisk = practice.streakDays > 0 && !practice.practicedToday

  const actionHref = sessionsExhausted ? "/learn" : "/interview?track=debugging"
  const actionLabel = sessionsExhausted
    ? "Keep streak on /learn"
    : practice.practicedToday
      ? "Practice another round"
      : "Continue practice"

  return (
    <section
      aria-label="Practice streak and goals"
      data-testid="practice-momentum-card"
      className="border-border/60 bg-card mb-6 rounded-xl border p-4 sm:mb-8 sm:p-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Current streak */}
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                practice.streakDays > 0 ? "bg-amber-500/15" : "bg-muted"
              }`}
            >
              <Flame
                className={`h-5 w-5 ${
                  practice.streakDays > 0
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-muted-foreground"
                }`}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-foreground text-2xl font-semibold tabular-nums">
                  {practice.streakDays}
                </span>
                <span className="text-muted-foreground text-xs font-medium">day streak</span>
              </div>
              <p className="text-muted-foreground text-xs">
                {streakAtRisk
                  ? "1 activity today keeps it alive"
                  : practice.longestStreakDays > practice.streakDays
                    ? `Best: ${practice.longestStreakDays} days`
                    : practice.streakDays > 0
                      ? "Active today"
                      : "Mocks & /learn lessons count"}
              </p>
            </div>
          </div>

          {/* Daily goal */}
          <div className="flex flex-col justify-center">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5 font-medium">
                {dailyDone ? (
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Today&apos;s goal
              </span>
              <span className="text-foreground font-mono font-medium tabular-nums">
                {practice.todayCount} / {safeDailyGoal}
              </span>
            </div>
            <Progress value={dailyPct} className="bg-muted h-1.5" />
            <p className="text-muted-foreground mt-1.5 text-[11px]">
              {dailyDone ? "Daily goal complete" : "Finish 1 mock, retry, or /learn lesson"}
            </p>
          </div>

          {/* Weekly goal */}
          <div className="flex flex-col justify-center">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground flex items-center gap-1.5 font-medium">
                {weeklyDone ? (
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Last 7 days
              </span>
              <span className="text-foreground font-mono font-medium tabular-nums">
                {practice.weeklyCount} / {safeWeeklyGoal}
              </span>
            </div>
            <Progress value={weeklyPct} className="bg-muted h-1.5" />
            <p className="text-muted-foreground mt-1.5 text-[11px]">
              {weeklyDone
                ? "Weekly target hit"
                : `${safeWeeklyGoal - practice.weeklyCount} more to hit weekly target`}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <Button asChild size="sm" className="min-h-10 w-full lg:w-auto">
            <Link href={actionHref}>
              {actionLabel}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
