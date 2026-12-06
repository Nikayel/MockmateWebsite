"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  fixedWindow,
  requestStream,
  slidingWindow,
  tokenBucket,
  worstWindowLoad,
  type StreamRequest,
  type Verdict,
} from "@/lib/tutorials/widgets/limiter-math"
import type { RateLimiterSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"

/**
 * The `rate-limiter` family: one seeded request stream, three algorithms, and the
 * boundary-burst toggle that stages the fixed-window aha. Once exploring, all controls
 * unlock immediately; the money read-out is the worst trailing-window admission versus
 * the nominal limit, always as text. The verdict strip SVG is decorative (aria-hidden).
 */
export function RateLimiterWidget({ spec }: { spec: RateLimiterSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: rate limiting"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <RateLimiterBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"
type Algorithm = RateLimiterSpec["algorithms"][number]

const ALGO_LABEL: Record<Algorithm, string> = {
  "token-bucket": "token bucket",
  "fixed-window": "fixed window",
  "sliding-window": "sliding window",
}

function buildStream(spec: RateLimiterSpec, burstOn: boolean): StreamRequest[] {
  return requestStream({
    seed: spec.seed,
    count: spec.requests,
    horizon: spec.horizon,
    burstAt: burstOn ? spec.burstAt : undefined,
    burstSize: spec.burstSize,
  })
}

function evaluateVerdicts(
  stream: StreamRequest[],
  algorithm: Algorithm,
  spec: RateLimiterSpec
): Verdict[] {
  if (algorithm === "token-bucket") {
    return tokenBucket(stream, {
      capacity: spec.limit,
      refillPerTick: spec.refillPerTick ?? spec.limit / spec.windowSize,
    })
  }
  if (algorithm === "fixed-window") {
    return fixedWindow(stream, { limit: spec.limit, windowSize: spec.windowSize })
  }
  return slidingWindow(stream, { limit: spec.limit, windowSize: spec.windowSize })
}

function describeVerdicts(
  algorithm: Algorithm,
  verdicts: Verdict[],
  spec: RateLimiterSpec
): string {
  const allowed = verdicts.filter((v) => v.allowed).length
  const worst = worstWindowLoad(verdicts, spec.windowSize)
  return `${ALGO_LABEL[algorithm]}: ${allowed} of ${verdicts.length} admitted. Worst ${spec.windowSize}-tick window admitted ${worst} against a limit of ${spec.limit}.`
}

function RateLimiterBody({ spec }: { spec: RateLimiterSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [algorithm, setAlgorithm] = useState<Algorithm>(spec.algorithms[0])
  const [burstOn, setBurstOn] = useState(false)

  const stream = useMemo(() => buildStream(spec, burstOn), [spec, burstOn])
  const verdicts = useMemo(
    () => evaluateVerdicts(stream, algorithm, spec),
    [stream, algorithm, spec]
  )

  const allowed = verdicts.filter((v) => v.allowed).length
  const worst = worstWindowLoad(verdicts, spec.windowSize)
  const exceeded = worst > spec.limit
  const isTokenBucket = algorithm === "token-bucket"

  const pickAlgorithm = (algo: Algorithm) => {
    const nextVerdicts = evaluateVerdicts(stream, algo, spec)
    setAlgorithm(algo)
    announce(describeVerdicts(algo, nextVerdicts, spec))
  }

  const toggleBurst = () => {
    const nextBurst = !burstOn
    const nextStream = buildStream(spec, nextBurst)
    const nextVerdicts = evaluateVerdicts(nextStream, algorithm, spec)
    setBurstOn(nextBurst)
    announce(
      `${nextBurst ? "Burst fired at the window boundary." : "Burst removed."} ${describeVerdicts(algorithm, nextVerdicts, spec)}`
    )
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
                  announce("Guess locked in. Compare it with the verdicts below.")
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
            <span className="text-muted-foreground w-24 text-xs">Algorithm</span>
            {spec.algorithms.map((algo) => (
              <button
                key={algo}
                type="button"
                aria-pressed={algorithm === algo}
                disabled={phase !== "explore"}
                onClick={() => pickAlgorithm(algo)}
                className={cn(
                  "border-border/70 text-muted-foreground rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                  phase === "explore" && "hover:bg-muted/50 cursor-pointer",
                  algorithm === algo &&
                    "border-accent/60 bg-accent/10 text-accent-strong font-semibold"
                )}
              >
                {ALGO_LABEL[algo]}
              </button>
            ))}
          </div>

          {spec.burstAt !== undefined && (
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                phase !== "explore" && "opacity-60"
              )}
            >
              <span className="text-muted-foreground w-24 text-xs">Boundary burst</span>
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
            </div>
          )}

          <VerdictStrip verdicts={verdicts} horizon={spec.horizon} windowSize={spec.windowSize} />

          <div className="border-border/70 bg-card/80 rounded-md border px-3 py-2 text-sm">
            <p className="text-foreground/90">
              <span className="font-mono font-semibold tabular-nums">{allowed}</span> of{" "}
              <span className="font-mono tabular-nums">{verdicts.length}</span> requests admitted.
            </p>
            <p
              className={cn(
                "mt-0.5",
                exceeded && !isTokenBucket
                  ? "text-warning font-semibold"
                  : exceeded && isTokenBucket
                    ? "text-accent-strong"
                    : "text-muted-foreground"
              )}
            >
              Worst {spec.windowSize}-tick window: {worst} admitted (limit {spec.limit})
              {exceeded
                ? isTokenBucket
                  ? ". Burst absorbed via saved tokens (refill enforces long-run rate)."
                  : ". The limiter leaked."
                : "."}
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

/**
 * Decorative timeline: stacked markers per tick (so concurrent bursts are visible
 * instead of overlapping invisibly), with dashed window-boundary reference lines.
 */
function VerdictStrip({
  verdicts,
  horizon,
  windowSize,
}: {
  verdicts: Verdict[]
  horizon: number
  windowSize: number
}) {
  const W = 340
  const H = 48
  const PAD_X = 6
  const PLOT_W = W - PAD_X * 2
  const BASELINE_Y = H - 8

  const boundaries: number[] = []
  if (windowSize > 0) {
    for (let t = windowSize; t < horizon; t += windowSize) {
      boundaries.push(t)
    }
  }

  const stackCounts = new Map<number, number>()
  const stacked = verdicts.map((v) => {
    const clampedAt = Math.max(0, Math.min(horizon, v.at))
    const stackIndex = stackCounts.get(clampedAt) ?? 0
    stackCounts.set(clampedAt, stackIndex + 1)
    return { ...v, clampedAt, stackIndex }
  })
  const maxStack = Math.max(1, ...stackCounts.values())
  const rowStep = Math.min(6, Math.floor((BASELINE_Y - 6) / maxStack))
  const markerH = Math.max(3, rowStep - 1.5)

  return (
    <div className="flex flex-col gap-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="text-foreground h-12 w-full max-w-[360px]"
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1={PAD_X}
          y1={BASELINE_Y}
          x2={W - PAD_X}
          y2={BASELINE_Y}
          stroke="currentColor"
          strokeOpacity="0.2"
        />
        {boundaries.map((t) => {
          const x = PAD_X + (t / horizon) * PLOT_W
          return (
            <line
              key={t}
              x1={x}
              y1={4}
              x2={x}
              y2={BASELINE_Y}
              stroke="currentColor"
              strokeOpacity="0.22"
              strokeDasharray="3 3"
            />
          )
        })}
        {stacked.map((v, i) => {
          const x = PAD_X + (v.clampedAt / horizon) * PLOT_W
          const y = Math.max(4, BASELINE_Y - 2 - (v.stackIndex + 1) * rowStep)
          return v.allowed ? (
            <rect
              key={i}
              x={x - 1.75}
              y={y}
              width={3.5}
              height={markerH}
              rx={1}
              fill="#245A5E"
              opacity="0.88"
            />
          ) : (
            <rect
              key={i}
              x={x - 1.75}
              y={y}
              width={3.5}
              height={markerH}
              rx={1}
              fill="none"
              stroke="#B85028"
              strokeWidth="1.1"
            />
          )
        })}
      </svg>
      <p className="text-muted-foreground text-[11px]">
        Solid = admitted · Hollow = denied · Dashed = {windowSize}-tick window boundaries
      </p>
    </div>
  )
}
