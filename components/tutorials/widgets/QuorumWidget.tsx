"use client"

import { useState } from "react"
import { Check, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  analyzeQuorum,
  availableUnderFailures,
  bftTolerated,
  kafkaAckedWriteSurvives,
} from "@/lib/tutorials/widgets/quorum-math"
import type { QuorumSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"
import { WidgetSlider } from "./WidgetSlider"

/**
 * The `quorum` family: N/R/W sliders plus kill/corrupt controls over pure overlap math.
 * Directly confronts the R+W>N misconception: the overlap verdict is a word plus an
 * icon, and failing replicas shows write/read availability or BFT consensus safety
 * changing live. Presets relabel the same engine for Kafka (RF / min.insync) and BFT
 * (3f+1). Once exploring, every control unlocks immediately.
 */
export function QuorumWidget({ spec }: { spec: QuorumSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: quorums"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <QuorumBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"

function describeQuorum(spec: QuorumSpec, n: number, r: number, w: number, killed: number): string {
  if (spec.preset === "bft") {
    const f = bftTolerated(n)
    if (f === 0) {
      return `${n} nodes cannot tolerate even 1 Byzantine fault (minimum is 3f + 1 = 4). ${killed} corrupted.`
    }
    const holds = killed <= f
    return `${n} nodes tolerate ${f} Byzantine ${f === 1 ? "node" : "nodes"}. With ${killed} corrupted: ${holds ? "consensus holds" : "consensus broken, faulty nodes exceed f"}.`
  }
  if (spec.preset === "kafka") {
    const kafka = kafkaAckedWriteSurvives({
      replicationFactor: n,
      minInsync: w,
      killedBrokers: killed,
    })
    return `RF ${n}, min.insync ${w}, ${killed} down: ${kafka.writable ? "still writable" : "writes rejected"}; acked writes ${kafka.ackedSurvives ? "survive" : "can be lost"}.`
  }
  const analysis = analyzeQuorum(n, r, w)
  const writeOk = availableUnderFailures(n, w, killed)
  const readOk = availableUnderFailures(n, r, killed)
  return `N ${n}, R ${r}, W ${w}: overlap ${analysis.overlapGuaranteed ? "guaranteed" : "NOT guaranteed"}; with ${killed} down, writes ${writeOk ? "available" : "blocked"} and reads ${readOk ? "available" : "blocked"}.`
}

function QuorumBody({ spec }: { spec: QuorumSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [n, setN] = useState(spec.n)
  const [r, setR] = useState(Math.min(spec.r ?? 1, spec.n))
  const [w, setW] = useState(Math.min(spec.w ?? spec.n, spec.n))
  const [killed, setKilled] = useState(0)

  const clampAll = (nextN: number) => {
    setN(nextN)
    setR((prev) => Math.min(prev, nextN))
    setW((prev) => Math.min(prev, nextN))
    setKilled((prev) => Math.min(prev, nextN - 1))
  }

  const analysis = analyzeQuorum(n, r, w)
  const writeOk = availableUnderFailures(n, w, killed)
  const readOk = availableUnderFailures(n, r, killed)
  const kafka =
    spec.preset === "kafka"
      ? kafkaAckedWriteSurvives({ replicationFactor: n, minInsync: w, killedBrokers: killed })
      : null
  const f = bftTolerated(n)
  const isBft = spec.preset === "bft"
  const bftHolds = f > 0 && killed <= f

  const failLabel =
    spec.preset === "kafka" ? "Kill a broker" : isBft ? "Corrupt a node" : "Kill a replica"
  const failActionLabel = isBft ? "Corrupt a node" : "Kill one"
  const restoreLabel = isBft ? "Restore all" : "Revive all"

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
                  announce("Guess locked in. Now test it against the math.")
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

          {/* Replica dots: filled = healthy/honest, crossed = killed/corrupted. Text carries meaning. */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {Array.from({ length: n }, (_, i) => {
              const healthy = i < n - killed
              return (
                <span
                  key={i}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold",
                    healthy
                      ? "border-success/60 bg-success/10 text-success"
                      : isBft
                        ? "border-warning/60 bg-warning/10 text-warning line-through"
                        : "border-border text-muted-foreground bg-transparent line-through"
                  )}
                >
                  {i + 1}
                </span>
              )
            })}
          </div>

          <div className="flex flex-col gap-3">
            <WidgetSlider
              label={spec.preset === "kafka" ? "Replication factor (RF)" : "Replicas (N)"}
              min={3}
              max={7}
              step={1}
              value={n}
              displayValue={String(n)}
              valuetext={String(n)}
              minLabel="3"
              maxLabel="7"
              disabled={phase !== "explore"}
              onChange={clampAll}
              onCommit={() => announce(describeQuorum(spec, n, r, w, killed))}
            />
            {!isBft && (
              <WidgetSlider
                label={spec.preset === "kafka" ? "min.insync.replicas" : "Write quorum (W)"}
                min={1}
                max={n}
                step={1}
                value={w}
                displayValue={String(w)}
                valuetext={String(w)}
                minLabel="1"
                maxLabel={String(n)}
                disabled={phase !== "explore"}
                onChange={setW}
                onCommit={() => announce(describeQuorum(spec, n, r, w, killed))}
              />
            )}
            {spec.preset === "dynamo" && (
              <WidgetSlider
                label="Read quorum (R)"
                min={1}
                max={n}
                step={1}
                value={r}
                displayValue={String(r)}
                valuetext={String(r)}
                minLabel="1"
                maxLabel={String(n)}
                disabled={phase !== "explore"}
                onChange={setR}
                onCommit={() => announce(describeQuorum(spec, n, r, w, killed))}
              />
            )}
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                phase !== "explore" && "opacity-60"
              )}
            >
              <span className="text-muted-foreground w-40 shrink-0 text-xs">{failLabel}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={phase !== "explore" || killed >= n - 1}
                onClick={() => {
                  const nextKilled = Math.min(n - 1, killed + 1)
                  setKilled(nextKilled)
                  announce(describeQuorum(spec, n, r, w, nextKilled))
                }}
              >
                {failActionLabel}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={phase !== "explore" || killed === 0}
                onClick={() => {
                  setKilled(0)
                  announce(describeQuorum(spec, n, r, w, 0))
                }}
              >
                {restoreLabel}
              </Button>
            </div>
          </div>

          <div className="border-border/70 bg-card/80 flex flex-col gap-1 rounded-md border px-3 py-2 text-sm">
            {spec.preset === "dynamo" && (
              <>
                <Readout ok={analysis.overlapGuaranteed}>
                  {analysis.overlapGuaranteed
                    ? `R + W > N: every read overlaps the latest write.`
                    : `R + W <= N: a read can miss the latest write entirely (${analysis.unreadReplicas} unread replicas).`}
                </Readout>
                <Readout ok={writeOk}>
                  Writes with {killed} down:{" "}
                  {writeOk ? "available" : "blocked (quorum unreachable)"}
                </Readout>
                <Readout ok={readOk}>
                  Reads with {killed} down: {readOk ? "available" : "blocked (quorum unreachable)"}
                </Readout>
              </>
            )}
            {spec.preset === "kafka" && kafka && (
              <>
                <Readout ok={kafka.writable}>
                  Producers with {killed} down:{" "}
                  {kafka.writable ? "still writable" : "writes rejected (in-sync set too small)"}
                </Readout>
                <Readout ok={kafka.ackedSurvives}>
                  Acked writes:{" "}
                  {kafka.ackedSurvives
                    ? "survive this failure"
                    : "can be LOST (acked copies all down)"}
                </Readout>
              </>
            )}
            {isBft && (
              <>
                {f === 0 ? (
                  <Readout ok={false}>
                    {n} nodes cannot tolerate even 1 Byzantine fault (minimum is 3f + 1 = 4).
                  </Readout>
                ) : (
                  <Readout ok={true}>
                    {n} nodes tolerate {f} Byzantine {f === 1 ? "node" : "nodes"}: quorums of{" "}
                    {2 * f + 1} overlap in at least {f + 1} {f + 1 === 1 ? "node" : "nodes"}, so one
                    honest node bridges them.
                  </Readout>
                )}
                <Readout ok={bftHolds}>
                  {killed === 0
                    ? f > 0
                      ? `0 corrupted nodes: consensus holds (at most ${f} faulty tolerated).`
                      : "0 corrupted nodes, but any single Byzantine fault breaks safety."
                    : killed <= f
                      ? `${killed} corrupted ${killed === 1 ? "node" : "nodes"} (<= f = ${f}): consensus holds.`
                      : `${killed} corrupted ${killed === 1 ? "node" : "nodes"} (> f = ${f}): consensus BROKEN; faulty nodes exceed f.`}
                </Readout>
              </>
            )}
          </div>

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

function Readout({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <p className="text-foreground/90 flex items-start gap-1.5">
      {ok ? (
        <Check className="text-success mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <X className="text-warning mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{children}</span>
    </p>
  )
}
