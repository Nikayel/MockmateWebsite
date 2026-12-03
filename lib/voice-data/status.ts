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
