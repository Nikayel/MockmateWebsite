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

/** Uploads larger than this are rejected. A 3-minute Opus recording is well under 2 MB. */
export const MAX_RECORDING_BYTES = 4 * 1024 * 1024

/** Matches the voice service's own 3-minute cap per recording, with headroom. */
export const MAX_RECORDING_DURATION_MS = 4 * 60 * 1000
