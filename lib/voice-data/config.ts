import { getFlagAsync } from "@/lib/feature-flags"

/**
 * Voice-recording storage is on only when both are true:
 *  - `VOICE_RECORDINGS_BUCKET` names the Cloud Storage bucket to write to, and
 *  - the `VOICE_DATA_COLLECTION` flag is on (the admin kill switch).
 *
 * Without the bucket the consent UI stays hidden, so nobody is asked to agree to
 * something we cannot do.
 */
export function voiceRecordingsBucketName(): string | null {
  return process.env.VOICE_RECORDINGS_BUCKET?.trim() || null
}

export async function isVoiceStorageAvailable(): Promise<boolean> {
  if (!voiceRecordingsBucketName()) return false
  return getFlagAsync("VOICE_DATA_COLLECTION")
}
