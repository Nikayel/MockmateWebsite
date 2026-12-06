"use client"

import { useId } from "react"
import { cn } from "@/lib/utils"

export interface WidgetSliderProps {
  label: string
  min: number
  max: number
  step: number
  value: number
  displayValue: string
  valuetext: string
  minLabel?: string
  maxLabel?: string
  disabled?: boolean
  hint?: string
  onChange: (value: number) => void
  onCommit: () => void
}

/**
 * Tactile native `<input type="range">` shared across interactive widget controls.
 * Keeps full browser/screen-reader semantics (`htmlFor`/`id`, `aria-valuetext`,
 * keyboard stepping) while rendering filled active-track progress, min/max endpoint
 * ticks, and a crisp bordered monospace value badge.
 */
export function WidgetSlider({
  label,
  min,
  max,
  step,
  value,
  displayValue,
  valuetext,
  minLabel,
  maxLabel,
  disabled = false,
  hint,
  onChange,
  onCommit,
}: WidgetSliderProps) {
  const id = useId()
  const pct = max > min ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100)) : 0

  return (
    <div className={cn("flex flex-col gap-1.5", disabled && "opacity-60")}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <label htmlFor={id} className="text-foreground/90 text-xs font-medium">
            {label}
          </label>
          {hint && <span className="text-muted-foreground text-[11px]">{hint}</span>}
        </div>
        <span className="border-border/80 bg-card text-foreground shrink-0 rounded border px-2 py-0.5 font-mono text-xs font-medium tabular-nums">
          {displayValue}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valuetext}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={(e) => {
          if (
            e.key.startsWith("Arrow") ||
            e.key === "PageUp" ||
            e.key === "PageDown" ||
            e.key === "Home" ||
            e.key === "End"
          ) {
            onCommit()
          }
        }}
        style={{
          background: `linear-gradient(to right, var(--accent) ${pct}%, var(--border) ${pct}%)`,
        }}
        className={cn(
          "accent-accent focus-visible:ring-accent/50 h-1.5 w-full cursor-pointer appearance-none rounded-full focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed",
          "[&::-webkit-slider-thumb]:border-card [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:shadow-xs",
          "[&::-moz-range-thumb]:border-card [&::-moz-range-thumb]:bg-accent [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2"
        )}
      />
      {(minLabel !== undefined || maxLabel !== undefined) && (
        <div
          className="text-muted-foreground/80 flex items-center justify-between font-mono text-[10px] tabular-nums"
          aria-hidden="true"
        >
          <span>{minLabel ?? ""}</span>
          <span>{maxLabel ?? ""}</span>
        </div>
      )}
    </div>
  )
}
