import type { VoiceDisclosureKey } from "./jurisdictions/types"

/**
 * The consent text users agree to. Shared by the consent UI and the server, so the
 * version a user agreed to always names the exact words they saw.
 *
 * BUMP `VOICE_CONSENT_VERSION` WHENEVER ANY TEXT IN THIS FILE CHANGES MATERIALLY.
 * A consent recorded against an older version stops authorising new recordings, and
 * the user is asked again.
 */
export const VOICE_CONSENT_VERSION = "2026-12-03.3"

export type VoicePurpose = "productImprovement" | "cuesModelTraining"

export const VOICE_PURPOSES: readonly VoicePurpose[] = ["productImprovement", "cuesModelTraining"]

export const PURPOSE_LABELS: Record<VoicePurpose, string> = {
  productImprovement:
    "Store my voice recordings and timed transcripts to improve CodeSparring and its AI interviewer.",
  cuesModelTraining:
    "Use my recordings to train CodeSparring's own speaking-cues model (pace, pauses, composure, confidence).",
}

/**
 * The one box shown where a single checkbox is allowed. It covers both purposes and
 * the age check, so agreeing to it is recorded as yes to both purposes.
 */
export const SINGLE_CHECKBOX_LABEL =
  "I'm 18 or older and agree to CodeSparring saving my voice answers and timed transcripts to improve its AI interviewer and train its own speaking-cues model."

/** The short notice above the single checkbox. The privacy policy link carries the rest. */
export const SINGLE_CHECKBOX_SUMMARY: readonly string[] = [
  "Optional. Voice mode works the same if you say no.",
  "We keep each recording up to 12 months, never sell it or use it to identify you, and never share it with employers, recruiters or schools. Withdraw or delete any time in Account → Voice recordings.",
]

export const CONSENT_SUMMARY: readonly string[] = [
  "This is optional and only for adults (18+). Voice mode works exactly the same if you say no.",
  "If you agree, we save the audio of your voice-mode answers together with a word-by-word timed transcript. We started offering this on December 3, 2026. Nothing recorded before you agree was ever kept, and none of it will be used.",
  "Voice recordings can count as biometric data, and speaking cues could reveal sensitive information about you. We do not use your voice to identify you, we never sell or license it, and we never share recordings or cues with employers, recruiters or schools.",
  "We keep each recording for up to 12 months, then delete it automatically. If you withdraw, we delete your recordings straight away (and in any case within 30 days), and they are left out of any future model training.",
  "You can change your mind or delete your recordings at any time in Account → Voice recordings.",
]

export const DISCLOSURE_TEXT: Record<VoiceDisclosureKey, string> = {
  "us-transfer":
    "Recordings are stored by CodeSparring in a private Cloudflare R2 bucket (Cloudflare, Inc., United States). Deepgram, Inc. transcribes your audio as it is spoken, as it already does for every voice answer, and we opt out of Deepgram keeping it to train Deepgram's own models.",
  "illinois-bipa":
    "Illinois residents: your recordings and data derived from them may be voiceprints or other biometric identifiers or information under the Illinois Biometric Information Privacy Act. CodeSparring and its service providers Deepgram, Inc. (transcription) and Cloudflare, Inc. (storage) will collect, store and use them only for the purposes you select above, for no longer than our retention schedule (12 months from each recording, or sooner when you withdraw), and will not sell, lease, trade or otherwise profit from them. Typing your full name below is your electronic signature and written release.",
  "colorado-biometric":
    "Colorado residents: our written biometric data policy, including retention and deletion schedules, is published in our Privacy Policy under Voice recordings.",
  "texas-cubi":
    "Texas residents: we capture voice data only with this consent, never sell it, and delete it on the schedule above.",
  "washington-health":
    "Washington residents: speaking cues describe how an interview answer was delivered. They are not health or mental-health assessments, and we never label or use them that way. We do not share or sell this data.",
  "california-sensitive":
    "California residents: voice recordings may be sensitive personal information. We use them only for the purposes above, and you can limit or stop that use at any time by withdrawing here.",
  "gdpr-explicit":
    "EU, EEA, Swiss and UK residents: our legal basis is your explicit consent (GDPR Articles 6(1)(a) and 9(2)(a)), given separately for each purpose. You can withdraw as easily as you agreed. Transfers to the United States rely on the EU-US Data Privacy Framework or Standard Contractual Clauses. You can complain to your data protection authority.",
  "ai-act-transparency":
    "The speaking-cues model is an emotion recognition system under the EU AI Act. It is used only to give you feedback on your own practice, never in hiring or education settings.",
  "india-dpdp":
    "India residents: we process this data under your consent as required by the Digital Personal Data Protection Act, 2023. You can withdraw consent, ask for correction or erasure, and contact us at privacy@codesparring.dev.",
  "brazil-lgpd":
    "Brazil residents: voice data is sensitive personal data under the LGPD, processed on your specific consent, and transferred to the United States under the ANPD standard contractual clauses.",
  "nigeria-ndpa":
    "Nigeria residents: you explicitly consent to your voice data being transferred to and stored in the United States, which may not offer the same level of protection as Nigerian law.",
}

export function isDisclosureKey(value: string): value is VoiceDisclosureKey {
  return Object.prototype.hasOwnProperty.call(DISCLOSURE_TEXT, value)
}
