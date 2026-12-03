import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * California CCPA/CPRA. Voice recordings are biometric/audio information and can be
 * sensitive personal information. Disclose the retention period at collection and
 * honor a request to limit use. Thresholds may not apply yet; we comply anyway.
 */
export const CALIFORNIA_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "us-ca",
  name: "California, United States",
  version: "1",
  appliesTo: (location) => isAt(location, "US", "CA"),
  disclosures: ["california-sensitive"],
  legalReferences: ["Cal. Civ. Code 1798.100(a)(3)", "Cal. Civ. Code 1798.121", "11 CCR 7150"],
}
