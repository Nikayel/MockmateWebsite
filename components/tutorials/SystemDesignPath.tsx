"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  List,
  Map as MapIcon,
  Search,
  X,
} from "lucide-react"
import { SystemDesignLevelPreview } from "./SystemDesignLevelPreview"
import { SystemDesignRoadmapGraph } from "./SystemDesignRoadmapGraph"
import { useCompletedLessons } from "./useCompletedLessons"
import { groupSystemDesignLevels } from "@/lib/tutorials/system-design/sections"
import {
  SYSTEM_DESIGN_TRACKS,
  appendTrackParam,
  getSystemDesignTrack,
  isLessonInTrack,
  sortByTrackOrder,
  type LeanSearchLesson,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"
import { levelPath, lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"
import { useAuth } from "@/lib/auth-context"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import type { DifficultyLevel } from "@/lib/scenarios/types"

const DIFFICULTY_OPTIONS: ReadonlyArray<{ id: "all" | DifficultyLevel; label: string }> = [
  { id: "all", label: "All levels" },
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
]

/**
 * Interactive System Design Roadmap + SEO-intact Level Syllabus for `/learn/system-design`.
 *
 * Keeps every SEO invariant intact (`renderToStaticMarkup` renders every level `<a href>` exactly
 * once inside native `<details>` arcs with most collapsed) while layering:
 *  - Goal-based track lenses (`Full Roadmap`, `Intern & New Grad`, `Scaling`, `Cryptography`, `AI Infra`)
 *  - Deterministic visual roadmap graph (`SystemDesignRoadmapGraph`) with click-to-inspect detail panel
 *  - Returning-learner Resume banner + overall progress bar
 *  - Instant lesson search + difficulty filter across the whole corpus
 */
export function SystemDesignPath({
  levels,
  lessonIndex = [],
}: {
  levels: PathLevelSummary[]
  /** Lean per-lesson metadata for instant search & curated track lesson picks. */
  lessonIndex?: LeanSearchLesson[]
}) {
  const completed = useCompletedLessons()
  const { user, initialized } = useAuth()
  const signedIn = initialized && Boolean(user)

  const [trackId, setTrackId] = useState<SystemDesignTrackId>("full")
  const [viewMode, setViewMode] = useState<"map" | "syllabus">("map")
  const [searchQuery, setSearchQuery] = useState("")
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | DifficultyLevel>("all")
  const [activeId, setActiveId] = useState<number>(levels[0]?.id ?? 0)
  const [openArcs, setOpenArcs] = useState<Record<string, boolean>>({})
  const chosen = useRef(false)
  const previewRef = useRef<HTMLDivElement | null>(null)

  // Hydrate `?track=...` query parameter on mount without making the server route dynamic.
  useEffect(() => {
    if (typeof window === "undefined") return
    const param = new URLSearchParams(window.location.search).get("track")
    if (param && SYSTEM_DESIGN_TRACKS.some((t) => t.id === param)) {
      setTrackId(param as SystemDesignTrackId)
    }
  }, [])

  const track = useMemo(() => getSystemDesignTrack(trackId), [trackId])
  const arcs = useMemo(() => groupSystemDesignLevels(levels), [levels])

  const completedIn = (level: PathLevelSummary) =>
    level.lessons.filter((lesson) => completed.has(lesson.id)).length

  const resumeLevel = useMemo(() => {
    if (completed.size === 0) return null
    const candidateLevels =
      track.levelIds.length > 0
        ? track.levelIds
            .map((id) => levels.find((l) => l.id === id))
            .filter((l): l is PathLevelSummary => l !== undefined)
        : levels
    return (
      candidateLevels.find((level) => {
        const pool = track.lessonIds
          ? sortByTrackOrder(
              level.lessons.filter((l) => track.lessonIds!.includes(l.id)),
              track
            )
          : level.lessons
        return pool.length > 0 && pool.some((lesson) => !completed.has(lesson.id))
      }) ?? null
    )
  }, [completed, levels, track])

  // Point the inspector and open the right syllabus arc once progress loads.
  useEffect(() => {
    if (chosen.current || !resumeLevel) return
    setActiveId(resumeLevel.id)
    const ownerArc = arcs.find((a) => a.levels.some((l) => l.id === resumeLevel.id))
    if (ownerArc) {
      setOpenArcs((prev) => ({ ...prev, [ownerArc.section.id]: true }))
    }
  }, [resumeLevel, arcs])

  const selectTrack = (nextId: SystemDesignTrackId) => {
    setTrackId(nextId)
    const nextTrack = getSystemDesignTrack(nextId)
    if (nextTrack.levelIds.length > 0 && !nextTrack.levelIds.includes(activeId)) {
      const firstMatch = levels.find((l) => nextTrack.levelIds.includes(l.id))
      if (firstMatch) setActiveId(firstMatch.id)
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      if (nextId === "full") url.searchParams.delete("track")
      else url.searchParams.set("track", nextId)
      window.history.replaceState({}, "", url.toString())
    }
  }

  const active = levels.find((level) => level.id === activeId) ?? levels[0]

  const entryHref = (level: PathLevelSummary): string => {
    const trackFiltered = track.lessonIds
      ? sortByTrackOrder(
          level.lessons.filter((l) => track.lessonIds!.includes(l.id)),
          track
        )
      : level.lessons
    const pool = trackFiltered.length > 0 ? trackFiltered : level.lessons
    const next = pool.find((lesson) => !completed.has(lesson.id)) ?? pool[0]
    if (!next) return levelPath("system-design", level.slug)
    const base = signedIn
      ? lessonWorkspacePath("system-design", level.slug, next.id)
      : publicLessonPath("system-design", level.slug, next.id)
    return appendTrackParam(base, track.id)
  }

  const trackLessonPool = useMemo(() => {
    if (track.lessonIds) {
      const inIndex = lessonIndex.filter((l) => track.lessonIds!.includes(l.id))
      return sortByTrackOrder(inIndex, track)
    }
    return lessonIndex.filter((l) => isLessonInTrack(l.id, l.levelId, track))
  }, [lessonIndex, track])

  const totalCourseLessons = useMemo(
    () =>
      trackLessonPool.length > 0
        ? trackLessonPool.length
        : levels.reduce((sum, l) => sum + l.lessons.length, 0),
    [trackLessonPool, levels]
  )
  const totalCompletedLessons = useMemo(
    () =>
      trackLessonPool.length > 0
        ? trackLessonPool.filter((lsn) => completed.has(lsn.id)).length
        : levels.reduce(
            (sum, l) => sum + l.lessons.filter((lsn) => completed.has(lsn.id)).length,
            0
          ),
    [trackLessonPool, levels, completed]
  )

  const resumeLesson = useMemo(() => {
    if (!signedIn || completed.size === 0) return null
    if (track.lessonIds && trackLessonPool.length > 0) {
      const nextTrackItem = trackLessonPool.find((l) => !completed.has(l.id))
      if (!nextTrackItem) return null
      return {
        title: nextTrackItem.title,
        href: appendTrackParam(
          lessonWorkspacePath("system-design", nextTrackItem.levelSlug, nextTrackItem.id),
          track.id
        ),
      }
    }
    const targetLevel = resumeLevel ?? levels[0]
    if (!targetLevel) return null
    const nextRef = targetLevel.lessons.find((l) => !completed.has(l.id))
    if (!nextRef) return null
    const meta = lessonIndex.find((item) => item.id === nextRef.id)
    return {
      title: meta?.title ?? nextRef.id,
      href: appendTrackParam(
        lessonWorkspacePath("system-design", targetLevel.slug, nextRef.id),
        track.id
      ),
    }
  }, [signedIn, completed, track, trackLessonPool, resumeLevel, levels, lessonIndex])

  const activeTrackLessons = useMemo(
    () =>
      active
        ? sortByTrackOrder(
            lessonIndex.filter(
              (lesson) =>
                lesson.levelId === active.id && isLessonInTrack(lesson.id, active.id, track)
            ),
            track
          )
        : [],
    [active, lessonIndex, track]
  )

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const isFiltering = normalizedQuery.length > 0 || difficultyFilter !== "all"

  const filteredLessons = useMemo(() => {
    if (!isFiltering) return []
    return lessonIndex
      .filter((lesson) => {
        if (!isLessonInTrack(lesson.id, lesson.levelId, track)) return false
        if (difficultyFilter !== "all" && lesson.difficulty !== difficultyFilter) return false
        if (normalizedQuery.length > 0) {
          const haystack =
            `${lesson.title} ${lesson.summary} ${lesson.skills.join(" ")}`.toLowerCase()
          if (!haystack.includes(normalizedQuery)) return false
        }
        return true
      })
      .slice(0, 24)
  }, [isFiltering, lessonIndex, track, difficultyFilter, normalizedQuery])

  if (!active) return null

  return (
    <div className="flex flex-col gap-6">
      {/* Returning-learner Resume Banner (only when signed in with real progress) */}
      {resumeLesson && (
        <div className="border-accent/40 bg-accent/[0.06] flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-accent-strong text-xs font-semibold tracking-wide uppercase">
              Continue where you left off · {totalCompletedLessons}/{totalCourseLessons} lessons
              done
            </p>
            <p className="text-foreground mt-0.5 truncate text-base font-semibold">
              {resumeLesson.title}
            </p>
          </div>
          <Link
            href={resumeLesson.href}
            className="bg-accent-strong text-accent-foreground hover:bg-accent/90 focus-visible:ring-accent/50 inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            Resume lesson
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Goal / Role Track Selector + View Switcher + Instant Search */}
      <div className="border-border bg-card/50 flex flex-col gap-4 rounded-2xl border p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Compass className="text-accent-strong h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-foreground text-sm font-semibold">Choose your roadmap track</span>
          </div>

          <div
            className="border-border bg-muted/40 inline-flex items-center rounded-lg border p-0.5"
            role="group"
            aria-label="Roadmap view mode"
          >
            <button
              type="button"
              onClick={() => setViewMode("map")}
              aria-pressed={viewMode === "map"}
              className={[
                "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                viewMode === "map"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Roadmap
            </button>
            <button
              type="button"
              onClick={() => setViewMode("syllabus")}
              aria-pressed={viewMode === "syllabus"}
              className={[
                "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                viewMode === "syllabus"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              Syllabus
            </button>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="System Design learning tracks"
        >
          {SYSTEM_DESIGN_TRACKS.map((candidate) => {
            const selected = candidate.id === trackId
            return (
              <button
                key={candidate.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectTrack(candidate.id)}
                className={[
                  "focus-visible:ring-accent/50 inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  selected
                    ? "border-accent bg-accent-strong text-accent-foreground"
                    : "border-border bg-background text-foreground hover:border-accent/50",
                ].join(" ")}
              >
                <span>{candidate.label}</span>
                {candidate.badge && !selected && (
                  <span className="bg-accent/15 text-accent-strong rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                    {candidate.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs text-pretty">
            <span className="text-foreground font-semibold">{track.label}:</span>{" "}
            {track.description}{" "}
            <span className="text-accent-strong font-medium">({track.estimatedHours})</span>
          </p>
        </div>

        {/* Instant Search & Difficulty Filter */}
        {lessonIndex.length > 0 && (
          <div className="border-border flex flex-wrap items-center gap-2.5 border-t pt-3.5">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${lessonIndex.length} lessons (caching, E2EE, intern, Kafka)…`}
                aria-label="Search System Design lessons"
                className="border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-accent/50 h-9 w-full rounded-lg border pr-8 pl-9 text-sm focus-visible:ring-2 focus-visible:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by difficulty">
              {DIFFICULTY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDifficultyFilter(opt.id)}
                  aria-pressed={difficultyFilter === opt.id}
                  className={[
                    "h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                    difficultyFilter === opt.id
                      ? "border-accent bg-accent/10 text-accent-strong"
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Live Search Results Panel */}
      {isFiltering && (
        <section
          aria-label="Matching lessons"
          className="border-border bg-card/60 rounded-2xl border p-4 sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-foreground text-sm font-semibold">
              {filteredLessons.length === 0
                ? "No lessons match that filter"
                : `${filteredLessons.length} matching ${filteredLessons.length === 1 ? "lesson" : "lessons"}`}
            </h2>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("")
                setDifficultyFilter("all")
              }}
              className="text-accent-strong text-xs font-medium hover:underline"
            >
              Reset filters
            </button>
          </div>
          {filteredLessons.length > 0 && (
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredLessons.map((lesson) => {
                const baseHref = signedIn
                  ? lessonWorkspacePath("system-design", lesson.levelSlug, lesson.id)
                  : publicLessonPath("system-design", lesson.levelSlug, lesson.id)
                const href = appendTrackParam(baseHref, track.id)
                const done = completed.has(lesson.id)
                return (
                  <li key={lesson.id}>
                    <Link
                      href={href}
                      className="border-border bg-card hover:border-accent/50 focus-visible:ring-accent/50 flex h-full flex-col gap-1.5 rounded-xl border p-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-accent-strong font-semibold">L{lesson.levelId}</span>
                        <span className="text-muted-foreground capitalize">
                          {lesson.difficulty} · {lesson.estimatedMinutes}m
                        </span>
                      </div>
                      <p className="text-foreground text-sm font-semibold">{lesson.title}</p>
                      <p className="text-muted-foreground line-clamp-2 text-xs">{lesson.summary}</p>
                      {done && (
                        <span className="text-accent-strong mt-auto inline-flex items-center gap-1 pt-1 text-xs font-medium">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Completed
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {/* Main Split: Pinned Level Inspector LEFT, Interactive Roadmap / Collapsible Syllabus RIGHT */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(330px,390px)_1fr] lg:gap-10">
        <div ref={previewRef} className="scroll-mt-24 lg:sticky lg:top-24">
          <SystemDesignLevelPreview
            level={active}
            href={entryHref(active)}
            completedCount={completedIn(active)}
            track={track}
            trackLessons={activeTrackLessons}
            completed={completed}
            signedIn={signedIn}
          />
        </div>

        <div className="flex flex-col gap-6">
          {viewMode === "map" && (
            <SystemDesignRoadmapGraph
              levels={levels}
              activeLevelId={active.id}
              resumeLevelId={resumeLevel?.id ?? null}
              track={track}
              completed={completed}
              signedIn={signedIn}
              onSelectLevel={(id) => {
                chosen.current = true
                setActiveId(id)
                // Below `lg`, the preview sits above the roadmap stack, so bring it into view on tap.
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              }}
            />
          )}

          {/* Canonical <details> Syllabus — always in the DOM so crawlers and JS-disabled readers
              receive every level <a href> exactly once in initial SSR HTML. Collapsed by default in
              Roadmap mode to avoid a redundant wall below the visual graph. */}
          <div className="flex flex-col gap-3">
            {viewMode === "map" && (
              <p className="text-muted-foreground text-xs font-semibold tracking-[0.16em] uppercase">
                Full level-by-level syllabus
              </p>
            )}
            {arcs.map(({ section, levels: arcLevels }, arcIndex) => {
              const isOpen = openArcs[section.id] ?? (viewMode === "syllabus" && arcIndex === 0)
              return (
                <details
                  key={section.id}
                  open={isOpen}
                  onToggle={(e) => {
                    const nextOpen = (e.currentTarget as HTMLDetailsElement).open
                    setOpenArcs((prev) => ({ ...prev, [section.id]: nextOpen }))
                  }}
                  className="group border-border bg-card/40 rounded-xl border"
                >
                  <summary className="hover:bg-accent/[0.03] focus-visible:ring-accent/50 flex cursor-pointer list-none items-start gap-3 rounded-xl p-5 transition-colors marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    <ChevronDown
                      className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-accent-strong text-xs font-semibold tracking-[0.18em] uppercase">
                        {section.title}
                      </h2>
                      <p className="text-muted-foreground mt-1.5 text-sm text-pretty">
                        {section.blurb}
                      </p>
                      <p className="text-muted-foreground mt-2 text-xs">
                        {arcLevels.length} {arcLevels.length === 1 ? "level" : "levels"}
                        {" · "}
                        {arcLevels.reduce((total, level) => total + level.lessons.length, 0)}{" "}
                        lessons
                      </p>
                    </div>
                  </summary>

                  <ol className="px-5 pb-5">
                    {arcLevels.map((level, indexInArc) => {
                      const lessonCount = level.lessons.length
                      const doneCount = completedIn(level)
                      const isComplete = signedIn && lessonCount > 0 && doneCount === lessonCount
                      const isActive = level.id === active.id

                      return (
                        <li key={level.id} className="flex gap-4">
                          <div className="flex w-9 shrink-0 flex-col items-center">
                            <span
                              className={[
                                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors",
                                isComplete
                                  ? "bg-accent-strong text-accent-foreground border-transparent"
                                  : isActive
                                    ? "border-accent text-accent-strong bg-accent/10"
                                    : "border-border text-muted-foreground",
                              ].join(" ")}
                              aria-hidden="true"
                            >
                              {level.id}
                            </span>
                            {indexInArc < arcLevels.length - 1 && (
                              <span
                                className={[
                                  "my-2 w-px flex-1 transition-colors",
                                  isComplete ? "bg-accent" : "bg-border",
                                ].join(" ")}
                                aria-hidden="true"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 pb-4">
                            <Link
                              href={levelPath("system-design", level.slug)}
                              onFocus={() => {
                                chosen.current = true
                                setActiveId(level.id)
                              }}
                              className={[
                                "group focus-visible:ring-accent/50 block rounded-xl border p-5 transition-colors focus-visible:ring-2 focus-visible:outline-none",
                                isActive
                                  ? "border-border bg-card lg:border-accent/50 lg:bg-accent/[0.06] lg:shadow-sm"
                                  : "border-border bg-card hover:border-accent/40 hover:bg-accent/[0.03]",
                              ].join(" ")}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <h3 className="text-foreground min-w-0 font-semibold text-balance">
                                  {level.title}
                                </h3>
                                {isComplete && (
                                  <span
                                    className="bg-accent-strong text-accent-foreground flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                                    aria-label="Level complete"
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  </span>
                                )}
                              </div>
                              <p className="text-muted-foreground mt-1 text-sm text-pretty">
                                {level.tagline}
                              </p>
                              <p className="text-muted-foreground mt-3 text-xs">
                                {lessonCount === 0
                                  ? "Lessons coming soon"
                                  : `${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}`}{" "}
                                · ~{level.estimatedHours}h
                                {signedIn && doneCount > 0 && (
                                  <span className="text-accent-strong font-medium">
                                    {" · "}
                                    {doneCount}/{lessonCount} done
                                  </span>
                                )}
                              </p>
                            </Link>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </details>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
