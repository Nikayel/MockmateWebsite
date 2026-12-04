"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { LESSON_SECTION_ORDER, useTutorialStore } from "@/lib/stores/tutorial-store"
import { resolveEntrySection, type EntryPhase } from "@/lib/tutorials/entry-phase"
import { levelProgressPercent, type LessonNavModel } from "@/lib/tutorials/level-path"
import type { LessonSection, TutorialLevelId } from "@/lib/tutorials/types"
import type { OutlineModuleGroup, UpNextLesson } from "./LessonOutline"
import { notifyLessonCompletedChange, useCompletedLessons } from "./useCompletedLessons"
import { useLearnTimeTracker } from "./useLearnTimeTracker"
import { useTutorialProgressSync } from "./useTutorialProgressSync"

/**
 * The lesson state machine shared by every Learn player (Python, Data Engineering, System Design).
 *
 * It owns what is the same across courses: progress sync and time tracking, which phase is open,
 * where a visit resumes (including `?start=apply` from the reading page), saving a section, the
 * outline's completion marks, the header's level progress, and the tab title. Players own only
 * what differs: how an exercise is rendered and graded.
 */
export interface UseLessonFlowOptions<Id extends TutorialLevelId> {
  lessonId: string
  lessonTitle: string
  levelId: Id
  nav: LessonNavModel<Id>
  /** Tab title suffix, e.g. "Learn Python". */
  titleSuffix: string
  entryPhase?: EntryPhase | null
  onSectionComplete?: (section: LessonSection) => void
  /**
   * Map a section to the phase that renders it. System Design shows Apply and Practice on one
   * screen, so it maps practice to apply. Identity by default.
   */
  phaseFor?: (section: LessonSection) => LessonSection
  /** Extra value that, when it changes, scrolls the lesson back to the top (besides the phase). */
  scrollKey?: unknown
}

const identity = (section: LessonSection) => section

export function useLessonFlow<Id extends TutorialLevelId>({
  lessonId,
  lessonTitle,
  levelId,
  nav,
  titleSuffix,
  entryPhase,
  onSectionComplete,
  phaseFor = identity,
  scrollKey,
}: UseLessonFlowOptions<Id>) {
  const { reload } = useTutorialProgressSync(lessonId, levelId)
  useLearnTimeTracker(lessonId, levelId)

  const sections = useTutorialStore((s) => s.sections)
  const storeLessonId = useTutorialStore((s) => s.lessonId)
  const isLoading = useTutorialStore((s) => s.isLoading)
  const error = useTutorialStore((s) => s.error)
  const startSection = useTutorialStore((s) => s.startSection)
  const completeSection = useTutorialStore((s) => s.completeSection)

  const [active, setActive] = useState<LessonSection>("teach")
  const centerRef = useRef<HTMLElement>(null)

  const [passedSections, setPassedSections] = useState<Partial<Record<LessonSection, boolean>>>({})
  const markPassed = (section: LessonSection) =>
    setPassedSections((prev) => ({ ...prev, [section]: true }))

  useEffect(() => {
    const previous = document.title
    document.title = `${lessonTitle} | ${titleSuffix}`
    return () => {
      document.title = previous
    }
  }, [lessonTitle, titleSuffix])

  const markComplete = (section: LessonSection, score?: number) => {
    completeSection(section, score)
    if (section === "practice") notifyLessonCompletedChange(lessonId, true)
    onSectionComplete?.(section)
  }

  /**
   * A pass IS the bar, so it saves the section on the spot. A separate "Mark as done" click after a
   * pass only cost a click at the moment of momentum. A passing run always scores 100.
   */
  const passSection = (section: "apply" | "practice") => {
    markPassed(section)
    if (sections[section] === "completed") return
    markComplete(section, section === "practice" ? 100 : undefined)
  }

  const didResume = useRef(false)
  useEffect(() => {
    if (isLoading || didResume.current) return
    if (storeLessonId !== lessonId) return
    didResume.current = true
    const { section, skipRead } = resolveEntrySection(
      sections,
      LESSON_SECTION_ORDER,
      entryPhase ?? null
    )
    if (skipRead) markComplete("teach")
    if (section) setActive(phaseFor(section))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per lesson load
  }, [isLoading, sections, storeLessonId, lessonId])

  const goToSection = (section: LessonSection) => {
    const target = phaseFor(section)
    setActive(target)
    startSection(target)
  }

  useEffect(() => {
    centerRef.current?.scrollTo({ top: 0 })
  }, [active, scrollKey])

  const completedIds = useCompletedLessons()
  const upNext: UpNextLesson[] = useMemo(
    () => nav.upNext.map((l) => ({ ...l, isCompleted: completedIds.has(l.id) })),
    [nav.upNext, completedIds]
  )
  const levelModules: OutlineModuleGroup[] | undefined = useMemo(
    () =>
      nav.levelModules?.map((mod) => ({
        id: mod.id,
        title: mod.title,
        lessons: mod.lessons.map((l) => ({ ...l, isCompleted: completedIds.has(l.id) })),
      })),
    [nav.levelModules, completedIds]
  )
  const levelPercent = levelProgressPercent(nav.levelLessonIds, completedIds, {
    id: lessonId,
    done: sections.practice === "completed",
  })

  return {
    reload,
    sections,
    isLoading,
    error,
    active,
    goToSection,
    centerRef,
    passedSections,
    markPassed,
    markComplete,
    passSection,
    upNext,
    levelModules,
    levelPercent,
  }
}
