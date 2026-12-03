import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Brazil LGPD: biometric data is sensitive and needs specific, highlighted consent
 * (Art. 11). Transfers to US vendors need ANPD standard clauses (since Aug 2025).
 */
export const BRAZIL_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "br",
  name: "Brazil",
  version: "1",
  appliesTo: (location) => isAt(location, "BR"),
  disclosures: ["brazil-lgpd"],
  legalReferences: ["LGPD Arts. 5(II), 11, 33", "ANPD Resolution 19/2024"],
}
