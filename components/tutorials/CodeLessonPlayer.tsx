"use client"

import { type ReactNode, useMemo, useState } from "react"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { EntryPhase } from "@/lib/tutorials/entry-phase"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { lessonWorkspacePath, trackPath } from "@/lib/tutorials/lesson-routes"
import { selectTocHeadings } from "@/lib/tutorials/teach-segments"
import type {
  CourseId,
  LessonSection,
  TutorialLesson,
  TutorialLevelId,
} from "@/lib/tutorials/types"
import type { ExerciseBriefMeta } from "./ExerciseBrief"
import { ExtraPracticeSection } from "./ExtraPracticeSection"
import { LessonCompletePanel } from "./LessonCompletePanel"
import { LessonHeader } from "./LessonHeader"
import { LessonErrorBanner, LessonLoadingState } from "./LessonProgressStates"
import { LessonTelemetryProvider } from "./LessonTelemetryProvider"
import { LessonWorkspaceShell } from "./LessonWorkspaceShell"
import { SectionDoneButton } from "./SectionDoneButton"
import { TeachPanel } from "./TeachPanel"
import { useLessonFlow } from "./useLessonFlow"
import type { WorkspaceEditorState } from "./WorkspaceExerciseRunner"

/**
 * The graded-code lesson player: Read, then an auto-graded Apply, then Practice. Python and Data
 * Engineering are both this player with a different {@link CodeLessonCourse}; the only thing a
 * course supplies is how its exercises run. System Design is not a code lesson (free-text design,
 * self-declared done) and has its own player on the same {@link useLessonFlow}.
 */

/** The minimum a graded code exercise needs for the player to manage its editor state. */
export interface CodeExerciseBase {
  id: string
  starterCode: string
}

/** Everything a course's runner receives for one exercise. */
export interface RunnerContext {
  brief: ExerciseBriefMeta
  section: LessonSection
  onPass: () => void
  canRevealReference?: boolean
  /** Single-file editor contents, kept here so switching phases never loses work. */
  code: string
  onCodeChange: (value: string) => void
  /** Multi-file workspace state, kept here for the same reason. */
  workspaceState: WorkspaceEditorState | undefined
  onPersistWorkspaceState: (state: WorkspaceEditorState) => void
}

export interface CodeLessonCourse<E extends CodeExerciseBase> {
  courseId: CourseId
  titleSuffix: string
  /** Language of the Read phase's demo block. Defaults to Python. */
  demoLanguage?: string
  /** Where the end-of-lesson panel sends a learner who finished the whole course. */
  finished: { href: string; label: string }
  renderRunner: (exercise: E, ctx: RunnerContext) => ReactNode
}

export interface CodeLessonPlayerProps<E extends CodeExerciseBase, Id extends TutorialLevelId> {
  course: CodeLessonCourse<E>
  lesson: TutorialLesson<E>
  level: LeanTutorialLevel<Id>
  nav: LessonNavModel<Id>
  onSectionComplete?: (section: LessonSection) => void
  /** `?start=apply` from the public reading page: Read is already done. */
  entryPhase?: EntryPhase | null
}

const REVIEW_NOTE =
  "Come back in a few days and redo it from memory: that retrieval is what makes it stick."

export function CodeLessonPlayer<E extends CodeExerciseBase, Id extends TutorialLevelId>({
  course,
  lesson,
  level,
  nav,
  onSectionComplete,
  entryPhase,
}: CodeLessonPlayerProps<E, Id>) {
  const flow = useLessonFlow({
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    levelId: level.id,
    nav,
    titleSuffix: course.titleSuffix,
    entryPhase,
    onSectionComplete,
  })
  const { sections, active, goToSection, passedSections, markComplete, passSection } = flow

  const [codeByExercise, setCodeByExercise] = useState<Record<string, string>>({
    [lesson.apply.id]: lesson.apply.starterCode,
    [lesson.practice.id]: lesson.practice.starterCode,
  })
  const [workspaceByExercise, setWorkspaceByExercise] = useState<
    Record<string, WorkspaceEditorState>
  >({})

  const runner = (
    exercise: E,
    opts: Pick<RunnerContext, "brief" | "section" | "onPass" | "canRevealReference">
  ) =>
    course.renderRunner(exercise, {
      ...opts,
      code: codeByExercise[exercise.id] ?? exercise.starterCode,
      onCodeChange: (value) => setCodeByExercise((prev) => ({ ...prev, [exercise.id]: value })),
      workspaceState: workspaceByExercise[exercise.id],
      onPersistWorkspaceState: (state) =>
        setWorkspaceByExercise((prev) => ({ ...prev, [exercise.id]: state })),
    })

  const lessonHref = (slug: string, id: string) => lessonWorkspacePath(course.courseId, slug, id)
  const tocHeadings = useMemo(
    () => selectTocHeadings(lesson.teach.markdown),
    [lesson.teach.markdown]
  )
  const tocNextLesson =
    nav.nextStep.kind === "lesson"
      ? { title: nav.nextStep.title, href: lessonHref(nav.nextStep.slug, nav.nextStep.id) }
      : nav.nextStep.kind === "level-complete"
        ? {
            title: `Start Level ${nav.nextStep.levelId}`,
            href: lessonHref(nav.nextStep.slug, nav.nextStep.id),
          }
        : null

  return (
    <LessonTelemetryProvider lessonId={lesson.id} levelId={level.id} skills={lesson.skills}>
      <LessonWorkspaceShell
        courseId={course.courseId}
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        level={level}
        levelProgressPercentage={flow.levelPercent}
        sections={sections}
        active={active}
        onSelectSection={goToSection}
        centerRef={flow.centerRef}
        narrowContent={active === "teach"}
        headings={tocHeadings}
        nextLesson={tocNextLesson}
      >
        <LessonHeader lesson={lesson} compact={active !== "teach"} />

        {flow.error && <LessonErrorBanner error={flow.error} onReload={flow.reload} />}

        {flow.isLoading && <LessonLoadingState />}

        {!flow.isLoading && active === "teach" && (
          <TeachPanel
            lessonId={lesson.id}
            teach={lesson.teach}
            teachCompleted={sections.teach === "completed"}
            demoLanguage={course.demoLanguage}
            onContinue={() => {
              markComplete("teach")
              goToSection("apply")
            }}
          />
        )}

        {!flow.isLoading && active === "apply" && (
          <div className="flex flex-col gap-4">
            {runner(lesson.apply, {
              canRevealReference: true,
              brief: { eyebrow: "Apply", title: "Your turn" },
              onPass: () => passSection("apply"),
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

        {!flow.isLoading && active === "practice" && (
          <div className="flex flex-col gap-4">
            {runner(lesson.practice, {
              brief: { eyebrow: "Practice", title: "Make it stick", resurfaces: true },
              onPass: () => passSection("practice"),
              section: "practice",
            })}
            <SectionDoneButton
              passed={Boolean(passedSections.practice)}
              completed={sections.practice === "completed"}
              // The fallback only appears after a pass, and a passing run scores 100.
              onMarkDone={() => markComplete("practice", 100)}
            />
            {lesson.extraPractice && lesson.extraPractice.length > 0 && (
              <ExtraPracticeSection
                exercises={lesson.extraPractice}
                renderExercise={(exercise) =>
                  runner(exercise, {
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
                nextStep={nav.nextStep}
                levelTitle={level.title}
                lessonHref={lessonHref}
                roadmapHref={trackPath(course.courseId)}
                finished={course.finished}
                note={REVIEW_NOTE}
              />
            )}
          </div>
        )}
      </LessonWorkspaceShell>
    </LessonTelemetryProvider>
  )
}
