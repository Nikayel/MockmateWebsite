import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/firebase-admin", () => ({ adminDb: {} }))

import { VOICE_CONSENT_VERSION } from "../consent-copy"
import {
  canStoreRecording,
  checkDecision,
  type VoiceConsentDecision,
  type VoiceDataConsent,
} from "../consent"
import { resolveVoicePolicy } from "../jurisdictions/resolve"
import { parseLocationCode } from "../location"

const policyAt = (code: string) => resolveVoicePolicy(parseLocationCode(code))

const optIn = (overrides: Partial<VoiceConsentDecision> = {}): VoiceConsentDecision => ({
  style: "explicit",
  purposes: { productImprovement: true, cuesModelTraining: false },
  ageConfirmed: true,
  signatureName: null,
  disclosuresShown: ["us-transfer"],
  version: VOICE_CONSENT_VERSION,
  ...overrides,
})

const storedConsent = (overrides: Partial<VoiceDataConsent> = {}): VoiceDataConsent => ({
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

describe("checkDecision", () => {
  it("accepts a complete opt-in", () => {
    expect(checkDecision(optIn(), policyAt("US-NY"))).toEqual({ ok: true })
  })

  it("always accepts a withdrawal, even where storage is blocked", () => {
    const withdrawal = optIn({
      purposes: { productImprovement: false, cuesModelTraining: false },
      ageConfirmed: false,
      version: "old",
    })
    expect(checkDecision(withdrawal, policyAt("CN"))).toEqual({ ok: true })
  })

  it("rejects an opt-in where storage is blocked", () => {
    expect(checkDecision(optIn(), policyAt("CA-QC")).ok).toBe(false)
  })

  it("rejects a stale consent text version", () => {
    expect(checkDecision(optIn({ version: "2020-01-01" }), policyAt("US-NY")).ok).toBe(false)
  })

  it("requires the age confirmation", () => {
    expect(checkDecision(optIn({ ageConfirmed: false }), policyAt("US-NY")).ok).toBe(false)
  })

  it("requires a typed signature and the BIPA notice in Illinois", () => {
    const illinois = policyAt("US-IL")
    expect(checkDecision(optIn(), illinois).ok).toBe(false)
    expect(
      checkDecision(optIn({ signatureName: "Ada Lovelace" }), illinois).ok,
      "signature without the Illinois notice"
    ).toBe(false)
    expect(
      checkDecision(
        optIn({
          signatureName: "Ada Lovelace",
          disclosuresShown: ["us-transfer", "illinois-bipa"],
        }),
        illinois
      )
    ).toEqual({ ok: true })
  })
})

describe("single-checkbox consent", () => {
  const singleBox = (overrides: Partial<VoiceConsentDecision> = {}) =>
    optIn({
      style: "single-checkbox",
      purposes: { productImprovement: true, cuesModelTraining: true },
      ...overrides,
    })

  it("is accepted where the policy allows one checkbox", () => {
    expect(checkDecision(singleBox(), policyAt("US-NY"))).toEqual({ ok: true })
  })

  it("is refused in Illinois, the EU and the UK, which need the full form", () => {
    for (const [code, disclosures] of [
      ["US-IL", ["us-transfer", "illinois-bipa"]],
      ["DE", ["us-transfer", "gdpr-explicit", "ai-act-transparency"]],
      ["GB", ["us-transfer", "gdpr-explicit"]],
    ] as const) {
      const result = checkDecision(
        singleBox({ disclosuresShown: [...disclosures], signatureName: "Ada Lovelace" }),
        policyAt(code)
      )
      expect(result.ok, code).toBe(false)
    }
  })

  it("can only mean yes to both purposes", () => {
    const partial = singleBox({ purposes: { productImprovement: true, cuesModelTraining: false } })
    expect(checkDecision(partial, policyAt("US-NY")).ok).toBe(false)
  })

  it("does not carry into the EU: a New York single-box consent stops covering Germany", () => {
    const consent = storedConsent({
      disclosuresShown: ["us-transfer", "gdpr-explicit", "ai-act-transparency"],
    })
    expect(canStoreRecording(consent, policyAt("US-NY"))).toBe(true)
    expect(canStoreRecording(consent, policyAt("DE"))).toBe(false)
    expect(canStoreRecording({ ...consent, style: "explicit" }, policyAt("DE"))).toBe(true)
  })
})

describe("canStoreRecording", () => {
  it("allows a current, complete consent", () => {
    expect(canStoreRecording(storedConsent(), policyAt("US-NY"))).toBe(true)
  })

  it("refuses without a consent, after withdrawal, or on an old text version", () => {
    const policy = policyAt("US-NY")
    expect(canStoreRecording(null, policy)).toBe(false)
    expect(
      canStoreRecording(
        storedConsent({ purposes: { productImprovement: false, cuesModelTraining: false } }),
        policy
      )
    ).toBe(false)
    expect(canStoreRecording(storedConsent({ version: "2020-01-01" }), policy)).toBe(false)
  })

  it("re-checks the location: a New York consent does not cover Illinois", () => {
    expect(canStoreRecording(storedConsent(), policyAt("US-IL"))).toBe(false)
  })

  it("refuses in blocked regions whatever the consent says", () => {
    expect(canStoreRecording(storedConsent(), policyAt("CN"))).toBe(false)
  })
})
