import "server-only"

import type { Metadata } from "next"

import { prioritizeDebuggingScenarios } from "@/components/interview/scenario-discovery"
import { BUGFIX_SCORE_CATEGORIES, BUGFIX_SCORE_DIMENSIONS } from "@/lib/bugfix/score-dimensions"
import { addFunctionalityScenarios } from "@/lib/scenarios/add-functionality"
import { getScenarioLanguages, SCENARIO_LANGUAGE_LABELS } from "@/lib/scenarios/languages"
import { bugfixScenarios } from "@/lib/scenarios/real-world/bugfix/all"
import type {
  AddFunctionalityScenario,
  BugFixScenario,
  DifficultyLevel,
} from "@/lib/scenarios/types"
import { truncateForDescription } from "./learn-metadata"
import { canonicalPageMetadata } from "./page-metadata"

export type DebuggingScenario = BugFixScenario | AddFunctionalityScenario

export type PublicRoundType = "Bug fix" | "Add feature"

/**
 * Public, SEO-safe projection of a debugging or feature-addition round.
 *
 * SECURITY: Built exclusively via an explicit field allowlist in {@link toPublicRound}.
 * Never spread a scenario object onto this shape and never pass a raw scenario to a client
 * component or public page.
 */
export interface PublicRound {
  id: string
  title: string
  type: PublicRoundType
  summary: string
  incidentBrief: string
  fileNames: string[]
  whatIsAssessed: string[]
  difficulty: DifficultyLevel
  estimatedMinutes: number
  language: string
}

export const DEBUGGING_ROUNDS_HUB_PATH = "/rounds/debugging"

/** Exact allowlisted top-level keys permitted on a {@link PublicRound}. */
export const ALLOWED_PUBLIC_ROUND_KEYS = [
  "difficulty",
  "estimatedMinutes",
  "fileNames",
  "id",
  "incidentBrief",
  "language",
  "summary",
  "title",
  "type",
  "whatIsAssessed",
] as const

/** Field names that must never appear at any depth inside a {@link PublicRound}. */
export const GATED_ROUND_FIELD_NAMES = [
  "bugDescription",
  "groundTruth",
  "rootCauseRubric",
  "hints",
  "buggyCode",
  "existingCode",
  "codebaseFiles",
  "testCases",
  "referenceSolution",
  "referenceFiles",
  "workspace",
  "pack",
  "expectedOutput",
  "expectedBehavior",
  "expectedTouchedFiles",
  "hiddenTestPaths",
  "testRunnerPath",
  "guidedLab",
  "solutionMd",
  "minimalFix",
  "bugLocation",
  "bugSummary",
  "survivalStory",
  "redHerrings",
  "phase2",
  "buggyOutput",
  "debriefRubric",
  "mutants",
] as const

/**
 * Assessed rubric dimension labels derived from the live bugfix scoring definitions.
 * Excludes `aiCollaborationQuality`, which is currently unassessed (neutral 50/100).
 */
const BUGFIX_ASSESSED_DIMENSIONS: readonly string[] = Object.values(BUGFIX_SCORE_CATEGORIES)
  .flatMap((category) => category.dimensions)
  .filter((dimension) => dimension !== "aiCollaborationQuality")
  .map((dimension) => BUGFIX_SCORE_DIMENSIONS[dimension].label)

const ADD_FEATURE_ASSESSED_DIMENSIONS: readonly string[] = [
  "Codebase understanding",
  "Requirement decomposition",
  "Implementation quality",
  "Verification",
  "Communication clarity",
]

const RAW_DEBUGGING_SCENARIOS: readonly DebuggingScenario[] = prioritizeDebuggingScenarios([
  ...bugfixScenarios,
  ...addFunctionalityScenarios,
])

const DUPLICATE_RAW_TITLES: ReadonlySet<string> = (() => {
  const counts = new Map<string, number>()
  for (const scenario of RAW_DEBUGGING_SCENARIOS) {
    counts.set(scenario.title, (counts.get(scenario.title) ?? 0) + 1)
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([title]) => title))
})()

/** Replace en/em dashes with plain ASCII punctuation so public copy obeys the dash guard. */
function normalizePublicCopy(text: string): string {
  return text
    .replace(/\s*[—]\s*/g, ", ")
    .replace(/[–]/g, "-")
    .replace(/\r\n/g, "\n")
    .trim()
}

/** Unwrap single hard-wrapped lines inside markdown paragraphs while preserving lists and breaks. */
function unwrapParagraphLines(section: string): string {
  return section
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim()
      if (!trimmed) return ""
      const lines = trimmed.split("\n")
      if (lines.every((line) => /^([-*]|\d+\.)\s+/.test(line.trim()))) {
        return lines.map((line) => line.trim()).join("\n")
      }
      return lines.map((line) => line.trim()).join(" ")
    })
    .filter(Boolean)
    .join("\n\n")
}

/**
 * Extract candidate-facing incident prose for a scenario without ever including pack oracles
 * (`## Expected output`), run commands, source code, or hints.
 */
function extractIncidentBrief(scenario: DebuggingScenario): string {
  if (scenario.type === "bugfix" && scenario.pack) {
    // Pack taskMd embeds the exact stdout oracle under `## Expected output`.
    // Keep only the introductory incident narrative sections before the data contract / oracle.
    const sections = scenario.problemStatement.split(/\n(?=## )/)
    const safeSections = sections
      .filter((section) => /^## (Who reads this|The program|The ticket)\b/i.test(section.trim()))
      .map((section) => section.replace(/^## [^\n]+\n+/, "").trim())
      .map(unwrapParagraphLines)
      .filter(Boolean)

    if (safeSections.length > 0) {
      return normalizePublicCopy(safeSections.join("\n\n"))
    }

    return normalizePublicCopy([scenario.description, scenario.task].filter(Boolean).join("\n\n"))
  }

  if (scenario.type === "bugfix") {
    const statement = scenario.problemStatement.trim()
    // Guided labs keep the long contract in task.md and leave a one-line problemStatement;
    // pair it with the candidate-facing userReport and symptoms without touching workspace files.
    if (statement.length < 120) {
      const parts = [
        statement,
        scenario.userReport?.trim(),
        ...(scenario.observedSymptoms ?? []).map((symptom) => `- ${symptom.trim()}`),
      ].filter(Boolean)
      return normalizePublicCopy(parts.join("\n\n"))
    }
    return normalizePublicCopy(statement)
  }

  const parts = [scenario.problemStatement.trim()]
  if (scenario.featureRequirements.length > 0) {
    parts.push(
      `## Requirements\n\n${scenario.featureRequirements.map((req) => `- ${req.trim()}`).join("\n")}`
    )
  }
  return normalizePublicCopy(parts.join("\n\n"))
}

function extractVisibleFileNames(scenario: DebuggingScenario): string[] {
  const workspace = scenario.workspace
  if (!workspace) return []

  const hiddenPaths = new Set<string>(workspace.hiddenTestPaths)
  if (workspace.testRunnerPath) hiddenPaths.add(workspace.testRunnerPath)

  return workspace.files
    .filter((file) => !file.hidden && !hiddenPaths.has(file.path))
    .map((file) => file.path)
}

function extractLanguageLabel(scenario: DebuggingScenario): string {
  const languages = getScenarioLanguages(scenario)
  const primary = languages[0] ?? scenario.workspace?.language
  if (!primary) return "Python"
  return SCENARIO_LANGUAGE_LABELS[primary] ?? primary
}

/**
 * Map a debugging or feature scenario onto an allowlisted {@link PublicRound}.
 * Every property is written explicitly by hand so newly added scenario fields stay private.
 */
export function toPublicRound(scenario: DebuggingScenario): PublicRound {
  const language = extractLanguageLabel(scenario)
  const title = DUPLICATE_RAW_TITLES.has(scenario.title)
    ? `${scenario.title} (${language})`
    : scenario.title

  return {
    id: scenario.id,
    title: normalizePublicCopy(title),
    type: scenario.type === "add-functionality" ? "Add feature" : "Bug fix",
    summary: normalizePublicCopy(scenario.description),
    incidentBrief: extractIncidentBrief(scenario),
    fileNames: extractVisibleFileNames(scenario),
    whatIsAssessed:
      scenario.type === "add-functionality"
        ? [...ADD_FEATURE_ASSESSED_DIMENSIONS]
        : [...BUGFIX_ASSESSED_DIMENSIONS],
    difficulty: scenario.difficulty,
    estimatedMinutes: scenario.estimatedTime,
    language,
  }
}

const PUBLIC_ROUNDS: readonly PublicRound[] = RAW_DEBUGGING_SCENARIOS.map(toPublicRound)
const PUBLIC_ROUNDS_BY_ID: ReadonlyMap<string, PublicRound> = new Map(
  PUBLIC_ROUNDS.map((round) => [round.id, round])
)

export function listPublicRounds(): PublicRound[] {
  return PUBLIC_ROUNDS.map((round) => ({
    ...round,
    fileNames: [...round.fileNames],
    whatIsAssessed: [...round.whatIsAssessed],
  }))
}

export function getPublicRoundById(id: string): PublicRound | undefined {
  const round = PUBLIC_ROUNDS_BY_ID.get(id)
  if (!round) return undefined
  return {
    ...round,
    fileNames: [...round.fileNames],
    whatIsAssessed: [...round.whatIsAssessed],
  }
}

export function publicRoundPath(id: string): string {
  return `${DEBUGGING_ROUNDS_HUB_PATH}/${id}`
}

/**
 * Deep-link into `/interview` for one debugging round.
 *
 * Includes BOTH `track=debugging` and `practice=true` alongside `scenario`:
 * - Signed-in users hit `useSessionReopen`'s `fromPractice` branch and land directly on the
 *   requested scenario without stopping at the browser.
 * - Signed-out guests with a live trial bypass `renderUntracked()` (which would otherwise hold
 *   on `InterviewResumeNotice` when `practice=true` is paired without `track`) and open the
 *   Debugging track cleanly.
 */
export function startRoundHref(id: string): string {
  return `/interview?track=debugging&scenario=${encodeURIComponent(id)}&practice=true`
}

/**
 * Pick deterministic related rounds matching the same difficulty or type.
 * Prefers rounds sharing both difficulty and type, then same difficulty, then same type.
 */
export function getRelatedPublicRounds(round: PublicRound, count = 3): PublicRound[] {
  const candidates = PUBLIC_ROUNDS.filter((candidate) => candidate.id !== round.id)
  const score = (candidate: PublicRound): number => {
    let points = 0
    if (candidate.difficulty === round.difficulty) points += 4
    if (candidate.type === round.type) points += 2
    if (candidate.language === round.language) points += 1
    return points
  }

  return [...candidates]
    .sort((a, b) => score(b) - score(a))
    .slice(0, count)
    .map((item) => ({
      ...item,
      fileNames: [...item.fileNames],
      whatIsAssessed: [...item.whatIsAssessed],
    }))
}

export function publicRoundMetaDescription(round: PublicRound): string {
  const typeLabel = round.type === "Add feature" ? "feature" : "bug-fix"
  return truncateForDescription(
    `${round.language} ${typeLabel} debugging interview round (${round.difficulty}, ${round.estimatedMinutes} min). ${round.summary}`
  )
}

export function publicRoundMetadata(round: PublicRound): Metadata {
  return canonicalPageMetadata({
    path: publicRoundPath(round.id),
    title: round.title,
    description: publicRoundMetaDescription(round),
    openGraphType: "article",
  })
}
