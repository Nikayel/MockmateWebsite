/**
 * The homepage format switcher: each interview track and free course, shown as a real capture.
 *
 * Counts are written out rather than computed, because computing them would pull the scenario
 * registry (megabytes) and the course catalog into the homepage bundle. format-showcase.test.ts
 * recomputes each one from the registries and fails when content is added or removed, so a stale
 * number cannot ship.
 */

export type ProductFormatId = "debugging" | "dsa" | "python" | "data-engineering" | "system-design"

export interface ProductFormat {
  id: ProductFormatId
  group: "Interview tracks" | "Free courses"
  title: string
  count: number
  unit: "rounds" | "problems" | "lessons"
  blurb: string
  href: string
  /** File stem in public/landing/product. */
  shot: string
  alt: string
}

export const PRODUCT_FORMATS: ProductFormat[] = [
  {
    id: "debugging",
    group: "Interview tracks",
    title: "Debugging",
    count: 30,
    unit: "rounds",
    blurb:
      "Investigate a symptom, find the cause, and ship a fix in an unfamiliar codebase while the interviewer asks why.",
    href: "/interview?track=debugging",
    shot: "debug-list",
    alt: "The debugging track: practice rounds as cards, each with its language, difficulty, and length",
  },
  {
    id: "dsa",
    group: "Interview tracks",
    title: "Data structures & algorithms",
    count: 221,
    unit: "problems",
    blurb:
      "One problem, a blank editor, and an interviewer who expects you to think out loud before you type.",
    href: "/interview?track=dsa",
    shot: "dsa-list",
    alt: "The DSA track: every problem as a card with its difficulty and a Start practice button",
  },
  {
    id: "python",
    group: "Free courses",
    title: "Python",
    count: 86,
    unit: "lessons",
    blurb: "Short lessons with a check-yourself exercise, then code you run in the browser.",
    href: "/learn/python",
    shot: "python-lesson",
    alt: "A Python lesson with a check-yourself exercise that sorts lines by whether Python runs them",
  },
  {
    id: "data-engineering",
    group: "Free courses",
    title: "Data engineering",
    count: 134,
    unit: "lessons",
    blurb: "SQL from the first SELECT to modeling and pipelines, run against real tables.",
    href: "/learn/data-engineering",
    shot: "de-lesson",
    alt: "A data engineering lesson on SELECT and column aliasing",
  },
  {
    id: "system-design",
    group: "Free courses",
    title: "System design",
    count: 268,
    unit: "lessons",
    blurb: "Answer design questions in your own words, then compare with a worked answer.",
    href: "/learn/system-design",
    shot: "sd-lesson",
    alt: "A system design lesson: Load Balancing, L4 vs L7 and health checks",
  },
]

/** Page path shown in the frame's address bar. */
export function addressFor(format: ProductFormat): string {
  return `codesparring.dev${format.href}`
}
