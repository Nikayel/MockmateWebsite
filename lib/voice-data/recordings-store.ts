/**
 * Stored voice recordings (Admin SDK, server-only).
 *
 * Audio lives in Cloudflare R2 at `voice-recordings/{uid}/{recordingId}.{ext}`; its
 * metadata, word timings and provenance stamps live in Firestore at
 * `voice_recordings/{recordingId}`. Both are deleted together on withdrawal, account
 * deletion, or when `deleteAfter` passes.
 */
import { adminDb } from "@/lib/firebase-admin"
import { deleteAudio, deleteAudioPrefix, putAudio } from "./audio-store"
import { voiceRecordingsBucketName } from "./config"
import type { VoicePurpose } from "./consent-copy"
import type { VoiceDataConsent } from "./consent"
import type { ResolvedVoicePolicy, VoiceLocation } from "./jurisdictions/types"
import { recordVoiceDataEvent } from "./events"
import {
  releaseVoiceStorage,
  reserveVoiceStorage,
  voiceStorageUserBytes,
  type QuotaDecision,
} from "./storage-quota"
import {
  RECORDING_SCHEMA_VERSION,
  fileExtensionFor,
  type RecordingUpload,
  type WordTiming,
} from "./recording-schema"

export const VOICE_RECORDINGS_COLLECTION = "voice_recordings"
const DAY_MS = 24 * 60 * 60 * 1000

export interface VoiceRecordingDoc {
  schemaVersion: number
  userId: string
  sessionId: string | null
  storagePath: string
  createdAt: string
  /** ISO timestamp; the retention cron deletes the recording once this passes. */
  deleteAfter: string
  /** The consent this recording was collected under. */
  consent: {
    version: string
    purposes: Record<VoicePurpose, boolean>
    decidedAt: string
    signed: boolean
  }
  /** The jurisdiction rules in force at collection. */
  policy: { ruleVersions: string[]; location: VoiceLocation }
  transcriber: { provider: "deepgram"; model: string }
  audio: { mimeType: string; durationMs: number; bytes: number; userAgent: string | null }
  transcript: string
  words: WordTiming[]
}

export function userRecordingsPrefix(userId: string): string {
  return `voice-recordings/${userId}/`
}

export function buildRecordingDoc(params: {
  userId: string
  storagePath: string
  upload: RecordingUpload
  bytes: number
  consent: VoiceDataConsent
  policy: ResolvedVoicePolicy
  now: Date
}): VoiceRecordingDoc {
  const { upload, consent, policy, now } = params
  return {
    schemaVersion: RECORDING_SCHEMA_VERSION,
    userId: params.userId,
    sessionId: upload.sessionId,
    storagePath: params.storagePath,
    createdAt: now.toISOString(),
    deleteAfter: new Date(now.getTime() + policy.maxRetentionDays * DAY_MS).toISOString(),
    consent: {
      version: consent.version,
      purposes: consent.purposes,
      decidedAt: consent.decidedAt,
      signed: consent.signature !== null,
    },
    policy: { ruleVersions: policy.ruleVersions, location: policy.location },
    transcriber: upload.transcriber,
    audio: {
      mimeType: upload.mimeType,
      durationMs: upload.durationMs,
      bytes: params.bytes,
      userAgent: upload.userAgent,
    },
    transcript: upload.transcript,
    words: upload.words,
  }
}

/** Thrown when saving would pass a storage cap. Voice still works; the audio is just not kept. */
export class VoiceStorageFullError extends Error {
  constructor(readonly reason: Exclude<QuotaDecision, "ok">) {
    super(`Voice storage cap reached (${reason})`)
  }
}

/**
 * Reserve quota, upload the audio, then write its document. A failed step undoes
 * the ones before it; bytes are released only once their audio is confirmed gone.
 */
export async function storeRecording(params: {
  userId: string
  audio: Buffer
  upload: RecordingUpload
  consent: VoiceDataConsent
  policy: ResolvedVoicePolicy
  now?: Date
}): Promise<string> {
  const docRef = adminDb.collection(VOICE_RECORDINGS_COLLECTION).doc()
  const storagePath = `${userRecordingsPrefix(params.userId)}${docRef.id}.${fileExtensionFor(params.upload.mimeType)}`
  const bytes = params.audio.length
  const quota = await reserveVoiceStorage(params.userId, bytes)
  if (quota !== "ok") throw new VoiceStorageFullError(quota)

  try {
    await putAudio(storagePath, params.audio, params.upload.mimeType)
  } catch (error) {
    // A failed PUT may still have landed; delete before giving the bytes back.
    await deleteAudio(storagePath)
      .then(() => releaseVoiceStorage(params.userId, bytes))
      .catch(() => {})
    throw error
  }

  try {
    await docRef.set(
      buildRecordingDoc({
        userId: params.userId,
        storagePath,
        upload: params.upload,
        bytes,
        consent: params.consent,
        policy: params.policy,
        now: params.now ?? new Date(),
      })
    )
  } catch (error) {
    await deleteAudio(storagePath)
      .then(() => releaseVoiceStorage(params.userId, bytes))
      .catch(() => {})
    throw error
  }
  return docRef.id
}

/** Delete every recording a user has: files under their prefix, then their documents. */
export async function deleteUserRecordings(userId: string): Promise<number> {
  if (voiceRecordingsBucketName()) {
    const held = await voiceStorageUserBytes(userId)
    await deleteAudioPrefix(userRecordingsPrefix(userId))
    await releaseVoiceStorage(userId, held)
  }
  const snapshot = await adminDb
    .collection(VOICE_RECORDINGS_COLLECTION)
    .where("userId", "==", userId)
    .get()
  for (let i = 0; i < snapshot.docs.length; i += 400) {
    const batch = adminDb.batch()
    snapshot.docs.slice(i, i + 400).forEach((doc) => batch.delete(doc.ref))
    await batch.commit()
  }
  return snapshot.size
}

/** Delete recordings whose retention period has ended. Bounded per run. */
export async function purgeExpiredRecordings(
  now: Date = new Date(),
  limit = 300
): Promise<{ deleted: number; hasMore: boolean }> {
  const snapshot = await adminDb
    .collection(VOICE_RECORDINGS_COLLECTION)
    .where("deleteAfter", "<=", now.toISOString())
    .limit(limit)
    .get()

  const deletedPerUser = new Map<string, number>()
  for (const doc of snapshot.docs) {
    const { storagePath, userId, audio } = doc.data() as VoiceRecordingDoc
    // The document goes only after its audio is gone, so a failed file delete is retried next run.
    await deleteAudio(storagePath)
    await doc.ref.delete()
    await releaseVoiceStorage(userId, audio?.bytes ?? 0)
    deletedPerUser.set(userId, (deletedPerUser.get(userId) ?? 0) + 1)
  }
  for (const [userId, count] of deletedPerUser) {
    await recordVoiceDataEvent(
      { type: "recordings_deleted", userId, reason: "retention", count },
      now
    )
  }
  return { deleted: snapshot.size, hasMore: snapshot.size === limit }
}

/**
 * Whether a recording may be used for a purpose today. Both the consent it was
 * collected under and the user's current consent must allow it, so a later
 * withdrawal excludes it from future training without rewriting old records.
 */
export function isUsableForPurpose(
  recording: Pick<VoiceRecordingDoc, "consent" | "deleteAfter">,
  currentConsent: VoiceDataConsent | null,
  purpose: VoicePurpose,
  now: Date = new Date()
): boolean {
  if (now.toISOString() >= recording.deleteAfter) return false
  return recording.consent.purposes[purpose] && currentConsent?.purposes[purpose] === true
}
