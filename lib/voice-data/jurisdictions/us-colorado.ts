import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Colorado Privacy Act biometric amendment (HB24-1130, C.R.S. 6-1-1314), in force
 * July 2025 for any controller. Needs notice, consent and a written retention policy.
 */
export const COLORADO_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "us-co",
  name: "Colorado, United States",
  version: "1",
  appliesTo: (location) => isAt(location, "US", "CO"),
  disclosures: ["colorado-biometric"],
  legalReferences: ["C.R.S. 6-1-1314"],
}
