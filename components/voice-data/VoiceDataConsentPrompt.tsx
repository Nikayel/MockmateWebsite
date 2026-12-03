"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useVoiceDataConsent } from "@/lib/voice-data/client/use-voice-data-consent"
import { VOICE_CONSENT_VERSION } from "@/lib/voice-data/consent-copy"
import { shouldPromptForVoiceConsent } from "@/lib/voice-data/prompt-eligibility"
import { VoiceDataConsentForm } from "./VoiceDataConsentForm"

// Keyed by consent version, so a material change to the text asks once more even on a
// device where the old prompt was closed.
const DISMISSED_KEY = `codesparring:voice-consent-prompt-dismissed:${VOICE_CONSENT_VERSION}`

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === "1"
  } catch {
    return false
  }
}

/**
 * Asks once, the first time a signed-in user uses voice mode, whether they want to
 * help improve CodeSparring with their recordings. Mount it only after voice has been
 * used. It never appears for guests, where storage is blocked or unavailable, or for
 * anyone who has already decided, unless they had opted in and that consent no longer
 * covers new recordings (the text changed, or they are now somewhere that needs the
 * full form). Then it asks again rather than silently stopping. Closing it ("not now") asks again on another device
 * only; "No thanks" records a decision.
 */
export function VoiceDataConsentPrompt() {
  const { status, saving, error, save, withdraw } = useVoiceDataConsent()
  const [closed, setClosed] = useState(() => typeof window !== "undefined" && wasDismissed())

  const eligible = shouldPromptForVoiceConsent(status)

  const close = () => {
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1")
    } catch {
      // Storage blocked: the prompt may show again next visit, which is harmless.
    }
    setClosed(true)
  }

  if (!eligible || !status) return null

  return (
    <Dialog open={!closed} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Help improve CodeSparring with your voice?</DialogTitle>
          <DialogDescription>
            Optional. Voice mode works exactly the same whatever you choose.
          </DialogDescription>
        </DialogHeader>
        <VoiceDataConsentForm
          status={status}
          saving={saving}
          onSubmit={async (submission) => {
            if (await save(submission)) setClosed(true)
          }}
          declineLabel="No thanks"
          onDecline={async () => {
            if (await withdraw()) setClosed(true)
          }}
        />
        {error && (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
