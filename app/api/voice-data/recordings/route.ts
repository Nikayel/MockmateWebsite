import { NextResponse } from "next/server"
import { withAuth } from "@/lib/auth-helpers"
import { logger } from "@/lib/logger"
import { apiRateLimit } from "@/lib/rate-limiting"
import { isVoiceStorageAvailable } from "@/lib/voice-data/config"
import { canStoreRecording, getVoiceConsent } from "@/lib/voice-data/consent"
import { resolveVoicePolicy } from "@/lib/voice-data/jurisdictions/resolve"
import { locationFromHeaders } from "@/lib/voice-data/location"
import {
  MAX_RECORDING_BYTES,
  isAllowedAudioType,
  recordingUploadSchema,
} from "@/lib/voice-data/recording-schema"
import {
  VoiceStorageFullError,
  deleteUserRecordings,
  storeRecording,
} from "@/lib/voice-data/recordings-store"
import { recordVoiceDataEvent } from "@/lib/voice-data/events"

export const dynamic = "force-dynamic"

/**
 * POST: store one voice recording (multipart: `audio` file + `metadata` JSON).
 * Consent and the jurisdiction policy are re-checked on every upload; without both,
 * the recording is refused and nothing is written.
 *
 * DELETE: delete all of the caller's recordings, keeping their consent choice.
 */
export const POST = withAuth(async ({ userId, request }) => {
  const rateLimited = await apiRateLimit(request)
  if (rateLimited) return rateLimited

  if (!(await isVoiceStorageAvailable())) {
    return NextResponse.json({ error: "Voice recording storage is not available" }, { status: 409 })
  }

  const policy = resolveVoicePolicy(locationFromHeaders(request.headers))
  const consent = await getVoiceConsent(userId)
  if (!consent || !canStoreRecording(consent, policy)) {
    return NextResponse.json({ error: "No valid consent for storing recordings" }, { status: 403 })
  }

  const form = await request.formData().catch(() => null)
  const audio = form?.get("audio")
  const metadataRaw = form?.get("metadata")
  if (!(audio instanceof Blob) || typeof metadataRaw !== "string") {
    return NextResponse.json({ error: "Expected audio and metadata" }, { status: 400 })
  }
  if (audio.size === 0 || audio.size > MAX_RECORDING_BYTES) {
    return NextResponse.json({ error: "Recording is empty or too large" }, { status: 413 })
  }

  let metadataJson: unknown
  try {
    metadataJson = JSON.parse(metadataRaw)
  } catch {
    return NextResponse.json({ error: "Invalid metadata" }, { status: 400 })
  }
  const upload = recordingUploadSchema.safeParse(metadataJson)
  if (!upload.success || !isAllowedAudioType(upload.data.mimeType)) {
    return NextResponse.json({ error: "Invalid metadata" }, { status: 400 })
  }

  try {
    const id = await storeRecording({
      userId,
      audio: Buffer.from(await audio.arrayBuffer()),
      upload: upload.data,
      consent,
      policy,
    })
    return NextResponse.json({ id }, { status: 201 })
  } catch (error) {
    if (error instanceof VoiceStorageFullError) {
      // Expected at the cap: voice keeps working, the audio is just not kept.
      logger.warn("Voice recording not stored: storage cap reached", {
        userId,
        reason: error.reason,
      })
      return NextResponse.json({ error: "Voice storage is full" }, { status: 507 })
    }
    logger.error("Voice recording was not stored", { userId, error })
    return NextResponse.json({ error: "Failed to store recording" }, { status: 500 })
  }
})

export const DELETE = withAuth(async ({ userId }) => {
  try {
    const deleted = await deleteUserRecordings(userId)
    await recordVoiceDataEvent({
      type: "recordings_deleted",
      userId,
      reason: "user_request",
      count: deleted,
    })
    return NextResponse.json({ deleted })
  } catch (error) {
    logger.error("Voice recordings were not deleted", { userId, error })
    return NextResponse.json({ error: "Failed to delete recordings" }, { status: 500 })
  }
})
