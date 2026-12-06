"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  applyWrite,
  heal,
  initialWorld,
  type MergeOutcome,
  type MergeStrategy,
  type PartitionMode,
  type ReplicaState,
  type WorldState,
} from "@/lib/tutorials/widgets/partition-math"
import type { PartitionSimSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"

/**
 * The `partition-sim` family: the learner GENERATES the divergence themselves.
 * Partition the network, pick CP or AP, fire the scripted writes one by one, then heal
 * under any merge strategy — and switch strategies after heal to compare LWW, version
 * vectors, and CRDTs side-by-side without resetting.
 */
export function PartitionSimWidget({ spec }: { spec: PartitionSimSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: partitions"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <PartitionSimBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"

const STRATEGY_LABEL: Record<MergeStrategy, string> = {
  lww: "last-writer-wins",
  "version-vector": "version vectors",
  "crdt-counter": "PN-counter CRDT",
  "crdt-set": "set-union CRDT",
}

function formatReplicaValue(
  state: ReplicaState,
  kind: PartitionSimSpec["kind"],
  siblings?: string[]
): string {
  if (siblings && siblings.length > 0) return siblings.join(" | ")
  if (kind === "register") return state.register ? state.register.value : "empty"
  if (kind === "counter") return String(state.counter.A + state.counter.B)
  if (kind === "set") return state.elements.length ? state.elements.join(", ") : "empty"
  return "empty"
}

function PartitionSimBody({ spec }: { spec: PartitionSimSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [partitioned, setPartitioned] = useState(false)
  const [mode, setMode] = useState<PartitionMode>("ap")
  const [strategy, setStrategy] = useState<MergeStrategy>(spec.strategies[0])
  const [world, setWorld] = useState<WorldState>(initialWorld)
  const [fired, setFired] = useState(0)
  const [log, setLog] = useState<string[]>([])
  const [outcome, setOutcome] = useState<MergeOutcome | null>(null)

  const togglePartition = () => {
    const next = !partitioned
    setPartitioned(next)
    announce(next ? "The link between A and B is cut." : "Network healthy.")
  }

  const fireNext = () => {
    if (outcome || fired >= spec.writes.length) return
    const write = spec.writes[fired]
    const { world: next, result } = applyWrite(
      world,
      spec.kind,
      write,
      fired + 1,
      partitioned,
      mode
    )
    setWorld(next)
    setFired(fired + 1)
    const line = `${write.label}: ${result.accepted ? "accepted" : "REFUSED"}. ${result.reason}`
    setLog((l) => [...l, line])
    announce(line)
  }

  const doHeal = () => {
    if (outcome) return
    const merged = heal(world, spec.kind, strategy)
    setOutcome(merged)
    announce(`Partition healed. ${merged.narrative}`)
  }

  const selectStrategy = (nextStrategy: MergeStrategy) => {
    setStrategy(nextStrategy)
    if (outcome !== null) {
      const nextOutcome = heal(world, spec.kind, nextStrategy)
      setOutcome(nextOutcome)
      announce(`Re-merged with ${STRATEGY_LABEL[nextStrategy]}. ${nextOutcome.narrative}`)
    } else {
      announce(`Merge strategy: ${STRATEGY_LABEL[nextStrategy]}.`)
    }
  }

  const chip = (label: string, on: boolean, flip: () => void, enabled: boolean, warn = false) => (
    <button
      key={label}
      type="button"
      aria-pressed={on}
      disabled={!enabled}
      onClick={flip}
      className={cn(
        "border-border/70 text-muted-foreground rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
        enabled && "hover:bg-muted/50 cursor-pointer",
        on &&
          (warn
            ? "border-warning/60 bg-warning/10 text-warning font-semibold"
            : "border-accent/60 bg-accent/10 text-accent-strong font-semibold")
      )}
    >
      {label}
    </button>
  )

  const mergedDisplay = outcome
    ? formatReplicaValue(outcome.merged, spec.kind, outcome.siblings)
    : null

  return (
    <div className="flex flex-col gap-3">
      <p className="text-foreground text-sm font-medium">{spec.title}</p>

      {phase === "predict" ? (
        <div className="flex flex-col gap-2">
          <p className="text-foreground/90 text-sm">{spec.predictPrompt.question}</p>
          <div className="flex flex-wrap gap-2">
            {spec.predictPrompt.options.map((option, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setGuess(i)
                  setPhase("worked")
                  announce("Guess locked in. Now cause the problem yourself.")
                }}
                className="border-border/70 text-foreground/90 hover:bg-muted/50 focus-visible:ring-accent/50 cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {guess !== null && (
            <GuessCallout
              guess={spec.predictPrompt.options[guess]}
              note={phase === "worked" ? "Compare with the worked example below." : ""}
            />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground w-28 shrink-0 text-xs">Network</span>
            {chip(
              outcome ? "healed" : partitioned ? "PARTITIONED" : "healthy",
              partitioned && !outcome,
              togglePartition,
              phase === "explore" && !outcome && fired === 0,
              true
            )}
            <span className="text-muted-foreground w-28 shrink-0 text-xs">During it, be</span>
            {(["cp", "ap"] as const).map((m) =>
              chip(
                m.toUpperCase(),
                mode === m,
                () => {
                  setMode(m)
                  announce(
                    m === "cp"
                      ? "CP: the minority side will refuse writes it cannot coordinate."
                      : "AP: both sides will accept writes and diverge."
                  )
                },
                phase === "explore" && !outcome && fired === 0 && partitioned
              )
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(["A", "B"] as const).map((side) => (
              <ReplicaPanel
                key={side}
                side={side}
                state={outcome ? outcome.merged : world[side]}
                kind={spec.kind}
                siblings={outcome?.siblings}
                healed={outcome !== null}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              disabled={
                phase !== "explore" ||
                !partitioned ||
                outcome !== null ||
                fired >= spec.writes.length
              }
              onClick={fireNext}
            >
              {fired < spec.writes.length
                ? `Fire: ${spec.writes[fired].label}`
                : "All writes fired"}
            </Button>
            {spec.strategies.length > 1 &&
              spec.strategies.map((s) =>
                chip(
                  STRATEGY_LABEL[s],
                  strategy === s,
                  () => selectStrategy(s),
                  phase === "explore" && fired >= spec.writes.length
                )
              )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                phase !== "explore" ||
                outcome !== null ||
                fired < spec.writes.length ||
                !partitioned
              }
              onClick={doHeal}
            >
              Heal the partition
            </Button>
          </div>

          {log.length > 0 && (
            <ul className="flex flex-col gap-0.5">
              {log.map((line, i) => (
                <li key={i} className="text-foreground/80 text-xs">
                  {line}
                </li>
              ))}
            </ul>
          )}

          {outcome && (
            <div
              className={cn(
                "rounded-md border px-3 py-2.5 text-sm",
                outcome.dropped.length > 0
                  ? "border-warning/40 bg-warning/10"
                  : "border-success/40 bg-success/10"
              )}
            >
              <p className="text-foreground/90">{outcome.narrative}</p>
              <p className="text-foreground mt-1.5 font-mono text-xs font-semibold tabular-nums">
                {outcome.siblings.length > 0 ? "Siblings preserved: " : "Merged value: "}
                {mergedDisplay}
              </p>
              {spec.strategies.length > 1 && (
                <p className="text-muted-foreground mt-1 text-xs">
                  Switch merge strategies above to compare outcomes on these same diverged writes.
                </p>
              )}
            </div>
          )}

          {phase === "worked" && (
            <div className="border-accent/40 bg-accent/[0.06] flex flex-col gap-2 rounded-md border px-3 py-2.5">
              <p className="text-foreground/90 text-sm">{spec.workedExample}</p>
              <div>
                <Button size="sm" onClick={() => setPhase("explore")}>
                  Start exploring
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function ReplicaPanel({
  side,
  state,
  kind,
  siblings,
  healed,
}: {
  side: "A" | "B"
  state: ReplicaState
  kind: PartitionSimSpec["kind"]
  siblings?: string[]
  healed: boolean
}) {
  const value = formatReplicaValue(state, kind, siblings)
  return (
    <div
      className={cn(
        "border-border/70 bg-card/80 rounded-md border px-3 py-2",
        healed && "border-success/50"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          Replica {side}
        </p>
        {healed && (
          <span className="text-success font-mono text-[10px] font-medium uppercase">
            {siblings && siblings.length > 0 ? "siblings" : "converged"}
          </span>
        )}
      </div>
      <p className="text-foreground mt-0.5 font-mono text-sm tabular-nums">{value}</p>
    </div>
  )
}
