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
import { canonicalPageMetadata } from "./page-metadata"
import { ROUND_NOTES } from "./round-notes"
import { ROUND_SLUG_RENAMES } from "./round-slugs.mjs"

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
  /** Hand-written note on the system and what the round practices (see round-notes.ts). */
  focus: string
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
  "focus",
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
 * Excludes `aiCollaborationQuality`, which is only assessed on rounds built from an AI agent's
 * code (tagged "ai-generated-code"); everywhere else it is a neutral 50/100.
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

/**
 * Public titles for rounds whose internal title names another company's product. The rounds are
 * original work, so their public pages describe the system generically.
 */
const PUBLIC_TITLE_OVERRIDES: Record<string, string> = {
  "palantir-foundry-usage-rollup": "Compute usage rollup bills one account too much",
  "palantir-pipeline-order-dependence":
    "Pipeline report over-counts one transform's materialized records",
  "palantir-ontology-link-rollup": "Object link report undercounts one object type",
  "palantir-ontology-org-build": "Org Graph Explorer: Learn the API, Then Query It",
}

/** Drop product names from public prose; "Foundry usage rollup" reads fine as "usage rollup". */
function stripProductNames(text: string): string {
  return text.replace(/\bFoundry\s+/g, "").replace(/\bOntology\b/g, "ontology")
}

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
  const baseTitle = PUBLIC_TITLE_OVERRIDES[scenario.id] ?? scenario.title
  const title = DUPLICATE_RAW_TITLES.has(scenario.title) ? `${baseTitle} (${language})` : baseTitle

  return {
    id: scenario.id,
    title: normalizePublicCopy(title),
    type: scenario.type === "add-functionality" ? "Add feature" : "Bug fix",
    summary: stripProductNames(normalizePublicCopy(scenario.description)),
    focus: ROUND_NOTES[scenario.id] ?? "",
    incidentBrief: stripProductNames(extractIncidentBrief(scenario)),
    fileNames: extractVisibleFileNames(scenario),
    whatIsAssessed:
      scenario.type === "add-functionality"
        ? [...ADD_FEATURE_ASSESSED_DIMENSIONS]
        : scenario.tags?.includes("ai-generated-code")
          ? [...BUGFIX_ASSESSED_DIMENSIONS, BUGFIX_SCORE_DIMENSIONS.aiCollaborationQuality.label]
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

/** The URL segment for a round: its scenario id, unless that id names a company. */
export function publicRoundSlug(id: string): string {
  return ROUND_SLUG_RENAMES[id] ?? id
}

const PUBLIC_ROUNDS_BY_SLUG: ReadonlyMap<string, string> = new Map(
  PUBLIC_ROUNDS.map((round) => [publicRoundSlug(round.id), round.id])
)

export function getPublicRoundBySlug(slug: string): PublicRound | undefined {
  const id = PUBLIC_ROUNDS_BY_SLUG.get(slug)
  return id ? getPublicRoundById(id) : undefined
}

export function publicRoundPath(id: string): string {
  return `${DEBUGGING_ROUNDS_HUB_PATH}/${publicRoundSlug(id)}`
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

/** Search results cut titles at about 60 characters and descriptions at about 160. */
export const SEO_TITLE_MAX = 60
export const SEO_DESCRIPTION_MAX = 160
const BRAND_SUFFIX = " | CodeSparring"

/** Search titles for rounds whose page title is too long to show in full on a results page. */
const SHORT_SEO_TITLES: Record<string, string> = {
  "bugfix-billing-webhook-idempotency": "Billing: Duplicate Credits After Webhook Replays",
  "bugfix-http-client-library": "Client Library: Requests Interfere and Change Shape",
  "bugfix-onboarding": "Warm-up: The Matcher Pairs Already-Settled Money",
  "bugfix-rate-limiter-error-handling": "Rate Limiter: Requests Slip Through in an Outage",
  "bugfix-rate-limiter-error-handling-python": "Rate Limiter Outage Round (Python)",
  "datadog-alert-dedup-order": "Alert Rollup Hides a Monitor's Second Page",
  "datadog-metric-window-rollup": "Metric Rollup Pages On-Call for a Spike That Never Happened",
  "datadog-monitor-empty-series": "Monitor Board Reads OK for a Silent Series",
  "palantir-entity-resolution-merge": "Entity Resolution Merges Two Tenants' Entities",
  "palantir-pipeline-order-dependence": "Pipeline Report Over-Counts One Transform",
  "stripe-ledger-double-post": "Overlapping Batches Over-Credit One Balance",
}

/**
 * Language twins of one round. The twin's page stays reachable from the hub, but search engines
 * are pointed at the primary so the two near-identical pages do not compete.
 */
const CANONICAL_ROUND_IDS: Record<string, string> = {
  "bugfix-rate-limiter-error-handling-python": "bugfix-rate-limiter-error-handling",
}

export function canonicalPublicRoundId(id: string): string {
  return CANONICAL_ROUND_IDS[id] ?? id
}

/** The title shown in search results, with the brand suffix only when it fits. */
export function publicRoundSeoTitle(round: PublicRound): string {
  const title = SHORT_SEO_TITLES[round.id] ?? round.title
  return title.length + BRAND_SUFFIX.length <= SEO_TITLE_MAX ? `${title}${BRAND_SUFFIX}` : title
}

/** Whole sentences only, so a description never stops mid-sentence. */
export function publicRoundMetaDescription(round: PublicRound): string {
  const isFeature = round.type === "Add feature"
  const prefix = `${round.language} ${isFeature ? "feature" : "bug-fix"} debugging interview round (${round.difficulty}, ${round.estimatedMinutes} min).`
  const sentences = round.summary
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((sentence) => (/[.!?)"']$/.test(sentence) ? sentence : `${sentence}.`))
  const fits = (text: string) => text.length <= SEO_DESCRIPTION_MAX

  let description = prefix
  for (const sentence of sentences) {
    if (!fits(`${description} ${sentence}`)) break
    description = `${description} ${sentence}`
  }
  if (description !== prefix) return description
  if (sentences[0] && fits(sentences[0])) return sentences[0]

  // The summary opens with a sentence too long for a snippet: lead with the round's own title.
  const task = isFeature
    ? "Read the codebase, build the feature, and explain your design."
    : "Reproduce the bug, find the cause, and ship a minimal fix."
  const titled = `${round.title.replace(/[.!?:]+$/, "")}. ${prefix}`
  if (fits(`${titled} ${task}`)) return `${titled} ${task}`
  if (fits(titled)) return titled
  return fits(`${prefix} ${task}`) ? `${prefix} ${task}` : prefix
}

export function publicRoundMetadata(round: PublicRound): Metadata {
  const title = publicRoundSeoTitle(round)
  return {
    ...canonicalPageMetadata({
      path: publicRoundPath(canonicalPublicRoundId(round.id)),
      title,
      description: publicRoundMetaDescription(round),
      openGraphType: "article",
    }),
    // Absolute, because the title already carries the brand suffix when it fits.
    title: { absolute: title },
  }
}
