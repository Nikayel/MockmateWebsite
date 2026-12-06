"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { simulateQueue, type QueueSimResult } from "@/lib/tutorials/widgets/queue-math"
import { formatOutputValue } from "@/lib/tutorials/widgets/format"
import type { QueueSimSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"
import { WidgetSlider } from "./WidgetSlider"

/**
 * The `queue-sim` family: rate mismatch made visible as depth-over-time. Once exploring,
 * producer rate, consumer rate, bounded/unbounded overflow policy, and autoscaling all
 * unlock immediately. The depth chart plots the current depth against the initial
 * dashed baseline so unbounded scale changes stay visually legible.
 */
export function QueueSimWidget({ spec }: { spec: QueueSimSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: queues and backpressure"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <QueueSimBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"

function describeQueue(result: QueueSimResult): string {
  const finalDepth = result.depth[result.depth.length - 1] ?? 0
  return `Final depth ${finalDepth}. ${result.dropped > 0 ? `${result.dropped} dropped. ` : ""}${
    result.runawayAt !== null ? `Runaway from tick ${result.runawayAt}. ` : ""
  }Backlog latency ${Number.isFinite(result.backlogLatency) ? formatOutputValue(result.backlogLatency, "number") + " ticks" : "unbounded"}. Consumers ${result.consumers}.`
}

function QueueSimBody({ spec }: { spec: QueueSimSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [producerRate, setProducerRate] = useState(spec.producerRate)
  const [consumerRate, setConsumerRate] = useState(spec.consumerRate)
  const [bounded, setBounded] = useState(false)
  const [onFull, setOnFull] = useState<"drop" | "backpressure">("drop")
  const [scaling, setScaling] = useState(false)

  const maxRate = Math.max(6, Math.ceil(spec.producerRate), Math.ceil(spec.consumerRate))

  const baselineResult = useMemo(
    () =>
      simulateQueue({
        producerRate: spec.producerRate,
        consumerRate: spec.consumerRate,
        ticks: spec.ticks,
        capacity: Number.POSITIVE_INFINITY,
        onFull: "drop",
        burst: spec.burst,
        scaleOnBacklog: undefined,
      }),
    [spec]
  )

  const result = useMemo(
    () =>
      simulateQueue({
        producerRate,
        consumerRate,
        ticks: spec.ticks,
        capacity: bounded ? spec.capacity : Number.POSITIVE_INFINITY,
        onFull,
        burst: spec.burst,
        scaleOnBacklog: scaling ? spec.scaleOnBacklog : undefined,
      }),
    [producerRate, consumerRate, bounded, onFull, scaling, spec]
  )

  const hasBaselineDelta =
    producerRate !== spec.producerRate || consumerRate !== spec.consumerRate || bounded || scaling

  const finalDepth = result.depth[result.depth.length - 1] ?? 0

  const toggleBounded = () => {
    const nextBounded = !bounded
    setBounded(nextBounded)
    const nextResult = simulateQueue({
      producerRate,
      consumerRate,
      ticks: spec.ticks,
      capacity: nextBounded ? spec.capacity : Number.POSITIVE_INFINITY,
      onFull,
      burst: spec.burst,
      scaleOnBacklog: scaling ? spec.scaleOnBacklog : undefined,
    })
    announce(
      `${nextBounded ? `Queue bounded at ${spec.capacity}.` : "Queue unbounded."} ${describeQueue(nextResult)}`
    )
  }

  const toggleOnFull = () => {
    const nextOnFull = onFull === "drop" ? "backpressure" : "drop"
    setOnFull(nextOnFull)
    const nextResult = simulateQueue({
      producerRate,
      consumerRate,
      ticks: spec.ticks,
      capacity: bounded ? spec.capacity : Number.POSITIVE_INFINITY,
      onFull: nextOnFull,
      burst: spec.burst,
      scaleOnBacklog: scaling ? spec.scaleOnBacklog : undefined,
    })
    announce(
      `${
        nextOnFull === "drop" ? "Overflow now drops." : "Overflow now backpressures the producer."
      } ${describeQueue(nextResult)}`
    )
  }

  const toggleScaling = () => {
    const nextScaling = !scaling
    setScaling(nextScaling)
    const nextResult = simulateQueue({
      producerRate,
      consumerRate,
      ticks: spec.ticks,
      capacity: bounded ? spec.capacity : Number.POSITIVE_INFINITY,
      onFull,
      burst: spec.burst,
      scaleOnBacklog: nextScaling ? spec.scaleOnBacklog : undefined,
    })
    announce(
      `${
        nextScaling
          ? "Scaling on backlog: consumers added as lag crosses the threshold."
          : "Fixed consumer count."
      } ${describeQueue(nextResult)}`
    )
  }

  const chip = (label: string, on: boolean, flip: () => void, enabled: boolean, warn = false) => (
    <button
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
                  announce("Guess locked in. Watch the depth curve.")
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

          <div className="flex flex-col gap-3">
            <WidgetSlider
              label="Producer rate /tick"
              min={0.5}
              max={maxRate}
              step={0.5}
              value={producerRate}
              displayValue={`${producerRate}/tick`}
              valuetext={`${producerRate} per tick`}
              minLabel="0.5"
              maxLabel={String(maxRate)}
              disabled={phase !== "explore"}
              onChange={setProducerRate}
              onCommit={() => announce(describeQueue(result))}
            />
            <WidgetSlider
              label="Consumer rate /tick"
              min={0.5}
              max={maxRate}
              step={0.5}
              value={consumerRate}
              displayValue={`${consumerRate}/tick`}
              valuetext={`${consumerRate} per tick`}
              minLabel="0.5"
              maxLabel={String(maxRate)}
              disabled={phase !== "explore"}
              onChange={setConsumerRate}
              onCommit={() => announce(describeQueue(result))}
            />
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                phase !== "explore" && "opacity-60"
              )}
            >
              <span className="text-muted-foreground w-36 shrink-0 text-xs">Queue bound</span>
              {chip(
                bounded ? `bounded at ${spec.capacity}` : "unbounded",
                bounded,
                toggleBounded,
                phase === "explore"
              )}
              {bounded &&
                chip(
                  onFull === "drop" ? "when full: drop" : "when full: backpressure",
                  true,
                  toggleOnFull,
                  phase === "explore"
                )}
            </div>
            {spec.scaleOnBacklog && (
              <div
                className={cn(
                  "flex flex-wrap items-center gap-2",
                  phase !== "explore" && "opacity-60"
                )}
              >
                <span className="text-muted-foreground w-36 shrink-0 text-xs">Autoscaling</span>
                {chip(
                  scaling
                    ? `scale on backlog over ${spec.scaleOnBacklog.threshold}`
                    : "fixed consumers",
                  scaling,
                  toggleScaling,
                  phase === "explore"
                )}
              </div>
            )}
          </div>

          <DepthChart
            depth={result.depth}
            baselineDepth={baselineResult.depth}
            capacity={bounded ? spec.capacity : null}
            showLegend={hasBaselineDelta}
          />

          <div className="border-border/70 bg-card/80 rounded-md border px-3 py-2 text-sm">
            <p
              className={cn(
                result.runawayAt !== null ? "text-warning font-semibold" : "text-foreground/90"
              )}
            >
              Final depth <span className="font-mono tabular-nums">{finalDepth}</span>
              {result.runawayAt !== null
                ? `. Runaway growth from tick ${result.runawayAt}: this queue is just deferred failure.`
                : "."}
            </p>
            <p className="text-muted-foreground mt-0.5">
              {result.consumed} consumed, {result.dropped} dropped, {result.consumers}{" "}
              {result.consumers === 1 ? "consumer" : "consumers"}. Backlog latency:{" "}
              {Number.isFinite(result.backlogLatency)
                ? `${formatOutputValue(result.backlogLatency, "number")} ticks`
                : "grows without bound"}
              .
            </p>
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

/** Decorative depth-over-time chart with baseline ghost, Y-axis max, and inline cap label. */
function DepthChart({
  depth,
  baselineDepth,
  capacity,
  showLegend,
}: {
  depth: number[]
  baselineDepth: number[]
  capacity: number | null
  showLegend: boolean
}) {
  const W = 340
  const H = 80
  const PLOT_LEFT = 40
  const PLOT_RIGHT = 332
  const PLOT_TOP = 10
  const PLOT_BOTTOM = 62
  const PLOT_W = PLOT_RIGHT - PLOT_LEFT
  const PLOT_H = PLOT_BOTTOM - PLOT_TOP

  const max = Math.max(...depth, ...baselineDepth, capacity ?? 0, 10)
  const toX = (i: number, len: number) => PLOT_LEFT + (len > 1 ? (i / (len - 1)) * PLOT_W : 0)
  const toY = (d: number) => PLOT_BOTTOM - (d / max) * PLOT_H

  const currentPoints = depth
    .map((d, i) => `${toX(i, depth.length).toFixed(1)},${toY(d).toFixed(1)}`)
    .join(" ")
  const baselinePoints = baselineDepth
    .map((d, i) => `${toX(i, baselineDepth.length).toFixed(1)},${toY(d).toFixed(1)}`)
    .join(" ")
  const areaPolygon = `${PLOT_LEFT},${PLOT_BOTTOM} ${currentPoints} ${PLOT_RIGHT},${PLOT_BOTTOM}`
  const capY = capacity !== null ? toY(capacity) : null

  return (
    <div className="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="text-accent-strong h-20 w-full max-w-[360px]"
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1={PLOT_LEFT}
          y1={PLOT_TOP}
          x2={PLOT_RIGHT}
          y2={PLOT_TOP}
          stroke="currentColor"
          strokeOpacity="0.08"
        />
        <line
          x1={PLOT_LEFT}
          y1={PLOT_BOTTOM}
          x2={PLOT_RIGHT}
          y2={PLOT_BOTTOM}
          stroke="currentColor"
          strokeOpacity="0.2"
        />
        <text
          x={PLOT_LEFT - 5}
          y={PLOT_TOP + 3}
          textAnchor="end"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          {formatOutputValue(max, "compact")}
        </text>
        <text
          x={PLOT_LEFT - 5}
          y={PLOT_BOTTOM + 2}
          textAnchor="end"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          0
        </text>
        <text
          x={PLOT_LEFT}
          y={PLOT_BOTTOM + 12}
          textAnchor="start"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          t=0
        </text>
        <text
          x={PLOT_RIGHT}
          y={PLOT_BOTTOM + 12}
          textAnchor="end"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          t={depth.length}
        </text>
        <polygon points={areaPolygon} fill="currentColor" fillOpacity="0.08" />
        <polyline
          points={baselinePoints}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="4 3"
          opacity="0.32"
        />
        {capY !== null && (
          <>
            <line
              x1={PLOT_LEFT}
              y1={capY}
              x2={PLOT_RIGHT}
              y2={capY}
              stroke="#B87D2A"
              strokeOpacity="0.75"
              strokeDasharray="4 3"
            />
            <text
              x={PLOT_RIGHT - 2}
              y={Math.max(PLOT_TOP + 9, capY - 3)}
              textAnchor="end"
              fill="#B87D2A"
              className="font-mono text-[9px] font-medium"
            >
              cap = {capacity}
            </text>
          </>
        )}
        <polyline points={currentPoints} fill="none" stroke="currentColor" strokeWidth="1.75" />
      </svg>
      {showLegend && (
        <p className="text-muted-foreground text-[11px]">Solid: current · Dashed: baseline</p>
      )}
    </div>
  )
}
