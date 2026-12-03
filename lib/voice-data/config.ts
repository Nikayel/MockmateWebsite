import { getFlagAsync } from "@/lib/feature-flags"

/**
 * Voice-recording storage is on only when both are true:
 *  - a Cloudflare R2 bucket is fully configured (`VOICE_RECORDINGS_BUCKET` plus the
 *    three `R2_*` credentials), and
 *  - the `VOICE_DATA_COLLECTION` flag is on (the admin kill switch).
 *
 * Without the bucket the consent UI stays hidden, so nobody is asked to agree to
 * something we cannot do.
 */
export interface VoiceAudioStoreConfig {
  accountId: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
}

const env = (name: string) => process.env[name]?.trim() || null

export function voiceAudioStoreConfig(): VoiceAudioStoreConfig | null {
  const bucket = env("VOICE_RECORDINGS_BUCKET")
  const accountId = env("R2_ACCOUNT_ID")
  const accessKeyId = env("R2_ACCESS_KEY_ID")
  const secretAccessKey = env("R2_SECRET_ACCESS_KEY")
  if (!bucket || !accountId || !accessKeyId || !secretAccessKey) return null
  return { bucket, accountId, accessKeyId, secretAccessKey }
}

/** The R2 bucket name, or null when storage is not fully configured. */
export function voiceRecordingsBucketName(): string | null {
  return voiceAudioStoreConfig()?.bucket ?? null
}

export async function isVoiceStorageAvailable(): Promise<boolean> {
  if (!voiceRecordingsBucketName()) return false
  return getFlagAsync("VOICE_DATA_COLLECTION")
}
