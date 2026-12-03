import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/firebase-admin", () => ({ adminDb: {} }))

import { VOICE_CONSENT_VERSION } from "../consent-copy"
import type { VoiceDataConsent } from "../consent"
import { resolveVoicePolicy } from "../jurisdictions/resolve"
import { parseLocationCode } from "../location"
import { buildConsentStatus } from "../status"
import { shouldPromptForVoiceConsent } from "../prompt-eligibility"

const consent = (overrides: Partial<VoiceDataConsent> = {}): VoiceDataConsent => ({
  userId: "u1",
  version: VOICE_CONSENT_VERSION,
  style: "single-checkbox",
  purposes: { productImprovement: true, cuesModelTraining: true },
  ageConfirmed: true,
  signature: null,
  disclosuresShown: ["us-transfer"],
  location: { country: "US", region: "NY" },
  ruleVersions: ["baseline@1"],
  decidedAt: "2026-12-03T00:00:00.000Z",
  ...overrides,
})

const promptAt = (code: string, c: VoiceDataConsent | null, available = true) =>
  shouldPromptForVoiceConsent(
    buildConsentStatus(available, c, resolveVoicePolicy(parseLocationCode(code)))
  )

describe("shouldPromptForVoiceConsent", () => {
  it("asks an existing user who has never decided", () => {
    expect(promptAt("US-NY", null)).toBe(true)
  })

  it("does not ask someone whose consent still covers new recordings", () => {
    expect(promptAt("US-NY", consent())).toBe(false)
  })

  it("asks again when an opted-in consent lapses: older text, or a move into the EU", () => {
    expect(promptAt("US-NY", consent({ version: "2026-12-03" }))).toBe(true)
    expect(promptAt("DE", consent())).toBe(true)
  })

  it("never asks again after a no", () => {
    const declined = consent({
      purposes: { productImprovement: false, cuesModelTraining: false },
      version: "2026-12-03",
    })
    expect(promptAt("US-NY", declined)).toBe(false)
  })

  it("never asks while storage is off or blocked where the user is", () => {
    expect(promptAt("US-NY", null, false)).toBe(false)
    expect(promptAt("CN", null)).toBe(false)
  })
})
