"use client"

import { useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  cacheStream,
  simulateLruCache,
  type CacheSimResult,
} from "@/lib/tutorials/widgets/cache-math"
import type { CacheSimSpec } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"
import { WidgetSlider } from "./WidgetSlider"

/**
 * The `cache-sim` family: LRU hit/miss over a seeded skewed stream. Once exploring,
 * cache size, TTL, stampede preset, and rebuild coalescing all unlock immediately so
 * learners can test any combination freely (including dropping TTL and enabling
 * coalescing without toggling the stampede shortcut).
 */
export function CacheSimWidget({ spec }: { spec: CacheSimSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Hands-on: caching"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <CacheSimBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"

function describeCache(result: CacheSimResult): string {
  return `Hit ratio ${Math.round(result.hitRatio * 100)} percent, ${result.dbLoads} database loads, worst pile-up ${result.maxConcurrentRebuilds} concurrent ${result.maxConcurrentRebuilds === 1 ? "rebuild" : "rebuilds"} of one key.`
}

function CacheSimBody({ spec }: { spec: CacheSimSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const [capacity, setCapacity] = useState(spec.capacity)
  const [ttl, setTtl] = useState(spec.ttl)
  const [stampede, setStampede] = useState(false)
  const [coalesce, setCoalesce] = useState(false)
  const preStampedeTtl = useRef(spec.ttl)

  const stampedeTtl = Math.max(2, spec.rebuildTicks - 2)
  const maxTtl = Math.max(spec.ttl, Math.min(spec.ticks, 120))

  const stream = useMemo(
    () => cacheStream({ seed: spec.seed, keys: spec.keys, ticks: spec.ticks }),
    [spec]
  )
  const result = useMemo(
    () =>
      simulateLruCache(stream, {
        capacity,
        ttl,
        rebuildTicks: spec.rebuildTicks,
        coalesce,
      }),
    [stream, capacity, ttl, spec.rebuildTicks, coalesce]
  )

  const handleTtlChange = (nextTtl: number) => {
    setTtl(nextTtl)
    if (stampede && nextTtl > stampedeTtl) setStampede(false)
  }

  const toggleStampede = () => {
    const nextStampede = !stampede
    let nextTtl: number
    if (nextStampede) {
      preStampedeTtl.current = ttl
      nextTtl = stampedeTtl
    } else {
      nextTtl = preStampedeTtl.current
    }
    setStampede(nextStampede)
    setTtl(nextTtl)
    const nextResult = simulateLruCache(stream, {
      capacity,
      ttl: nextTtl,
      rebuildTicks: spec.rebuildTicks,
      coalesce,
    })
    announce(
      `${nextStampede ? `Stampede staged: TTL dropped to ${nextTtl} ticks against a slow rebuild.` : `Stampede scenario off: TTL restored to ${nextTtl} ticks.`} ${describeCache(nextResult)}`
    )
  }

  const toggleCoalesce = () => {
    const nextCoalesce = !coalesce
    setCoalesce(nextCoalesce)
    const nextResult = simulateLruCache(stream, {
      capacity,
      ttl,
      rebuildTicks: spec.rebuildTicks,
      coalesce: nextCoalesce,
    })
    announce(
      `${nextCoalesce ? "Coalescing on: one in-flight rebuild per key." : "Coalescing off."} ${describeCache(nextResult)}`
    )
  }

  const toggleChip = (
    label: string,
    on: boolean,
    flip: () => void,
    enabled: boolean,
    warn = false
  ) => (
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
      {label}: {on ? "on" : "off"}
    </button>
  )

  const barWidth = Math.max(0.8, 316 / Math.max(1, result.timeline.length) - 0.3)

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
                  announce("Guess locked in. Compare it with the counters below.")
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
              label="Cache size (entries)"
              min={1}
              max={Math.max(1, spec.keys - 1)}
              step={1}
              value={capacity}
              displayValue={String(capacity)}
              valuetext={`${capacity} ${capacity === 1 ? "entry" : "entries"}`}
              minLabel="1"
              maxLabel={String(Math.max(1, spec.keys - 1))}
              disabled={phase !== "explore"}
              onChange={setCapacity}
              onCommit={() => announce(describeCache(result))}
            />
            <WidgetSlider
              label="TTL (ticks)"
              min={2}
              max={maxTtl}
              step={1}
              value={ttl}
              displayValue={`${ttl} ticks`}
              valuetext={`${ttl} ticks`}
              minLabel="2"
              maxLabel={String(maxTtl)}
              disabled={phase !== "explore"}
              onChange={handleTtlChange}
              onCommit={() => announce(describeCache(result))}
            />
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                phase !== "explore" && "opacity-60"
              )}
            >
              <span className="text-muted-foreground w-36 shrink-0 text-xs">Stampede scenario</span>
              {toggleChip(
                "hot key expires under load",
                stampede,
                toggleStampede,
                phase === "explore",
                true
              )}
            </div>
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                phase !== "explore" && "opacity-60"
              )}
            >
              <span className="text-muted-foreground w-36 shrink-0 text-xs">The fix</span>
              {toggleChip("coalesce rebuilds", coalesce, toggleCoalesce, phase === "explore")}
            </div>
          </div>

          {/* Hit/miss strip: solid tick = hit, hollow = miss. Decorative. */}
          <div className="flex flex-col gap-1">
            <svg
              viewBox="0 0 320 22"
              className="h-6 w-full max-w-[360px]"
              aria-hidden="true"
              focusable="false"
            >
              {result.timeline.map((hit, i) => {
                const x = (i / result.timeline.length) * 316 + 2
                return hit ? (
                  <rect
                    key={i}
                    x={x}
                    y={4}
                    width={barWidth}
                    height={14}
                    fill="#245A5E"
                    opacity="0.72"
                  />
                ) : (
                  <rect
                    key={i}
                    x={x}
                    y={4}
                    width={barWidth}
                    height={14}
                    fill="none"
                    stroke="#B85028"
                    strokeWidth={Math.min(0.8, Math.max(0.45, barWidth * 0.45))}
                  />
                )
              })}
            </svg>
            <p className="text-muted-foreground text-[11px]">
              Solid = cache hit · Hollow = cache miss ({result.timeline.length} requests)
            </p>
          </div>

          <div className="border-border/70 bg-card/80 rounded-md border px-3 py-2 text-sm">
            <p className="text-foreground/90">
              Hit ratio{" "}
              <span className="font-mono font-semibold tabular-nums">
                {Math.round(result.hitRatio * 100)}%
              </span>{" "}
              ({result.hits} hits, {result.misses} misses)
            </p>
            <p className="text-muted-foreground mt-0.5">
              Database loads: <span className="font-mono tabular-nums">{result.dbLoads}</span>
            </p>
            <p
              className={cn(
                "mt-0.5",
                result.maxConcurrentRebuilds > 1
                  ? "text-warning font-semibold"
                  : "text-muted-foreground"
              )}
            >
              Worst pile-up: {result.maxConcurrentRebuilds} concurrent{" "}
              {result.maxConcurrentRebuilds === 1 ? "rebuild" : "rebuilds"} of one key
              {result.maxConcurrentRebuilds > 1 ? ". That is the stampede." : "."}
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
