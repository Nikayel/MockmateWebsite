import { createHash } from "node:crypto"
import { DEEPSEEK_MODELS, GEMINI_MODELS, OPENAI_MODELS } from "@/lib/ai/model-ids"
import { getScenarioById } from "@/lib/scenarios/index"

/**
 * Bump when the scoring formula changes, so scores from different formulas are never averaged
 * together. Version 2 is the mastery-weighted score introduced in August 2026.
 */
export const MEASUREMENT_VERSION = 2

/** Bump when the shape of SessionProvenance changes. */
export const PROVENANCE_SCHEMA_VERSION = 1

/**
 * What produced a session's score. Without it, a score change cannot be told apart from a change to
 * the round, the prompts or the model. The commit pins every prompt, rubric and scoring rule; the
 * scenario hash shows whether the round itself changed between commits; the model pins are
 * environment overrides the commit cannot see. The model each call actually used (after fallback)
 * is in usage_events, keyed by sessionId.
 */
export type SessionProvenance = {
  schema_version: number
  measurement_version: number
  app_commit: string
  scenario_id: string | null
  scenario_content_hash: string | null
  model_pins: Record<string, string>
  stamped_at: string
}

/** JSON with sorted keys, so the hash depends on content and not on property order. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined && typeof v !== "function")
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(",")}}`
  }
  return JSON.stringify(value) ?? "null"
}

export function hashScenarioContent(scenario: unknown): string {
  return createHash("sha256").update(stableStringify(scenario)).digest("hex")
}

const hashCache = new Map<string, string | null>()

async function scenarioHash(scenarioId: string): Promise<string | null> {
  if (hashCache.has(scenarioId)) return hashCache.get(scenarioId)!
  const scenario = await getScenarioById(scenarioId)
  const hash = scenario ? hashScenarioContent(scenario) : null
  hashCache.set(scenarioId, hash)
  return hash
}

export async function buildSessionProvenance(
  scenarioId: unknown,
  now: Date = new Date()
): Promise<SessionProvenance> {
  const id = typeof scenarioId === "string" && scenarioId ? scenarioId : null
  return {
    schema_version: PROVENANCE_SCHEMA_VERSION,
    measurement_version: MEASUREMENT_VERSION,
    app_commit: process.env.VERCEL_GIT_COMMIT_SHA || "local",
    scenario_id: id,
    scenario_content_hash: id ? await scenarioHash(id) : null,
    model_pins: {
      gemini_flash: GEMINI_MODELS.flash,
      gemini_flash_lite: GEMINI_MODELS.flashLite,
      openai_luna: OPENAI_MODELS.luna,
      deepseek_flash: DEEPSEEK_MODELS.flash,
      deepseek_pro: DEEPSEEK_MODELS.pro,
    },
    stamped_at: now.toISOString(),
  }
}
