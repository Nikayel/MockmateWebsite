"use client"

import type { ReactNode } from "react"

/**
 * Pure SVG circular progress ring used across the Learn hero capsule, spatial roadmap cards,
 * and slide-over level inspector sheet. Turns emerald when 100% complete.
 */
export function ProgressRing({
  size = 32,
  strokeWidth = 2.75,
  percent,
  complete = false,
  className = "",
  children,
}: {
  size?: number
  strokeWidth?: number
  percent: number
  complete?: boolean
  className?: string
  children?: ReactNode
}) {
  const clamped = Math.max(0, Math.min(100, percent))
  const radius = (size - strokeWidth * 2) / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (clamped / 100) * circumference

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        className="-rotate-90"
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-border"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={[
            "transition-[stroke-dashoffset,stroke] duration-500 ease-out motion-reduce:transition-none",
            complete ? "stroke-emerald-600 dark:stroke-emerald-400" : "stroke-accent",
          ].join(" ")}
        />
      </svg>
      {children && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {children}
        </span>
      )}
    </div>
  )
}
