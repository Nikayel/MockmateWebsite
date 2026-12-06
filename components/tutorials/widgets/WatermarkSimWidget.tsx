"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  simulateWatermark,
  watermarkStream,
  type WatermarkSimResult,
} from "@/lib/tutorials/widgets/watermark-math"
import type { WatermarkSimSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"
import { WidgetSlider } from "./WidgetSlider"

/**
 * The `watermark-sim` family: out-of-order events against tumbling windows. Once
 * exploring, both the allowed-lateness slider and the event-time vs processing-time
 * mode chips unlock immediately; in processing-time mode, allowed lateness dims with an
 * explicit hint explaining why it only applies to event time.
 */
export function WatermarkSimWidget({ spec }: { spec: WatermarkSimSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: event time"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <WatermarkSimBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"
type TimeMode = "event-time" | "processing-time"

function describeWatermark(mode: TimeMode, lateness: number, result: WatermarkSimResult): string {
  if (mode === "processing-time") {
    return `Processing time: ${result.totalMisbucketed} events landed in the wrong window, silently.`
  }
  return `Event time, allowed lateness ${lateness}: ${result.totalCorrections} corrections re-fired, ${result.totalSideOutputs} events lost to side output.`
}

function WatermarkSimBody({ spec }: { spec: WatermarkSimSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [lateness, setLateness] = useState(spec.allowedLateness)
  const [mode, setMode] = useState<TimeMode>("event-time")

  const events = useMemo(
    () =>
      watermarkStream({
        seed: spec.seed,
        count: spec.count,
        horizon: spec.horizon,
        skew: spec.skew,
      }),
    [spec]
  )
  const result = useMemo(
    () =>
      simulateWatermark({
        events,
        windowSize: spec.windowSize,
        watermarkDelay: spec.watermarkDelay,
        allowedLateness: lateness,
        mode,
      }),
    [events, spec, lateness, mode]
  )

  const pickMode = (nextMode: TimeMode) => {
    const nextResult = simulateWatermark({
      events,
      windowSize: spec.windowSize,
      watermarkDelay: spec.watermarkDelay,
      allowedLateness: lateness,
      mode: nextMode,
    })
    setMode(nextMode)
    announce(describeWatermark(nextMode, lateness, nextResult))
  }

  const barWidth = Math.max(1.2, 316 / Math.max(1, result.perEvent.length) - 0.5)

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
                  announce("Guess locked in. Watch where the late events land.")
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

          <WidgetSlider
            label="Allowed lateness"
            min={0}
            max={spec.maxLateness}
            step={1}
            value={lateness}
            displayValue={`${lateness} ticks`}
            valuetext={`${lateness} ticks`}
            minLabel="0"
            maxLabel={String(spec.maxLateness)}
            disabled={phase !== "explore" || mode === "processing-time"}
            hint={mode === "processing-time" ? "Only applies to event time" : undefined}
            onChange={setLateness}
            onCommit={() => announce(describeWatermark(mode, lateness, result))}
          />

          {spec.modes.includes("processing-time") && (
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                phase !== "explore" && "opacity-60"
              )}
            >
              <span className="text-muted-foreground w-36 shrink-0 text-xs">Time semantics</span>
              {spec.modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  disabled={phase !== "explore"}
                  onClick={() => pickMode(m)}
                  className={cn(
                    "border-border/70 text-muted-foreground rounded-full border px-2.5 py-0.5 text-xs font-medium",
                    phase === "explore" && "hover:bg-muted/50 cursor-pointer",
                    mode === m && "border-accent/60 bg-accent/10 text-accent-strong font-semibold"
                  )}
                >
                  {m === "event-time" ? "event time" : "processing time"}
                </button>
              ))}
            </div>
          )}

          {/* Event strip: arrival order, disposition-coded. Decorative; totals are text. */}
          <div className="flex flex-col gap-1">
            <svg
              viewBox="0 0 320 22"
              className="h-6 w-full max-w-[360px]"
              aria-hidden="true"
              focusable="false"
            >
              {result.perEvent.map((e, i) => {
                const x = (i / result.perEvent.length) * 316 + 2
                const late = e.disposition !== "on time"
                const lost =
                  e.disposition.includes("side output") || e.disposition.includes("wrong bucket")
                return (
                  <rect
                    key={i}
                    x={x}
                    y={4}
                    width={barWidth}
                    height={14}
                    rx={0.8}
                    fill={lost ? "none" : late ? "#B87D2A" : "#245A5E"}
                    stroke={late ? "#B85028" : undefined}
                    strokeWidth={late ? 0.9 : 0}
                    opacity={lost ? 1 : late ? 0.9 : 0.72}
                  />
                )
              })}
            </svg>
            <p className="text-muted-foreground text-[11px]">
              {mode === "event-time"
                ? "Teal = on time · Amber = late correction · Hollow = side output"
                : "Teal = right window · Hollow = wrong window (silent error)"}
            </p>
          </div>

          <div className="border-border/70 bg-card/80 rounded-md border px-3 py-2 text-sm">
            {mode === "event-time" ? (
              <>
                <p className="text-foreground/90">
                  <span className="font-mono font-semibold tabular-nums">
                    {result.totalCorrections}
                  </span>{" "}
                  corrections re-fired,{" "}
                  <span
                    className={cn(
                      "font-mono font-semibold tabular-nums",
                      result.totalSideOutputs > 0 && "text-warning"
                    )}
                  >
                    {result.totalSideOutputs}
                  </span>{" "}
                  events lost to side output.
                </p>
                <p className="text-muted-foreground mt-0.5">
                  Raise lateness for completeness (later final results); lower it for latency
                  (earlier finals, more losses). That is the whole trade.
                </p>
              </>
            ) : (
              <p className="text-warning font-semibold">
                {result.totalMisbucketed} events counted in the WRONG window, with no error raised.
                This is what processing-time analytics silently does to late data.
              </p>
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
