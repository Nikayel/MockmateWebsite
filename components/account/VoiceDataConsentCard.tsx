"use client"

import { useState } from "react"
import { Mic } from "lucide-react"
import { Button } from "@/components/ui/button"
import { VoiceDataConsentForm } from "@/components/voice-data/VoiceDataConsentForm"
import { useVoiceDataConsent } from "@/lib/voice-data/client/use-voice-data-consent"

/**
 * Account → Privacy: opt in to, change, or withdraw voice-recording storage, and
 * delete recordings. Hidden entirely when storage is not available.
 */
export function VoiceDataConsentCard() {
  const { status, loading, saving, error, save, withdraw, deleteRecordings } = useVoiceDataConsent()
  const [notice, setNotice] = useState<string | null>(null)

  if (loading || !status?.available) return null

  const isOn = status.canStore
  const purposes = status.consent?.purposes
  const optedIn = !!purposes && (purposes.productImprovement || purposes.cuesModelTraining)

  return (
    <section className="border-border rounded-xl border p-5" aria-labelledby="voice-data-heading">
      <div className="flex items-start gap-3">
        <Mic className="text-muted-foreground mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-3">
          <h2 id="voice-data-heading" className="text-foreground text-base font-semibold">
            Voice recordings
          </h2>

          {!status.policy.storageAllowed ? (
            <p className="text-muted-foreground text-sm">{status.policy.blockedReason}</p>
          ) : (
            <VoiceDataConsentForm
              key={status.consent?.decidedAt ?? "undecided"}
              status={status}
              saving={saving}
              onSubmit={async (submission) => {
                if (await save(submission)) setNotice("Saved. New voice answers will be kept.")
              }}
              declineLabel={optedIn ? "Withdraw and delete my recordings" : "No thanks"}
              onDecline={async () => {
                if (await withdraw()) {
                  setNotice(
                    optedIn
                      ? "Withdrawn. Your recordings have been deleted."
                      : "Got it. We won't keep your voice recordings."
                  )
                }
              }}
            />
          )}

          {optedIn && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-muted-foreground h-8 px-2 text-xs"
              disabled={saving}
              onClick={async () => {
                const deleted = await deleteRecordings()
                if (deleted !== null) {
                  setNotice(`Deleted ${deleted} recording${deleted === 1 ? "" : "s"}.`)
                }
              }}
            >
              Delete my recordings now (keep my choice)
            </Button>
          )}

          <p className="text-muted-foreground text-xs" role="status" aria-live="polite">
            {error ??
              notice ??
              (isOn
                ? "On: your voice-mode answers are being kept as described above."
                : optedIn
                  ? "Paused: please review and save again to keep new recordings here."
                  : "Off: your voice is transcribed live and never kept.")}
          </p>
        </div>
      </div>
    </section>
  )
}
