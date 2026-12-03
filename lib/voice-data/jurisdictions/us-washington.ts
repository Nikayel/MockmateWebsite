import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Washington My Health My Data Act (RCW 19.373). Voice recordings that can yield an
 * identifier template are biometric data, and stress-style inferences could be
 * consumer health data. We never label outputs as health or mental state, and we say
 * so in the consent.
 */
export const WASHINGTON_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "us-wa",
  name: "Washington, United States",
  version: "1",
  appliesTo: (location) => isAt(location, "US", "WA"),
  disclosures: ["washington-health"],
  legalReferences: ["RCW 19.373", "RCW 19.375"],
}
