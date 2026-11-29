"use client"

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion"
import { ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { trackEvent } from "@/lib/analytics"
import { PRODUCT_FORMATS, addressFor, type ProductFormat } from "@/lib/landing/format-showcase"
import { ProductFrame, ThemedShot } from "./ProductFrame"

const GROUPS = ["Interview tracks", "Free courses"] as const
const MAX_TILT_DEG = 3

/**
 * One list of every track and course, and the real screen for the one selected. Switching
 * crossfades with a slow settle; on a mouse, the frame leans a few degrees toward the pointer.
 */
export function FormatShowcase({ formats = PRODUCT_FORMATS }: { formats?: ProductFormat[] }) {
  const [activeId, setActiveId] = useState(formats[0].id)
  const active = formats.find((f) => f.id === activeId) ?? formats[0]
  const tabRefs = useRef(new Map<string, HTMLButtonElement>())
  const panelId = useId()
  const reducedMotion = useReducedMotion() ?? false

  const tiltX = useSpring(useMotionValue(0), { stiffness: 120, damping: 18 })
  const tiltY = useSpring(useMotionValue(0), { stiffness: 120, damping: 18 })
  const lean = (e: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType !== "mouse") return
    const r = e.currentTarget.getBoundingClientRect()
    tiltY.set(((e.clientX - r.left) / r.width - 0.5) * 2 * MAX_TILT_DEG)
    tiltX.set(-((e.clientY - r.top) / r.height - 0.5) * 2 * MAX_TILT_DEG)
  }
  const settle = () => {
    tiltX.set(0)
    tiltY.set(0)
  }

  const select = (id: ProductFormat["id"], focus = false) => {
    setActiveId(id)
    if (focus) tabRefs.current.get(id)?.focus()
  }

  // Roving focus across the whole list, as the tabs pattern expects.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step =
      e.key === "ArrowDown" || e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowUp" || e.key === "ArrowLeft"
          ? -1
          : 0
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault()
      select(formats[e.key === "Home" ? 0 : formats.length - 1].id, true)
    } else if (step) {
      e.preventDefault()
      select(formats[(index + step + formats.length) % formats.length].id, true)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-12">
      <div
        role="tablist"
        aria-label="Interview tracks and courses"
        aria-orientation="vertical"
        className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:px-0 lg:pb-0"
      >
        {GROUPS.map((group) => (
          <div key={group} className="contents lg:flex lg:flex-col lg:gap-1">
            <p className="text-muted-foreground hidden px-3.5 pb-1 text-[11px] font-semibold tracking-[0.12em] uppercase lg:block">
              {group}
            </p>
            {formats
              .filter((f) => f.group === group)
              .map((format) => {
                const index = formats.indexOf(format)
                const isActive = format.id === active.id
                return (
                  <button
                    key={format.id}
                    ref={(el) => {
                      if (el) tabRefs.current.set(format.id, el)
                    }}
                    type="button"
                    role="tab"
                    id={`${panelId}-${format.id}`}
                    aria-selected={isActive}
                    aria-controls={panelId}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => select(format.id)}
                    onKeyDown={(e) => onKeyDown(e, index)}
                    className="relative shrink-0 rounded-lg px-3.5 py-2.5 text-left lg:shrink"
                  >
                    {isActive && (
                      <motion.span
                        layoutId={`${panelId}-pill`}
                        className="bg-card border-border absolute inset-0 rounded-lg border shadow-sm"
                        transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      />
                    )}
                    <span className="relative flex items-baseline justify-between gap-4">
                      <span
                        className={cn(
                          "text-[15px] font-semibold whitespace-nowrap transition-colors lg:whitespace-normal",
                          isActive
                            ? "text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {format.title}
                      </span>
                      <span className="text-muted-foreground hidden font-mono text-[12px] whitespace-nowrap tabular-nums lg:inline">
                        {format.count} {format.unit}
                      </span>
                    </span>
                    {isActive && (
                      <span className="text-muted-foreground relative mt-1.5 hidden text-sm leading-relaxed lg:block">
                        {format.blurb}
                      </span>
                    )}
                  </button>
                )
              })}
          </div>
        ))}
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${panelId}-${active.id}`}
        className="min-w-0 [perspective:1400px]"
        onPointerMove={lean}
        onPointerLeave={settle}
      >
        <motion.div style={{ rotateX: tiltX, rotateY: tiltY }}>
          <ProductFrame url={addressFor(active)}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={active.id}
                className="absolute inset-0"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{
                  opacity: { duration: 0.35, ease: "easeOut" },
                  scale: { duration: 1.4, ease: [0.16, 1, 0.3, 1] },
                }}
              >
                <ThemedShot
                  name={active.shot}
                  alt={active.alt}
                  sizes="(min-width: 1024px) 760px, 100vw"
                />
              </motion.div>
            </AnimatePresence>
          </ProductFrame>
        </motion.div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-sm leading-relaxed lg:hidden">
            <span className="text-foreground font-mono tabular-nums">
              {active.count} {active.unit}.
            </span>{" "}
            {active.blurb}
          </p>
          <Link
            href={active.href}
            onClick={() =>
              trackEvent("cta_click", { location: "format_showcase", destination: active.href })
            }
            className="text-accent-strong group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold hover:opacity-80 lg:ml-auto"
          >
            {active.group === "Free courses" ? "Open the course" : "Open the track"}
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </div>
  )
}
