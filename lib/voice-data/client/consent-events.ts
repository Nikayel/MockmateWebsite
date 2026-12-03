/**
 * Consent UI and the recorder live in different parts of the page. The UI fires this
 * event after a decision is saved, so an open interview starts or stops keeping audio
 * from the next recording without a reload.
 */
export const VOICE_CONSENT_CHANGED_EVENT = "codesparring:voice-consent-changed"

export function announceVoiceConsentChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(VOICE_CONSENT_CHANGED_EVENT))
}
