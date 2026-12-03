import type { RecordingUpload } from "../recording-schema"
import type { CollectedRecording } from "./recording-collector"

/**
 * Send one finished recording to the server. The server re-checks consent and the
 * jurisdiction policy, so a refusal here (403/409) is expected, not an error.
 */
export async function uploadVoiceRecording(
  recording: CollectedRecording,
  options: { sessionId: string | null; authHeaders: Record<string, string> }
): Promise<boolean> {
  const metadata: RecordingUpload = {
    sessionId: options.sessionId,
    mimeType: recording.mimeType,
    durationMs: recording.durationMs,
    transcriber: { provider: "deepgram", model: recording.model },
    transcript: recording.transcript,
    words: recording.words,
    userAgent: typeof navigator === "undefined" ? null : navigator.userAgent.slice(0, 400),
  }
  const form = new FormData()
  form.set("audio", recording.audio)
  form.set("metadata", JSON.stringify(metadata))

  const response = await fetch("/api/voice-data/recordings", {
    method: "POST",
    headers: options.authHeaders,
    body: form,
    keepalive: recording.audio.size < 60_000,
  })
  return response.ok
}
