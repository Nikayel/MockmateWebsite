"use client"

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { ArrowDown, ArrowRight, Check, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer"
import { describeTeachSegments, teachSegmentStorageKey } from "@/lib/tutorials/teach-segments"
import { usePersistentState } from "./usePersistentState"
import { isSqlRuntimeWarm, runSqlInWorker } from "@/lib/workspace-execution"
import { ColdStartNote } from "./ColdStartNote"
import { ReadOnlyCodeBlock } from "./ReadOnlyCodeBlock"
import { PythonDemoRunner } from "./PythonDemoRunner"
import { SqlDataPreview } from "./SqlDataPreview"
import { SqlResultGrid } from "./SqlResultGrid"
import { isSqlResultSet, type SqlResultSet, type TeachSection } from "@/lib/tutorials/types"

/**
 * The unified "Read" phase across Python, Data Engineering, and System Design.
 *
 * When `lessonId` is supplied, long teaches split into bite-sized micro-beats (2-6 parts)
 * with a visual step progress bar, remaining read-time readout, one-click "Show all" escape
 * hatch for experienced skimmers, and persisted beat position per lesson.
 */
export interface TeachPanelProps {
  teach: TeachSection
  onContinue: () => void
  continueLabel?: string
  /** Syntax-highlighting language for the demo block. Defaults to "python". */
  demoLanguage?: string
  /** Optional custom header label for the runnable code-along block. */
  demoLabel?: string
  /** Opt in to bite-sized progressive disclosure with per-lesson persistence. */
  lessonId?: string
  /** A completed teach renders fully revealed: revisits must never re-gate. */
  teachCompleted?: boolean
  /** Strip beat progress cards & pill badges so the workspace shows ONE progress meter. */
  quietChrome?: boolean
  /** Optional left-side footer slot (e.g., the single "Mark lesson done" control). */
  footerLeft?: ReactNode
}

type DemoStatus = "running" | "done" | "error"

export function TeachPanel({
  teach,
  onContinue,
  continueLabel = "I've got it, let me try",
  demoLanguage = "python",
  demoLabel,
  lessonId,
  teachCompleted = false,
  quietChrome = false,
  footerLeft,
}: TeachPanelProps) {
  const { demoCode, demoSeedSql, showDemoInput } = teach
  const canRunDemo = demoLanguage === "sql" && !!demoCode && !!demoSeedSql
  const isRunnablePythonDemo = demoLanguage === "python" && !!demoCode && !!lessonId

  const beats = useMemo(() => {
    if (!lessonId) {
      return [
        {
          index: 0,
          title: "Overview",
          proseWords: 0,
          minutes: 1,
          hasCheck: false,
          hasInteractive: false,
          markdown: teach.markdown,
        },
      ]
    }
    return describeTeachSegments(teach.markdown)
  }, [lessonId, teach.markdown])

  const [revealedRaw, setRevealedRaw] = usePersistentState(
    teachSegmentStorageKey(lessonId ?? "unsegmented"),
    "1"
  )
  const storedRevealed = Number.parseInt(revealedRaw, 10)
  const revealed = teachCompleted
    ? beats.length
    : Math.min(Math.max(Number.isNaN(storedRevealed) ? 1 : storedRevealed, 1), beats.length)
  const allRevealed = revealed >= beats.length
  const isSegmented = beats.length > 1

  const [focusTarget, setFocusTarget] = useState<number | null>(null)
  const segmentRefs = useRef<Array<HTMLDivElement | null>>([])
  useEffect(() => {
    if (focusTarget === null) return
    segmentRefs.current[focusTarget]?.focus()
    setFocusTarget(null)
  }, [focusTarget])

  const revealNext = () => {
    const next = Math.min(revealed + 1, beats.length)
    setRevealedRaw(String(next))
    setFocusTarget(next - 1)
  }

  const revealAll = () => {
    setRevealedRaw(String(beats.length))
  }

  const collapseToStepByStep = () => {
    setRevealedRaw("1")
  }

  // If the learner clicks a TOC anchor targeting a heading inside a not-yet-revealed beat,
  // expand the remaining beats and scroll smoothly once mounted.
  useEffect(() => {
    if (!isSegmented || allRevealed) return
    const handleHash = () => {
      const targetId = window.location.hash.slice(1)
      if (!targetId || document.getElementById(targetId)) return
      setRevealedRaw(String(beats.length))
      window.requestAnimationFrame(() => {
        const el = document.getElementById(targetId)
        if (typeof el?.scrollIntoView === "function") {
          el.scrollIntoView({ behavior: "smooth" })
        }
      })
    }
    window.addEventListener("hashchange", handleHash)
    return () => window.removeEventListener("hashchange", handleHash)
  }, [isSegmented, allRevealed, beats.length, setRevealedRaw])

  const [status, setStatus] = useState<DemoStatus>("running")
  const [output, setOutput] = useState<SqlResultSet | null>(null)
  const [demoError, setDemoError] = useState<string | null>(null)
  const [warming, setWarming] = useState(false)

  useEffect(() => {
    if (!canRunDemo || !demoCode || !demoSeedSql) return
    let cancelled = false
    setStatus("running")
    setWarming(!isSqlRuntimeWarm())
    runSqlInWorker({ mode: "single-file", seedSql: demoSeedSql, code: demoCode })
      .then((res) => {
        if (cancelled) return
        setWarming(false)
        if (res.success && isSqlResultSet(res.result)) {
          setOutput(res.result)
          setStatus("done")
        } else {
          setDemoError(res.error ?? "Couldn't run this example.")
          setStatus("error")
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setWarming(false)
        setDemoError(err instanceof Error ? err.message : "Couldn't run this example.")
        setStatus("error")
      })
    return () => {
      cancelled = true
    }
  }, [canRunDemo, demoCode, demoSeedSql])

  const remainingMinutes = beats.slice(revealed).reduce((sum, b) => sum + b.minutes, 0)
  const nextBeat = beats[revealed]

  return (
    <div className="flex flex-col gap-5">
      {isSegmented && !teachCompleted && !quietChrome && (
        <div
          className="border-border bg-card/60 flex flex-col gap-2 rounded-xl border px-3.5 py-2.5"
          aria-label="Reading progress"
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="text-foreground inline-flex items-center gap-1.5 font-medium">
              <Layers className="text-accent-strong h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Part {revealed} of {beats.length}
              {!allRevealed && remainingMinutes > 0 && (
                <span className="text-muted-foreground font-normal">
                  · ~{remainingMinutes} min left
                </span>
              )}
            </span>
            {!allRevealed ? (
              <button
                type="button"
                onClick={revealAll}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 rounded-sm text-xs font-medium underline-offset-4 transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
              >
                Show full lesson
              </button>
            ) : (
              <button
                type="button"
                onClick={collapseToStepByStep}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 rounded-sm text-xs font-medium underline-offset-4 transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
              >
                Step-by-step view
              </button>
            )}
          </div>
          <div className="flex gap-1.5" aria-hidden="true">
            {beats.map((beat, idx) => (
              <span
                key={beat.index}
                className={[
                  "h-1.5 flex-1 rounded-full transition-colors",
                  idx < revealed ? "bg-accent" : "bg-muted",
                ].join(" ")}
              />
            ))}
          </div>
        </div>
      )}

      {beats.slice(0, revealed).map((beat, i) => (
        <div
          key={beat.index}
          ref={(el) => {
            segmentRefs.current[i] = el
          }}
          tabIndex={-1}
          className={[
            "prose prose-sm dark:prose-invert max-w-none outline-none",
            isSegmented && i > 0 ? "border-border border-t pt-5" : "",
          ].join(" ")}
        >
          {!quietChrome && isSegmented && (i > 0 || beat.hasCheck || beat.hasInteractive) && (
            <div className="not-prose mb-2.5 flex flex-wrap items-center gap-2 text-xs">
              {i > 0 && (
                <>
                  <span className="border-border bg-muted/50 text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium tabular-nums">
                    {i < revealed - 1 || teachCompleted ? (
                      <Check className="text-accent-strong h-3 w-3" aria-hidden="true" />
                    ) : null}
                    Part {i + 1}/{beats.length}
                  </span>
                  <span className="text-muted-foreground">~{beat.minutes} min</span>
                </>
              )}
              {beat.hasCheck && (
                <span className="border-accent/30 bg-accent/10 text-accent-strong rounded-full border px-2 py-0.5 font-medium">
                  Quick check
                </span>
              )}
              {beat.hasInteractive && (
                <span className="border-border bg-muted/50 text-muted-foreground rounded-full border px-2 py-0.5 font-medium">
                  Interactive
                </span>
              )}
            </div>
          )}
          <MarkdownRenderer content={beat.markdown} variant="learn" />
        </div>
      ))}

      {canRunDemo && allRevealed && showDemoInput && (
        <SqlDataPreview seedSql={demoSeedSql} title="Tables in this example" />
      )}

      {demoCode &&
        allRevealed &&
        (isRunnablePythonDemo ? (
          <PythonDemoRunner code={demoCode} lessonId={lessonId} label={demoLabel} />
        ) : (
          <ReadOnlyCodeBlock
            code={demoCode}
            language={demoLanguage}
            label={canRunDemo ? "Example query" : "Live example"}
          />
        ))}

      {canRunDemo && allRevealed && (
        <div className="flex flex-col gap-1.5">
          {status === "running" &&
            (warming ? (
              <ColdStartNote warming engine="sql" />
            ) : (
              <p className="text-muted-foreground text-xs">Running the example…</p>
            ))}
          {status === "error" && (
            <p className="text-muted-foreground text-sm">
              {demoError ?? "Couldn't run this example."}
            </p>
          )}
          {status === "done" && output && (
            <SqlResultGrid result={output} label="Output" tone="actual" />
          )}
        </div>
      )}

      {allRevealed ? (
        quietChrome ? (
          <div className="border-border mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
            <div>{footerLeft}</div>
            <button
              type="button"
              onClick={onContinue}
              className="bg-accent-strong text-accent-foreground hover:bg-accent focus-visible:ring-foreground inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span>{continueLabel}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        ) : (
          <div className="pt-1">
            <Button onClick={onContinue} className="gap-2">
              {continueLabel}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )
      ) : quietChrome ? (
        <div className="border-border mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-muted-foreground font-mono tabular-nums">
              Part {revealed} of {beats.length}
              {remainingMinutes > 0 ? ` · ~${remainingMinutes} min left` : ""}
            </span>
            <button
              type="button"
              onClick={revealAll}
              className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              Show full lesson
            </button>
          </div>
          <button
            type="button"
            onClick={revealNext}
            className="bg-accent-strong text-accent-foreground hover:bg-accent focus-visible:ring-foreground inline-flex h-9 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <span>Continue</span>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="border-border bg-card/40 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5">
          <div className="min-w-0">
            <p className="text-foreground text-sm font-medium">
              Part {revealed} of {beats.length} complete
            </p>
            <p className="text-muted-foreground text-xs">
              Next part · ~{nextBeat?.minutes ?? 2} min
              {nextBeat?.hasInteractive ? " · includes interactive visual" : ""}
            </p>
          </div>
          <Button onClick={revealNext} variant="outline" className="shrink-0 gap-2">
            Continue
            <ArrowDown className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}
