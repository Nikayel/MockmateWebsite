"use client"

import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { ProgressRing } from "./ProgressRing"

/**
 * Compact Apple-style live progress & resume capsule seated opposite the roadmap heading.
 * Replaces the stacked standalone resume alert banner so the roadmap starts immediately above the fold.
 */
export function RoadmapHeroProgress({
  completedCount,
  totalCount,
  trackShortLabel,
  nextLessonTitle,
  nextLessonHref,
  hasLocalOnlyProgress = false,
}: {
  completedCount: number
  totalCount: number
  trackShortLabel: string
  nextLessonTitle: string
  nextLessonHref: string
  hasLocalOnlyProgress?: boolean
}) {
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0
  const allDone = totalCount > 0 && completedCount >= totalCount
  const ctaLabel = allDone ? "Review" : completedCount > 0 ? "Continue" : "Start"

  return (
    <div className="border-border bg-card flex shrink-0 items-center gap-3.5 rounded-2xl border p-3 pr-3.5 shadow-xs">
      <ProgressRing size={46} strokeWidth={3.25} percent={percent} complete={allDone}>
        {allDone ? (
          <Check
            className="h-4 w-4 text-emerald-700 dark:text-emerald-400"
            strokeWidth={2.5}
            aria-hidden="true"
          />
        ) : (
          <span className="text-foreground text-xs font-semibold tabular-nums">{percent}%</span>
        )}
      </ProgressRing>

      <div className="min-w-0 flex-1 sm:max-w-[200px]">
        <p className="text-muted-foreground truncate text-xs font-medium tabular-nums">
          {completedCount} / {totalCount} done · {trackShortLabel}
        </p>
        <p className="text-foreground mt-0.5 truncate text-sm font-semibold">{nextLessonTitle}</p>
        {hasLocalOnlyProgress && (
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            Saved locally · Sign in to sync
          </p>
        )}
      </div>

      <Link
        href={nextLessonHref}
        className="bg-accent-strong text-accent-foreground hover:bg-accent/90 focus-visible:ring-accent/50 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold shadow-xs transition-all focus-visible:ring-2 focus-visible:outline-none active:scale-[0.98]"
      >
        <span>{ctaLabel}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  )
}
