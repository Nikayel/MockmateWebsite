import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Illinois BIPA (740 ILCS 14). Voice recordings tied to an account, and embeddings
 * derived from them, are treated as voiceprints. Requires a written release (an
 * electronic signature is valid since PA 103-769), a published retention schedule,
 * and no profiting from the data. Retention: purpose satisfied or 3 years after last
 * interaction; our 12-month baseline is stricter.
 */
export const ILLINOIS_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "us-il",
  name: "Illinois, United States",
  version: "1",
  appliesTo: (location) => isAt(location, "US", "IL"),
  requiresSignature: true,
  // BIPA wants a specific written release, so no combined checkbox here.
  consentStyle: "explicit",
  disclosures: ["illinois-bipa"],
  legalReferences: ["740 ILCS 14/15(a)-(e)", "740 ILCS 14/20", "PA 103-769 (2024)"],
}
