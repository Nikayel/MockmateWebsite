import type { JurisdictionRule, VoiceLocation } from "./types"

/**
 * Applies everywhere storage is offered. Built to the strictest common standard
 * found across the jurisdictions we researched (Dec 2026): adults only, separate
 * unticked opt-in, 12-month retention, deletion within 30 days of withdrawal,
 * and disclosure that audio is processed in the US.
 */
export const BASELINE_RULE: JurisdictionRule = {
  id: "baseline",
  name: "All locations",
  version: "1",
  appliesTo: () => true,
  storage: "allowed",
  minAge: 18,
  maxRetentionDays: 365,
  withdrawalDeletionDays: 30,
  requiresSignature: false,
  consentStyle: "single-checkbox",
  disclosures: ["us-transfer"],
  excludedAiProviders: [],
  legalReferences: [
    "FTC Act s.5; FTC Feb 2024 guidance on retroactive privacy changes",
    "FTC Biometric Policy Statement (May 2023)",
    "COPPA Rule as amended 2025 (no storage for children)",
  ],
}

/** Shorthand for rules keyed on a country and, optionally, a subdivision. */
export function isAt(location: VoiceLocation, country: string, region?: string): boolean {
  if (location.country !== country) return false
  return region === undefined || location.region === region
}
