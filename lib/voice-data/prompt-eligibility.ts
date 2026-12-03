/**
 * Client-safe: imports only types. The consent prompt is a browser component, and
 * status.ts pulls in the server-only consent module (firebase-admin), so this rule
 * lives on its own.
 */
import type { VoiceConsentStatus } from "./status"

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
