"use client"

import { type ReactNode, useEffect, useMemo, useState } from "react"
import { SystemDesignRoadmapGraph } from "./SystemDesignRoadmapGraph"
import { useLessonCompletion } from "./useCompletedLessons"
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
import { lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import {
  RoadmapControlDock,
  type RoadmapStatusFilter,
  type RoadmapViewMode,
} from "./roadmap/RoadmapControlDock"
import { RoadmapHeroProgress } from "./roadmap/RoadmapHeroProgress"
import { RoadmapLevelSheet } from "./roadmap/RoadmapLevelSheet"
import { RoadmapCommandPalette } from "./roadmap/RoadmapCommandPalette"
import { RoadmapSyllabusList } from "./roadmap/RoadmapSyllabusList"

/**
 * Interactive System Design Spatial Roadmap + SEO-intact Syllabus for `/learn/system-design`.
 *
 * Apple-HIG spatial layout:
 *  - Full 100% canvas width (replaces the permanently pinned 390px left sidebar).
 *  - Compact asymmetric header pairing the page heading with a live SVG progress capsule.
 *  - Single sticky frosted control dock (`Full | Intern | FDE | Scaling | Crypto | AI Infra`,
 *    `⌘K` Spotlight jump, status filter, and `Map | List` toggle).
 *  - On-demand Slide-Over Level Inspector Sheet (desktop right / mobile swipe bottom sheet)
 *    with direct 1-click lesson, module, and level checkoffs + Undo toasts.
 *  - Preserves every SEO invariant via `RoadmapSyllabusList` in initial SSR HTML.
 */
export function SystemDesignPath({
  levels,
  lessonIndex = [],
  header,
}: {
  levels: PathLevelSummary[]
  /** Lean per-lesson metadata for instant ⌘K search, track progress, and sheet checklists. */
  lessonIndex?: LeanSearchLesson[]
  /** Optional server-rendered page heading seated beside the live progress capsule. */
  header?: ReactNode
}) {
  const { completed, signedIn, hasLocalOnlyProgress, toggleLesson, setLessonsCompleted } =
    useLessonCompletion()

  const [trackId, setTrackId] = useState<SystemDesignTrackId>("full")
  const [viewMode, setViewMode] = useState<RoadmapViewMode>("map")
  const [statusFilter, setStatusFilter] = useState<RoadmapStatusFilter>("all")
  const [inspectedLevelId, setInspectedLevelId] = useState<number | null>(null)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [openArcs, setOpenArcs] = useState<Record<string, boolean>>({})

  // Hydrate `?track=...` query parameter on mount without making the server route dynamic.
  useEffect(() => {
    if (typeof window === "undefined") return
    const param = new URLSearchParams(window.location.search).get("track")
    if (param && SYSTEM_DESIGN_TRACKS.some((t) => t.id === param)) {
      setTrackId(param as SystemDesignTrackId)
    }
  }, [])

  // Global ⌘K / Ctrl+K shortcut for Spotlight jump.
  useEffect(() => {
    if (lessonIndex.length === 0) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCmdOpen((prev) => !prev)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [lessonIndex.length])

  const track = useMemo(() => getSystemDesignTrack(trackId), [trackId])
  const arcs = useMemo(() => groupSystemDesignLevels(levels), [levels])

  const selectTrack = (nextId: SystemDesignTrackId) => {
    setTrackId(nextId)
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      if (nextId === "full") url.searchParams.delete("track")
      else url.searchParams.set("track", nextId)
      window.history.replaceState({}, "", url.toString())
    }
  }

  const handleViewModeChange = (next: RoadmapViewMode) => {
    setViewMode(next)
    if (next === "list") {
      setOpenArcs(Object.fromEntries(arcs.map((a) => [a.section.id, true])))
    }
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

  const resumeLevel = useMemo(() => {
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
      }) ??
      candidateLevels[0] ??
      null
    )
  }, [completed, levels, track])

  // Resolve CTA to a 3-segment lesson URL (never a duplicate 2-segment level index link).
  const nextAction = useMemo(() => {
    if (trackLessonPool.length > 0) {
      const next = trackLessonPool.find((l) => !completed.has(l.id)) ?? trackLessonPool[0]!
      const base = signedIn
        ? lessonWorkspacePath("system-design", next.levelSlug, next.id)
        : publicLessonPath("system-design", next.levelSlug, next.id)
      return { title: next.title, href: appendTrackParam(base, track.id) }
    }
    const targetLevel = resumeLevel ?? levels[0]
    const firstLesson = targetLevel?.lessons[0]
    if (!targetLevel || !firstLesson) {
      return { title: "Start System Design", href: "/learn/system-design" }
    }
    const base = signedIn
      ? lessonWorkspacePath("system-design", targetLevel.slug, firstLesson.id)
      : publicLessonPath("system-design", targetLevel.slug, firstLesson.id)
    return { title: targetLevel.title, href: appendTrackParam(base, track.id) }
  }, [trackLessonPool, completed, signedIn, track.id, resumeLevel, levels])

  const inspectedLevel = useMemo(
    () =>
      inspectedLevelId !== null ? (levels.find((l) => l.id === inspectedLevelId) ?? null) : null,
    [inspectedLevelId, levels]
  )

  const lessonsByLevelId = useMemo(() => {
    const map = new Map<number, LeanSearchLesson[]>()
    for (const lesson of lessonIndex) {
      const list = map.get(lesson.levelId)
      if (list) list.push(lesson)
      else map.set(lesson.levelId, [lesson])
    }
    return map
  }, [lessonIndex])

  if (levels.length === 0) return null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        {header && <div className="min-w-0 flex-1">{header}</div>}
        <RoadmapHeroProgress
          completedCount={totalCompletedLessons}
          totalCount={totalCourseLessons}
          trackShortLabel={track.shortLabel}
          nextLessonTitle={nextAction.title}
          nextLessonHref={nextAction.href}
          hasLocalOnlyProgress={hasLocalOnlyProgress}
        />
      </div>

      <RoadmapControlDock
        trackId={trackId}
        onSelectTrack={selectTrack}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onOpenCommandPalette={() => setCmdOpen(true)}
        lessonCount={lessonIndex.length}
      />

      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
        <p className="max-w-3xl text-pretty">
          <span className="text-foreground font-semibold">{track.label}:</span> {track.description}{" "}
          <span className="text-accent-strong font-medium">({track.estimatedHours})</span>
        </p>
        <p className="hidden items-center gap-1.5 lg:inline-flex">
          <span className="bg-accent inline-block h-2 w-2 rounded-full" aria-hidden="true" />
          Hover to trace prerequisites · Click any level to inspect &amp; check off
        </p>
      </div>

      {viewMode === "map" && (
        <SystemDesignRoadmapGraph
          levels={levels}
          inspectedLevelId={inspectedLevelId}
          resumeLevelId={completed.size > 0 ? (resumeLevel?.id ?? null) : (levels[0]?.id ?? null)}
          track={track}
          statusFilter={statusFilter}
          completed={completed}
          onSelectLevel={(id) => setInspectedLevelId(id)}
          onToggleLevelKnown={setLessonsCompleted}
        />
      )}

      <RoadmapSyllabusList
        arcs={arcs}
        openArcs={openArcs}
        onToggleArc={(sectionId, open) => setOpenArcs((prev) => ({ ...prev, [sectionId]: open }))}
        viewMode={viewMode}
        statusFilter={statusFilter}
        track={track}
        completed={completed}
        signedIn={signedIn}
        lessonsByLevelId={lessonsByLevelId}
        onInspectLevel={(id) => setInspectedLevelId(id)}
        onToggleLesson={toggleLesson}
        onSetLessonsCompleted={setLessonsCompleted}
      />

      <RoadmapLevelSheet
        level={inspectedLevel}
        allLevels={levels}
        lessonIndex={lessonIndex}
        track={track}
        completed={completed}
        signedIn={signedIn}
        onClose={() => setInspectedLevelId(null)}
        onSelectLevel={(id) => setInspectedLevelId(id)}
        onToggleLesson={toggleLesson}
        onSetLessonsCompleted={setLessonsCompleted}
      />

      {cmdOpen && (
        <RoadmapCommandPalette
          open={cmdOpen}
          onOpenChange={setCmdOpen}
          lessonIndex={lessonIndex}
          track={track}
          completed={completed}
          signedIn={signedIn}
          onSelectTrack={selectTrack}
          onToggleLesson={toggleLesson}
        />
      )}
    </div>
  )
}
