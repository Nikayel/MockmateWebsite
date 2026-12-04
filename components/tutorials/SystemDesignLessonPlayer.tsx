"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Flame, PenLine, Timer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LESSON_SECTION_ORDER, useTutorialStore } from "@/lib/stores/tutorial-store"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { levelProgressPercent } from "@/lib/tutorials/level-path"
import { lessonWorkspacePath, trackPath } from "@/lib/tutorials/lesson-routes"
import { fetchDesignAnswer, saveDesignAnswer } from "@/lib/tutorials/design-answers-client"
import type { LessonDrill } from "@/lib/tutorials/system-design/lesson-drills"
import type { ResolvedRelatedLink } from "@/lib/tutorials/related-concepts"
import { appendTrackParam, type SystemDesignTrackId } from "@/lib/tutorials/system-design/tracks"
import { useCompletedLessons } from "./useCompletedLessons"
import { TeachPanel } from "./TeachPanel"
import { DesignAnswerPanel } from "./DesignAnswerPanel"
import { useLearnTimeTracker } from "./useLearnTimeTracker"
import { useTutorialProgressSync } from "./useTutorialProgressSync"
import { LessonWorkspaceShell } from "./LessonWorkspaceShell"
import type { OutlineModuleGroup, UpNextLesson } from "./LessonOutline"
import { LessonHeader } from "./LessonHeader"
import { LessonErrorBanner, LessonLoadingState } from "./LessonProgressStates"
import { resolveEntrySection, type EntryPhase } from "@/lib/tutorials/entry-phase"
import { SectionDoneButton } from "./SectionDoneButton"
import { LessonTelemetryProvider } from "./LessonTelemetryProvider"
import type { DesignLesson, LessonSection } from "@/lib/tutorials/types"

const draftStorageKey = (exerciseId: string) => `cs_sd_draft_${exerciseId}`

function readLocalDraft(exerciseId: string): string | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(draftStorageKey(exerciseId))
    return raw && raw.trim().length > 0 ? raw : null
  } catch {
    return null
  }
}

function writeLocalDraft(exerciseId: string, value: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(draftStorageKey(exerciseId), value)
  } catch {
    // Storage disabled or quota full — server save remains primary.
  }
}

function clearLocalDraft(exerciseId: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(draftStorageKey(exerciseId))
  } catch {
    // Ignore cleanup errors.
  }
}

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

  const [designPhase, setDesignPhase] = useState<"apply" | "practice">("apply")
  const designExercise = designPhase === "practice" ? lesson.practice : lesson.apply

  const [answerByExercise, setAnswerByExercise] = useState<Record<string, string>>({
    [lesson.apply.id]: lesson.apply.starterAnswer ?? "",
  })
  const [savedAnswerByExercise, setSavedAnswerByExercise] = useState<Record<string, string>>({})
  const [answerLoading, setAnswerLoading] = useState(true)
  const [answerLoadError, setAnswerLoadError] = useState<string | null>(null)
  const [answerLoadNonce, setAnswerLoadNonce] = useState(0)
  const [saveError, setSaveError] = useState<string | null>(null)
  const answerTouched = useRef(false)

  const [passedSections, setPassedSections] = useState<Partial<Record<LessonSection, boolean>>>({})
  const markPassed = (section: LessonSection) =>
    setPassedSections((prev) => ({ ...prev, [section]: true }))

  useEffect(() => {
    let cancelled = false
    setAnswerLoading(true)
    setAnswerLoadError(null)
    setSaveError(null)
    answerTouched.current = false
    fetchDesignAnswer(designExercise.id)
      .then((saved) => {
        if (cancelled) return
        const localDraft = readLocalDraft(designExercise.id)
        if (saved) {
          setSavedAnswerByExercise((prev) => ({ ...prev, [designExercise.id]: saved.answer }))
          if (!answerTouched.current) {
            setAnswerByExercise((prev) => ({
              ...prev,
              [designExercise.id]: localDraft ?? saved.answer,
            }))
          }
        } else if (!answerTouched.current) {
          setAnswerByExercise((prev) => ({
            ...prev,
            [designExercise.id]:
              localDraft ?? prev[designExercise.id] ?? designExercise.starterAnswer ?? "",
          }))
        }
        setAnswerLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setAnswerLoading(false)
        setAnswerLoadError(
          "Could not load your saved design answer. Retry before editing so we don't overwrite a previous draft."
        )
      })
    return () => {
      cancelled = true
    }
  }, [designExercise.id, designExercise.starterAnswer, answerLoadNonce])

  // Prefetch Practice's saved status alongside Apply so the `Push harder (saved)` badge appears
  // immediately on lesson revisit without waiting for a tab click.
  useEffect(() => {
    let cancelled = false
    fetchDesignAnswer(lesson.practice.id)
      .then((saved) => {
        if (!cancelled && saved) {
          setSavedAnswerByExercise((prev) =>
            prev[lesson.practice.id] !== undefined
              ? prev
              : { ...prev, [lesson.practice.id]: saved.answer }
          )
        }
      })
      .catch(() => {
        // Non-blocking prefetch; switching to Push harder handles errors explicitly.
      })
    return () => {
      cancelled = true
    }
  }, [lesson.practice.id])

  useEffect(() => {
    const previous = document.title
    document.title = `${lesson.title} | Learn System Design`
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
    if (skipRead) completeTeach()
    if (section) setActive(section === "practice" ? "apply" : section)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per lesson load
  }, [isLoading, sections, storeLessonId, lesson.id])

  const goToSection = (section: LessonSection) => {
    const target = section === "practice" ? "apply" : section
    setActive(target)
    startSection(target)
  }

  useEffect(() => {
    centerRef.current?.scrollTo({ top: 0 })
  }, [active, designPhase])

  const completeTeach = () => {
    completeSection("teach")
    onSectionComplete?.("teach")
  }

  const completeDesign = () => {
    completeSection("apply")
    completeSection("practice")
    onSectionComplete?.("apply")
    onSectionComplete?.("practice")
  }

  const setAnswer = (exerciseId: string, value: string) => {
    answerTouched.current = true
    setSaveError(null)
    if (value.trim().length === 0 || value === savedAnswerByExercise[exerciseId]) {
      clearLocalDraft(exerciseId)
    } else {
      writeLocalDraft(exerciseId, value)
    }
    setAnswerByExercise((prev) => ({ ...prev, [exerciseId]: value }))
  }

  const handleSaveAnswer = async (text: string): Promise<boolean> => {
    setSaveError(null)
    const saved = await saveDesignAnswer({
      exerciseId: designExercise.id,
      lessonId: lesson.id,
      answer: text,
    })
    if (!saved) {
      setSaveError("Could not save to the server. Your draft is safe locally — try Save again.")
      return false
    }
    clearLocalDraft(designExercise.id)
    setSavedAnswerByExercise((prev) => ({ ...prev, [designExercise.id]: saved.answer }))
    return true
  }

  const levelPercent = levelProgressPercent(nav.levelLessonIds, completedIds, {
    id: lesson.id,
    done: sections.practice === "completed",
  })
  const showDesign = active === "apply" || active === "practice"
  const lessonComplete = sections.practice === "completed"

  const practiceUnlocked =
    savedAnswerByExercise[lesson.apply.id] !== undefined || sections.apply === "completed"
  const practiceAnswered = savedAnswerByExercise[lesson.practice.id] !== undefined

  return (
    <LessonTelemetryProvider lessonId={lesson.id} levelId={level.id} skills={lesson.skills}>
      <LessonWorkspaceShell
        courseId="system-design"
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
        sectionOrder={["teach", "apply"]}
        sectionLabels={{ apply: "Design" }}
        railStorageKey="cs_sd_rail"
        centerRef={centerRef}
        backHref={appendTrackParam(trackPath("system-design"), trackId)}
        trackBadge={trackBadge}
        narrowContent={active === "teach"}
      >
        <LessonHeader lesson={lesson} compact={showDesign} splitReadDesign />

        {error && <LessonErrorBanner error={error} onReload={reload} />}

        {isLoading && <LessonLoadingState />}

        {!isLoading && active === "teach" && (
          <TeachPanel
            lessonId={lesson.id}
            teach={lesson.teach}
            teachCompleted={sections.teach === "completed"}
            demoLabel="Hands-on code-along (Python)"
            continueLabel="I've got it — let me design"
            onContinue={() => {
              completeTeach()
              goToSection("apply")
            }}
          />
        )}

        {!isLoading && showDesign && (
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
                  {practiceAnswered && <span className="text-success text-[11px]">(saved)</span>}
                </button>
              </div>
            )}

            {/* `key={designExercise.id}` is load-bearing: switching Apply -> Practice MUST reset
                local reveal/snapshot/checklist state so Practice's model answer never leaks early. */}
            <DesignAnswerPanel
              key={designExercise.id}
              exercise={designExercise}
              answer={answerByExercise[designExercise.id] ?? designExercise.starterAnswer ?? ""}
              onAnswerChange={(value) => setAnswer(designExercise.id, value)}
              onReady={() => markPassed("apply")}
              brief={
                designPhase === "practice"
                  ? { eyebrow: "Practice", title: "Push harder" }
                  : { eyebrow: "Design", title: "Your turn" }
              }
              savedAnswer={savedAnswerByExercise[designExercise.id]}
              onSave={handleSaveAnswer}
              loading={answerLoading}
              loadError={answerLoadError}
              onRetryLoad={() => setAnswerLoadNonce((n) => n + 1)}
              saveError={saveError}
              onRevisitRead={() => goToSection("teach")}
            />

            <SectionDoneButton
              passed={Boolean(passedSections.apply)}
              completed={sections.apply === "completed"}
              onMarkDone={completeDesign}
            />

            {lessonComplete && (
              <div className="flex flex-col gap-3 pt-1">
                <p className="border-success/40 bg-success/10 text-success rounded-lg border p-3 text-sm font-medium">
                  Lesson complete. Nice work.
                </p>

                {drill && (
                  <div className="border-accent/40 bg-accent/[0.06] flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
                    <div className="min-w-0">
                      <p className="text-foreground inline-flex items-center gap-1.5 text-sm font-semibold">
                        <Timer className="text-accent-strong h-4 w-4" aria-hidden="true" />
                        Ready for the timed AI interview?
                      </p>
                      <p className="text-muted-foreground mt-0.5 text-xs text-pretty">
                        Test this exact system in a {drill.estimatedTime}-minute live round with an
                        AI interviewer who probes your tradeoffs.
                      </p>
                    </div>
                    <Button asChild variant="outline" size="sm" className="shrink-0 gap-1.5">
                      <Link href={drill.href}>
                        Start {drill.title}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                )}

                <div>
                  {nextStep.kind === "lesson" && (
                    <Button asChild className="gap-2">
                      <Link
                        href={appendTrackParam(
                          lessonWorkspacePath("system-design", nextStep.slug, nextStep.id),
                          trackId
                        )}
                      >
                        Next lesson: {nextStep.title}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  )}
                  {nextStep.kind === "level-complete" && (
                    <div className="border-accent/40 bg-accent/[0.07] flex flex-col gap-3 rounded-xl border p-4">
                      <p className="text-foreground text-sm font-semibold">
                        You finished {level.title}.
                      </p>
                      <p className="text-muted-foreground text-sm">
                        Next up: {nextStep.levelTitle}.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild className="gap-2">
                          <Link
                            href={appendTrackParam(
                              lessonWorkspacePath("system-design", nextStep.slug, nextStep.id),
                              trackId
                            )}
                          >
                            Start Level {nextStep.levelId}
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button asChild variant="outline" className="gap-2">
                          <Link href={appendTrackParam(trackPath("system-design"), trackId)}>
                            <ArrowLeft className="h-4 w-4" />
                            Back to Roadmap
                          </Link>
                        </Button>
                      </div>
                    </div>
                  )}
                  {nextStep.kind === "finished" && (
                    <Button asChild variant="outline" className="gap-2">
                      <Link href={`${trackPath("system-design")}#drills`}>
                        You finished the roadmap. Practice a timed mock drill
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  )}
                </div>

                {relatedLinks.length > 0 && (
                  <div className="border-border bg-card/50 rounded-xl border p-4">
                    <p className="text-foreground text-xs font-semibold tracking-wide uppercase">
                      Connect related concepts
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                      {relatedLinks.slice(0, 4).map((item) => (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            className="text-accent-strong inline-flex items-baseline gap-1.5 hover:underline"
                          >
                            <span>{item.anchor}</span>
                            {item.crossTrack && (
                              <span className="text-muted-foreground text-xs">
                                ({item.courseLabel})
                              </span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </LessonWorkspaceShell>
    </LessonTelemetryProvider>
  )
}
