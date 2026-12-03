import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/firebase-admin", () => ({ adminDb: {} }))
vi.mock("../audio-store", () => ({
  putAudio: vi.fn(),
  deleteAudio: vi.fn(),
  deleteAudioPrefix: vi.fn(),
}))
vi.mock("@/lib/feature-flags", () => ({ getFlagAsync: vi.fn() }))

import { VOICE_CONSENT_VERSION } from "../consent-copy"
import type { VoiceDataConsent } from "../consent"
import { resolveVoicePolicy } from "../jurisdictions/resolve"
import { buildRecordingDoc, isUsableForPurpose } from "../recordings-store"

const consent: VoiceDataConsent = {
  userId: "u1",
  version: VOICE_CONSENT_VERSION,
  purposes: { productImprovement: true, cuesModelTraining: true },
  ageConfirmed: true,
  signature: { typedName: "Ada Lovelace", signedAt: "2026-12-03T00:00:00.000Z" },
  disclosuresShown: ["us-transfer", "illinois-bipa"],
  location: { country: "US", region: "IL" },
  ruleVersions: ["baseline@1", "us-il@1"],
  decidedAt: "2026-12-03T00:00:00.000Z",
}

const doc = buildRecordingDoc({
  userId: "u1",
  storagePath: "voice-recordings/u1/r1.webm",
  bytes: 1234,
  consent,
  policy: resolveVoicePolicy({ country: "US", region: "IL" }),
  now: new Date("2026-12-03T12:00:00.000Z"),
  upload: {
    sessionId: null,
    mimeType: "audio/webm;codecs=opus",
    durationMs: 5000,
    transcriber: { provider: "deepgram", model: "nova-3" },
    transcript: "hello",
    words: [{ word: "hello", start: 0, end: 0.4, confidence: 0.9 }],
    userAgent: null,
  },
})

describe("buildRecordingDoc", () => {
  it("stamps schema, consent and rule versions, and sets the deletion deadline", () => {
    expect(doc.schemaVersion).toBe(1)
    expect(doc.consent).toEqual({
      version: VOICE_CONSENT_VERSION,
      purposes: consent.purposes,
      decidedAt: consent.decidedAt,
      signed: true,
    })
    expect(doc.policy.ruleVersions).toEqual(["baseline@1", "us-il@1"])
    expect(doc.deleteAfter).toBe("2027-12-03T12:00:00.000Z")
    expect(doc.audio).toEqual({
      mimeType: "audio/webm;codecs=opus",
      durationMs: 5000,
      bytes: 1234,
      userAgent: null,
    })
  })
})

describe("isUsableForPurpose", () => {
  const now = new Date("2027-01-01T00:00:00.000Z")

  it("needs both the original and the current consent", () => {
    expect(isUsableForPurpose(doc, consent, "cuesModelTraining", now)).toBe(true)
    const withdrawnTraining = {
      ...consent,
      purposes: { productImprovement: true, cuesModelTraining: false },
    }
    expect(isUsableForPurpose(doc, withdrawnTraining, "cuesModelTraining", now)).toBe(false)
    expect(isUsableForPurpose(doc, null, "productImprovement", now)).toBe(false)
  })

  it("is never usable after the retention deadline", () => {
    expect(
      isUsableForPurpose(doc, consent, "productImprovement", new Date("2027-12-04T00:00:00.000Z"))
    ).toBe(false)
  })
})
