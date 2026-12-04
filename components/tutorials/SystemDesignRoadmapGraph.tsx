"use client"

import { ArrowDown, Check, Sparkles } from "lucide-react"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import {
  LEVEL_PREREQUISITES,
  ROADMAP_TIERS,
  isLessonInTrack,
  isLevelInTrack,
  type SystemDesignTrack,
} from "@/lib/tutorials/system-design/tracks"

/**
 * Deterministic layered visual roadmap for `/learn/system-design`.
 *
 * Uses `<button>` nodes (never duplicate level `<a href>`s) to inspect any level in the pinned
 * detail panel, preserving the canonical single-link-per-level SEO contract in the `<details>`
 * syllabus below while delivering a true interactive skill-tree experience.
 */
export function SystemDesignRoadmapGraph({
  levels,
  activeLevelId,
  resumeLevelId,
  track,
  completed,
  signedIn,
  onSelectLevel,
}: {
  levels: PathLevelSummary[]
  activeLevelId: number
  resumeLevelId: number | null
  track: SystemDesignTrack
  completed: ReadonlySet<string>
  signedIn: boolean
  onSelectLevel: (levelId: number) => void
}) {
  const levelById = new Map<number, PathLevelSummary>(levels.map((l) => [l.id, l]))

  // Build visible tiers, skipping any level id not yet authored in the live registry.
  const tiers = ROADMAP_TIERS.map((tier) => ({
    ...tier,
    resolvedLevels: tier.levelIds
      .map((id) => levelById.get(id))
      .filter((l): l is PathLevelSummary => l !== undefined),
  })).filter((tier) => tier.resolvedLevels.length > 0)

  const activePrereqs = new Set(LEVEL_PREREQUISITES[activeLevelId] ?? [])

  return (
    <div
      className="flex flex-col gap-2"
      role="region"
      aria-label="Interactive System Design roadmap"
    >
      {tiers.map((tier, tierIdx) => (
        <div key={tier.id} className="flex flex-col">
          <div className="border-border bg-card/40 rounded-2xl border p-4 sm:p-5">
            <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-accent-strong text-xs font-semibold tracking-[0.16em] uppercase">
                  {tier.step}
                </p>
                <h2 className="text-foreground mt-0.5 text-base font-semibold tracking-tight">
                  {tier.title}
                </h2>
              </div>
              <p className="text-muted-foreground text-xs text-pretty">{tier.subtitle}</p>
            </div>

            <div
              className={
                tier.resolvedLevels.length === 3
                  ? "grid gap-2.5 sm:grid-cols-3"
                  : "grid gap-2.5 sm:grid-cols-2"
              }
            >
              {tier.resolvedLevels.map((level) => {
                const inTrack = isLevelInTrack(level.id, track)
                const matchingLessons = level.lessons.filter((lsn) =>
                  isLessonInTrack(lsn.id, level.id, track)
                )
                const total =
                  matchingLessons.length > 0 ? matchingLessons.length : level.lessons.length
                const done = (matchingLessons.length > 0 ? matchingLessons : level.lessons).filter(
                  (lsn) => completed.has(lsn.id)
                ).length
                const isComplete = signedIn && total > 0 && done === total
                const isSelected = level.id === activeLevelId
                const isResume = signedIn && level.id === resumeLevelId
                const isPrereq = activePrereqs.has(level.id)
                const shortTitle = level.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, "")
                const percent = total > 0 ? Math.round((done / total) * 100) : 0

                return (
                  <button
                    key={level.id}
                    type="button"
                    onClick={() => onSelectLevel(level.id)}
                    aria-pressed={isSelected}
                    className={[
                      "group focus-visible:ring-accent/50 relative flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all focus-visible:ring-2 focus-visible:outline-none",
                      isSelected
                        ? "border-accent bg-accent/[0.08] shadow-sm"
                        : isPrereq
                          ? "border-accent/40 bg-card hover:border-accent/60"
                          : inTrack
                            ? "border-border bg-card hover:border-accent/40 hover:bg-accent/[0.03]"
                            : "border-border/60 bg-muted/20 hover:border-border",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={[
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors",
                            isComplete
                              ? "bg-accent-strong text-accent-foreground border-transparent"
                              : isSelected
                                ? "border-accent bg-accent/15 text-accent-strong"
                                : "border-border text-muted-foreground",
                          ].join(" ")}
                        >
                          {isComplete ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            `L${level.id}`
                          )}
                        </span>
                        {isResume && !isComplete && (
                          <span className="border-accent/40 bg-accent/10 text-accent-strong inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            Up next
                          </span>
                        )}
                        {isPrereq && !isSelected && (
                          <span className="border-border bg-muted/60 text-muted-foreground rounded-full border px-2 py-0.5 text-[11px] font-medium">
                            Prereq
                          </span>
                        )}
                        {level.id === 12 && (
                          <span className="border-accent/40 bg-accent/10 text-accent-strong rounded-full border px-2 py-0.5 text-[11px] font-semibold">
                            New
                          </span>
                        )}
                      </div>

                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {track.id !== "full" && !inTrack
                          ? "Outside track"
                          : track.lessonIds && inTrack
                            ? `${matchingLessons.length} in track`
                            : `${level.lessons.length} lessons`}
                      </span>
                    </div>

                    <p
                      className={[
                        "text-sm leading-snug font-semibold text-balance",
                        inTrack ? "text-foreground" : "text-muted-foreground",
                      ].join(" ")}
                    >
                      {shortTitle}
                    </p>

                    {signedIn && (
                      <div className="mt-auto flex items-center gap-2 pt-1">
                        <span className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                          <span
                            className="bg-accent block h-full rounded-full transition-[width] duration-300"
                            style={{ width: `${percent}%` }}
                          />
                        </span>
                        <span className="text-muted-foreground text-[11px] tabular-nums">
                          {done}/{total}
                        </span>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {tierIdx < tiers.length - 1 && (
            <div className="flex justify-center py-1" aria-hidden="true">
              <span className="border-border bg-card text-muted-foreground flex h-6 w-6 items-center justify-center rounded-full border">
                <ArrowDown className="h-3.5 w-3.5" />
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
