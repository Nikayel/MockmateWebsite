"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { toast } from "sonner"
import { freshSections, useTutorialStore } from "@/lib/stores/tutorial-store"
import type { EntryPhase } from "@/lib/tutorials/entry-phase"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { lessonWorkspacePath, trackPath } from "@/lib/tutorials/lesson-routes"
import type { ResolvedRelatedLink } from "@/lib/tutorials/related-concepts"
import type { LessonDrill } from "@/lib/tutorials/system-design/lesson-drills"
import { appendTrackParam, type SystemDesignTrackId } from "@/lib/tutorials/system-design/tracks"
import { buildLessonCompletionInput, saveLessonProgress } from "@/lib/tutorials/progress-client"
import { selectTocHeadings } from "@/lib/tutorials/teach-segments"
import type { DesignLesson, LessonSection } from "@/lib/tutorials/types"
import { DesignAnswerPanel } from "./DesignAnswerPanel"
import { LessonHeader } from "./LessonHeader"
import { LessonErrorBanner, LessonLoadingState } from "./LessonProgressStates"
import { LessonTelemetryProvider } from "./LessonTelemetryProvider"
import { LessonWorkspaceShell } from "./LessonWorkspaceShell"
import { TeachPanel } from "./TeachPanel"
import { notifyLessonCompletedChange } from "./useCompletedLessons"
import { useDesignAnswers } from "./useDesignAnswers"
import { useLessonFlow } from "./useLessonFlow"

/** Apply and Practice share one Practice screen, so practice renders as apply. */
const designPhaseFor = (section: LessonSection): LessonSection =>
  section === "practice" ? "apply" : section

export interface SystemDesignLessonPlayerProps {
  lesson: DesignLesson
  level: LeanTutorialLevel
  nav: LessonNavModel
  drill?: LessonDrill | null
  relatedLinks?: ResolvedRelatedLink[]
  trackId?: SystemDesignTrackId
  trackBadge?: string
  onSectionComplete?: (section: LessonSection) => void
  entryPhase?: EntryPhase | null
}

/**
 * Calm System Design lesson player:
 *  - ONE progress meter (2px top-edge hairline in `LessonWorkspaceShell`).
 *  - ONE place that shows "done" (the single footer toggle).
 *  - ONE next action in terracotta accent (Continue to practice -> Save answer -> Next lesson).
 */
export function SystemDesignLessonPlayer({
  lesson,
  level,
  nav,
  drill = null,
  relatedLinks = [],
  trackId = "full",
  trackBadge,
  onSectionComplete,
  entryPhase,
}: SystemDesignLessonPlayerProps) {
  const [designPhase, setDesignPhase] = useState<"apply" | "practice">("apply")
  const designExercise = designPhase === "practice" ? lesson.practice : lesson.apply

  const flow = useLessonFlow({
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    levelId: level.id,
    nav,
    titleSuffix: "Learn System Design",
    entryPhase,
    onSectionComplete,
    phaseFor: designPhaseFor,
    scrollKey: designPhase,
  })
  const { sections, active, goToSection, markPassed, markComplete } = flow

  const answers = useDesignAnswers({
    lessonId: lesson.id,
    applyExercise: lesson.apply,
    practiceExercise: lesson.practice,
    activeExercise: designExercise,
  })

  const showDesign = active === "apply" || active === "practice"
  const lessonComplete = sections.practice === "completed"
  const practiceUnlocked = answers.isSaved(lesson.apply.id) || sections.apply === "completed"
  const practiceAnswered = answers.isSaved(lesson.practice.id)

  const markWholeLessonDone = () => {
    markComplete("teach")
    markComplete("apply")
    markComplete("practice")
  }

  const unmarkWholeLesson = () => {
    useTutorialStore.setState({
      sections: freshSections(),
      lessonStatus: "not_started",
    })
    notifyLessonCompletedChange?.(lesson.id, false)
    void saveLessonProgress(buildLessonCompletionInput(lesson.id, level.id, false))
  }

  const toastStyle = {
    background: "var(--card)",
    color: "var(--foreground)",
    border: "1px solid var(--border)",
    opacity: 1,
  }

  const toggleDone = () => {
    if (lessonComplete) {
      unmarkWholeLesson()
      toast(`Unmarked "${lesson.title}"`, {
        id: "learn-completion-undo",
        position: "bottom-center",
        duration: 4500,
        style: toastStyle,
        action: { label: "Undo", onClick: () => markWholeLessonDone() },
      })
      return
    }
    markWholeLessonDone()
    toast(`Marked "${lesson.title}" done`, {
      id: "learn-completion-undo",
      position: "bottom-center",
      duration: 4500,
      style: toastStyle,
      action: { label: "Undo", onClick: () => unmarkWholeLesson() },
    })
  }

  const nextAction =
    nav.nextStep.kind === "lesson"
      ? {
          label: `Next: ${nav.nextStep.title}`,
          href: appendTrackParam(
            lessonWorkspacePath("system-design", nav.nextStep.slug, nav.nextStep.id),
            trackId
          ),
        }
      : nav.nextStep.kind === "level-complete"
        ? {
            label: `Start Level ${nav.nextStep.levelId}`,
            href: appendTrackParam(
              lessonWorkspacePath("system-design", nav.nextStep.slug, nav.nextStep.id),
              trackId
            ),
          }
        : {
            label: "Timed interview drills",
            href: `${trackPath("system-design")}#drills`,
          }

  const doneControl = (
    <button
      type="button"
      onClick={toggleDone}
      aria-pressed={lessonComplete}
      className={[
        "focus-visible:ring-foreground inline-flex items-center gap-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none",
        lessonComplete ? "text-success font-medium" : "text-muted-foreground hover:text-foreground",
      ].join(" ")}
    >
      <span
        className={[
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
          lessonComplete
            ? "border-success bg-success text-success-foreground"
            : "border-muted-foreground",
        ].join(" ")}
      >
        {lessonComplete && <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />}
      </span>
      <span>{lessonComplete ? "Done" : "Mark as done"}</span>
    </button>
  )

  const tocHeadings = useMemo(
    () => selectTocHeadings(lesson.teach.markdown),
    [lesson.teach.markdown]
  )
  const tocNextLesson =
    nav.nextStep.kind === "lesson"
      ? { title: nav.nextStep.title, href: nextAction.href }
      : nav.nextStep.kind === "level-complete"
        ? { title: `Start Level ${nav.nextStep.levelId}`, href: nextAction.href }
        : null

  return (
    <LessonTelemetryProvider lessonId={lesson.id} levelId={level.id} skills={lesson.skills}>
      <LessonWorkspaceShell
        courseId="system-design"
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        level={level}
        levelProgressPercentage={flow.levelPercent}
        sections={sections}
        active={active}
        onSelectSection={goToSection}
        sectionOrder={["teach", "apply"]}
        sectionLabels={{ apply: "Practice" }}
        centerRef={flow.centerRef}
        backHref={appendTrackParam(trackPath("system-design"), trackId)}
        trackBadge={trackBadge}
        narrowContent={active === "teach"}
        calmChrome
        lessonProgressPercent={lessonComplete ? 100 : showDesign ? 100 : 50}
        headings={tocHeadings}
        nextLesson={tocNextLesson}
      >
        <LessonHeader lesson={lesson} compact={showDesign} quiet levelLabel={`Level ${level.id}`} />

        {flow.error && <LessonErrorBanner error={flow.error} onReload={flow.reload} />}

        {flow.isLoading && <LessonLoadingState />}

        {!flow.isLoading && active === "teach" && (
          <TeachPanel
            lessonId={lesson.id}
            teach={lesson.teach}
            teachCompleted={sections.teach === "completed"}
            demoLabel="Code-along (Python)"
            continueLabel="Continue to practice"
            quietChrome
            footerLeft={doneControl}
            onContinue={() => {
              markComplete("teach")
              goToSection("apply")
            }}
          />
        )}

        {!flow.isLoading && showDesign && (
          <div className="flex flex-col gap-6">
            {practiceUnlocked && (
              <div
                className="border-border flex items-center gap-5 border-b text-xs"
                role="tablist"
                aria-label="Practice prompt"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={designPhase === "apply"}
                  onClick={() => setDesignPhase("apply")}
                  className={[
                    "focus-visible:ring-foreground border-b-[1.5px] pb-2 transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    designPhase === "apply"
                      ? "border-foreground text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  ].join(" ")}
                >
                  Core prompt
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={designPhase === "practice"}
                  onClick={() => setDesignPhase("practice")}
                  className={[
                    "focus-visible:ring-foreground border-b-[1.5px] pb-2 transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    designPhase === "practice"
                      ? "border-foreground text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  ].join(" ")}
                >
                  Follow-up{practiceAnswered ? " (saved)" : ""}
                </button>
              </div>
            )}

            {/* `key={designExercise.id}` is load-bearing: switching Apply -> Practice MUST reset
                local reveal/snapshot/checklist state so Practice's model answer never leaks early. */}
            <DesignAnswerPanel
              key={designExercise.id}
              exercise={designExercise}
              answer={answers.answerFor(designExercise)}
              onAnswerChange={(value) => answers.setAnswer(designExercise.id, value)}
              onReady={() => markPassed("apply")}
              brief={
                designPhase === "practice"
                  ? { eyebrow: "Follow-up", title: "Push further" }
                  : { eyebrow: "Practice", title: "Your design" }
              }
              savedAnswer={answers.savedAnswerFor(designExercise.id)}
              onSave={answers.save}
              loading={answers.loading}
              loadError={answers.loadError}
              onRetryLoad={answers.retryLoad}
              saveError={answers.saveError}
              onRevisitRead={() => goToSection("teach")}
            />

            {/* Single unified lesson footer: ONE "done" + ONE next action */}
            <footer className="border-border flex flex-col gap-4 border-t pt-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  {doneControl}
                  {lessonComplete && nav.nextStep.kind === "finished" && (
                    <span className="text-muted-foreground text-xs">You finished the course</span>
                  )}
                </div>

                {lessonComplete && (
                  <Link
                    href={nextAction.href}
                    className="bg-accent-strong text-accent-foreground hover:bg-accent focus-visible:ring-foreground inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span>{nextAction.label}</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>

              {lessonComplete && (drill || relatedLinks.length > 0) && (
                <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                  {drill && (
                    <Link
                      href={drill.href}
                      className="text-foreground underline-offset-4 hover:underline"
                    >
                      Try timed drill: {drill.title} ({drill.estimatedTime} min) →
                    </Link>
                  )}
                  {relatedLinks.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="hover:text-foreground underline-offset-4 hover:underline"
                    >
                      {link.anchor}
                    </Link>
                  ))}
                </div>
              )}
            </footer>
          </div>
        )}
      </LessonWorkspaceShell>
    </LessonTelemetryProvider>
  )
}
