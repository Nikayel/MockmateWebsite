/**
 * The homepage product tour: one real debugging round, walked through by a scroll-driven camera.
 *
 * The frame shows real captures of the product (public/landing/product). Each step names a region
 * of the capture to focus on; as the visitor scrolls, the camera eases from one region to the next
 * and parks on each so the text can be read. Everything here is pure so the motion can be tested
 * without a browser: the component only maps scroll progress through `tourFrameAt`.
 */

/** A rectangle in the capture, as fractions of its width and height. */
export interface Region {
  x: number
  y: number
  w: number
  h: number
}

/** Which capture the frame shows. Both are the same session, before and after Run Tests. */
export type TourShot = "workspace" | "workspace-tests"

export interface TourStep {
  id: string
  title: string
  body: string
  shot: TourShot
  /** Where the camera points. */
  focus: Region
  /** What gets the spotlight ring, or null for no spotlight. */
  highlight: Region | null
  /** Shows the scoring card over the frame. */
  showScore?: boolean
}

export const FULL_FRAME: Region = { x: 0, y: 0, w: 1, h: 1 }

// Regions measured on the 2880x1800 captures of the bugfix-onboarding round.
const INCIDENT: Region = { x: 0.008, y: 0.046, w: 0.188, h: 0.523 }
const EDITOR: Region = { x: 0.202, y: 0.046, w: 0.567, h: 0.595 }
const CONSOLE: Region = { x: 0.209, y: 0.651, w: 0.554, h: 0.271 }
const INTERVIEWER: Region = { x: 0.777, y: 0.046, w: 0.215, h: 0.51 }
const SUBMIT: Region = { x: 0.674, y: 0.928, w: 0.092, h: 0.058 }

export const DEBUGGING_TOUR_STEPS: TourStep[] = [
  {
    id: "round",
    title: "A real debugging round",
    body: "This is the workspace Start free opens. Your first round works without an account.",
    shot: "workspace",
    focus: FULL_FRAME,
    highlight: null,
  },
  {
    id: "incident",
    title: "Read the incident",
    body: "A finance tool is pairing money that has already settled. The first instruction: run the code before you change it.",
    shot: "workspace",
    focus: INCIDENT,
    highlight: INCIDENT,
  },
  {
    id: "code",
    title: "Read code you didn't write",
    body: "Five files with the code, its tests, a README, and the task, laid out like a small real repo.",
    shot: "workspace",
    focus: EDITOR,
    highlight: EDITOR,
  },
  {
    id: "tests",
    title: "Run the tests",
    body: "Tests run in your browser. Here 5 of 7 pass. A failure shows expected against received, and hidden cases stay hidden.",
    shot: "workspace-tests",
    focus: CONSOLE,
    highlight: CONSOLE,
  },
  {
    id: "interviewer",
    title: "Talk it through with Sable",
    body: "Sable is the interviewer. Answer by voice or text, and expect to be asked why your fix is right.",
    shot: "workspace-tests",
    focus: INTERVIEWER,
    highlight: INTERVIEWER,
  },
  {
    id: "score",
    title: "Submit and get scored",
    body: "Submit Fix ends the round. The report scores it on four criteria, weighted like this.",
    shot: "workspace-tests",
    focus: FULL_FRAME,
    highlight: SUBMIT,
    showScore: true,
  },
]

/** Zoom never goes past this, so a phone-width frame still shows enough context. */
export const MAX_CAMERA_SCALE = 2.2
/** Leaves a margin around the focused region instead of filling the frame edge to edge. */
const FOCUS_PADDING = 0.9

/**
 * Camera pose: a scale around the frame's center, then a translate given as a fraction of the
 * frame's size (so it maps straight to a CSS percentage translate on a full-size layer).
 */
export interface Camera {
  scale: number
  x: number
  y: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (t: number) => t * t * (3 - 2 * t)

export function cameraFor(region: Region, maxScale = MAX_CAMERA_SCALE): Camera {
  const scale = clamp(Math.min(1 / region.w, 1 / region.h) * FOCUS_PADDING, 1, maxScale)
  // The translate is clamped so the capture always covers the frame: no empty edge ever shows.
  const limit = (scale - 1) / 2
  const cx = region.x + region.w / 2
  const cy = region.y + region.h / 2
  return {
    scale,
    x: clamp(-(cx - 0.5) * scale, -limit, limit),
    y: clamp(-(cy - 0.5) * scale, -limit, limit),
  }
}

export interface TourFrame {
  camera: Camera
  /** Spotlight rectangle, in capture fractions. */
  highlight: Region
  /** 0 to 1. */
  spotlight: number
  /** The step whose caption is showing. */
  activeIndex: number
  /** Opacity per capture. Always sums to 1. */
  shots: Record<TourShot, number>
  /** 0 to 1: the scoring card. */
  score: number
}

/**
 * The camera parks on each step for this share of the scroll between two steps (split evenly
 * before and after the move), so a reader is never chasing moving text.
 */
const DWELL = 0.3

/**
 * The tour at a scroll position. `progress` is 0 at the first step and 1 at the last.
 * With reduced motion the camera cuts between steps instead of travelling.
 */
export function tourFrameAt(
  progress: number,
  steps: TourStep[] = DEBUGGING_TOUR_STEPS,
  options: { reducedMotion?: boolean } = {}
): TourFrame {
  const last = steps.length - 1
  const t = clamp(progress, 0, 1) * last
  const i = Math.min(last - 1, Math.floor(t))
  const f = t - i
  const travel = clamp((f - DWELL) / (1 - 2 * DWELL), 0, 1)
  const e = options.reducedMotion ? (travel < 0.5 ? 0 : 1) : smoothstep(travel)

  const from = steps[i]
  const to = steps[i + 1]
  const a = cameraFor(from.focus)
  const b = cameraFor(to.focus)

  const nearest = steps[Math.round(t)]
  // 1 while parked on a step, 0 halfway between two.
  const settle = 1 - Math.abs(t - Math.round(t)) * 2
  const settled = options.reducedMotion ? 1 : clamp((settle - 0.2) / 0.5, 0, 1)

  const fromHighlight = from.highlight ?? to.highlight ?? FULL_FRAME
  const toHighlight = to.highlight ?? fromHighlight

  // Captures swap quickly mid-move, while the camera is travelling, so the cut is hidden in motion.
  const mix = options.reducedMotion ? e : clamp((e - 0.4) / 0.2, 0, 1)
  const shots: Record<TourShot, number> = { workspace: 0, "workspace-tests": 0 }
  shots[from.shot] += 1 - mix
  shots[to.shot] += mix

  return {
    camera: { scale: lerp(a.scale, b.scale, e), x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) },
    highlight: {
      x: lerp(fromHighlight.x, toHighlight.x, e),
      y: lerp(fromHighlight.y, toHighlight.y, e),
      w: lerp(fromHighlight.w, toHighlight.w, e),
      h: lerp(fromHighlight.h, toHighlight.h, e),
    },
    spotlight: nearest.highlight ? settled : 0,
    activeIndex: Math.round(t),
    shots,
    score: nearest.showScore ? settled : 0,
  }
}

/** Scroll progress at which a step is parked, for jumping to it from its caption. */
export function progressForStep(index: number, steps: TourStep[] = DEBUGGING_TOUR_STEPS): number {
  return steps.length > 1 ? clamp(index / (steps.length - 1), 0, 1) : 0
}
