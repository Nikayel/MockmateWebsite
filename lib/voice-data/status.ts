import { VOICE_CONSENT_VERSION } from "./consent-copy"
import { canStoreRecording, type VoiceDataConsent } from "./consent"
import type {
  ResolvedVoicePolicy,
  VoiceConsentStyle,
  VoiceDisclosureKey,
} from "./jurisdictions/types"

/**
 * What the browser needs to render the consent UI and decide whether to record.
 * Deliberately omits internals like excluded providers and statute references.
 */
export interface VoiceConsentStatus {
  /** False when storage is not configured or switched off: hide the consent UI entirely. */
  available: boolean
  currentVersion: string
  consent: VoiceDataConsent | null
  /** True when new recordings from this user, here, will be stored. */
  canStore: boolean
  policy: {
    storageAllowed: boolean
    blockedReason: string | null
    minAge: number
    maxRetentionDays: number
    requiresSignature: boolean
    consentStyle: VoiceConsentStyle
    disclosures: VoiceDisclosureKey[]
  }
}

export function buildConsentStatus(
  available: boolean,
  consent: VoiceDataConsent | null,
  policy: ResolvedVoicePolicy
): VoiceConsentStatus {
  return {
    available,
    currentVersion: VOICE_CONSENT_VERSION,
    consent,
    canStore: available && canStoreRecording(consent, policy),
    policy: {
      storageAllowed: policy.storageAllowed,
      blockedReason: policy.blockedReason,
      minAge: policy.minAge,
      maxRetentionDays: policy.maxRetentionDays,
      requiresSignature: policy.requiresSignature,
      consentStyle: policy.consentStyle,
      disclosures: policy.disclosures,
    },
  }
}

/**
 * Whether to ask the user about saving voice recordings. Ask anyone who has not
 * decided yet, and anyone who opted in but whose consent no longer covers new
 * recordings (the text changed, or they are now somewhere that needs the full form),
 * so storage never stops silently. Someone who said no is not asked again.
 */
export function shouldPromptForVoiceConsent(status: VoiceConsentStatus | null): boolean {
  if (!status?.available || !status.policy.storageAllowed) return false
  if (status.consent === null) return true
  const optedIn =
    status.consent.purposes.productImprovement || status.consent.purposes.cuesModelTraining
  return optedIn && !status.canStore
}
