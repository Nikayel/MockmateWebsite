"use client"

import { useId, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { evaluateExpr, parseExpr, type ExprAst } from "@/lib/tutorials/widgets/expr"
import { formatOutputValue, formatUnit } from "@/lib/tutorials/widgets/format"
import type { CalcSpec, CalcInput, CalcOutput } from "@/lib/tutorials/widgets/schema"
import { GuessCallout, useWidgetA11y, WidgetFrame } from "./WidgetFrame"
import { WidgetSlider } from "./WidgetSlider"

/**
 * The `calc` family: a formula-slider engine that turns back-of-envelope math into
 * something the learner drives. The sim ramp is structural here:
 *
 *   predict  -> one tap commits a guess before any number is shown
 *   worked   -> the initial values render with the authored worked-example narration
 *   explore  -> all controls unlock immediately, outputs recompute live, and any
 *               sparkline compares the current curve against the dashed initial baseline
 *
 * A11y (WidgetFrame contract): native range inputs with associated labels and
 * aria-valuetext, toggle buttons with aria-pressed; the frame's live region announces
 * the freshly computed primary output on commit; decorative sparkline SVGs stay
 * aria-hidden.
 */
export function CalcWidget({ spec }: { spec: CalcSpec }) {
  const [resetKey, setResetKey] = useState(0)
  return (
    <WidgetFrame
      label="Explore the math"
      caption={spec.caption}
      onReset={() => setResetKey((k) => k + 1)}
    >
      <CalcBody key={resetKey} spec={spec} />
    </WidgetFrame>
  )
}

type Phase = "predict" | "worked" | "explore"

const LOG_STEPS = 1000
const LOG_MILESTONE_MANTISSAS = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5]

function initialValues(inputs: CalcInput[]): Record<string, number> {
  const env: Record<string, number> = {}
  for (const input of inputs) {
    env[input.id] = input.kind === "slider" ? input.initial : input.options[input.initial].value
  }
  return env
}

function evaluateOutputs(
  outputs: CalcOutput[],
  compiled: Array<ExprAst | null>,
  values: Record<string, number>
): number[] {
  const env = { ...values }
  return outputs.map((output, i) => {
    const ast = compiled[i]
    const value = ast ? evaluateExpr(ast, env) : NaN
    env[output.id] = value
    return value
  })
}

function formatMetric(value: number, format: CalcOutput["format"], unit?: string): string {
  const formatted = formatOutputValue(value, format)
  const resolvedUnit = formatUnit(formatted, unit)
  return resolvedUnit ? `${formatted} ${resolvedUnit}` : formatted
}

function CalcBody({ spec }: { spec: CalcSpec }) {
  const { announce } = useWidgetA11y()
  const [phase, setPhase] = useState<Phase>("predict")
  const [guess, setGuess] = useState<number | null>(null)
  const initialEnv = useMemo(() => initialValues(spec.inputs), [spec.inputs])
  const [values, setValues] = useState<Record<string, number>>(() => initialValues(spec.inputs))

  // Parse once per spec and share compiled ASTs with the sparkline so dragging never reparses.
  const compiled = useMemo(
    () =>
      spec.outputs.map((output) => {
        const parsed = parseExpr(output.expr)
        return parsed.ok ? parsed.ast : null
      }),
    [spec.outputs]
  )

  const results = useMemo(
    () => evaluateOutputs(spec.outputs, compiled, values),
    [spec.outputs, compiled, values]
  )

  const announceFor = (env: Record<string, number>) => {
    const primary = spec.outputs[0]
    const nextResults = evaluateOutputs(spec.outputs, compiled, env)
    announce(`${primary.label}: ${formatMetric(nextResults[0], primary.format, primary.unit)}`)
  }

  return (
    <div className="flex flex-col gap-4">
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
                  announce("Guess locked in. Compare it with the live numbers.")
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
              note={
                phase === "worked"
                  ? "Compare with the worked example below."
                  : "Test how the numbers move below."
              }
            />
          )}

          <div className="flex flex-col gap-3">
            {spec.inputs.map((input) => {
              const enabled = phase === "explore"
              return (
                <InputRow
                  key={input.id}
                  input={input}
                  value={values[input.id]}
                  enabled={enabled}
                  onChange={(v) => {
                    const nextEnv = { ...values, [input.id]: v }
                    setValues(nextEnv)
                    if (input.kind === "select") announceFor(nextEnv)
                  }}
                  onCommit={() => announceFor(values)}
                />
              )
            })}
          </div>

          <OutputsPanel
            spec={spec}
            compiled={compiled}
            initialEnv={initialEnv}
            values={values}
            results={results}
          />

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

function InputRow({
  input,
  value,
  enabled,
  onChange,
  onCommit,
}: {
  input: CalcInput
  value: number
  enabled: boolean
  onChange: (value: number) => void
  onCommit: () => void
}) {
  const selectLabelId = useId()

  if (input.kind === "slider") {
    return (
      <SliderControl
        input={input}
        value={value}
        enabled={enabled}
        onChange={onChange}
        onCommit={onCommit}
      />
    )
  }

  return (
    <div
      role="group"
      aria-labelledby={selectLabelId}
      className={cn("flex flex-col gap-1.5", !enabled && "opacity-60")}
    >
      <span id={selectLabelId} className="text-foreground/90 text-xs font-medium">
        {input.label}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {input.options.map((option) => (
          <button
            key={option.label}
            type="button"
            disabled={!enabled}
            aria-pressed={valuesEqual(option.value, value)}
            onClick={() => onChange(option.value)}
            className={cn(
              "border-border/70 text-muted-foreground focus-visible:ring-accent/50 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
              enabled && "hover:bg-muted/50 cursor-pointer",
              valuesEqual(option.value, value) &&
                "border-accent/60 bg-accent/10 text-accent-strong font-semibold"
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Float-tolerant equality for select values. */
function valuesEqual(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9
}

/** Map a positive log-scale value to its integer slider tick in `[0, LOG_STEPS]`. */
function toLogPosition(value: number, min: number, max: number): number {
  const ratio = Math.log(value / min) / Math.log(max / min)
  return Math.max(0, Math.min(LOG_STEPS, Math.round(ratio * LOG_STEPS)))
}

/**
 * Convert a log slider tick (`0..1000`) back to a clean domain value.
 * Snaps to exact endpoints, `input.initial`, powers of 10, and clean 1-2-5 milestones
 * within a half-tick log tolerance so milestones are always reachable while arrow keys
 * still step monotonically without ever getting stuck.
 */
function fromLogPosition(pos: number, input: Extract<CalcInput, { kind: "slider" }>): number {
  if (pos <= 0) return input.min
  if (pos >= LOG_STEPS) return input.max
  const logSpan = Math.log(input.max / input.min)
  const raw = input.min * Math.pow(input.max / input.min, pos / LOG_STEPS)
  // Half a slider step in log space ensures each milestone owns at most one integer tick.
  const halfStep = 0.5 * (logSpan / LOG_STEPS) + 1e-9

  if (input.initial > 0 && Math.abs(Math.log(raw / input.initial)) <= halfStep) {
    return input.initial
  }

  const decade = Math.floor(Math.log10(raw))
  const candidates: number[] = []
  for (let exp = decade - 1; exp <= decade + 1; exp++) {
    const base = Math.pow(10, exp)
    for (const m of LOG_MILESTONE_MANTISSAS) {
      const candidate = Number((m * base).toPrecision(3))
      if (candidate >= input.min && candidate <= input.max) candidates.push(candidate)
    }
  }
  let best: number | null = null
  let bestErr = halfStep
  for (const candidate of candidates) {
    const err = Math.abs(Math.log(raw / candidate))
    if (err <= bestErr) {
      bestErr = err
      best = candidate
    }
  }
  if (best !== null) return best

  const sigFigs = halfStep >= 0.005 ? 3 : 4
  const rounded = Number(raw.toPrecision(sigFigs))
  return Math.min(input.max, Math.max(input.min, rounded))
}

function SliderControl({
  input,
  value,
  enabled,
  onChange,
  onCommit,
}: {
  input: Extract<CalcInput, { kind: "slider" }>
  value: number
  enabled: boolean
  onChange: (value: number) => void
  onCommit: () => void
}) {
  const isLog = input.scale === "log"
  const position = isLog ? toLogPosition(value, input.min, input.max) : value
  const formatted = formatMetric(value, "compact", input.unit)

  return (
    <WidgetSlider
      label={input.label}
      min={isLog ? 0 : input.min}
      max={isLog ? LOG_STEPS : input.max}
      step={isLog ? 1 : (input.step ?? (input.max - input.min) / 100)}
      value={position}
      displayValue={formatted}
      valuetext={formatted}
      minLabel={formatMetric(input.min, "compact", input.unit)}
      maxLabel={formatMetric(input.max, "compact", input.unit)}
      disabled={!enabled}
      onChange={(p) => onChange(isLog ? fromLogPosition(p, input) : p)}
      onCommit={onCommit}
    />
  )
}

function OutputsPanel({
  spec,
  compiled,
  initialEnv,
  values,
  results,
}: {
  spec: CalcSpec
  compiled: Array<ExprAst | null>
  initialEnv: Record<string, number>
  values: Record<string, number>
  results: number[]
}) {
  const indexed = spec.outputs.map((output, i) => ({ output, i }))
  const metricOutputs = indexed.filter(({ output }) => !output.sparkline)
  const sparkOutputs = indexed.filter(({ output }) => Boolean(output.sparkline))
  const gridCols =
    metricOutputs.length >= 3
      ? "sm:grid-cols-3"
      : metricOutputs.length === 2
        ? "sm:grid-cols-2"
        : ""

  return (
    <div className="flex flex-col gap-2">
      {metricOutputs.length > 0 && (
        <div className={cn("grid grid-cols-1 gap-2", gridCols)}>
          {metricOutputs.map(({ output, i }) => {
            const display = formatMetric(results[i], output.format, output.unit)
            return (
              <div
                key={output.id}
                className="border-border/70 bg-card/80 flex items-baseline justify-between gap-3 rounded-md border px-3 py-2"
              >
                <span className="text-muted-foreground text-xs">{output.label}</span>
                <span
                  className={cn(
                    "shrink-0 font-mono whitespace-nowrap tabular-nums",
                    i === 0
                      ? "text-foreground text-lg font-semibold"
                      : "text-foreground/90 text-sm font-semibold"
                  )}
                >
                  {display}
                </span>
              </div>
            )
          })}
        </div>
      )}
      {sparkOutputs.map(({ output, i }) => {
        const display = formatMetric(results[i], output.format, output.unit)
        return (
          <div
            key={output.id}
            className="border-border/70 bg-card/80 flex flex-col gap-1.5 rounded-md border px-3 py-2.5"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-muted-foreground text-xs">{output.label}</span>
              <span
                className={cn(
                  "shrink-0 font-mono whitespace-nowrap tabular-nums",
                  i === 0
                    ? "text-foreground text-lg font-semibold"
                    : "text-foreground text-base font-semibold"
                )}
              >
                {display}
              </span>
            </div>
            <Sparkline
              spec={spec}
              output={output}
              compiled={compiled}
              initialEnv={initialEnv}
              values={values}
              currentValue={results[i]}
            />
          </div>
        )
      })}
    </div>
  )
}

interface SamplePoint {
  x: number
  y: number
}

function sampleCurve(
  spec: CalcSpec,
  compiled: Array<ExprAst | null>,
  over: Extract<CalcInput, { kind: "slider" }>,
  targetId: string,
  baseEnv: Record<string, number>
): SamplePoint[] {
  const samples: SamplePoint[] = []
  const isLog = over.scale === "log"
  for (let s = 0; s <= 40; s++) {
    const x = isLog
      ? over.min * Math.pow(over.max / over.min, s / 40)
      : over.min + ((over.max - over.min) * s) / 40
    const env: Record<string, number> = { ...baseEnv, [over.id]: x }
    let y = NaN
    for (let i = 0; i < spec.outputs.length; i++) {
      const o = spec.outputs[i]
      const ast = compiled[i]
      const v = ast ? evaluateExpr(ast, env) : NaN
      env[o.id] = v
      if (o.id === targetId) y = v
    }
    samples.push({ x: s / 40, y })
  }
  return samples
}

/**
 * Annotated SVG readout of one output over one slider's range (41 samples). Plots both
 * the baseline curve (other inputs at initial, dashed ghost) and the current curve
 * (solid accent + translucent fill + dual-ring current marker) over their shared Y
 * domain so secondary-control shifts are always legible. Decorative: aria-hidden.
 */
function Sparkline({
  spec,
  output,
  compiled,
  initialEnv,
  values,
  currentValue,
}: {
  spec: CalcSpec
  output: CalcOutput
  compiled: Array<ExprAst | null>
  initialEnv: Record<string, number>
  values: Record<string, number>
  currentValue: number
}) {
  const over = useMemo(
    () =>
      spec.inputs.find(
        (input): input is Extract<CalcInput, { kind: "slider" }> =>
          input.id === output.sparkline!.over && input.kind === "slider"
      ) ?? null,
    [spec.inputs, output.sparkline]
  )

  const baselinePoints = useMemo(
    () => (over ? sampleCurve(spec, compiled, over, output.id, initialEnv) : null),
    [spec, compiled, over, output.id, initialEnv]
  )

  const currentPoints = useMemo(
    () => (over ? sampleCurve(spec, compiled, over, output.id, values) : null),
    [spec, compiled, over, output.id, values]
  )

  if (!over || !baselinePoints || !currentPoints) return null

  const finiteBaseline = baselinePoints.filter((p) => Number.isFinite(p.y))
  const finiteCurrent = currentPoints.filter((p) => Number.isFinite(p.y))
  if (finiteCurrent.length < 2) return null

  const hasBaselineDelta = spec.inputs.some(
    (input) =>
      input.id !== over.id && Math.abs((values[input.id] ?? 0) - (initialEnv[input.id] ?? 0)) > 1e-9
  )

  const allY = [
    ...finiteBaseline.map((p) => p.y),
    ...finiteCurrent.map((p) => p.y),
    ...(Number.isFinite(currentValue) ? [currentValue] : []),
  ]
  const minAll = Math.min(...allY)
  const maxAll = Math.max(...allY)
  const crossesZero = minAll < 0 && maxAll > 0
  const isConstant = Math.abs(maxAll - minAll) < 1e-12
  const useLogY = !isConstant && over.scale === "log" && minAll >= 0 && maxAll > 0

  const mapY = (v: number): number =>
    useLogY ? (minAll > 0 ? Math.log10(v) : Math.log10(v + 1)) : v

  const mappedMin = mapY(minAll)
  const mappedMax = mapY(maxAll)
  const mappedSpan = mappedMax - mappedMin

  const W = 340
  const H = 84
  const PLOT_LEFT = 58
  const PLOT_RIGHT = 332
  const PLOT_TOP = 10
  const PLOT_BOTTOM = 60
  const PLOT_W = PLOT_RIGHT - PLOT_LEFT
  const PLOT_H = PLOT_BOTTOM - PLOT_TOP
  const MID_Y = (PLOT_TOP + PLOT_BOTTOM) / 2

  const toSvgX = (frac: number) => PLOT_LEFT + Math.max(0, Math.min(1, frac)) * PLOT_W
  const toSvgY = (v: number) =>
    isConstant || mappedSpan <= 0
      ? MID_Y
      : PLOT_BOTTOM - ((mapY(v) - mappedMin) / mappedSpan) * PLOT_H

  const currentPolyline = finiteCurrent
    .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`)
    .join(" ")
  const baselinePolyline = finiteBaseline
    .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`)
    .join(" ")
  const areaPolygon = `${toSvgX(finiteCurrent[0].x).toFixed(1)},${PLOT_BOTTOM} ${currentPolyline} ${toSvgX(finiteCurrent[finiteCurrent.length - 1].x).toFixed(1)},${PLOT_BOTTOM}`

  const currentFrac = findCurrentX(over, values[over.id])
  const dotX = toSvgX(currentFrac)
  const dotY = Number.isFinite(currentValue) ? toSvgY(currentValue) : null
  const zeroY = crossesZero && !useLogY ? toSvgY(0) : null

  return (
    <div className="mt-0.5 flex flex-col">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="text-accent-strong h-24 w-full max-w-[460px]"
        aria-hidden="true"
        focusable="false"
      >
        {/* Subtle plot frame lines */}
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
          strokeOpacity="0.18"
        />

        {/* Zero reference line when output crosses zero */}
        {zeroY !== null && (
          <>
            <line
              x1={PLOT_LEFT}
              y1={zeroY}
              x2={PLOT_RIGHT}
              y2={zeroY}
              stroke="currentColor"
              strokeOpacity="0.3"
              strokeDasharray="3 3"
            />
            <text
              x={PLOT_LEFT - 5}
              y={zeroY + 3}
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[8.5px]"
            >
              0
            </text>
          </>
        )}

        {/* Y-axis endpoint labels */}
        {isConstant ? (
          <text
            x={PLOT_LEFT - 5}
            y={MID_Y + 3}
            textAnchor="end"
            className="fill-muted-foreground font-mono text-[9px]"
          >
            {formatOutputValue(maxAll, output.format)}
          </text>
        ) : (
          <>
            <text
              x={PLOT_LEFT - 5}
              y={PLOT_TOP + 3}
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[9px]"
            >
              {formatOutputValue(maxAll, output.format)}
            </text>
            <text
              x={PLOT_LEFT - 5}
              y={PLOT_BOTTOM + 2}
              textAnchor="end"
              className="fill-muted-foreground font-mono text-[9px]"
            >
              {formatOutputValue(minAll, output.format)}
            </text>
          </>
        )}

        {/* Subtle area fill under active curve */}
        <polygon points={areaPolygon} fill="currentColor" fillOpacity="0.08" />

        {/* Baseline ghost polyline (other inputs held at initial) */}
        {finiteBaseline.length >= 2 && (
          <polyline
            data-sparkline="baseline"
            points={baselinePolyline}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeDasharray="4 3"
            opacity="0.32"
          />
        )}

        {/* Current active curve */}
        <polyline
          data-sparkline="current"
          points={currentPolyline}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
        />

        {/* Dual-ring current marker */}
        {dotY !== null && (
          <>
            <circle cx={dotX} cy={dotY} r="5.5" fill="currentColor" fillOpacity="0.2" />
            <circle data-sparkline-dot="current" cx={dotX} cy={dotY} r="3" fill="currentColor" />
          </>
        )}

        {/* X-axis endpoints + caption */}
        <text
          x={PLOT_LEFT}
          y={PLOT_BOTTOM + 13}
          textAnchor="start"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          {formatOutputValue(over.min, "compact")}
        </text>
        <text
          x={(PLOT_LEFT + PLOT_RIGHT) / 2}
          y={PLOT_BOTTOM + 13}
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          vs. {over.label}
        </text>
        <text
          x={PLOT_RIGHT}
          y={PLOT_BOTTOM + 13}
          textAnchor="end"
          className="fill-muted-foreground font-mono text-[9px]"
        >
          {formatOutputValue(over.max, "compact")}
        </text>
      </svg>
      {hasBaselineDelta && (
        <p className="text-muted-foreground text-[11px]">Solid: current · Dashed: baseline</p>
      )}
    </div>
  )
}

/** X position (0..1) of the slider's current value on the sparkline axis. */
function findCurrentX(over: Extract<CalcInput, { kind: "slider" }>, v: number): number {
  if (over.scale === "log") {
    return Math.log(v / over.min) / Math.log(over.max / over.min)
  }
  return (v - over.min) / (over.max - over.min)
}
