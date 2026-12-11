/**
 * Problem-archetype sidebar taxonomy and overview anchor guides for `/learn/system-design`.
 *
 * Pure metadata (zero curriculum imports) so both server nav builders and client track filters
 * can read it cheaply. Presentation only: existing level slugs, lesson IDs, canonical URLs,
 * and saved progress remain 100% unchanged.
 */

export type SystemDesignArchetypeId =
  | "overview"
  | "read-heavy"
  | "data-partitioning"
  | "async-events"
  | "transactional-distributed"
  | "realtime-media"
  | "agentic-ai"
  | "fde-security-crypto"

export interface SystemDesignArchetype {
  id: SystemDesignArchetypeId
  title: string
  defaultOpen?: boolean
  /** Ordered list of authored `module.id` prefixes belonging to this archetype group. */
  moduleIds: readonly string[]
}

export interface SystemDesignOverviewGuideMeta {
  slug: "fast-track" | "cheat-sheet" | "rubric"
  id: string
  title: string
  shortTitle: string
  summary: string
  estimatedMinutes: number
  href: string
}

export const SYSTEM_DESIGN_OVERVIEW_GUIDES: readonly SystemDesignOverviewGuideMeta[] = [
  {
    slug: "fast-track",
    id: "sd-guide-fast-track",
    title: "Fast Track & Prep Plans",
    shortTitle: "Fast Track",
    summary:
      "How system design interviews work in 2026-2027 across Intern, Senior, and AI lab loops, plus 2-week, 4-week, and 8-week study sprints.",
    estimatedMinutes: 6,
    href: "/learn/system-design/guides/fast-track",
  },
  {
    slug: "cheat-sheet",
    id: "sd-guide-cheat-sheet",
    title: "Numbers & Cheat Sheet",
    shortTitle: "Cheat Sheet",
    summary:
      "Latency numbers, QPS conversion shortcuts, storage capacity rules, and LLM KV-cache and pricing benchmarks in one reference.",
    estimatedMinutes: 5,
    href: "/learn/system-design/guides/cheat-sheet",
  },
  {
    slug: "rubric",
    id: "sd-guide-rubric",
    title: "Interview Scoring Rubric",
    shortTitle: "Scoring Rubric",
    summary:
      "How interviewers calibrate Intern, Mid, Senior, and Staff rounds across Scoping, Baseline Architecture, Bottlenecks, and Trade-offs.",
    estimatedMinutes: 5,
    href: "/learn/system-design/guides/rubric",
  },
] as const

export const SYSTEM_DESIGN_ARCHETYPES: readonly SystemDesignArchetype[] = [
  {
    id: "overview",
    title: "Overview & Prep Plans",
    defaultOpen: true,
    moduleIds: ["sd-l0-m5", "sd-l0-m1", "sd-l0-m2", "sd-l0-m3", "sd-l0-m4"],
  },
  {
    id: "read-heavy",
    title: "Foundations & Read-Heavy",
    defaultOpen: true,
    moduleIds: [
      "sd-l1-m1",
      "sd-l1-m2",
      "sd-l1-m3",
      "sd-l1-m4",
      "sd-l3-m3",
      "sd-l3-m4",
      "sd-l4-m1",
      "sd-l4-m2",
      "sd-l4-m3",
      "sd-l4-m4",
      "sd-l10-m1",
    ],
  },
  {
    id: "data-partitioning",
    title: "Distributed Data & Partitioning",
    moduleIds: [
      "sd-l2-m1",
      "sd-l2-m2",
      "sd-l2-m3",
      "sd-l2-m4",
      "sd-l2-m5",
      "sd-l3-m1",
      "sd-l3-m2",
      "sd-l3-m5",
      "sd-l10-m4",
      "sd-l11-m4",
    ],
  },
  {
    id: "async-events",
    title: "Async Jobs & Event-Driven",
    moduleIds: [
      "sd-l6-m1",
      "sd-l6-m2",
      "sd-l6-m3",
      "sd-l6-m4",
      "sd-l6-m5",
      "sd-l9-m5",
      "sd-l11-m3",
    ],
  },
  {
    id: "transactional-distributed",
    title: "Transactional & Distributed Core",
    moduleIds: [
      "sd-l5-m1",
      "sd-l5-m2",
      "sd-l5-m3",
      "sd-l5-m4",
      "sd-l5-m5",
      "sd-l7-m1",
      "sd-l7-m2",
      "sd-l7-m3",
      "sd-l7-m4",
      "sd-l7-m5",
      "sd-l9-m1",
      "sd-l9-m2",
      "sd-l9-m3",
      "sd-l9-m4",
      "sd-l10-m5",
    ],
  },
  {
    id: "realtime-media",
    title: "Real-Time, Social & Media",
    moduleIds: ["sd-l10-m2", "sd-l10-m3"],
  },
  {
    id: "agentic-ai",
    title: "Modern & Agentic AI Systems",
    defaultOpen: true,
    moduleIds: ["sd-l11-m1", "sd-l11-m2", "sd-l11-m5", "sd-l11-m6", "sd-l11-m7"],
  },
  {
    id: "fde-security-crypto",
    title: "FDE, Security & Cryptography",
    moduleIds: [
      "sd-l11-m8",
      "sd-l10-m7",
      "sd-l8-m1",
      "sd-l8-m2",
      "sd-l8-m3",
      "sd-l8-m4",
      "sd-l8-m5",
      "sd-l12-m1",
      "sd-l12-m2",
      "sd-l12-m3",
      "sd-l12-m4",
      "sd-l12-m5",
      "sd-l10-m6",
    ],
  },
] as const

const MODULE_TO_ARCHETYPE = new Map<string, SystemDesignArchetypeId>()
for (const archetype of SYSTEM_DESIGN_ARCHETYPES) {
  for (const modId of archetype.moduleIds) {
    MODULE_TO_ARCHETYPE.set(modId, archetype.id)
  }
}

/**
 * Resolve which sidebar archetype group owns a System Design module.
 * Falls back by level ID so newly authored modules never vanish from the sidebar.
 */
export function resolveSystemDesignArchetypeId(
  moduleId: string,
  levelId: number
): SystemDesignArchetypeId {
  const exact = MODULE_TO_ARCHETYPE.get(moduleId)
  if (exact) return exact
  if (levelId === 0) return "overview"
  if (levelId === 1 || levelId === 4) return "read-heavy"
  if (levelId === 2 || levelId === 3) return "data-partitioning"
  if (levelId === 6) return "async-events"
  if (levelId === 5 || levelId === 7 || levelId === 9) return "transactional-distributed"
  if (levelId === 11) return "agentic-ai"
  if (levelId === 8 || levelId === 12) return "fde-security-crypto"
  return "read-heavy"
}
