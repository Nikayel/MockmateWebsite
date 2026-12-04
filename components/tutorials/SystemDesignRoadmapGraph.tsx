"use client"

import { useRef, useState } from "react"
import { Check, ChevronRight, Sparkles } from "lucide-react"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import type { TutorialLevelId } from "@/lib/tutorials/types"
import {
  LEVEL_PREREQUISITES,
  ROADMAP_TIERS,
  isLessonInTrack,
  isLevelInTrack,
  type SystemDesignTrack,
} from "@/lib/tutorials/system-design/tracks"
import type { LessonCompletionTarget } from "./useCompletedLessons"
import { ProgressRing } from "./roadmap/ProgressRing"
import type { RoadmapStatusFilter } from "./roadmap/RoadmapControlDock"
import { RoadmapDagConnectors } from "./roadmap/RoadmapDagConnectors"

/**
 * Full-width Apple-HIG spatial roadmap for `/learn/system-design`.
 *
 * Uses `<button>` nodes (never duplicate level `<a href>`s) to open the slide-over inspector sheet,
 * preserving the canonical single-link-per-level SEO contract in the `<details>` syllabus while
 * giving learners 100% canvas width, subtle SVG prerequisite curves, and 1-click "Mark level known".
 */
export function SystemDesignRoadmapGraph({
  levels,
  inspectedLevelId,
  resumeLevelId,
  track,
  statusFilter,
  completed,
  onSelectLevel,
  onToggleLevelKnown,
}: {
  levels: PathLevelSummary[]
  inspectedLevelId: number | null
  resumeLevelId: number | null
  track: SystemDesignTrack
  statusFilter: RoadmapStatusFilter
  completed: ReadonlySet<string>
  onSelectLevel: (levelId: number) => void
  onToggleLevelKnown: (
    targets: readonly LessonCompletionTarget[],
    markCompleted: boolean,
    label: string
  ) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [hoveredLevelId, setHoveredLevelId] = useState<number | null>(null)

  const levelById = new Map<number, PathLevelSummary>(levels.map((l) => [l.id, l]))

  const tiers = ROADMAP_TIERS.map((tier) => ({
    ...tier,
    resolvedLevels: tier.levelIds
      .map((id) => levelById.get(id))
      .filter((l): l is PathLevelSummary => l !== undefined),
  })).filter((tier) => tier.resolvedLevels.length > 0)

  const focusId = hoveredLevelId ?? inspectedLevelId
  const focusPrereqs = new Set(focusId !== null ? (LEVEL_PREREQUISITES[focusId] ?? []) : [])
  const focusUnlocks = new Set(
    focusId !== null
      ? Object.entries(LEVEL_PREREQUISITES)
          .filter(([, deps]) => deps.includes(focusId))
          .map(([id]) => Number(id))
      : []
  )

  return (
    <div
      ref={containerRef}
      className="relative"
      role="region"
      aria-label="Interactive System Design roadmap"
    >
      <RoadmapDagConnectors
        containerRef={containerRef}
        focusLevelId={focusId}
        layoutSignature={`${track.id}-${statusFilter}-${levels.length}`}
      />

      <div className="relative z-10 flex flex-col gap-9">
        {tiers.map((tier) => {
          const tierTrackLevels = tier.resolvedLevels.filter((l) => isLevelInTrack(l.id, track))
          const tierLessonPool = tierTrackLevels.flatMap((level) => {
            const matching = level.lessons.filter((lsn) => isLessonInTrack(lsn.id, level.id, track))
            return matching.length > 0 ? matching : level.lessons
          })
          const tierDone = tierLessonPool.filter((lsn) => completed.has(lsn.id)).length

          const gridCols =
            tier.resolvedLevels.length === 4
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
              : tier.resolvedLevels.length === 3
                ? "grid-cols-1 sm:grid-cols-3"
                : "mx-auto w-full max-w-4xl grid-cols-1 sm:grid-cols-2"

          return (
            <section key={tier.id} aria-label={tier.title} className="flex flex-col gap-3.5">
              {/* Borderless quiet stage heading */}
              <div className="border-border flex flex-wrap items-baseline justify-between gap-2 border-b pb-2">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-accent-strong text-xs font-semibold tracking-[0.14em] uppercase">
                    {tier.step}
                  </span>
                  <h2 className="text-foreground text-base font-semibold tracking-tight">
                    {tier.title}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-muted-foreground hidden text-xs text-pretty md:block">
                    {tier.subtitle}
                  </p>
                  <span className="bg-muted/70 text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums">
                    {tierDone}/{tierLessonPool.length}
                  </span>
                </div>
              </div>

              <div className={`grid gap-3.5 ${gridCols}`}>
                {tier.resolvedLevels.map((level) => {
                  const inTrack = isLevelInTrack(level.id, track)
                  const matchingLessons = level.lessons.filter((lsn) =>
                    isLessonInTrack(lsn.id, level.id, track)
                  )
                  const scoped = matchingLessons.length > 0 ? matchingLessons : level.lessons
                  const total = scoped.length
                  const done = scoped.filter((lsn) => completed.has(lsn.id)).length
                  const isComplete = total > 0 && done === total
                  const isSelected = level.id === inspectedLevelId
                  const isResume = level.id === resumeLevelId && !isComplete
                  const isPrereq = focusPrereqs.has(level.id)
                  const isUnlock = focusUnlocks.has(level.id)
                  const shortTitle = level.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, "")
                  const percent = total > 0 ? Math.round((done / total) * 100) : 0

                  const dimmedByFilter =
                    (statusFilter === "done" && !isComplete) ||
                    (statusFilter === "todo" && isComplete)

                  const targets: LessonCompletionTarget[] = scoped.map((lsn) => ({
                    lessonId: lsn.id,
                    levelId: level.id as TutorialLevelId,
                  }))

                  return (
                    <div
                      key={level.id}
                      data-level-node={level.id}
                      onMouseEnter={() => setHoveredLevelId(level.id)}
                      onMouseLeave={() =>
                        setHoveredLevelId((cur) => (cur === level.id ? null : cur))
                      }
                      className={[
                        "group relative flex flex-col rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0",
                        isSelected
                          ? "border-accent bg-accent/[0.06] shadow-sm"
                          : isComplete
                            ? "border-emerald-600/40 bg-emerald-500/[0.04] dark:border-emerald-400/35"
                            : isPrereq || isUnlock
                              ? "border-accent/55 bg-card"
                              : "border-border bg-card hover:border-accent/45",
                        dimmedByFilter
                          ? "opacity-30"
                          : !inTrack
                            ? "opacity-55 hover:opacity-90"
                            : "opacity-100",
                      ].join(" ")}
                    >
                      {/* Main clickable card trigger (sibling of quick-check button — zero nested buttons!) */}
                      <button
                        type="button"
                        onClick={() => onSelectLevel(level.id)}
                        aria-pressed={isSelected}
                        className="focus-visible:ring-accent/50 flex flex-1 flex-col gap-3 rounded-2xl p-4 text-left focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <div className="flex items-center gap-2 pr-8">
                          <ProgressRing
                            size={34}
                            strokeWidth={2.75}
                            percent={percent}
                            complete={isComplete}
                          >
                            {isComplete ? (
                              <Check
                                className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                                strokeWidth={2.8}
                                aria-hidden="true"
                              />
                            ) : (
                              <span className="text-foreground text-xs font-semibold tabular-nums">
                                L{level.id}
                              </span>
                            )}
                          </ProgressRing>

                          <div className="flex flex-wrap items-center gap-1">
                            {isResume && (
                              <span className="border-accent/40 bg-accent/10 text-accent-strong inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold">
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                Up next
                              </span>
                            )}
                            {isPrereq && !isSelected && (
                              <span className="border-border bg-muted/70 text-foreground rounded-full border px-2 py-0.5 text-xs font-medium">
                                Prereq
                              </span>
                            )}
                            {isUnlock && !isSelected && !isPrereq && (
                              <span className="bg-accent/10 text-accent-strong rounded-full px-2 py-0.5 text-xs font-medium">
                                Unlocks
                              </span>
                            )}
                            {level.id === 12 && !isResume && !isPrereq && !isUnlock && (
                              <span className="bg-accent/10 text-accent-strong rounded-full px-2 py-0.5 text-xs font-semibold">
                                New
                              </span>
                            )}
                          </div>
                        </div>

                        <div>
                          <h3 className="text-foreground text-sm leading-snug font-semibold text-balance">
                            {shortTitle}
                          </h3>
                          <p className="text-muted-foreground mt-1 line-clamp-2 text-xs leading-relaxed text-pretty">
                            {level.tagline}
                          </p>
                        </div>

                        <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
                          <span
                            className={[
                              "font-medium tabular-nums",
                              !inTrack
                                ? "text-muted-foreground"
                                : isComplete
                                  ? "text-emerald-800 dark:text-emerald-400"
                                  : done > 0
                                    ? "text-accent-strong"
                                    : "text-muted-foreground",
                            ].join(" ")}
                          >
                            {!inTrack
                              ? "Outside track"
                              : isComplete
                                ? `All ${total} done`
                                : done > 0
                                  ? `${done} of ${total} done`
                                  : `${total} lessons`}
                          </span>
                          <span className="text-muted-foreground inline-flex items-center gap-0.5 tabular-nums">
                            <span>~{level.estimatedHours}h</span>
                            <ChevronRight
                              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </span>
                        </div>
                      </button>

                      {/* 1-Click Quick-Mark Level Known button (visible on hover, focus, or touch screens) */}
                      {targets.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleLevelKnown(targets, !isComplete, `Level ${level.id}`)
                          }
                          title={
                            isComplete
                              ? `Reset Level ${level.id}`
                              : `Mark Level ${level.id} as known`
                          }
                          aria-label={
                            isComplete
                              ? `Reset Level ${level.id} completion`
                              : `Mark Level ${level.id} as known`
                          }
                          className={[
                            "border-border bg-background focus-visible:ring-accent/50 absolute top-3.5 right-3.5 flex h-7 w-7 items-center justify-center rounded-full border transition-all focus-visible:ring-2 focus-visible:outline-none",
                            isComplete
                              ? "border-emerald-600/50 text-emerald-700 opacity-100 dark:border-emerald-400/50 dark:text-emerald-400"
                              : "text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 [@media(hover:none)]:opacity-100",
                          ].join(" ")}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
