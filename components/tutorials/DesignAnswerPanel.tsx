"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  Check,
  Columns2,
  Eye,
  EyeOff,
  FileText,
  RefreshCw,
  RotateCcw,
  Save,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer"
import { renderInlineCode } from "@/lib/markdown"
import {
  createStarterTradeoffRows,
  extractAnswerSections,
  hasTradeoffRowContent,
  parseDesignAnswer,
  serializeDesignAnswer,
  type TradeoffRow,
} from "@/lib/tutorials/design-answer-format"
import { ExerciseBrief, type ExerciseBriefMeta } from "./ExerciseBrief"
import { ExerciseLayout } from "./ExerciseLayout"
import { RubricSelfScore } from "./RubricSelfScore"
import { TradeoffMatrixEditor } from "./TradeoffMatrixEditor"
import type { DesignExercise } from "@/lib/tutorials/types"

/**
 * Optional 1-click prose scaffolds for blank-page momentum (never touching read-only `supplied`
 * artifacts). Tradeoff comparisons use the dedicated visual `TradeoffMatrixEditor` instead of
 * dumping raw markdown pipes into the editor.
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
  const initialParsed = parseDesignAnswer(answer)
  const [savedSnapshot, setSavedSnapshot] = useState(savedAnswer ?? "")
  const [showModel, setShowModel] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [compareSideBySide, setCompareSideBySide] = useState(false)
  const [editorMode, setEditorMode] = useState<"write" | "preview">("write")
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(0)
  const [checked, setChecked] = useState<Record<number, boolean>>({})
  const [tradeoffRows, setTradeoffRows] = useState<TradeoffRow[] | null>(initialParsed.tradeoffs)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const matrixWrapRef = useRef<HTMLDivElement | null>(null)
  const lastEmittedRef = useRef<string | null>(null)

  const parsed = useMemo(() => parseDesignAnswer(answer), [answer])
  const notes = parsed.notes
  const sections = useMemo(() => extractAnswerSections(notes), [notes])

  // Re-hydrate GUI tradeoff rows when `answer` updates externally (e.g. async saved load).
  useEffect(() => {
    if (lastEmittedRef.current === answer) return
    lastEmittedRef.current = answer
    setTradeoffRows(parsed.tradeoffs)
  }, [answer, parsed.tradeoffs])

  useEffect(() => {
    if (savedAnswer !== undefined) setSavedSnapshot(savedAnswer)
  }, [savedAnswer])

  const emitAnswer = (nextNotes: string, nextRows: TradeoffRow[] | null) => {
    const serialized = serializeDesignAnswer(nextNotes, nextRows)
    lastEmittedRef.current = serialized
    onAnswerChange(serialized)
  }

  const handleNotesChange = (nextNotes: string) => {
    if (confirmReset) setConfirmReset(false)
    emitAnswer(nextNotes, tradeoffRows)
  }

  const handleTradeoffsChange = (nextRows: TradeoffRow[]) => {
    if (confirmReset) setConfirmReset(false)
    setTradeoffRows(nextRows)
    emitAnswer(notes, nextRows)
  }

  const openOrScrollTradeoffs = () => {
    setConfirmReset(false)
    setEditorMode("write")
    if (!tradeoffRows) {
      setTradeoffRows(createStarterTradeoffRows())
    }
    requestAnimationFrame(() => {
      matrixWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
      matrixWrapRef.current?.querySelector<HTMLInputElement>("input")?.focus()
    })
  }

  const removeTradeoffs = () => {
    setTradeoffRows(null)
    emitAnswer(notes, null)
  }

  const jumpToSection = (sectionIndex: number) => {
    const target = sections[sectionIndex]
    if (!target) return
    setActiveSectionIdx(sectionIndex)
    setEditorMode("write")
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(target.jumpOffset, target.jumpOffset)
      // Estimate scroll offset proportionally so long designs scroll cleanly to the section.
      const totalChars = Math.max(1, notes.length)
      const ratio = target.headingOffset / totalChars
      el.scrollTop = Math.max(0, ratio * el.scrollHeight - 24)
    })
  }

  const syncActiveSectionFromCaret = () => {
    const el = textareaRef.current
    if (!el || sections.length === 0) return
    const pos = el.selectionStart
    let matched = 0
    for (let i = 0; i < sections.length; i++) {
      if (sections[i]!.headingOffset <= pos) matched = i
      else break
    }
    setActiveSectionIdx(matched)
  }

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

  const handleSaveRef = useRef(handleSave)
  handleSaveRef.current = handleSave
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "s") return
      if (!containerRef.current?.contains(document.activeElement)) return
      e.preventDefault()
      void handleSaveRef.current()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true)
      return
    }
    setConfirmReset(false)
    const starter = exercise.starterAnswer ?? ""
    const starterParsed = parseDesignAnswer(starter)
    setTradeoffRows(starterParsed.tradeoffs)
    lastEmittedRef.current = starter
    onAnswerChange(starter)
  }

  const applyScaffold = (scaffoldBody: string) => {
    setConfirmReset(false)
    setEditorMode("write")
    const trimmed = notes.trim()
    const isReplacingUnusedScaffold = DESIGN_SCAFFOLDS.some((s) => s.body.trim() === trimmed)
    const nextNotes =
      trimmed.length === 0 || isReplacingUnusedScaffold
        ? scaffoldBody
        : `${notes}\n\n${scaffoldBody}`
    emitAnswer(nextNotes, tradeoffRows)
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0
  const hasFilledTradeoffs = Boolean(tradeoffRows?.some(hasTradeoffRowContent))
  const isUntouchedScaffold =
    !hasFilledTradeoffs && DESIGN_SCAFFOLDS.some((s) => s.body.trim() === notes.trim())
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
          goal={`Sketch your design, compare tradeoffs visually, Save (Cmd/Ctrl+S), then reveal ${revealCopy}.`}
          data={
            exercise.supplied || exercise.thinkAbout.length > 0 ? (
              <div className="flex flex-col gap-3">
                {exercise.supplied && (
                  <section
                    aria-label={exercise.supplied.label}
                    className="border-border flex flex-col gap-2 border-t pt-4"
                  >
                    <p className="text-foreground text-xs font-semibold">
                      {exercise.supplied.label}{" "}
                      <span className="text-muted-foreground font-normal">(read only)</span>
                    </p>
                    <div className="prose prose-sm dark:prose-invert max-w-none overflow-x-auto text-xs">
                      <MarkdownRenderer content={exercise.supplied.body} variant="learn" />
                    </div>
                  </section>
                )}
                {exercise.thinkAbout.length > 0 && (
                  <div className="border-border flex flex-col gap-2 border-t pt-4">
                    <p className="text-muted-foreground text-xs font-semibold">Think about</p>
                    <ul className="flex flex-col gap-2">
                      {exercise.thinkAbout.map((item, i) => (
                        <li key={i}>
                          <label className="text-muted-foreground flex cursor-pointer items-start gap-2 text-xs leading-relaxed">
                            <input
                              type="checkbox"
                              checked={Boolean(checked[i])}
                              onChange={() => setChecked((prev) => ({ ...prev, [i]: !prev[i] }))}
                              className="accent-foreground mt-0.5 h-3.5 w-3.5 shrink-0"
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
        <div ref={containerRef} className="flex flex-col gap-3.5">
          {/* Borderless typographic answer composer */}
          <div className="flex flex-col">
            <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b pb-2">
              <div
                className="flex items-center gap-4"
                role="tablist"
                aria-label="Answer editor mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === "write"}
                  onClick={() => setEditorMode("write")}
                  className={[
                    "focus-visible:ring-foreground border-b-[1.5px] pb-1 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    editorMode === "write"
                      ? "border-foreground text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  ].join(" ")}
                >
                  Write
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === "preview"}
                  onClick={() => setEditorMode("preview")}
                  className={[
                    "focus-visible:ring-foreground border-b-[1.5px] pb-1 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    editorMode === "preview"
                      ? "border-foreground text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground border-transparent",
                  ].join(" ")}
                >
                  Preview
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                {DESIGN_SCAFFOLDS.map((scaffold) => (
                  <button
                    key={scaffold.id}
                    type="button"
                    disabled={loading}
                    onClick={() => applyScaffold(scaffold.body)}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
                  >
                    + {scaffold.label}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={loading}
                  onClick={openOrScrollTradeoffs}
                  aria-pressed={Boolean(tradeoffRows)}
                  className={[
                    "focus-visible:ring-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40",
                    tradeoffRows
                      ? "text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  Tradeoff table
                </button>

                <span className="text-muted-foreground font-mono tabular-nums">
                  {wordCount} {wordCount === 1 ? "word" : "words"}
                </span>
              </div>
            </div>

            {/* Plain section jump strip */}
            {(sections.length > 0 || tradeoffRows) && !loading && (
              <nav
                aria-label="Jump to answer section"
                className="border-border flex items-center gap-4 overflow-x-auto border-b py-2 text-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {sections.map((section, idx) => {
                  const active = editorMode === "write" && activeSectionIdx === idx
                  return (
                    <button
                      key={`${section.headingOffset}-${section.title}`}
                      type="button"
                      onClick={() => jumpToSection(idx)}
                      className={[
                        "focus-visible:ring-foreground shrink-0 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none",
                        active
                          ? "text-foreground font-medium"
                          : "text-muted-foreground hover:text-foreground",
                      ].join(" ")}
                    >
                      {section.shortTitle}
                    </button>
                  )
                })}
                {tradeoffRows && (
                  <button
                    type="button"
                    onClick={openOrScrollTradeoffs}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground shrink-0 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  >
                    Tradeoffs ({tradeoffRows.length})
                  </button>
                )}
              </nav>
            )}

            {loading ? (
              <div className="flex flex-col gap-2 py-4" aria-hidden="true">
                <div className="bg-muted h-3 w-3/4 animate-pulse rounded" />
                <div className="bg-muted h-3 w-full animate-pulse rounded" />
                <div className="bg-muted h-3 w-2/3 animate-pulse rounded" />
              </div>
            ) : editorMode === "preview" ? (
              <div className="min-h-[240px] py-4">
                {answer.trim() ? (
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <MarkdownRenderer content={answer} variant="learn" />
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">Nothing written yet.</p>
                )}
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                value={notes}
                onChange={(e) => handleNotesChange(e.target.value)}
                onClick={syncActiveSectionFromCaret}
                onKeyUp={syncActiveSectionFromCaret}
                spellCheck
                aria-label="Your design answer"
                placeholder="Write your architecture notes (use ## headings to jump between sections, or open Tradeoff table above)."
                className="text-foreground placeholder:text-muted-foreground min-h-[240px] w-full resize-y bg-transparent py-4 text-sm leading-relaxed focus:outline-none"
              />
            )}
          </div>

          {/* Visual GUI Tradeoff Matrix (replaces raw markdown pipe tables) */}
          {tradeoffRows && !loading && editorMode === "write" && (
            <div ref={matrixWrapRef}>
              <TradeoffMatrixEditor
                rows={tradeoffRows}
                disabled={loading}
                onChange={handleTradeoffsChange}
                onRemoveMatrix={removeTradeoffs}
              />
            </div>
          )}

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
            <Button
              onClick={() => void handleSave()}
              disabled={!canSave}
              className={
                canSave ? "bg-accent-strong text-accent-foreground hover:bg-accent gap-2" : "gap-2"
              }
            >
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
              disabled={answer === (exercise.starterAnswer ?? "") && !tradeoffRows}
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
            <p className="text-muted-foreground text-xs">
              Jot a few bullets in your own words before saving — active recall is what makes the
              comparison stick.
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
                    setEditorMode("write")
                    requestAnimationFrame(() => {
                      textareaRef.current?.focus()
                      textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
                    })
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

                <details open={!hasRubric} className="border-border group border-t pt-4">
                  <summary className="focus-visible:ring-foreground flex cursor-pointer list-none items-center justify-between gap-2 select-none marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    <span className="text-foreground text-sm font-semibold">Model answer</span>
                    <span className="text-muted-foreground text-xs">
                      <span className="group-open:hidden">
                        {hasRubric ? "Score above first, then click to reveal" : "Click to reveal"}
                      </span>
                      <span className="hidden group-open:inline">Hide outline</span>
                    </span>
                  </summary>
                  <div className="flex flex-col gap-2 pt-3">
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
        </div>
      )}
    </ExerciseLayout>
  )
}
