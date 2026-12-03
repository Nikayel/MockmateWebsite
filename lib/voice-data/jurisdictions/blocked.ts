import { BASELINE_RULE, isAt } from "./baseline"
import type { JurisdictionRule } from "./types"

/**
 * Places where we do not store voice recordings at all. Voice mode itself still works
 * there; only storage is off.
 */
export const QUEBEC_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "ca-qc",
  name: "Quebec, Canada",
  version: "1",
  appliesTo: (location) => isAt(location, "CA", "QC"),
  storage: "blocked",
  blockedReason:
    "Saving voice recordings is not available in Quebec yet. Voice mode still works normally.",
  legalReferences: ["Law 25 / CQLR c. P-39.1 s.45 (biometric database declaration to the CAI)"],
}

export const CHINA_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "cn",
  name: "China",
  version: "1",
  appliesTo: (location) => isAt(location, "CN"),
  storage: "blocked",
  blockedReason:
    "Saving voice recordings is not available in your region. Voice mode still works normally.",
  legalReferences: ["PIPL Arts. 28-29, 38-39, 53"],
}

/**
 * Without a known country we cannot tell which law applies, so we do not store.
 * Local development sets VOICE_DATA_DEV_LOCATION instead (see location.ts).
 */
export const UNKNOWN_LOCATION_RULE: JurisdictionRule = {
  ...BASELINE_RULE,
  id: "unknown-location",
  name: "Unknown location",
  version: "1",
  appliesTo: (location) => location.country === null,
  storage: "blocked",
  blockedReason:
    "We couldn't confirm your region, so voice recordings aren't saved. Voice mode still works normally.",
  legalReferences: [],
}
