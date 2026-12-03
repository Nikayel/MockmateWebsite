"use client"

import { useCallback, useEffect, useState } from "react"
import { getCurrentUserToken } from "@/lib/firebase-lazy"
import type { VoicePurpose } from "../consent-copy"
import type { VoiceConsentStatus } from "../status"
import { announceVoiceConsentChanged } from "./consent-events"

export interface VoiceConsentSubmission {
  style: "single-checkbox" | "explicit"
  purposes: Record<VoicePurpose, boolean>
  ageConfirmed: boolean
  signatureName: string | null
}

/** Loads the signed-in user's voice-recording consent and saves changes to it. */
export function useVoiceDataConsent() {
  const [status, setStatus] = useState<VoiceConsentStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const authFetch = useCallback(async (path: string, init?: RequestInit) => {
    const token = await getCurrentUserToken()
    if (!token) return null
    return fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await authFetch("/api/voice-data/consent")
        if (res?.ok && !cancelled) setStatus((await res.json()) as VoiceConsentStatus)
      } catch {
        if (!cancelled) setError("Couldn't load your voice recording settings.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authFetch])

  const save = useCallback(
    async (submission: VoiceConsentSubmission): Promise<boolean> => {
      if (!status) return false
      setSaving(true)
      setError(null)
      try {
        const res = await authFetch("/api/voice-data/consent", {
          method: "PUT",
          body: JSON.stringify({
            ...submission,
            // The text the user saw is the text for this policy and version.
            disclosuresShown: status.policy.disclosures,
            version: status.currentVersion,
          }),
        })
        const data = (await res?.json().catch(() => null)) as
          | (VoiceConsentStatus & { error?: string })
          | null
        if (!res?.ok || !data) {
          setError(data?.error ?? "Couldn't save that. Please try again.")
          return false
        }
        setStatus(data)
        announceVoiceConsentChanged()
        return true
      } catch {
        setError("Couldn't save that. Please try again.")
        return false
      } finally {
        setSaving(false)
      }
    },
    [authFetch, status]
  )

  const withdraw = useCallback(
    () =>
      save({
        // Withdrawing is accepted whatever the style; "explicit" is the neutral record.
        style: "explicit",
        purposes: { productImprovement: false, cuesModelTraining: false },
        ageConfirmed: false,
        signatureName: null,
      }),
    [save]
  )

  const deleteRecordings = useCallback(async (): Promise<number | null> => {
    setSaving(true)
    setError(null)
    try {
      const res = await authFetch("/api/voice-data/recordings", { method: "DELETE" })
      if (!res?.ok) throw new Error("delete failed")
      return ((await res.json()) as { deleted: number }).deleted
    } catch {
      setError("Couldn't delete your recordings. Please try again.")
      return null
    } finally {
      setSaving(false)
    }
  }, [authFetch])

  return { status, loading, saving, error, save, withdraw, deleteRecordings }
}
