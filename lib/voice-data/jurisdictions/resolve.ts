import { JURISDICTION_RULES } from "./registry"
import type { JurisdictionRule, ResolvedVoicePolicy, VoiceLocation } from "./types"

/**
 * Combine every rule that applies to a location into one policy, always taking the
 * stricter side: any block wins, explicit consent beats a single checkbox, the highest minimum age, the shortest retention, and
 * the union of disclosures and excluded providers.
 */
export function resolveVoicePolicy(
  location: VoiceLocation,
  rules: readonly JurisdictionRule[] = JURISDICTION_RULES
): ResolvedVoicePolicy {
  const applicable = rules.filter((rule) => rule.appliesTo(location))
  const blocking = applicable.find((rule) => rule.storage === "blocked")

  return {
    location,
    storageAllowed: blocking === undefined,
    blockedReason: blocking?.blockedReason ?? null,
    minAge: Math.max(...applicable.map((rule) => rule.minAge)),
    maxRetentionDays: Math.min(...applicable.map((rule) => rule.maxRetentionDays)),
    withdrawalDeletionDays: Math.min(...applicable.map((rule) => rule.withdrawalDeletionDays)),
    requiresSignature: applicable.some((rule) => rule.requiresSignature),
    consentStyle: applicable.some((rule) => rule.consentStyle === "explicit")
      ? "explicit"
      : "single-checkbox",
    disclosures: unique(applicable.flatMap((rule) => rule.disclosures)),
    excludedAiProviders: unique(applicable.flatMap((rule) => rule.excludedAiProviders)),
    ruleVersions: applicable.map((rule) => `${rule.id}@${rule.version}`),
  }
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)]
}
