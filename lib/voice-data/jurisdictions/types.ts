/**
 * Where a request comes from, as far as the edge network can tell.
 *
 * `country` is ISO 3166-1 alpha-2 ("US", "IN"). `region` is the subdivision code
 * without the country prefix ("IL" for Illinois, "QC" for Quebec), when known.
 */
export interface VoiceLocation {
  country: string | null
  region: string | null
}

/**
 * Extra disclosures a jurisdiction requires in the consent text. Each key maps to a
 * paragraph in `lib/voice-data/consent-copy.ts`. A consent only satisfies a rule if
 * every disclosure that rule requires was shown when the user agreed.
 */
export type VoiceDisclosureKey =
  | "us-transfer"
  | "illinois-bipa"
  | "colorado-biometric"
  | "texas-cubi"
  | "washington-health"
  | "california-sensitive"
  | "gdpr-explicit"
  | "ai-act-transparency"
  | "india-dpdp"
  | "brazil-lgpd"
  | "nigeria-ndpa"

/**
 * How consent is collected.
 *
 * - "single-checkbox": one unticked box covering both purposes and the age check,
 *   with the required notices and a link to the privacy policy.
 * - "explicit": a separate box per purpose plus a separate age box (and, where the
 *   rule requires it, a typed signature). Used where the law asks for specific,
 *   granular or written consent to biometric or special-category data.
 *
 * When rules combine, "explicit" wins.
 */
export type VoiceConsentStyle = "single-checkbox" | "explicit"

/**
 * One place's legal requirements for storing voice recordings.
 *
 * Each jurisdiction lives in its own file so a legal change touches one small module
 * and bumps its own `version`. Every stored recording is stamped with the versions
 * of the rules it was collected under (see `resolve.ts`).
 */
export interface JurisdictionRule {
  /** Stable id, e.g. "us-il". Never reuse an id for a different place. */
  id: string
  name: string
  /** Bump when this rule's requirements change. */
  version: string
  appliesTo(location: VoiceLocation): boolean
  /** "blocked" means we do not store audio there at all, whatever the user chooses. */
  storage: "allowed" | "blocked"
  /** Shown to the user when storage is blocked. */
  blockedReason?: string
  minAge: number
  /** Audio and its transcript are deleted this many days after recording. */
  maxRetentionDays: number
  /** Deadline for deleting everything after the user withdraws consent. */
  withdrawalDeletionDays: number
  /** Illinois BIPA: a written release, which may be an electronic signature. */
  requiresSignature: boolean
  consentStyle: VoiceConsentStyle
  disclosures: VoiceDisclosureKey[]
  /** AI providers that must not receive this user's transcripts (e.g. no adequate transfer basis). */
  excludedAiProviders: string[]
  /** Short statute references, for audits. Not shown to users. */
  legalReferences: string[]
}

/** The merged result of every rule that applies to one location. */
export interface ResolvedVoicePolicy {
  location: VoiceLocation
  storageAllowed: boolean
  blockedReason: string | null
  minAge: number
  maxRetentionDays: number
  withdrawalDeletionDays: number
  requiresSignature: boolean
  consentStyle: VoiceConsentStyle
  disclosures: VoiceDisclosureKey[]
  excludedAiProviders: string[]
  /** e.g. ["baseline@1", "us-il@1"]. Stamped on every recording. */
  ruleVersions: string[]
}
