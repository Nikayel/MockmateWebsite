"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  CONSENT_SUMMARY,
  DISCLOSURE_TEXT,
  PURPOSE_LABELS,
  VOICE_PURPOSES,
  type VoicePurpose,
} from "@/lib/voice-data/consent-copy"
import type { VoiceConsentSubmission } from "@/lib/voice-data/client/use-voice-data-consent"
import type { VoiceConsentStatus } from "@/lib/voice-data/status"

interface Props {
  status: VoiceConsentStatus
  saving: boolean
  onSubmit: (submission: VoiceConsentSubmission) => void
  /** Label for the button that saves without opting in. */
  declineLabel: string
  onDecline: () => void
}

/**
 * The voice-recording consent form. Every checkbox starts unticked, each purpose is
 * separate, and the jurisdiction-specific notices come from the server's policy for
 * where the user is. Illinois adds a typed-name electronic signature.
 */
export function VoiceDataConsentForm({ status, saving, onSubmit, declineLabel, onDecline }: Props) {
  const { policy } = status
  const current = status.canStore ? status.consent : null
  const [purposes, setPurposes] = useState<Record<VoicePurpose, boolean>>(
    current?.purposes ?? { productImprovement: false, cuesModelTraining: false }
  )
  const [ageConfirmed, setAgeConfirmed] = useState(current?.ageConfirmed ?? false)
  const [signatureName, setSignatureName] = useState(current?.signature?.typedName ?? "")

  const anyPurpose = purposes.productImprovement || purposes.cuesModelTraining
  const signed = !policy.requiresSignature || signatureName.trim().length > 1
  const canAgree = anyPurpose && ageConfirmed && signed && !saving

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canAgree) return
        onSubmit({
          purposes,
          ageConfirmed,
          signatureName: policy.requiresSignature ? signatureName.trim() : null,
        })
      }}
    >
      <ul className="text-muted-foreground list-disc space-y-1.5 pl-5 text-sm">
        {CONSENT_SUMMARY.map((line) => (
          <li key={line}>{line}</li>
        ))}
        {policy.disclosures.map((key) => (
          <li key={key}>{DISCLOSURE_TEXT[key]}</li>
        ))}
      </ul>

      <fieldset className="space-y-3">
        <legend className="text-foreground mb-1 text-sm font-medium">
          Choose what you agree to
        </legend>
        {VOICE_PURPOSES.map((purpose) => (
          <div key={purpose} className="flex items-start gap-3">
            <Checkbox
              id={`voice-purpose-${purpose}`}
              checked={purposes[purpose]}
              onCheckedChange={(checked) =>
                setPurposes((prev) => ({ ...prev, [purpose]: checked === true }))
              }
              className="mt-0.5"
            />
            <Label
              htmlFor={`voice-purpose-${purpose}`}
              className="text-sm leading-snug font-normal"
            >
              {PURPOSE_LABELS[purpose]}
            </Label>
          </div>
        ))}
        <div className="flex items-start gap-3">
          <Checkbox
            id="voice-age"
            checked={ageConfirmed}
            onCheckedChange={(checked) => setAgeConfirmed(checked === true)}
            className="mt-0.5"
          />
          <Label htmlFor="voice-age" className="text-sm leading-snug font-normal">
            I am {policy.minAge} or older.
          </Label>
        </div>
      </fieldset>

      {policy.requiresSignature && (
        <div className="space-y-1.5">
          <Label htmlFor="voice-signature" className="text-sm">
            Full name (electronic signature)
          </Label>
          <Input
            id="voice-signature"
            value={signatureName}
            onChange={(event) => setSignatureName(event.target.value)}
            autoComplete="name"
            maxLength={200}
          />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!canAgree} className="gap-2">
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          Save my choice
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={saving} onClick={onDecline}>
          {declineLabel}
        </Button>
      </div>
    </form>
  )
}
