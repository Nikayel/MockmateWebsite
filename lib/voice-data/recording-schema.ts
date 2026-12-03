import { z } from "zod"

/**
 * Shape of a stored recording document. Bump `RECORDING_SCHEMA_VERSION` when the
 * document shape changes, and migrate or branch on it when reading old records.
 */
export const RECORDING_SCHEMA_VERSION = 1

/** Uploads larger than this are rejected. A 3-minute Opus recording is well under 2 MB. */
export const MAX_RECORDING_BYTES = 4 * 1024 * 1024

/** The voice service stops each recording at 3 minutes; this allows some headroom. */
export const MAX_RECORDING_DURATION_MS = 4 * 60 * 1000

/** One word as Deepgram returned it. Times are seconds from the start of the audio file. */
export const wordTimingSchema = z.object({
  word: z.string().max(100),
  punctuatedWord: z.string().max(120).optional(),
  start: z.number().min(0).max(3600),
  end: z.number().min(0).max(3600),
  confidence: z.number().min(0).max(1),
})

export type WordTiming = z.infer<typeof wordTimingSchema>

export const ALLOWED_AUDIO_MIME_TYPES = ["audio/webm", "audio/ogg", "audio/mp4"] as const

/** Metadata the browser sends alongside the audio file. */
export const recordingUploadSchema = z.object({
  sessionId: z.string().max(256).nullable(),
  /** e.g. "audio/webm;codecs=opus"; only the base type is checked against the allowlist. */
  mimeType: z.string().max(100),
  durationMs: z.number().int().positive().max(MAX_RECORDING_DURATION_MS),
  transcriber: z.object({
    provider: z.literal("deepgram"),
    model: z.string().max(64),
  }),
  /** The repaired transcript the interviewer saw. */
  transcript: z.string().max(20_000),
  words: z.array(wordTimingSchema).max(5_000),
  /** Recorder environment, for comparing audio from different browsers. */
  userAgent: z.string().max(400).nullable(),
})

export type RecordingUpload = z.infer<typeof recordingUploadSchema>

export function baseMimeType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase()
}

export function isAllowedAudioType(mimeType: string): boolean {
  return (ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(baseMimeType(mimeType))
}

export function fileExtensionFor(mimeType: string): string {
  const base = baseMimeType(mimeType)
  if (base === "audio/ogg") return "ogg"
  if (base === "audio/mp4") return "m4a"
  return "webm"
}
