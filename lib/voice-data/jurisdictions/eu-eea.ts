import { BASELINE_RULE } from "./baseline"
import type { JurisdictionRule } from "./types"

/** EU member states, the rest of the EEA (IS, LI, NO), and Switzerland (revFADP mirrors GDPR here). */
export const EEA_AND_CH_COUNTRIES: ReadonlySet<string> = new Set([
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
  "IS",
  "LI",
  "NO",
  "CH",
])

/**
 * GDPR and the EU AI Act.
 *
 * - Voice plus emotion-style inference is treated as Art. 9 special-category data, so
 *   the basis is explicit consent, one purpose per checkbox (Arts. 6(1)(a), 9(2)(a), 7).
 * - AI Act Art. 50(3) (from 2 Aug 2026): tell people when a system infers emotions.
 * - AI Act Art. 5(1)(f): emotion inference is banned in workplace and education
 *   settings, so the cues model must never be used for hiring or schools.
 * - DeepSeek is excluded: no adequacy decision for China, and EU regulators acted on it.
 */
export const EU_EEA_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "eu-eea",
  name: "European Union, EEA and Switzerland",
  version: "1",
  appliesTo: (location) => location.country !== null && EEA_AND_CH_COUNTRIES.has(location.country),
  // GDPR consent must be specific and granular: one box per purpose.
  consentStyle: "explicit",
  disclosures: ["gdpr-explicit", "ai-act-transparency"],
  excludedAiProviders: ["deepseek"],
  legalReferences: [
    "GDPR Arts. 5(1)(e), 6(1)(a), 7, 9(2)(a), 17, 27, 35",
    "EDPB Opinion 28/2024",
    "EU AI Act Arts. 5(1)(f), 50(3)",
  ],
}
