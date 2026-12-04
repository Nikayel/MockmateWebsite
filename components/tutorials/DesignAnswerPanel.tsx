"use client"

import { useEffect, useRef, useState } from "react"
import {
  AlertCircle,
  Check,
  Columns2,
  Eye,
  EyeOff,
  FileText,
  ListChecks,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer"
import { renderInlineCode } from "@/lib/markdown"
import { ExerciseBrief, type ExerciseBriefMeta } from "./ExerciseBrief"
import { ExerciseLayout } from "./ExerciseLayout"
import { RubricSelfScore } from "./RubricSelfScore"
import type { DesignExercise } from "@/lib/tutorials/types"

/**
 * Optional 1-click scaffolds that insert clean markdown section headers into the learner's
 * answer buffer (never touching read-only `supplied` artifacts). Helps interns & new grads
 * overcome blank-page paralysis with repeatable interview structure.
 */
const DESIGN_SCAFFOLDS = [
  {
    id: "intern",
    label: "Intern 4-Step",
    body: [
      "## 1. Scope & Assumptions",
      "- Functional requirements:",
      "- Scale / constraints:",
      "",
      "## 2. Core API & Data Model",
      "- Endpoints:",
      "- Tables / storage:",
      "",
      "## 3. High-Level Architecture",
      "- Request flow (client -> LB -> service -> cache/DB):",
      "",
      "## 4. Bottlenecks & Tradeoffs",
      "- What breaks first at 10x scale and how to fix it:",
    ].join("\n"),
  },
  {
    id: "senior",
    label: "Senior 6-Phase",
    body: [
      "## 1. Clarifications & NFRs (Quantified)",
      "- ",
      "",
      "## 2. Back-of-the-Envelope Estimates",
      "- QPS / Storage / Cache:",
      "",
      "## 3. API & Schema Contract",
      "- ",
      "",
      "## 4. High-Level Design & Dataflow",
      "- ",
      "",
      "## 5. Deep Dive (Bottleneck & Failure Modes)",
      "- ",
      "",
      "## 6. Operational Wrap-Up (Monitoring, Cost, 10x Risk)",
      "- ",
    ].join("\n"),
  },
  {
    id: "tradeoff",
    label: "Tradeoff Table",
    body: [
      "| Option | Pros | Cons | When to pick |",
      "| --- | --- | --- | --- |",
      "| Option A | | | |",
      "| Option B | | | |",
    ].join("\n"),
  },
] as const

export interface DesignAnswerPanelProps {
  exercise: DesignExercise
  /** Controlled answer text (owned by the player, keyed by exercise id). */
  answer: string
  onAnswerChange: (value: string) => void
  /** Fires once a non-empty answer is first saved — unlocks SectionDoneButton. */
  onReady?: () => void
  brief?: ExerciseBriefMeta
  /** The last server-saved answer text (resume). Non-empty => the learner already saved before. */
  savedAnswer?: string
  /** Persist the answer. Returns true on confirmed save (or void for synchronous test stubs). */
  onSave?: (text: string) => Promise<boolean> | boolean | void
  /** While the saved answer is being fetched on mount, show a skeleton instead of the editor. */
  loading?: boolean
  /** Surfaced when loading the saved answer fails, with an explicit Retry action. */
  loadError?: string | null
  onRetryLoad?: () => void
  /** Surfaced when persisting an answer fails (never fake green "Answer saved"). */
  saveError?: string | null
  /** Optional callback to jump back to Read when a learner marks a rubric dimension weak. */
  onRevisitRead?: () => void
}

export function DesignAnswerPanel({
  exercise,
  answer,
  onAnswerChange,
  onReady,
  brief,
  savedAnswer,
  onSave,
  loading = false,
  loadError = null,
  onRetryLoad,
  saveError = null,
  onRevisitRead,
}: DesignAnswerPanelProps) {
  const [savedSnapshot, setSavedSnapshot] = useState(savedAnswer ?? "")
  const [showModel, setShowModel] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [compareSideBySide, setCompareSideBySide] = useState(false)
  const [checked, setChecked] = useState<Record<number, boolean>>({})
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (savedAnswer !== undefined) setSavedSnapshot(savedAnswer)
  }, [savedAnswer])

  const hasRubric = Boolean(exercise.rubric && exercise.rubric.length > 0)
  const hasSaved = savedSnapshot.trim().length > 0
  const isDirty = answer !== savedSnapshot
  const canSave = answer.trim().length > 0 && isDirty && !saving

  const readyFired = useRef(false)
  useEffect(() => {
    if (hasSaved && !readyFired.current) {
      readyFired.current = true
      onReady?.()
    }
  }, [hasSaved, onReady])

  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      const result = await onSave?.(answer)
      // Treat `undefined` (sync void callbacks in tests) and `true` as saved; explicit `false` means failure.
      if (result !== false) {
        setSavedSnapshot(answer)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    setConfirmReset(false)
    onAnswerChange(exercise.starterAnswer ?? "")
  }

  const applyScaffold = (scaffoldBody: string) => {
    setConfirmReset(false)
    const trimmed = answer.trim()
    const isReplacingUnusedScaffold = DESIGN_SCAFFOLDS.some((s) => s.body.trim() === trimmed)
    const next =
      trimmed.length === 0 || isReplacingUnusedScaffold
        ? scaffoldBody
        : `${answer}\n\n${scaffoldBody}`
    onAnswerChange(next)
    textareaRef.current?.focus()
  }

  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0
  const isUntouchedScaffold = DESIGN_SCAFFOLDS.some((s) => s.body.trim() === answer.trim())
  const needsMoreRecall = !hasSaved && (isUntouchedScaffold || (wordCount > 0 && wordCount < 15))
  const revealCopy = hasRubric ? "the rubric and model answer" : "the model answer"

  return (
    <ExerciseLayout
      aside={
        <ExerciseBrief
          eyebrow={brief?.eyebrow ?? "Apply"}
          title={brief?.title ?? "Your turn"}
          resurfaces={brief?.resurfaces}
          prompt={exercise.prompt}
          goal={`Sketch your design in the editor, Save it (Cmd/Ctrl+S), then reveal ${revealCopy} to self-compare.`}
          data={
            exercise.supplied || exercise.thinkAbout.length > 0 ? (
              <div className="flex flex-col gap-3">
                {exercise.supplied && (
                  <section
                    aria-label={exercise.supplied.label}
                    className="border-border bg-card/60 flex flex-col gap-2 rounded-xl border p-3"
                  >
                    <p className="text-foreground inline-flex items-center gap-1.5 text-xs font-semibold">
                      <FileText className="text-accent-strong h-3.5 w-3.5" aria-hidden="true" />
                      {exercise.supplied.label}
                      <span className="text-muted-foreground font-normal">(read only)</span>
                    </p>
                    <div className="prose prose-sm dark:prose-invert max-w-none overflow-x-auto text-xs">
                      <MarkdownRenderer content={exercise.supplied.body} variant="learn" />
                    </div>
                  </section>
                )}
                {exercise.thinkAbout.length > 0 && (
                  <div className="border-border bg-muted/20 flex flex-col gap-2 rounded-xl border p-3">
                    <p className="text-foreground inline-flex items-center gap-1.5 text-xs font-semibold">
                      <ListChecks className="text-accent-strong h-3.5 w-3.5" aria-hidden="true" />
                      Think about
                    </p>
                    <ul className="flex flex-col gap-1.5">
                      {exercise.thinkAbout.map((item, i) => (
                        <li key={i}>
                          <label className="text-muted-foreground flex cursor-pointer items-start gap-2 text-xs leading-relaxed">
                            <input
                              type="checkbox"
                              checked={Boolean(checked[i])}
                              onChange={() => setChecked((prev) => ({ ...prev, [i]: !prev[i] }))}
                              className="accent-accent mt-0.5 h-3.5 w-3.5 shrink-0"
                            />
                            <span className={checked[i] ? "line-through opacity-70" : undefined}>
                              {renderInlineCode(item)}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : undefined
          }
        />
      }
    >
      {loadError ? (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="text-destructive mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="text-foreground">{loadError}</p>
          </div>
          {onRetryLoad && (
            <Button variant="outline" size="sm" onClick={onRetryLoad} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="border-border overflow-hidden rounded-lg border">
            <div className="border-border bg-muted/40 flex flex-wrap items-center gap-2 border-b px-3 py-1.5">
              <FileText className="text-muted-foreground h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="text-muted-foreground font-mono text-xs">answer.md</span>

              <div className="ml-2 flex flex-wrap items-center gap-1">
                <span className="text-muted-foreground hidden items-center gap-1 text-[11px] sm:inline-flex">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Insert:
                </span>
                {DESIGN_SCAFFOLDS.map((scaffold) => (
                  <button
                    key={scaffold.id}
                    type="button"
                    disabled={loading}
                    onClick={() => applyScaffold(scaffold.body)}
                    className="border-border bg-background/70 text-muted-foreground hover:border-accent/40 hover:text-foreground focus-visible:ring-accent/50 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
                  >
                    {scaffold.label}
                  </button>
                ))}
              </div>

              <div className="text-muted-foreground ml-auto flex items-center gap-2 text-xs tabular-nums">
                {isDirty && answer.trim().length > 0 && !saveError && (
                  <span className="hidden sm:inline">Draft saved locally ·</span>
                )}
                <span>
                  {wordCount} {wordCount === 1 ? "word" : "words"}
                </span>
              </div>
            </div>
            {loading ? (
              <div className="flex flex-col gap-2 p-4" aria-hidden="true">
                <div className="bg-muted h-3 w-3/4 animate-pulse rounded" />
                <div className="bg-muted h-3 w-full animate-pulse rounded" />
                <div className="bg-muted h-3 w-2/3 animate-pulse rounded" />
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                value={answer}
                onChange={(e) => {
                  if (confirmReset) setConfirmReset(false)
                  onAnswerChange(e.target.value)
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                    e.preventDefault()
                    void handleSave()
                  }
                }}
                spellCheck
                aria-label="Your design answer"
                placeholder={
                  "Sketch your design. Assumptions -> clarifying questions -> the design -> tradeoffs.\n\nUse an Insert button above for a quick 4-step intern or 6-phase senior template."
                }
                className="text-foreground placeholder:text-muted-foreground min-h-[260px] w-full resize-y bg-transparent px-3.5 py-3 font-mono text-sm leading-relaxed focus:outline-none"
              />
            )}
          </div>

          {saveError && (
            <div
              role="alert"
              className="border-destructive/40 bg-destructive/5 text-destructive flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{saveError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void handleSave()} disabled={!canSave} className="gap-2">
              <Save className="h-4 w-4" />
              {saving ? "Saving…" : hasSaved && !isDirty ? "Saved" : "Save answer"}
            </Button>

            <Button
              variant="ghost"
              onClick={() => setShowModel((prev) => !prev)}
              disabled={!hasSaved}
              title={hasSaved ? undefined : "Save your answer first, then compare"}
              className="gap-2"
            >
              {showModel ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showModel
                ? hasRubric
                  ? "Hide comparison"
                  : "Hide model answer"
                : hasRubric
                  ? "Self-score & reveal model answer"
                  : "Reveal model answer"}
            </Button>

            {showModel && hasSaved && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCompareSideBySide((prev) => !prev)}
                className="hidden gap-1.5 xl:inline-flex"
              >
                <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                {compareSideBySide ? "Stacked view" : "Side-by-side"}
              </Button>
            )}

            <Button
              variant={confirmReset ? "destructive" : "ghost"}
              onClick={handleReset}
              disabled={answer === (exercise.starterAnswer ?? "")}
              className="gap-2"
            >
              <RotateCcw className="h-4 w-4" />
              {confirmReset ? "Confirm reset?" : "Reset"}
            </Button>
            {confirmReset && (
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            )}

            {hasSaved && !isDirty && !saveError && (
              <span className="text-success ml-auto inline-flex items-center gap-1.5 text-sm font-medium">
                <Check className="h-4 w-4" />
                Answer saved
              </span>
            )}
          </div>

          {needsMoreRecall && (
            <p className="text-accent-strong text-xs">
              Tip: jot at least a few bullets in your own words before saving — active recall is
              what makes the comparison stick.
            </p>
          )}

          {!hasSaved && (
            <p className="text-muted-foreground text-xs">
              Save your answer to unlock {revealCopy}, then mark the lesson done.
            </p>
          )}

          {/* Rubric MUST render BEFORE Model answer in DOM order so learners score honestly before reading the outline. */}
          {showModel && hasSaved && (
            <div className="flex flex-col gap-4">
              {hasRubric && exercise.rubric && (
                <RubricSelfScore
                  exerciseId={exercise.id}
                  dimensions={exercise.rubric}
                  onReviseAnswer={() => {
                    textareaRef.current?.focus()
                    textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }}
                  onRevisitRead={onRevisitRead}
                />
              )}

              <div
                className={compareSideBySide ? "grid gap-4 xl:grid-cols-2" : "flex flex-col gap-4"}
              >
                {compareSideBySide && (
                  <div className="border-border bg-card/60 flex flex-col gap-2 rounded-xl border p-4">
                    <p className="text-foreground inline-flex items-center gap-1.5 text-sm font-semibold">
                      <FileText className="text-muted-foreground h-4 w-4" aria-hidden="true" />
                      Your saved answer
                      {isDirty && (
                        <span className="text-muted-foreground font-normal">
                          (unsaved edits above)
                        </span>
                      )}
                    </p>
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <MarkdownRenderer content={savedSnapshot} variant="learn" />
                    </div>
                  </div>
                )}

                <details
                  open={!hasRubric}
                  className="border-accent/30 bg-accent/[0.04] group rounded-xl border"
                >
                  <summary className="focus-visible:ring-accent/50 flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl p-4 select-none marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    <span className="text-foreground inline-flex items-center gap-1.5 text-sm font-semibold">
                      <Eye className="text-accent-strong h-4 w-4" aria-hidden="true" />
                      Model answer
                    </span>
                    <span className="text-muted-foreground text-xs">
                      <span className="group-open:hidden">
                        {hasRubric ? "Score above first, then click to reveal" : "Click to reveal"}
                      </span>
                      <span className="hidden group-open:inline">Hide outline</span>
                    </span>
                  </summary>
                  <div className="border-accent/20 flex flex-col gap-2 border-t px-4 pt-3 pb-4">
                    <p className="text-muted-foreground text-xs">
                      Compare against your own answer. A strong answer covers most of these; note
                      what you missed.
                    </p>
                    <div className="prose prose-sm dark:prose-invert prose-li:text-muted-foreground max-w-none">
                      <MarkdownRenderer
                        variant="learn"
                        content={exercise.modelAnswerOutline
                          .map((point) => `- ${point}`)
                          .join("\n")}
                      />
                    </div>
                  </div>
                </details>
              </div>
            </div>
          )}
        </>
      )}
    </ExerciseLayout>
  )
}
