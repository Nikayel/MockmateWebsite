"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  readYourWrites,
  simulateReplication,
  type Cure,
} from "@/lib/tutorials/widgets/replication-math"
import type { ReplicationLagSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"

/**
 * The `replication-lag` family: per-follower lag over time, the write-burst spike,
 * then the vanishing-comment scenario and its cures. The lag chart marks both the
 * write tick (W) and read tick (R) against the lag spike; the outcome text carries
 * the full meaning for assistive tech.
 */
export function ReplicationLagWidget({ spec }: { spec: ReplicationLagSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: replication lag"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <ReplicationLagBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"

const CURE_LABEL: Record<Cure, string> = {
  none: "no cure",
  sticky: "sticky routing",
  "version-token": "version token",
}

const FOLLOWER_COLORS = ["#B85028", "#245A5E", "#B87D2A", "#3B6E8C"]

function ReplicationLagBody({ spec }: { spec: ReplicationLagSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [burstOn, setBurstOn] = useState(false)
  const [cure, setCure] = useState<Cure>("none")
  const [ranScenario, setRanScenario] = useState(false)

  const timeline = useMemo(
    () =>
      simulateReplication({
        ticks: spec.ticks,
        writeRate: spec.writeRate,
        burst: burstOn ? spec.burst : undefined,
        applyRate: spec.applyRate,
        followerCount: spec.followers,
      }),
    [spec, burstOn]
  )

  const outcome = useMemo(
    () =>
      readYourWrites(timeline, {
        writeTick: spec.scenario.writeTick,
        readTick: spec.scenario.readTick,
        follower: spec.scenario.follower,
        cure,
      }),
    [timeline, spec.scenario, cure]
  )

  const peakLag = Math.max(...timeline.lag.flat())

  const toggleBurst = () => {
    const nextBurst = !burstOn
    setBurstOn(nextBurst)
    announce(
      nextBurst
        ? `Burst fired: writes x${spec.burst.multiplier} from tick ${spec.burst.from}. Watch the lag spike.`
        : "Burst removed."
    )
  }

  const pickCure = (nextCure: Cure) => {
    const nextOutcome = readYourWrites(timeline, {
      writeTick: spec.scenario.writeTick,
      readTick: spec.scenario.readTick,
      follower: spec.scenario.follower,
      cure: nextCure,
    })
    setCure(nextCure)
    announce(`Cure set to ${CURE_LABEL[nextCure]}. ${nextOutcome.narrative}`)
  }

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
                  announce("Guess locked in. Fire the burst and find out.")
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
            <span className="text-muted-foreground w-28 shrink-0 text-xs">Write burst</span>
            <button
              type="button"
              aria-pressed={burstOn}
              disabled={phase !== "explore"}
              onClick={toggleBurst}
              className={cn(
                "border-border/70 text-muted-foreground rounded-full border px-2.5 py-0.5 text-xs font-medium",
                phase === "explore" && "hover:bg-muted/50 cursor-pointer",
                burstOn && "border-warning/60 bg-warning/10 text-warning font-semibold"
              )}
            >
              {burstOn ? "on" : "off"}
            </button>
            <span className="text-muted-foreground text-xs">
              Peak lag: <span className="font-mono tabular-nums">{peakLag}</span> entries
            </span>
          </div>

          <LagChart
            timeline={timeline.lag}
            writeTick={spec.scenario.writeTick}
            readTick={spec.scenario.readTick}
          />

          <div
            className={cn("flex flex-wrap items-center gap-2", phase !== "explore" && "opacity-60")}
          >
            <Button
              type="button"
              size="sm"
              disabled={phase !== "explore"}
              onClick={() => {
                setRanScenario(true)
                announce(outcome.narrative)
              }}
            >
              Post a comment at tick {spec.scenario.writeTick}, read it at tick{" "}
              {spec.scenario.readTick}
            </Button>
          </div>

          {ranScenario && (
            <>
              <div
                className={cn(
                  "rounded-md border px-3 py-2.5 text-sm",
                  outcome.visible
                    ? "border-success/40 bg-success/10"
                    : "border-warning/40 bg-warning/10"
                )}
              >
                <p className="text-foreground/90">
                  {outcome.visible ? "Comment visible" : "Comment MISSING"} (served by{" "}
                  {outcome.servedBy}
                  {outcome.waitedTicks > 0 ? `, waited ${outcome.waitedTicks} ticks` : ""}).{" "}
                  {outcome.narrative}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-muted-foreground w-28 shrink-0 text-xs">Cure</span>
                {(["none", "sticky", "version-token"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={cure === c}
                    disabled={phase !== "explore"}
                    onClick={() => pickCure(c)}
                    className={cn(
                      "border-border/70 text-muted-foreground rounded-full border px-2.5 py-0.5 text-xs font-medium",
                      phase === "explore" && "hover:bg-muted/50 cursor-pointer",
                      cure === c && "border-accent/60 bg-accent/10 text-accent-strong font-semibold"
                    )}
                  >
                    {CURE_LABEL[c]}
                  </button>
                ))}
              </div>
            </>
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

/** Decorative per-follower lag polylines with Y peak label and write/read tick markers. */
function LagChart({
  timeline,
  writeTick,
  readTick,
}: {
  timeline: number[][]
  writeTick: number
  readTick: number
}) {
  const W = 340
  const H = 80
  const PLOT_LEFT = 36
  const PLOT_RIGHT = 332
  const PLOT_TOP = 14
  const PLOT_BOTTOM = 64
  const PLOT_W = PLOT_RIGHT - PLOT_LEFT
  const PLOT_H = PLOT_BOTTOM - PLOT_TOP

  const len = timeline[0]?.length ?? 1
  const max = Math.max(...timeline.flat(), 10)
  const toX = (tick: number) =>
    PLOT_LEFT + (len > 1 ? (Math.max(0, Math.min(len - 1, tick)) / (len - 1)) * PLOT_W : 0)
  const toY = (v: number) => PLOT_BOTTOM - (v / max) * PLOT_H

  const writeX = toX(writeTick)
  const readX = toX(readTick)

  return (
    <div className="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="text-foreground h-20 w-full max-w-[360px]"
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
          {max}
        </text>
        <text
          x={PLOT_LEFT - 5}
          y={PLOT_BOTTOM + 2}
          textAnchor="end"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          0
        </text>

        {/* Write & read scenario markers */}
        <line
          x1={writeX}
          y1={PLOT_TOP}
          x2={writeX}
          y2={PLOT_BOTTOM}
          stroke="#245A5E"
          strokeOpacity="0.5"
          strokeDasharray="3 2"
        />
        <text
          x={writeX}
          y={PLOT_TOP - 3}
          textAnchor="middle"
          fill="#245A5E"
          className="font-mono text-[8.5px] font-semibold"
        >
          W
        </text>
        <line
          x1={readX}
          y1={PLOT_TOP}
          x2={readX}
          y2={PLOT_BOTTOM}
          stroke="#B85028"
          strokeOpacity="0.55"
          strokeDasharray="3 2"
        />
        <text
          x={Math.abs(readX - writeX) < 12 ? readX + 8 : readX}
          y={PLOT_TOP - 3}
          textAnchor="middle"
          fill="#B85028"
          className="font-mono text-[8.5px] font-semibold"
        >
          R
        </text>

        {timeline.map((series, f) => (
          <polyline
            key={f}
            points={series.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(" ")}
            fill="none"
            stroke={FOLLOWER_COLORS[f % FOLLOWER_COLORS.length]}
            strokeOpacity={0.85}
            strokeWidth="1.6"
          />
        ))}
      </svg>
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
        {timeline.map((_, f) => (
          <span key={f} className="inline-flex items-center gap-1">
            <span
              className="inline-block h-0.5 w-3 rounded-full"
              style={{ backgroundColor: FOLLOWER_COLORS[f % FOLLOWER_COLORS.length] }}
              aria-hidden="true"
            />
            Follower {f + 1}
          </span>
        ))}
        <span>
          W = write (t={writeTick}) · R = read (t={readTick})
        </span>
      </div>
    </div>
  )
}
