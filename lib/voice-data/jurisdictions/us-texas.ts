import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Texas CUBI (Bus. & Com. Code 503.001): notice and consent before capturing a
 * voiceprint, no sale, destroy within a year of the purpose ending. TRAIGA (2026)
 * narrows CUBI for AI training, but we keep the notice regardless.
 */
export const TEXAS_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "us-tx",
  name: "Texas, United States",
  version: "1",
  appliesTo: (location) => isAt(location, "US", "TX"),
  disclosures: ["texas-cubi"],
  legalReferences: ["Tex. Bus. & Com. Code 503.001", "HB 149 (TRAIGA)"],
}
