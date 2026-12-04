"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LESSON_SECTION_ORDER, useTutorialStore } from "@/lib/stores/tutorial-store"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { levelProgressPercent } from "@/lib/tutorials/level-path"
import { lessonWorkspacePath, trackPath } from "@/lib/tutorials/lesson-routes"
import { prewarmSqlRuntime } from "@/lib/workspace-execution"
import { useCompletedLessons } from "./useCompletedLessons"
import { TeachPanel } from "./TeachPanel"
import { SqlExerciseRunner } from "./SqlExerciseRunner"
import { WorkspaceExerciseRunner, type WorkspaceEditorState } from "./WorkspaceExerciseRunner"
import { useLearnTimeTracker } from "./useLearnTimeTracker"
import { useTutorialProgressSync } from "./useTutorialProgressSync"
import { LessonWorkspaceShell } from "./LessonWorkspaceShell"
import type { OutlineModuleGroup, UpNextLesson } from "./LessonOutline"
import { LessonHeader } from "./LessonHeader"
import type { ExerciseBriefMeta } from "./ExerciseBrief"
import { ExtraPracticeSection } from "./ExtraPracticeSection"
import { LessonErrorBanner, LessonLoadingState } from "./LessonProgressStates"
import { resolveEntrySection, type EntryPhase } from "@/lib/tutorials/entry-phase"
import { LessonCompletePanel } from "./LessonCompletePanel"
import { SectionDoneButton } from "./SectionDoneButton"
import { LessonTelemetryProvider } from "./LessonTelemetryProvider"
import type { LessonSection, SqlExercise, SqlLesson } from "@/lib/tutorials/types"

export interface SqlLessonPlayerProps {
  lesson: SqlLesson
  level: LeanTutorialLevel
  nav: LessonNavModel
  onSectionComplete?: (section: LessonSection) => void
  /** `?start=apply` from the public reading page: Read is already done. */
  entryPhase?: EntryPhase | null
}

export function SqlLessonPlayer({
  lesson,
  level,
  nav,
  onSectionComplete,
  entryPhase,
}: SqlLessonPlayerProps) {
  const { reload } = useTutorialProgressSync(lesson.id, level.id)
  useLearnTimeTracker(lesson.id, level.id)

  const sections = useTutorialStore((s) => s.sections)
  const storeLessonId = useTutorialStore((s) => s.lessonId)
  const isLoading = useTutorialStore((s) => s.isLoading)
  const error = useTutorialStore((s) => s.error)
  const startSection = useTutorialStore((s) => s.startSection)
  const completeSection = useTutorialStore((s) => s.completeSection)

  const [active, setActive] = useState<LessonSection>("teach")
  const centerRef = useRef<HTMLElement>(null)
  const [codeByExercise, setCodeByExercise] = useState<Record<string, string>>({
    [lesson.apply.id]: lesson.apply.starterCode,
    [lesson.practice.id]: lesson.practice.starterCode,
  })
  const [workspaceStateByExercise, setWorkspaceStateByExercise] = useState<
    Record<string, WorkspaceEditorState>
  >({})

  const [passedSections, setPassedSections] = useState<Partial<Record<LessonSection, boolean>>>({})
  const markPassed = (section: LessonSection) =>
    setPassedSections((prev) => ({ ...prev, [section]: true }))

  const [scoreBySection, setScoreBySection] = useState<Partial<Record<LessonSection, number>>>({})
  const recordScore = (section: LessonSection, score: number) =>
    setScoreBySection((prev) => ({ ...prev, [section]: score }))

  useEffect(() => {
    prewarmSqlRuntime()
  }, [])

  useEffect(() => {
    const previous = document.title
    document.title = `${lesson.title} | Learn Data Engineering`
    return () => {
      document.title = previous
    }
  }, [lesson.title])

  const completedIds = useCompletedLessons()
  const { lessonNumber, totalInLevel, nextStep } = nav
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

  const didResume = useRef(false)
  useEffect(() => {
    if (isLoading || didResume.current) return
    if (storeLessonId !== lesson.id) return
    didResume.current = true
    const { section, skipRead } = resolveEntrySection(
      sections,
      LESSON_SECTION_ORDER,
      entryPhase ?? null
    )
    if (skipRead) markComplete("teach")
    if (section) setActive(section)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per lesson load
  }, [isLoading, sections, storeLessonId, lesson.id])

  const goToSection = (section: LessonSection) => {
    setActive(section)
    startSection(section)
  }

  useEffect(() => {
    centerRef.current?.scrollTo({ top: 0 })
  }, [active])

  const markComplete = (section: LessonSection) => {
    completeSection(section, section === "practice" ? scoreBySection.practice : undefined)
    onSectionComplete?.(section)
  }

  // A pass IS the bar, so it saves the section on the spot. A separate "Mark as done" click after
  // a pass only cost a click at the moment of momentum. A passing run always scores 100.
  const passSection = (section: "apply" | "practice") => {
    markPassed(section)
    if (sections[section] === "completed") return
    completeSection(section, section === "practice" ? 100 : undefined)
    onSectionComplete?.(section)
  }

  const setCode = (exerciseId: string, value: string) =>
    setCodeByExercise((prev) => ({ ...prev, [exerciseId]: value }))

  const renderExercise = (
    exercise: SqlExercise,
    opts: {
      canRevealReference?: boolean
      brief?: ExerciseBriefMeta
      onPass: () => void
      section: LessonSection
      onScore?: (score: number) => void
    }
  ) => {
    if (exercise.executionMode === "workspace" && exercise.workspace) {
      return (
        <WorkspaceExerciseRunner
          exercise={exercise}
          workspace={exercise.workspace}
          engine="sql"
          seedSql={exercise.workspace.seedSql}
          brief={opts.brief}
          onPass={opts.onPass}
          onScore={opts.onScore}
          section={opts.section}
          persistedState={workspaceStateByExercise[exercise.id]}
          onPersistState={(state) =>
            setWorkspaceStateByExercise((prev) => ({ ...prev, [exercise.id]: state }))
          }
        />
      )
    }
    return (
      <SqlExerciseRunner
        exercise={exercise}
        code={codeByExercise[exercise.id] ?? exercise.starterCode}
        onCodeChange={(value) => setCode(exercise.id, value)}
        canRevealReference={opts.canRevealReference}
        brief={opts.brief}
        onPass={opts.onPass}
        onScore={opts.onScore}
        section={opts.section}
      />
    )
  }

  const levelPercent = levelProgressPercent(nav.levelLessonIds, completedIds, {
    id: lesson.id,
    done: sections.practice === "completed",
  })

  return (
    <LessonTelemetryProvider lessonId={lesson.id} levelId={level.id} skills={lesson.skills}>
      <LessonWorkspaceShell
        courseId="data-engineering"
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        level={level}
        lessonNumber={lessonNumber}
        totalInLevel={totalInLevel}
        levelProgressPercentage={levelPercent}
        sections={sections}
        active={active}
        onSelectSection={goToSection}
        upNext={upNext}
        levelModules={levelModules}
        railStorageKey="cs_sql_rail"
        centerRef={centerRef}
        narrowContent={active === "teach"}
      >
        <LessonHeader lesson={lesson} compact={active !== "teach"} />

        {error && <LessonErrorBanner error={error} onReload={reload} />}

        {isLoading && <LessonLoadingState />}

        {!isLoading && active === "teach" && (
          <TeachPanel
            lessonId={lesson.id}
            teach={lesson.teach}
            teachCompleted={sections.teach === "completed"}
            demoLanguage="sql"
            onContinue={() => {
              markComplete("teach")
              goToSection("apply")
            }}
          />
        )}

        {!isLoading && active === "apply" && (
          <div className="flex flex-col gap-4">
            {renderExercise(lesson.apply, {
              canRevealReference: true,
              brief: { eyebrow: "Apply", title: "Your turn" },
              onPass: () => passSection("apply"),
              onScore: (score) => recordScore("apply", score),
              section: "apply",
            })}
            <div className="flex flex-wrap items-center gap-3">
              {/* Falls back to an explicit "Mark as done" only if the auto-save did not land. */}
              <SectionDoneButton
                passed={Boolean(passedSections.apply)}
                completed={sections.apply === "completed"}
                onMarkDone={() => markComplete("apply")}
              />
              {sections.apply === "completed" && (
                <Button onClick={() => goToSection("practice")} className="gap-2">
                  Continue to Practice
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        )}

        {!isLoading && active === "practice" && (
          <div className="flex flex-col gap-4">
            {renderExercise(lesson.practice, {
              brief: { eyebrow: "Practice", title: "Make it stick", resurfaces: true },
              onPass: () => passSection("practice"),
              onScore: (score) => recordScore("practice", score),
              section: "practice",
            })}
            <SectionDoneButton
              passed={Boolean(passedSections.practice)}
              completed={sections.practice === "completed"}
              onMarkDone={() => markComplete("practice")}
            />
            {lesson.extraPractice && lesson.extraPractice.length > 0 && (
              <ExtraPracticeSection
                exercises={lesson.extraPractice}
                renderExercise={(exercise) =>
                  renderExercise(exercise, {
                    canRevealReference: true,
                    brief: { eyebrow: "Drill", title: "Extra practice" },
                    onPass: () => {},
                    section: "practice",
                  })
                }
              />
            )}
            {sections.practice === "completed" && (
              <LessonCompletePanel
                nextStep={nextStep}
                levelTitle={level.title}
                lessonHref={(slug, id) => lessonWorkspacePath("data-engineering", slug, id)}
                roadmapHref={trackPath("data-engineering")}
                finished={{ href: trackPath("system-design"), label: "Explore System Design" }}
                note="Come back in a few days and redo it from memory: that retrieval is what makes it stick."
              />
            )}
          </div>
        )}
      </LessonWorkspaceShell>
    </LessonTelemetryProvider>
  )
}
