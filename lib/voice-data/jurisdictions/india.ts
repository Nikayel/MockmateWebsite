import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * India DPDP Act 2023 and DPDP Rules 2025 (main duties from about May 2027). Everyone
 * under 18 is a child (verifiable parental consent; no behavioural monitoring), so the
 * baseline adults-only gate matters here. Consent must be free, specific and
 * unambiguous, with a clear itemised notice.
 */
export const INDIA_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "in",
  name: "India",
  version: "1",
  appliesTo: (location) => isAt(location, "IN"),
  disclosures: ["india-dpdp"],
  legalReferences: ["DPDP Act 2023 ss.5-9, 16", "DPDP Rules 2025"],
}
