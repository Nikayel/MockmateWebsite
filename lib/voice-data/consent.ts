/**
 * Voice-recording consent (Admin SDK, server-only).
 *
 * Mirrors `lib/tutorials/research-consent.ts`: one current decision per user in
 * `voice_data_consent/{uid}`, plus an append-only `history` subcollection so we can
 * show what a user agreed to and when. Every recording is also stamped with the
 * consent it was made under (see `recordings-store.ts`), because consent is a fact
 * about the moment of collection.
 */
import { adminDb } from "@/lib/firebase-admin"
import { VOICE_CONSENT_VERSION, type VoicePurpose } from "./consent-copy"
import type {
  ResolvedVoicePolicy,
  VoiceConsentStyle,
  VoiceDisclosureKey,
  VoiceLocation,
} from "./jurisdictions/types"

export const VOICE_CONSENT_COLLECTION = "voice_data_consent"

export interface VoiceDataConsent {
  userId: string
  /** The `VOICE_CONSENT_VERSION` of the text the user saw. */
  version: string
  /** True when any purpose is on. Stored, not derived, so the admin list can filter on it. */
  optedIn: boolean
  /** Which form the user agreed through. A single checkbox never covers an "explicit" location. */
  style: VoiceConsentStyle
  purposes: Record<VoicePurpose, boolean>
  ageConfirmed: boolean
  /** Illinois written release. Null where no signature was required or given. */
  signature: { typedName: string; signedAt: string } | null
  disclosuresShown: VoiceDisclosureKey[]
  location: VoiceLocation
  ruleVersions: string[]
  decidedAt: string
}

export interface VoiceConsentDecision {
  style: VoiceConsentStyle
  purposes: Record<VoicePurpose, boolean>
  ageConfirmed: boolean
  signatureName: string | null
  disclosuresShown: VoiceDisclosureKey[]
  version: string
}

export type DecisionCheck = { ok: true } | { ok: false; error: string }

/**
 * Whether a submitted opt-in meets the policy for where the user is. A withdrawal
 * (no purpose selected) is always accepted: saying no must never be blocked.
 */
export function checkDecision(
  decision: VoiceConsentDecision,
  policy: ResolvedVoicePolicy
): DecisionCheck {
  if (!hasAnyPurpose(decision.purposes)) return { ok: true }
  if (!policy.storageAllowed) {
    return { ok: false, error: policy.blockedReason ?? "Not available in your region" }
  }
  if (decision.version !== VOICE_CONSENT_VERSION) {
    return { ok: false, error: "The consent text has changed. Please reload and review it." }
  }
  if (decision.style === "single-checkbox") {
    if (policy.consentStyle === "explicit") {
      return { ok: false, error: "Please reload: where you are needs the full consent form." }
    }
    // The single box names both purposes, so it can only ever mean yes to both.
    if (!decision.purposes.productImprovement || !decision.purposes.cuesModelTraining) {
      return { ok: false, error: "Invalid consent decision" }
    }
  }
  if (!decision.ageConfirmed) return { ok: false, error: "You must confirm you are 18 or older." }
  if (policy.requiresSignature && !decision.signatureName?.trim()) {
    return { ok: false, error: "Type your full name to sign." }
  }
  const missing = policy.disclosures.filter((key) => !decision.disclosuresShown.includes(key))
  if (missing.length > 0) {
    return { ok: false, error: "Please reload: some required information was not shown." }
  }
  return { ok: true }
}

/**
 * Whether a recording may be stored for this user right now, at this location.
 * Re-checked on every upload, so a consent given elsewhere (say, before moving to
 * Illinois) does not cover a location with stricter requirements.
 */
export function canStoreRecording(
  consent: VoiceDataConsent | null,
  policy: ResolvedVoicePolicy
): boolean {
  if (!consent || !policy.storageAllowed) return false
  if (consent.version !== VOICE_CONSENT_VERSION) return false
  // A single-checkbox consent does not carry into Illinois, the EU/EEA/CH or the UK.
  if (policy.consentStyle === "explicit" && consent.style !== "explicit") return false
  if (!hasAnyPurpose(consent.purposes) || !consent.ageConfirmed) return false
  if (policy.requiresSignature && !consent.signature) return false
  return policy.disclosures.every((key) => consent.disclosuresShown.includes(key))
}

export function hasAnyPurpose(purposes: Record<VoicePurpose, boolean>): boolean {
  return purposes.productImprovement || purposes.cuesModelTraining
}

export async function getVoiceConsent(userId: string): Promise<VoiceDataConsent | null> {
  try {
    const snap = await adminDb.collection(VOICE_CONSENT_COLLECTION).doc(userId).get()
    const data = snap.data() as VoiceDataConsent | undefined
    if (!snap.exists || !data || data.userId !== userId) return null
    return data
  } catch {
    // Unreadable consent is treated as no consent, the conservative direction.
    return null
  }
}

/** Record a decision and append it to the user's consent history, atomically. */
export async function saveVoiceConsent(
  userId: string,
  decision: VoiceConsentDecision,
  policy: ResolvedVoicePolicy,
  now: Date = new Date()
): Promise<VoiceDataConsent> {
  const optedIn = hasAnyPurpose(decision.purposes)
  const signatureName = decision.signatureName?.trim()
  const consent: VoiceDataConsent = {
    userId,
    version: decision.version,
    optedIn,
    style: decision.style,
    purposes: decision.purposes,
    ageConfirmed: optedIn && decision.ageConfirmed,
    signature:
      optedIn && signatureName ? { typedName: signatureName, signedAt: now.toISOString() } : null,
    disclosuresShown: decision.disclosuresShown,
    location: policy.location,
    ruleVersions: policy.ruleVersions,
    decidedAt: now.toISOString(),
  }

  const userDoc = adminDb.collection(VOICE_CONSENT_COLLECTION).doc(userId)
  const batch = adminDb.batch()
  batch.set(userDoc, consent)
  batch.set(userDoc.collection("history").doc(), consent)
  await batch.commit()
  return consent
}
