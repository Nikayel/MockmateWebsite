"use client"

import { useRef, useState } from "react"
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion"
import { useLenis } from "lenis/react"
import { cn } from "@/lib/utils"
import { SCORING } from "@/lib/constants"
import {
  DEBUGGING_TOUR_STEPS,
  progressForStep,
  tourFrameAt,
  type TourShot,
  type TourStep,
} from "@/lib/landing/product-tour"
import { ProductFrame, ThemedShot } from "./ProductFrame"

const SHOT_ALT: Record<TourShot, string> = {
  workspace:
    "CodeSparring debugging workspace: the incident on the left, reconciliation.js in the editor, and Sable the interviewer on the right",
  "workspace-tests":
    "The same workspace after Run Tests: the console shows 5 of 7 tests passing, with expected and received values for the failure",
}

// Weights come from the scoring code, so this card cannot drift from how rounds are scored.
const CRITERIA = [
  ["Understanding", SCORING.PERFORMANCE_WEIGHTS.UNDERSTANDING],
  ["Problem solving", SCORING.PERFORMANCE_WEIGHTS.PROBLEM_SOLVING],
  ["Code quality", SCORING.PERFORMANCE_WEIGHTS.CODE_QUALITY],
  ["Communication", SCORING.PERFORMANCE_WEIGHTS.COMMUNICATION],
] as const
const HEAVIEST = Math.max(...CRITERIA.map(([, weight]) => weight))

const pct = (v: number) => `${v * 100}%`

/**
 * A real debugging round, shown one part at a time. The section is several screens tall; the
 * frame stays pinned while the scroll position drives the camera (see lib/landing/product-tour).
 * Captions are buttons that jump to their step, and every caption is in the markup, so crawlers
 * and screen readers get the whole walkthrough without scrolling.
 */
export function ProductTour({
  steps = DEBUGGING_TOUR_STEPS,
  url = "codesparring.dev/interview?track=debugging",
}: {
  steps?: TourStep[]
  url?: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion() ?? false
  const lenis = useLenis()
  const [active, setActive] = useState(0)

  const { scrollYProgress } = useScroll({ target: trackRef, offset: ["start start", "end end"] })
  const at = (p: number) => tourFrameAt(p, steps, { reducedMotion })

  const scale = useTransform(scrollYProgress, (p) => at(p).camera.scale)
  const x = useTransform(scrollYProgress, (p) => pct(at(p).camera.x))
  const y = useTransform(scrollYProgress, (p) => pct(at(p).camera.y))
  const ringWidth = useTransform(scale, (s) => 2 / s)
  const spotLeft = useTransform(scrollYProgress, (p) => pct(at(p).highlight.x))
  const spotTop = useTransform(scrollYProgress, (p) => pct(at(p).highlight.y))
  const spotWidth = useTransform(scrollYProgress, (p) => pct(at(p).highlight.w))
  const spotHeight = useTransform(scrollYProgress, (p) => pct(at(p).highlight.h))
  const spotlight = useTransform(scrollYProgress, (p) => at(p).spotlight)
  const testsShown = useTransform(scrollYProgress, (p) => at(p).shots["workspace-tests"])
  const score = useTransform(scrollYProgress, (p) => at(p).score)
  const scoreY = useTransform(score, (v) => (1 - v) * 16)

  // The one dramatic moment: the frame arrives tilted back and settles flat as it pins.
  const { scrollYProgress: entry } = useScroll({
    target: trackRef,
    offset: ["start end", "start start"],
  })
  const tilt = useTransform(entry, [0, 1], reducedMotion ? [0, 0] : [18, 0])
  const lift = useTransform(entry, [0, 1], reducedMotion ? [1, 1] : [0.9, 1])
  const glow = useTransform(entry, [0.4, 1], [0, 1])

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    const next = at(p).activeIndex
    setActive((prev) => (prev === next ? prev : next))
  })

  const goTo = (index: number) => {
    const track = trackRef.current
    if (!track) return
    const span = track.offsetHeight - window.innerHeight
    const top =
      track.getBoundingClientRect().top + window.scrollY + span * progressForStep(index, steps)
    if (lenis) lenis.scrollTo(top, { immediate: reducedMotion })
    else window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" })
  }

  return (
    <div
      ref={trackRef}
      className="relative overflow-x-clip"
      style={{ height: `${steps.length * 80}vh` }}
    >
      <div className="sticky top-0 flex h-svh flex-col justify-center gap-5 pt-16 pb-6 md:grid md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:items-center md:gap-12">
        <ol className="order-2 flex flex-col gap-1 md:order-1">
          {steps.map((step, index) => {
            const isActive = index === active
            return (
              <li key={step.id} className={cn(!isActive && "hidden md:block")}>
                <button
                  type="button"
                  onClick={() => goTo(index)}
                  aria-current={isActive ? "step" : undefined}
                  className={cn(
                    "w-full rounded-lg px-3.5 py-2.5 text-left transition-[background-color,opacity] duration-300",
                    isActive
                      ? "bg-card border-border border shadow-sm"
                      : "border border-transparent opacity-50 hover:opacity-80"
                  )}
                >
                  <span className="flex items-baseline gap-2.5">
                    <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-foreground text-[15px] font-semibold">{step.title}</span>
                  </span>
                  <span
                    className={cn(
                      "text-muted-foreground mt-1.5 text-sm leading-relaxed",
                      isActive ? "block" : "sr-only"
                    )}
                  >
                    {step.body}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>

        <div className="relative order-1 min-w-0 [perspective:1600px] md:order-2">
          <motion.div
            aria-hidden
            style={{ opacity: glow }}
            className="pointer-events-none absolute -inset-x-3 -inset-y-10 rounded-[48px] bg-[radial-gradient(ellipse_at_center,var(--product-glow),transparent_68%)] blur-2xl md:-inset-x-10 md:-inset-y-14"
          />
          <motion.div
            style={{ rotateX: tilt, scale: lift, transformOrigin: "50% 100%" }}
            className="relative"
          >
            <ProductFrame url={url}>
              <motion.div className="absolute inset-0 origin-center" style={{ scale, x, y }}>
                <ThemedShot
                  name="workspace"
                  alt={SHOT_ALT.workspace}
                  sizes="(min-width: 768px) 1920px, 200vw"
                />
                <motion.div className="absolute inset-0" style={{ opacity: testsShown }}>
                  <ThemedShot
                    name="workspace-tests"
                    alt={SHOT_ALT["workspace-tests"]}
                    sizes="(min-width: 768px) 1920px, 200vw"
                  />
                </motion.div>
                <motion.div
                  aria-hidden
                  className="border-accent pointer-events-none absolute rounded-[6px] border-solid shadow-[0_0_0_9999px_rgb(20_18_15/0.42)]"
                  style={{
                    left: spotLeft,
                    top: spotTop,
                    width: spotWidth,
                    height: spotHeight,
                    opacity: spotlight,
                    borderWidth: ringWidth,
                  }}
                />
              </motion.div>

              <motion.aside
                aria-label="How a round is scored"
                style={{ opacity: score, y: scoreY }}
                className="bg-card/95 border-border absolute top-3 right-3 w-[min(260px,calc(100%-24px))] rounded-lg border p-3.5 shadow-lg backdrop-blur-sm"
              >
                <p className="text-foreground text-[13px] font-semibold">Scored on four criteria</p>
                <dl className="mt-2.5 flex flex-col gap-2">
                  {CRITERIA.map(([label, weight]) => (
                    <div key={label} className="flex flex-col gap-1">
                      <div className="flex justify-between text-[12px]">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="text-foreground font-mono tabular-nums">
                          {Math.round(weight * 100)}%
                        </dd>
                      </div>
                      <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden>
                        <div
                          className="bg-accent h-full rounded-full"
                          style={{ width: pct(weight / HEAVIEST) }}
                        />
                      </div>
                    </div>
                  ))}
                </dl>
              </motion.aside>
            </ProductFrame>
          </motion.div>
          <div
            className="bg-border absolute inset-x-0 -bottom-4 h-[3px] overflow-hidden rounded-full"
            aria-hidden
          >
            <motion.div
              className="bg-accent h-full origin-left"
              style={{ scaleX: scrollYProgress }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
