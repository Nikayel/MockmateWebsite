import { NextResponse } from "next/server"
import { z } from "zod"
import { withAuth } from "@/lib/auth-helpers"
import { logger } from "@/lib/logger"
import { isVoiceStorageAvailable } from "@/lib/voice-data/config"
import { isDisclosureKey } from "@/lib/voice-data/consent-copy"
import {
  checkDecision,
  getVoiceConsent,
  hasAnyPurpose,
  saveVoiceConsent,
} from "@/lib/voice-data/consent"
import { resolveVoicePolicy } from "@/lib/voice-data/jurisdictions/resolve"
import { locationFromHeaders } from "@/lib/voice-data/location"
import { deleteUserRecordings } from "@/lib/voice-data/recordings-store"
import { buildConsentStatus } from "@/lib/voice-data/status"
import { recordVoiceDataEvent } from "@/lib/voice-data/events"

// Reads auth and geo headers, so it must run per request.
export const dynamic = "force-dynamic"

const decisionSchema = z.object({
  style: z.enum(["single-checkbox", "explicit"]),
  purposes: z.object({ productImprovement: z.boolean(), cuesModelTraining: z.boolean() }),
  ageConfirmed: z.boolean(),
  signatureName: z.string().max(200).nullable(),
  disclosuresShown: z.array(z.string().max(64)).max(32),
  version: z.string().max(32),
})

/**
 * Voice-recording consent.
 *
 *  - GET → the user's decision plus the policy for where they are now.
 *  - PUT → record a decision. Choosing no purposes is a withdrawal: it is always
 *    accepted and deletes the user's recordings immediately.
 */
export const GET = withAuth(async ({ userId, request }) => {
  const policy = resolveVoicePolicy(locationFromHeaders(request.headers))
  const [available, consent] = await Promise.all([
    isVoiceStorageAvailable(),
    getVoiceConsent(userId),
  ])
  return NextResponse.json(buildConsentStatus(available, consent, policy))
})

export const PUT = withAuth(async ({ userId, request }) => {
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid consent decision" }, { status: 400 })
  }
  const decision = {
    ...parsed.data,
    // Unknown keys are dropped: they cannot satisfy any requirement.
    disclosuresShown: parsed.data.disclosuresShown.filter(isDisclosureKey),
  }
  const optingIn = hasAnyPurpose(decision.purposes)
  const policy = resolveVoicePolicy(locationFromHeaders(request.headers))
  const available = await isVoiceStorageAvailable()

  // Opting in to something we cannot do would be a consent to nothing; withdrawing is always allowed.
  if (optingIn && !available) {
    return NextResponse.json({ error: "Voice recording storage is not available" }, { status: 409 })
  }
  const check = checkDecision(decision, policy)
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 })

  try {
    const consent = await saveVoiceConsent(userId, decision, policy)
    if (optingIn) {
      await recordVoiceDataEvent({
        type: "consent_given",
        userId,
        style: consent.style,
        purposes: consent.purposes,
        location: consent.location,
        version: consent.version,
      })
    } else {
      await recordVoiceDataEvent({ type: "consent_withdrawn", userId, location: consent.location })
      const deleted = await deleteUserRecordings(userId)
      // Logged even at zero, so the panel shows the withdrawal deletion actually ran.
      await recordVoiceDataEvent({
        type: "recordings_deleted",
        userId,
        reason: "withdrawal",
        count: deleted,
      })
      logger.info("Voice consent withdrawn; recordings deleted", { userId, deleted })
    }
    return NextResponse.json(buildConsentStatus(available, consent, policy))
  } catch (error) {
    // A consent record that silently fails to save leaves what the user chose and what we
    // hold out of sync. The log carries the detail; the response stays generic.
    logger.error("Voice consent decision was not recorded", {
      endpoint: "PUT /api/voice-data/consent",
      userId,
      optingIn,
      error,
    })
    return NextResponse.json({ error: "Failed to save your choice" }, { status: 500 })
  }
})
