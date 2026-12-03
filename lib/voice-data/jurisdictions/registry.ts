import { BASELINE_RULE } from "./baseline"
import { CHINA_RULE, QUEBEC_RULE, UNKNOWN_LOCATION_RULE } from "./blocked"
import { BRAZIL_RULE } from "./brazil"
import { EU_EEA_RULE } from "./eu-eea"
import { INDIA_RULE } from "./india"
import { NIGERIA_RULE } from "./nigeria"
import type { JurisdictionRule } from "./types"
import { UK_RULE } from "./uk"
import { CALIFORNIA_RULE } from "./us-california"
import { COLORADO_RULE } from "./us-colorado"
import { ILLINOIS_RULE } from "./us-illinois"
import { TEXAS_RULE } from "./us-texas"
import { WASHINGTON_RULE } from "./us-washington"

/**
 * Every rule we evaluate. To support a new place: add one file, list it here, and add
 * a case to `__tests__/resolve.test.ts`. Rules combine; they never override each other.
 */
export const JURISDICTION_RULES: readonly JurisdictionRule[] = [
  BASELINE_RULE,
  UNKNOWN_LOCATION_RULE,
  ILLINOIS_RULE,
  COLORADO_RULE,
  TEXAS_RULE,
  WASHINGTON_RULE,
  CALIFORNIA_RULE,
  EU_EEA_RULE,
  UK_RULE,
  INDIA_RULE,
  BRAZIL_RULE,
  NIGERIA_RULE,
  QUEBEC_RULE,
  CHINA_RULE,
]
