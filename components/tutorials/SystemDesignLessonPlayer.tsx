"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Check, Flame, PenLine } from "lucide-react"
import { toast } from "sonner"
import { freshSections, useTutorialStore } from "@/lib/stores/tutorial-store"
import type { EntryPhase } from "@/lib/tutorials/entry-phase"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { lessonWorkspacePath, trackPath } from "@/lib/tutorials/lesson-routes"
import type { ResolvedRelatedLink } from "@/lib/tutorials/related-concepts"
import type { LessonDrill } from "@/lib/tutorials/system-design/lesson-drills"
import { appendTrackParam, type SystemDesignTrackId } from "@/lib/tutorials/system-design/tracks"
import { buildLessonCompletionInput, saveLessonProgress } from "@/lib/tutorials/progress-client"
import type { DesignLesson, LessonSection } from "@/lib/tutorials/types"
import { DesignAnswerPanel } from "./DesignAnswerPanel"
import { LessonCompletePanel } from "./LessonCompletePanel"
import { LessonHeader } from "./LessonHeader"
import { LessonErrorBanner, LessonLoadingState } from "./LessonProgressStates"
import { LessonTelemetryProvider } from "./LessonTelemetryProvider"
import { LessonWorkspaceShell } from "./LessonWorkspaceShell"
import { SectionDoneButton } from "./SectionDoneButton"
import { TeachPanel } from "./TeachPanel"
import { notifyLessonCompletedChange } from "./useCompletedLessons"
import { useDesignAnswers } from "./useDesignAnswers"
import { useLessonFlow } from "./useLessonFlow"

/** Apply and Practice share one Design screen, so practice renders as apply. */
const designPhaseFor = (section: LessonSection): LessonSection =>
  section === "practice" ? "apply" : section

export interface SystemDesignLessonPlayerProps {
  lesson: DesignLesson
  level: LeanTutorialLevel
  nav: LessonNavModel
  /** Optional paired timed AI mock drill resolved server-side (keeps scenarios out of client bundle). */
  drill?: LessonDrill | null
  /** Optional curated related concepts resolved server-side for post-completion exploration. */
  relatedLinks?: ResolvedRelatedLink[]
  /** Active goal track carried across workspace navigation (`?track=intern`, `?track=crypto`, etc.). */
  trackId?: SystemDesignTrackId
  /** Concise header badge shown when stepping through a curated track (e.g. `"Intern · 2 / 37"`). */
  trackBadge?: string
  onSectionComplete?: (section: LessonSection) => void
  /** `?start=apply` from the public reading page: Read is already done. */
  entryPhase?: EntryPhase | null
}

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
  const { sections, active, goToSection, passedSections, markPassed, markComplete } = flow

  const answers = useDesignAnswers({
    lessonId: lesson.id,
    applyExercise: lesson.apply,
    practiceExercise: lesson.practice,
    activeExercise: designExercise,
  })

  // Done here is the learner's own call on a free-text design, not a graded pass, so it stays an
  // explicit click and finishes the lesson in one go.
  const completeDesign = () => {
    markComplete("apply")
    markComplete("practice")
  }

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
    // `useTutorialProgressSync` skips saving all-not_started states to avoid creating empty docs
    // on visit, so an explicit unmark writes the reset directly.
    void saveLessonProgress(buildLessonCompletionInput(lesson.id, level.id, false))
  }

  const toastStyle = {
    background: "var(--card)",
    color: "var(--foreground)",
    border: "1px solid var(--border)",
    opacity: 1,
  }

  const toggleWorkspaceDone = () => {
    if (lessonComplete) {
      unmarkWholeLesson()
      toast(`Unmarked "${lesson.title}"`, {
        id: "learn-completion-undo",
        position: "bottom-center",
        duration: 4500,
        style: toastStyle,
        action: {
          label: "Undo",
          onClick: () => markWholeLessonDone(),
        },
      })
      return
    }
    markWholeLessonDone()
    toast(`Marked "${lesson.title}" done`, {
      id: "learn-completion-undo",
      position: "bottom-center",
      duration: 4500,
      style: toastStyle,
      action: {
        label: "Undo",
        onClick: () => unmarkWholeLesson(),
      },
    })
  }

  const showDesign = active === "apply" || active === "practice"
  const lessonComplete = sections.practice === "completed"
  const practiceUnlocked = answers.isSaved(lesson.apply.id) || sections.apply === "completed"
  const practiceAnswered = answers.isSaved(lesson.practice.id)

  const floatingNext =
    nav.nextStep.kind === "lesson"
      ? {
          title: nav.nextStep.title,
          href: appendTrackParam(
            lessonWorkspacePath("system-design", nav.nextStep.slug, nav.nextStep.id),
            trackId
          ),
        }
      : nav.nextStep.kind === "level-complete"
        ? {
            title: `Level ${nav.nextStep.levelId}`,
            href: appendTrackParam(
              lessonWorkspacePath("system-design", nav.nextStep.slug, nav.nextStep.id),
              trackId
            ),
          }
        : null

  return (
    <LessonTelemetryProvider lessonId={lesson.id} levelId={level.id} skills={lesson.skills}>
      <LessonWorkspaceShell
        courseId="system-design"
        lessonId={lesson.id}
        lessonTitle={lesson.title}
        level={level}
        lessonNumber={nav.lessonNumber}
        totalInLevel={nav.totalInLevel}
        levelProgressPercentage={flow.levelPercent}
        sections={sections}
        active={active}
        onSelectSection={goToSection}
        upNext={flow.upNext}
        levelModules={flow.levelModules}
        sectionOrder={["teach", "apply"]}
        sectionLabels={{ apply: "Design" }}
        railStorageKey="cs_sd_rail"
        centerRef={flow.centerRef}
        backHref={appendTrackParam(trackPath("system-design"), trackId)}
        trackBadge={trackBadge}
        narrowContent={active === "teach"}
        calmChrome
        isLessonCompleted={lessonComplete}
        onToggleLessonDone={toggleWorkspaceDone}
      >
        <LessonHeader lesson={lesson} compact={showDesign} splitReadDesign />

        {flow.error && <LessonErrorBanner error={flow.error} onReload={flow.reload} />}

        {flow.isLoading && <LessonLoadingState />}

        {!flow.isLoading && active === "teach" && (
          <TeachPanel
            lessonId={lesson.id}
            teach={lesson.teach}
            teachCompleted={sections.teach === "completed"}
            demoLabel="Hands-on code-along (Python)"
            continueLabel="I've got it, let me design"
            onContinue={() => {
              markComplete("teach")
              goToSection("apply")
            }}
          />
        )}

        {!flow.isLoading && showDesign && (
          <div className="flex flex-col gap-4">
            {/* Switch cleanly between the primary Apply prompt and the unlocked Push Harder prompt. */}
            {practiceUnlocked && (
              <div
                className="border-border bg-muted/30 inline-flex w-fit items-center gap-1 rounded-xl border p-1"
                role="tablist"
                aria-label="Design prompt level"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={designPhase === "apply"}
                  onClick={() => setDesignPhase("apply")}
                  className={[
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors",
                    designPhase === "apply"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  Core design
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={designPhase === "practice"}
                  onClick={() => setDesignPhase("practice")}
                  className={[
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors",
                    designPhase === "practice"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  <Flame className="text-accent-strong h-3.5 w-3.5" aria-hidden="true" />
                  Push harder
                  {practiceAnswered && <span className="text-success text-xs">(saved)</span>}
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
                  ? { eyebrow: "Practice", title: "Push harder" }
                  : { eyebrow: "Design", title: "Your turn" }
              }
              savedAnswer={answers.savedAnswerFor(designExercise.id)}
              onSave={answers.save}
              loading={answers.loading}
              loadError={answers.loadError}
              onRetryLoad={answers.retryLoad}
              saveError={answers.saveError}
              onRevisitRead={() => goToSection("teach")}
            />

            <SectionDoneButton
              passed={Boolean(passedSections.apply)}
              completed={sections.apply === "completed"}
              onMarkDone={completeDesign}
            />

            {lessonComplete && (
              <LessonCompletePanel
                nextStep={nav.nextStep}
                levelTitle={level.title}
                lessonHref={(slug, id) =>
                  appendTrackParam(lessonWorkspacePath("system-design", slug, id), trackId)
                }
                roadmapHref={appendTrackParam(trackPath("system-design"), trackId)}
                finished={{
                  href: `${trackPath("system-design")}#drills`,
                  label: "Practice a timed mock drill",
                }}
                drill={drill}
                relatedLinks={relatedLinks}
              />
            )}
          </div>
        )}

        {/* Calm floating bottom bar for 1-click completion & seamless track flow */}
        {!flow.isLoading && floatingNext && !lessonComplete && (
          <div className="pointer-events-none sticky bottom-4 z-10 mt-8 flex justify-center">
            <div className="border-border bg-card/90 pointer-events-auto flex items-center gap-2.5 rounded-full border py-1.5 pr-1.5 pl-4 shadow-lg backdrop-blur-md">
              <span className="text-muted-foreground hidden max-w-[200px] truncate text-xs sm:inline">
                Up next:{" "}
                <strong className="text-foreground font-medium">{floatingNext.title}</strong>
              </span>
              <Link
                href={floatingNext.href}
                onClick={() => markWholeLessonDone()}
                className="bg-accent-strong text-accent-foreground hover:bg-accent/90 focus-visible:ring-accent/50 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:outline-none active:scale-[0.98]"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
                <span>Mark done &amp; next</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </LessonWorkspaceShell>
    </LessonTelemetryProvider>
  )
}
