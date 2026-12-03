"use client"

import { useEffect, useRef } from "react"
import type { DeepgramVoiceService } from "@/lib/voice/deepgram-service"
import { logger } from "@/lib/logger"
import { VOICE_CONSENT_CHANGED_EVENT } from "./consent-events"
import { RecordingCollector } from "./recording-collector"
import { uploadVoiceRecording } from "./upload-recording"

interface Options {
  getAuthHeaders?: () => Promise<Record<string, string> | null>
  sessionId?: string
}

/**
 * Attach a recording collector to the voice service only for signed-in users whose
 * consent currently allows storage (per the server). Guests never get one. The
 * server re-checks consent on every upload, so this is a courtesy that avoids
 * uploading audio the server would refuse, not the enforcement point.
 */
export function useVoiceRecordingSink(
  service: DeepgramVoiceService | null,
  options: Options
): void {
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    if (!service) return
    let cancelled = false

    const collector = new RecordingCollector((recording) => {
      void (async () => {
        try {
          const authHeaders = await optionsRef.current.getAuthHeaders?.()
          if (!authHeaders?.Authorization) return
          await uploadVoiceRecording(recording, {
            sessionId: optionsRef.current.sessionId ?? null,
            authHeaders: { Authorization: authHeaders.Authorization },
          })
        } catch (error) {
          logger.warn("[VoiceData] Recording upload failed", { error })
        }
      })()
    })

    const refresh = async () => {
      try {
        const authHeaders = await optionsRef.current.getAuthHeaders?.()
        if (!authHeaders?.Authorization) {
          service.setRecordingSink(null)
          return
        }
        const res = await fetch("/api/voice-data/consent", {
          headers: { Authorization: authHeaders.Authorization },
        })
        const status = res.ok ? ((await res.json()) as { canStore?: boolean }) : null
        if (!cancelled) service.setRecordingSink(status?.canStore ? collector : null)
      } catch {
        if (!cancelled) service.setRecordingSink(null)
      }
    }

    void refresh()
    window.addEventListener(VOICE_CONSENT_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(VOICE_CONSENT_CHANGED_EVENT, refresh)
      service.setRecordingSink(null)
    }
  }, [service])
}
