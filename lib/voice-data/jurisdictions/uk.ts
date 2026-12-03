import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * UK GDPR, Data (Use and Access) Act 2025 and ICO guidance on biometric data and
 * emotion analysis. Same treatment as the EU: explicit consent and DeepSeek excluded.
 */
export const UK_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "uk",
  name: "United Kingdom",
  version: "1",
  appliesTo: (location) => isAt(location, "GB"),
  // GDPR consent must be specific and granular: one box per purpose.
  consentStyle: "explicit",
  disclosures: ["gdpr-explicit"],
  excludedAiProviders: ["deepseek"],
  legalReferences: [
    "UK GDPR Arts. 6, 9, 27",
    "Data (Use and Access) Act 2025",
    "ICO biometric guidance",
  ],
}
