"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useLessonCompletion } from "./useCompletedLessons"
import { groupSystemDesignLevels } from "@/lib/tutorials/system-design/sections"
import {
  SYSTEM_DESIGN_TRACKS,
  appendTrackParam,
  getSystemDesignTrack,
  isLessonInTrack,
  isLevelInTrack,
  sortByTrackOrder,
  type LeanSearchLesson,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"
import { lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import { LevelSyllabusRow } from "./syllabus/LevelSyllabusRow"
import { RoadmapCommandPalette } from "./roadmap/RoadmapCommandPalette"

/**
 * Book-syllabus layout for `/learn/system-design` (Direction A).
 *
 * Hierarchy comes from type, spacing, and 1px hairlines rather than cards, rings, or arrows:
 *  - Leads immediately with the one next lesson and the screen's single accent button.
 *  - Plain underlined track selector without pill containers or badges.
 *  - Four canonical `<details>` sections (first open by default, preserving every SSR SEO guard)
 *    with flat hairline level rows. Helpful background links appear only inside an opened level.
 */
export function SystemDesignPath({
  levels,
  lessonIndex = [],
}: {
  levels: PathLevelSummary[]
  lessonIndex?: LeanSearchLesson[]
}) {
  const { completed, signedIn, hasLocalOnlyProgress, toggleLesson, setLessonsCompleted } =
    useLessonCompletion()

  const arcs = useMemo(() => groupSystemDesignLevels(levels), [levels])
  const levelById = useMemo(
    () => new Map<number, PathLevelSummary>(levels.map((l) => [l.id, l])),
    [levels]
  )

  const [trackId, setTrackId] = useState<SystemDesignTrackId>("full")
  const [openArcs, setOpenArcs] = useState<Record<string, boolean>>(() =>
    arcs[0] ? { [arcs[0].section.id]: true } : {}
  )
  const [openLevelId, setOpenLevelId] = useState<number | null>(null)
  const [cmdOpen, setCmdOpen] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const param = new URLSearchParams(window.location.search).get("track")
    if (param && SYSTEM_DESIGN_TRACKS.some((t) => t.id === param)) {
      setTrackId(param as SystemDesignTrackId)
    }
  }, [])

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

  const selectTrack = (nextId: SystemDesignTrackId) => {
    setTrackId(nextId)
    if (nextId !== "full") {
      setOpenArcs(Object.fromEntries(arcs.map((a) => [a.section.id, true])))
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      if (nextId === "full") url.searchParams.delete("track")
      else url.searchParams.set("track", nextId)
      window.history.replaceState({}, "", url.toString())
    }
  }

  const trackLessonPool = useMemo(() => {
    if (track.lessonIds) {
      return sortByTrackOrder(
        lessonIndex.filter((l) => track.lessonIds!.includes(l.id)),
        track
      )
    }
    return lessonIndex.filter((l) => isLessonInTrack(l.id, l.levelId, track))
  }, [lessonIndex, track])

  const totalLessons = useMemo(
    () =>
      trackLessonPool.length > 0
        ? trackLessonPool.length
        : levels.reduce((sum, l) => sum + l.lessons.length, 0),
    [trackLessonPool, levels]
  )

  const completedCount = useMemo(
    () =>
      trackLessonPool.length > 0
        ? trackLessonPool.filter((lsn) => completed.has(lsn.id)).length
        : levels.reduce(
            (sum, l) => sum + l.lessons.filter((lsn) => completed.has(lsn.id)).length,
            0
          ),
    [trackLessonPool, levels, completed]
  )

  // Always resolves to a 3-segment lesson URL (never a duplicate 2-segment level index link).
  const nextLesson = useMemo(() => {
    if (trackLessonPool.length > 0) {
      const target = trackLessonPool.find((l) => !completed.has(l.id)) ?? trackLessonPool[0]!
      const level = levelById.get(target.levelId)
      const base = signedIn
        ? lessonWorkspacePath("system-design", target.levelSlug, target.id)
        : publicLessonPath("system-design", target.levelSlug, target.id)
      return {
        id: target.id,
        levelId: target.levelId,
        levelTitle: level?.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, "") ?? "",
        title: target.title,
        summary: target.summary,
        minutes: target.estimatedMinutes,
        href: appendTrackParam(base, track.id),
      }
    }
    const firstLevel = levels[0]
    const firstRef = firstLevel?.lessons[0]
    if (!firstLevel || !firstRef) return null
    const base = signedIn
      ? lessonWorkspacePath("system-design", firstLevel.slug, firstRef.id)
      : publicLessonPath("system-design", firstLevel.slug, firstRef.id)
    return {
      id: firstRef.id,
      levelId: firstLevel.id,
      levelTitle: firstLevel.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, ""),
      title: firstLevel.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, ""),
      summary: firstLevel.tagline,
      minutes: 15,
      href: appendTrackParam(base, track.id),
    }
  }, [trackLessonPool, completed, levelById, signedIn, track.id, levels])

  const lessonsByLevelId = useMemo(() => {
    const map = new Map<number, LeanSearchLesson[]>()
    for (const lesson of lessonIndex) {
      const list = map.get(lesson.levelId)
      if (list) list.push(lesson)
      else map.set(lesson.levelId, [lesson])
    }
    return map
  }, [lessonIndex])

  const jumpToLevel = (levelId: number) => {
    const owner = arcs.find((a) => a.levels.some((l) => l.id === levelId))
    if (owner) {
      setOpenArcs((prev) => ({ ...prev, [owner.section.id]: true }))
    }
    setOpenLevelId(levelId)
    requestAnimationFrame(() => {
      document
        .getElementById(`sd-level-${levelId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" })
    })
  }

  const allArcsOpen = arcs.every((a) => openArcs[a.section.id])

  if (levels.length === 0) return null

  return (
    <div className="flex flex-col">
      {/* Quiet syllabus header: title + single tabular ratio */}
      <header className="mb-9 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-foreground text-[15px] font-semibold tracking-tight">System Design</h1>
        <p className="text-muted-foreground font-mono text-xs tabular-nums">
          {completedCount} / {totalLessons} completed
          {hasLocalOnlyProgress ? " · saved locally" : ""}
        </p>
      </header>

      {/* THE ONE NEXT LESSON — immediate 3-second focal point, single accent element on screen */}
      {nextLesson && (
        <section aria-label="Next lesson" className="border-border border-b pb-9">
          <p className="text-muted-foreground mb-2 font-mono text-xs tabular-nums">
            Next · Level {nextLesson.levelId} · {nextLesson.minutes} min
          </p>
          <h2 className="text-foreground text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-[1.75rem]">
            {nextLesson.title}
          </h2>
          <p className="text-muted-foreground mt-2 max-w-[58ch] text-sm leading-relaxed text-pretty">
            {nextLesson.levelTitle ? `${nextLesson.levelTitle} — ` : ""}
            {nextLesson.summary}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-5">
            <Link
              href={nextLesson.href}
              className="bg-accent-strong text-accent-foreground hover:bg-accent focus-visible:ring-foreground inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span>{completedCount > 0 ? "Continue lesson" : "Start lesson"}</span>
              <span aria-hidden="true">→</span>
            </Link>
            <button
              type="button"
              onClick={() => jumpToLevel(nextLesson.levelId)}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground text-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
              View in Level {nextLesson.levelId}
            </button>
            <Link
              href="#drills"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground text-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
              Timed drills
            </Link>
          </div>
        </section>
      )}

      {/* Plain underlined track bar — zero pill chrome, zero filter toggles */}
      <div className="flex items-center justify-between gap-4 pt-5 pb-10">
        <div
          className="flex items-center gap-5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Curriculum track"
        >
          {SYSTEM_DESIGN_TRACKS.map((candidate) => {
            const selected = candidate.id === trackId
            const count = candidate.lessonIds?.length ?? null
            return (
              <button
                key={candidate.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectTrack(candidate.id)}
                className={[
                  "focus-visible:ring-foreground shrink-0 border-b-[1.5px] py-1.5 text-sm whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  selected
                    ? "border-foreground text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                ].join(" ")}
              >
                <span>{candidate.id === "full" ? "All levels" : candidate.shortLabel}</span>
                {count !== null && (
                  <span className="text-muted-foreground ml-1.5 font-mono text-xs font-normal tabular-nums">
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="hidden shrink-0 items-center gap-4 sm:flex">
          <button
            type="button"
            onClick={() =>
              setOpenArcs(Object.fromEntries(arcs.map((a) => [a.section.id, !allArcsOpen])))
            }
            className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground text-xs underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
          >
            {allArcsOpen ? "Collapse sections" : "Expand all"}
          </button>
          {lessonIndex.length > 0 && (
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground font-mono text-xs underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
              Find (⌘K)
            </button>
          )}
        </div>
      </div>

      {/* Book Table of Contents — 4 canonical `<details>` sections, hairline rows */}
      <div className="flex flex-col gap-10">
        {arcs.map(({ section, levels: arcLevels }, arcIndex) => {
          const isOpen = openArcs[section.id] ?? false
          const sectionLessons = arcLevels.reduce((sum, l) => sum + l.lessons.length, 0)

          return (
            <details
              key={section.id}
              open={isOpen}
              onToggle={(e) => {
                const nextOpen = (e.currentTarget as HTMLDetailsElement).open
                setOpenArcs((prev) => ({ ...prev, [section.id]: nextOpen }))
              }}
              className="group"
            >
              <summary className="focus-visible:ring-foreground flex cursor-pointer list-none items-baseline justify-between gap-4 pb-3 select-none marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <div className="min-w-0">
                  <h2 className="text-muted-foreground flex items-baseline gap-2.5 text-xs font-semibold tracking-[0.06em] uppercase">
                    <span className="font-mono font-normal tabular-nums">
                      {String(arcIndex + 1).padStart(2, "0")}
                    </span>
                    <span className="text-foreground">{section.title}</span>
                  </h2>
                  <p className="text-muted-foreground mt-1 text-xs leading-relaxed text-pretty">
                    {section.blurb}
                  </p>
                </div>
                <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
                  {arcLevels.length} levels · {sectionLessons}
                </span>
              </summary>

              <ol className="border-border divide-border divide-y border-t border-b">
                {arcLevels.map((level) => (
                  <LevelSyllabusRow
                    key={level.id}
                    level={level}
                    levelById={levelById}
                    lessons={lessonsByLevelId.get(level.id) ?? []}
                    inTrack={isLevelInTrack(level.id, track)}
                    isOpen={openLevelId === level.id}
                    nextLessonId={nextLesson?.id ?? null}
                    track={track}
                    completed={completed}
                    signedIn={signedIn}
                    onToggleOpen={() =>
                      setOpenLevelId((cur) => (cur === level.id ? null : level.id))
                    }
                    onJumpToLevel={jumpToLevel}
                    onToggleLesson={toggleLesson}
                    onSetLessonsCompleted={setLessonsCompleted}
                  />
                ))}
              </ol>
            </details>
          )
        })}
      </div>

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
