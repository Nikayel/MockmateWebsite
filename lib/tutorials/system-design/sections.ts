/**
 * System Design course sections — the four roadmap arcs grouping L0-L12.
 *
 * Presentation only. Level ids, lesson ids, URLs, and stored progress are untouched by grouping,
 * and `groupLevelsBySection` drops any unauthored level automatically.
 */
import {
  groupLevelsBySection,
  type CourseSection,
  type ResolvedCourseSection,
} from "@/lib/tutorials/course-sections"
import type { TutorialLevel } from "@/lib/tutorials/types"

export const SYSTEM_DESIGN_SECTIONS: readonly CourseSection[] = [
  {
    id: "fundamentals",
    title: "Fundamentals & Intern Core",
    blurb:
      "How to run a 30-to-45 minute round from intern to staff, the single-server-to-millions scaling ladder, request lifecycles, API contracts, and data modeling.",
    levelIds: [0, 1, 2],
  },
  {
    id: "scaling-distributed",
    title: "Scaling & Distributed Systems",
    blurb:
      "Scaling data and compute tiers with sharding, caching, load balancing, consensus, replication, event streams, and durable execution.",
    levelIds: [3, 4, 5, 6],
  },
  {
    id: "reliability-security-crypto",
    title: "Reliability, Security & Applied Cryptography",
    blurb:
      "SLOs, resilience, auth and multi-tenancy, applied cryptography (AEAD, E2EE, Double Ratchet, Merkle logs, Threshold/MPC, ZKPs, Post-Quantum), and modern cloud delivery.",
    levelIds: [7, 8, 12, 9],
  },
  {
    id: "applied-frontier-ai",
    title: "Applied Case Studies & Frontier AI",
    blurb:
      "End-to-end interview case studies from Pastebin and URL shorteners to E2EE chat and sync engines, plus ML, RAG, LLM serving, and agent platforms.",
    levelIds: [10, 11],
  },
]

/** Group the System Design levels under their arcs. See {@link groupLevelsBySection}. */
export function groupSystemDesignLevels<L extends Pick<TutorialLevel<unknown>, "id">>(
  levels: readonly L[]
): ResolvedCourseSection<L>[] {
  return groupLevelsBySection(SYSTEM_DESIGN_SECTIONS, levels)
}
