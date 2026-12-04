import type { LessonSection, SectionStatus } from "./types"

/**
 * Where a lesson workspace opens.
 *
 * The public reading page renders the whole lesson. A learner who reads it there and then clicks
 * through to practice has already done Read, so the workspace must not open on Read part 1 and make
 * them click through the same prose again. Links from the reading page carry `?start=apply`; every
 * other entry (roadmap, next-lesson, resume) resumes at the first unfinished phase as before.
 */
export const ENTRY_PHASE_PARAM = "start"

export type EntryPhase = "apply"

export function parseEntryPhase(raw: string | string[] | null | undefined): EntryPhase | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  return value === "apply" ? "apply" : null
}

/**
 * The phase to open, and whether Read should be recorded as done because the learner arrived from
 * the reading page. Null section means everything is complete: stay where the player starts.
 */
export function resolveEntrySection(
  sections: Record<LessonSection, SectionStatus>,
  order: readonly LessonSection[],
  entry: EntryPhase | null
): { section: LessonSection | null; skipRead: boolean } {
  const firstOpen = order.find((s) => sections[s] !== "completed") ?? null
  if (entry === "apply" && firstOpen === "teach") return { section: "apply", skipRead: true }
  return { section: firstOpen, skipRead: false }
}
