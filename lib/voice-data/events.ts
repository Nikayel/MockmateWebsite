/**
 * Voice-data event log (Admin SDK, server-only).
 *
 * One append-only document per consent decision or deletion in
 * `voice_data_events/{eventId}`, so the admin panel can show when someone opted in
 * or out and that their recordings were actually deleted, and why. The per-user
 * consent `history` subcollection records WHAT was agreed; this records WHAT
 * HAPPENED across all users, in one place that can be queried by time and type.
 *
 * Writes are best-effort: a failed event write is logged, never allowed to block a
 * withdrawal or a deletion. Deleted with the user's account (user-data-map.ts).
 */
import { adminDb } from "@/lib/firebase-admin"
import { logger } from "@/lib/logger"
import type { VoicePurpose } from "./consent-copy"
import type { VoiceConsentStyle, VoiceLocation } from "./jurisdictions/types"

export const VOICE_DATA_EVENTS_COLLECTION = "voice_data_events"

export type VoiceDeletionReason = "withdrawal" | "user_request" | "retention"

export type VoiceDataEvent =
  | {
      type: "consent_given"
      userId: string
      style: VoiceConsentStyle
      purposes: Record<VoicePurpose, boolean>
      location: VoiceLocation
      version: string
    }
  | { type: "consent_withdrawn"; userId: string; location: VoiceLocation }
  | {
      type: "recordings_deleted"
      userId: string
      reason: VoiceDeletionReason
      count: number
    }

export type VoiceDataEventType = VoiceDataEvent["type"]

export type StoredVoiceDataEvent = VoiceDataEvent & { id: string; createdAt: string }

export async function recordVoiceDataEvent(
  event: VoiceDataEvent,
  now: Date = new Date()
): Promise<void> {
  try {
    await adminDb
      .collection(VOICE_DATA_EVENTS_COLLECTION)
      .add({ ...event, createdAt: now.toISOString() })
  } catch (error) {
    logger.error("Voice data event was not recorded", { type: event.type, error })
  }
}
