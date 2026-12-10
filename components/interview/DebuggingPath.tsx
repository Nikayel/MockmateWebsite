"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Check, Clock, Flag, Play, RotateCcw, SkipForward } from "lucide-react"
import { Button } from "@/components/ui/button"
import { trackEvent } from "@/lib/analytics"
import type { Scenario } from "@/lib/scenarios"
import type { UsageLimit } from "@/lib/stores"
import { cn } from "@/lib/utils"
import { difficultyColorClass } from "@/lib/ui/difficulty-colors"
import {
  PATH_START_PARAM,
  SKIP_REASONS,
  computeDebuggingPath,
  pathKey,
  skipReasonLabel,
  type PathNode,
  type SkipReasonId,
} from "./debugging-path"
import { clearSkip, readPathState, saveSkip } from "./debugging-path-storage"
import { ScenarioLanguageTags } from "./ScenarioLanguageTags"
import { ScenarioPracticeChoice } from "./ScenarioPracticeChoice"

interface DebuggingPathProps {
  catalog: readonly Scenario[]
  completedProblems: string[]
  usageLimit: UsageLimit | null
  isStarting: boolean
  selectedScenarioId: string | null
  onSelect: (scenario: Scenario) => void
  onStart: (scenario: Scenario) => void
  allRoundsHref: string
  /**
   * Start the next round as soon as progress is known (a new account's first visit). The caller
   * passes true only once its completion list has loaded, so a returning guest is not sent back
   * to a round they already finished.
   */
  autoStartNext?: boolean
}

/**
 * The default debugging view: one suggested order, with the next round up front. Every round can
 * be started at any time; the path only recommends. Skipping asks for a reason, which is recorded
 * so the order can be revised from evidence rather than from our guesses.
 */
export function DebuggingPath({
  catalog,
  completedProblems,
  usageLimit,
  isStarting,
  selectedScenarioId,
  onSelect,
  onStart,
  allRoundsHref,
  autoStartNext = false,
}: DebuggingPathProps) {
  // Browser storage is read after mount so the server render and first client render agree.
  const [stored, setStored] = useState<ReturnType<typeof readPathState>>({
    skips: {},
    finished: [],
  })
  const [storedLoaded, setStoredLoaded] = useState(false)
  useEffect(() => {
    setStored(readPathState())
    setStoredLoaded(true)
  }, [])

  const doneKeys = useMemo(() => {
    const keys = new Set<string>()
    const byId = new Map(catalog.map((scenario) => [scenario.id, scenario]))
    for (const id of [...completedProblems, ...stored.finished]) {
      keys.add(id)
      const scenario = byId.get(id)
      if (scenario) keys.add(pathKey(scenario))
    }
    return keys
  }, [catalog, completedProblems, stored.finished])

  const model = useMemo(
    () => computeDebuggingPath(catalog, doneKeys, stored.skips),
    [catalog, doneKeys, stored.skips]
  )

  const viewed = useRef(false)
  useEffect(() => {
    if (viewed.current) return
    viewed.current = true
    trackEvent("debugging_path_viewed", {
      path_done: model.done,
      path_total: model.total,
      next_position: model.next?.position ?? null,
    })
  }, [model])

  const startFromPath = (
    node: PathNode<Scenario>,
    scenario: Scenario = node.scenario,
    entry: "click" | "onboarding" = "click"
  ) => {
    trackEvent("debugging_path_round_started", {
      scenario_id: scenario.id,
      path_position: node.position,
      next_position: model.next?.position ?? null,
      in_order: node.status === "next",
      round_status: node.status,
      entry,
    })
    onStart(scenario)
  }

  // Once per mount, and the flag leaves the address first: exiting the round reopens this page,
  // which must show the path rather than start the round again.
  const autoStarted = useRef(false)
  useEffect(() => {
    if (!autoStartNext || !storedLoaded || autoStarted.current) return
    autoStarted.current = true
    const url = new URL(window.location.href)
    url.searchParams.delete(PATH_START_PARAM)
    window.history.replaceState(window.history.state, "", url.toString())
    if (model.next) startFromPath(model.next, model.next.scenario, "onboarding")
    // startFromPath is a fresh closure each render; the ref is what keeps this to one start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartNext, storedLoaded, model])

  const skip = (node: PathNode<Scenario>, reason: SkipReasonId) => {
    setStored(saveSkip(pathKey(node.scenario), reason))
    trackEvent("debugging_path_round_skipped", {
      scenario_id: node.scenario.id,
      path_position: node.position,
      skip_reason: reason,
    })
  }

  const undoSkip = (node: PathNode<Scenario>) => {
    setStored(clearSkip(pathKey(node.scenario)))
    trackEvent("debugging_path_skip_undone", {
      scenario_id: node.scenario.id,
      path_position: node.position,
    })
  }

  const variantsOf = (scenario: Scenario) => {
    const key = pathKey(scenario)
    const twins = catalog.filter((entry) => pathKey(entry) === key)
    // The path's chosen language leads; the card's language menu offers the rest.
    return [scenario, ...twins.filter((entry) => entry.id !== scenario.id)]
  }

  const percent = model.total ? Math.round((model.done / model.total) * 100) : 0
  const next = model.next

  return (
    <section aria-labelledby="debugging-path-heading" className="space-y-8">
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="debugging-path-heading" className="text-foreground text-lg font-semibold">
            Your path
          </h2>
          <p className="text-muted-foreground text-sm tabular-nums">
            {model.done} of {model.total} rounds done
          </p>
        </div>
        <div
          className="bg-muted h-1.5 overflow-hidden rounded-full"
          role="progressbar"
          aria-label="Path progress"
          aria-valuemin={0}
          aria-valuemax={model.total}
          aria-valuenow={model.done}
        >
          <div className="bg-accent-strong h-full rounded-full" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-muted-foreground text-sm">
          A suggested order, easiest first. Start any round whenever you like, or skip one and tell
          us why. Every other round is in{" "}
          <Link href={allRoundsHref} className="text-accent-strong underline underline-offset-4">
            All rounds
          </Link>
          .
        </p>
      </div>

      {next ? (
        <UpNext
          key={next.scenario.id}
          node={next}
          total={model.total}
          variants={variantsOf(next.scenario)}
          completedProblems={completedProblems}
          usageLimit={usageLimit}
          isStarting={isStarting}
          selectedScenarioId={selectedScenarioId}
          onSelect={onSelect}
          onStart={(scenario) => startFromPath(next, scenario)}
          onSkip={(reason) => skip(next, reason)}
        />
      ) : (
        <div className="border-border bg-card rounded-xl border p-5">
          <p className="text-foreground font-semibold">
            {model.done === model.total
              ? "You finished every round on the path."
              : "Nothing left on the path that you haven't finished or skipped."}
          </p>
          <p className="text-muted-foreground mt-1 text-sm">
            Retry a round below to beat your score, undo a skip, or pick something new from{" "}
            <Link href={allRoundsHref} className="text-accent-strong underline underline-offset-4">
              All rounds
            </Link>
            .
          </p>
        </div>
      )}

      <ol className="space-y-8">
        {model.stages.map(({ stage, nodes, done }, stageIndex) => (
          <li key={stage.id} aria-labelledby={`path-stage-${stage.id}`}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 id={`path-stage-${stage.id}`} className="text-foreground text-base font-semibold">
                <span className="text-muted-foreground mr-2 text-sm font-normal">
                  Stage {stageIndex + 1}
                </span>
                {stage.title}
              </h3>
              <span className="text-muted-foreground text-xs tabular-nums">
                {done} of {nodes.length} done
              </span>
            </div>
            <p className="text-muted-foreground mb-3 text-sm">{stage.blurb}</p>
            <ol className="space-y-2">
              {nodes.map((node) => (
                <PathRow
                  key={node.scenario.id}
                  node={node}
                  isFinale={node.position === model.total}
                  usageLimit={usageLimit}
                  isStarting={isStarting}
                  isSelected={selectedScenarioId === node.scenario.id}
                  onStart={() => {
                    onSelect(node.scenario)
                    startFromPath(node)
                  }}
                  onUndoSkip={() => undoSkip(node)}
                />
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  )
}

function UpNext({
  node,
  total,
  variants,
  completedProblems,
  usageLimit,
  isStarting,
  selectedScenarioId,
  onSelect,
  onStart,
  onSkip,
}: {
  node: PathNode<Scenario>
  total: number
  variants: Scenario[]
  completedProblems: string[]
  usageLimit: UsageLimit | null
  isStarting: boolean
  selectedScenarioId: string | null
  onSelect: (scenario: Scenario) => void
  onStart: (scenario: Scenario) => void
  onSkip: (reason: SkipReasonId) => void
}) {
  const [choosing, setChoosing] = useState(false)
  const [reason, setReason] = useState<SkipReasonId | null>(null)

  return (
    <div className="space-y-3">
      <p className="text-accent-strong text-xs font-semibold tracking-wide uppercase">
        Up next · Round {node.position} of {total}
      </p>
      <div className="max-w-xl">
        <ScenarioPracticeChoice
          variants={variants}
          density="cards"
          selectedScenarioId={selectedScenarioId}
          completedProblems={completedProblems}
          usageLimit={usageLimit}
          isStarting={isStarting}
          onSelect={onSelect}
          onStart={onStart}
        />
      </div>
      {!choosing ? (
        <Button
          type="button"
          variant="ghost"
          className="text-muted-foreground min-h-11 px-2"
          onClick={() => setChoosing(true)}
        >
          <SkipForward className="h-4 w-4" aria-hidden="true" />
          Skip this round
        </Button>
      ) : (
        <form
          ref={(form) => form?.scrollIntoView?.({ block: "nearest", behavior: "smooth" })}
          className="border-border bg-card max-w-xl space-y-3 rounded-xl border p-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!reason) return
            onSkip(reason)
          }}
        >
          <fieldset className="space-y-1">
            <legend className="text-foreground mb-2 text-sm font-semibold">
              Why skip this one? It helps us fix the order.
            </legend>
            {SKIP_REASONS.map((option) => (
              <label
                key={option.id}
                className="hover:bg-muted/50 flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm"
              >
                <input
                  type="radio"
                  name="skip-reason"
                  value={option.id}
                  checked={reason === option.id}
                  onChange={() => setReason(option.id)}
                  className="h-4 w-4 accent-[var(--accent-strong)]"
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!reason} className="min-h-11">
              Skip round
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={() => {
                setChoosing(false)
                setReason(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

function PathRow({
  node,
  isFinale,
  usageLimit,
  isStarting,
  isSelected,
  onStart,
  onUndoSkip,
}: {
  node: PathNode<Scenario>
  isFinale: boolean
  usageLimit: UsageLimit | null
  isStarting: boolean
  isSelected: boolean
  onStart: () => void
  onUndoSkip: () => void
}) {
  const { scenario, status } = node
  const isLocked = !!(usageLimit && usageLimit.allowed === false)
  const statusLabel =
    status === "done"
      ? "Done"
      : status === "next"
        ? "Up next"
        : status === "skipped"
          ? "Skipped"
          : "Not started"

  return (
    <li
      className={cn(
        "border-border bg-card grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-4",
        status === "next" && "border-accent/60 ring-accent/20 ring-2",
        status === "skipped" && "bg-muted/30"
      )}
    >
      <StatusMarker status={status} position={node.position} label={statusLabel} />
      <div className="min-w-0">
        <p
          className={cn(
            "text-foreground text-sm leading-6 font-medium",
            status === "skipped" && "text-muted-foreground"
          )}
        >
          {scenario.title}
        </p>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span
            className={cn("capitalize", difficultyColorClass(scenario.difficulty, "textOnLight"))}
          >
            {scenario.difficulty}
          </span>
          <ScenarioLanguageTags scenario={scenario} compact />
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {scenario.estimatedTime} min
          </span>
          {isFinale && (
            <span className="text-accent-strong inline-flex items-center gap-1 font-medium">
              <Flag className="h-3 w-3" aria-hidden="true" />
              Final round
            </span>
          )}
          {status === "skipped" && node.skipReason && (
            <span>Skipped: {skipReasonLabel(node.skipReason)}</span>
          )}
        </div>
      </div>
      <div className="col-span-2 flex justify-end gap-2 sm:col-span-1">
        {status === "skipped" && (
          <Button type="button" variant="ghost" className="min-h-11" onClick={onUndoSkip}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Undo skip
          </Button>
        )}
        {isLocked ? (
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/limit-reached">Upgrade</Link>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={onStart}
            disabled={isStarting}
            loading={isStarting && isSelected}
            aria-label={`${status === "done" ? "Retry" : "Start"}: ${scenario.title}`}
          >
            {!(isStarting && isSelected) && <Play className="h-4 w-4" aria-hidden="true" />}
            {status === "done" ? "Retry" : "Start"}
          </Button>
        )}
      </div>
    </li>
  )
}

function StatusMarker({
  status,
  position,
  label,
}: {
  status: PathNode<Scenario>["status"]
  position: number
  label: string
}) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
        status === "done" && "bg-accent-strong text-accent-foreground",
        status === "next" && "border-accent-strong text-accent-strong border-2",
        status === "skipped" && "border-border text-muted-foreground border border-dashed",
        status === "open" && "border-border text-muted-foreground border"
      )}
    >
      {status === "done" ? <Check className="h-4 w-4" aria-hidden="true" /> : position}
      <span className="sr-only">
        Round {position}, {label}
      </span>
    </span>
  )
}
