import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Nigeria NDPA 2023: biometric data is sensitive and needs explicit consent. Transfers
 * abroad rely on the data subject's explicit consent (s.43) until an NDPC-approved
 * instrument is in place, so the consent names the US transfer and its risks.
 */
export const NIGERIA_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "ng",
  name: "Nigeria",
  version: "1",
  appliesTo: (location) => isAt(location, "NG"),
  disclosures: ["nigeria-ndpa"],
  legalReferences: ["NDPA 2023 ss.30, 31, 43", "GAID 2025"],
}
