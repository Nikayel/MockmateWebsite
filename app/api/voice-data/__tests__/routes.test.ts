import { beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

const mocks = vi.hoisted(() => ({
  available: vi.fn(),
  getVoiceConsent: vi.fn(),
  saveVoiceConsent: vi.fn(),
  storeRecording: vi.fn(),
  deleteUserRecordings: vi.fn(),
  loggerError: vi.fn(),
  recordVoiceDataEvent: vi.fn(),
}))

vi.mock("@/lib/voice-data/events", () => ({ recordVoiceDataEvent: mocks.recordVoiceDataEvent }))

vi.mock("@/lib/auth-helpers", () => ({
  withAuth:
    (handler: (ctx: { userId: string; request: NextRequest }) => Promise<Response>) =>
    (request: NextRequest) =>
      handler({ userId: "user-1", request }),
}))
vi.mock("@/lib/logger", () => ({ logger: { error: mocks.loggerError, info: vi.fn() } }))
vi.mock("@/lib/rate-limiting", () => ({ apiRateLimit: vi.fn().mockResolvedValue(null) }))
vi.mock("@/lib/voice-data/config", () => ({ isVoiceStorageAvailable: mocks.available }))
vi.mock("@/lib/voice-data/recordings-store", () => ({
  storeRecording: mocks.storeRecording,
  deleteUserRecordings: mocks.deleteUserRecordings,
}))
vi.mock("@/lib/voice-data/consent", async () => {
  const actual = await vi.importActual<typeof import("@/lib/voice-data/consent")>(
    "@/lib/voice-data/consent"
  )
  return {
    ...actual,
    getVoiceConsent: mocks.getVoiceConsent,
    saveVoiceConsent: mocks.saveVoiceConsent,
  }
})

import { VOICE_CONSENT_VERSION } from "@/lib/voice-data/consent-copy"
import type { VoiceDataConsent } from "@/lib/voice-data/consent"
import { PUT } from "../consent/route"
import { DELETE, POST } from "../recordings/route"

function requestFrom(location: string, init: RequestInit): NextRequest {
  const [country, region] = location.split("-")
  const headers = new Headers(init.headers)
  headers.set("x-vercel-ip-country", country)
  if (region) headers.set("x-vercel-ip-country-region", region)
  return new Request("https://codesparring.dev/api", { ...init, headers }) as unknown as NextRequest
}

const consent: VoiceDataConsent = {
  userId: "user-1",
  version: VOICE_CONSENT_VERSION,
  style: "single-checkbox",
  purposes: { productImprovement: true, cuesModelTraining: false },
  ageConfirmed: true,
  signature: null,
  disclosuresShown: ["us-transfer"],
  location: { country: "US", region: "NY" },
  ruleVersions: ["baseline@1"],
  decidedAt: "2026-12-03T00:00:00.000Z",
}

const metadata = {
  sessionId: "s1",
  mimeType: "audio/webm;codecs=opus",
  durationMs: 4200,
  transcriber: { provider: "deepgram", model: "nova-3" },
  transcript: "use a hash map",
  words: [{ word: "use", start: 0.1, end: 0.3, confidence: 0.98 }],
  userAgent: "test",
}

function uploadRequest(location: string, meta: unknown = metadata): NextRequest {
  const form = new FormData()
  form.set("audio", new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }))
  form.set("metadata", JSON.stringify(meta))
  return requestFrom(location, { method: "POST", body: form })
}

function decisionRequest(location: string, body: unknown): NextRequest {
  return requestFrom(location, {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.available.mockResolvedValue(true)
  mocks.getVoiceConsent.mockResolvedValue(consent)
  mocks.storeRecording.mockResolvedValue("rec-1")
  mocks.deleteUserRecordings.mockResolvedValue(2)
  mocks.saveVoiceConsent.mockImplementation(async (_u, decision) => ({ ...consent, ...decision }))
})

describe("POST /api/voice-data/recordings", () => {
  it("stores a recording with valid consent", async () => {
    const res = await POST(uploadRequest("US-NY"))
    expect(res.status).toBe(201)
    expect(mocks.storeRecording).toHaveBeenCalledOnce()
    const call = mocks.storeRecording.mock.calls[0][0]
    expect(call.policy.ruleVersions).toEqual(["baseline@1"])
    expect(call.upload.words).toHaveLength(1)
  })

  it("refuses without consent", async () => {
    mocks.getVoiceConsent.mockResolvedValue(null)
    expect((await POST(uploadRequest("US-NY"))).status).toBe(403)
    expect(mocks.storeRecording).not.toHaveBeenCalled()
  })

  it("refuses an unsigned consent from Illinois", async () => {
    expect((await POST(uploadRequest("US-IL"))).status).toBe(403)
  })

  it("refuses a single-checkbox consent in the EU, which needs the full form", async () => {
    mocks.getVoiceConsent.mockResolvedValue({
      ...consent,
      disclosuresShown: ["us-transfer", "gdpr-explicit", "ai-act-transparency"],
    })
    expect((await POST(uploadRequest("DE"))).status).toBe(403)
    expect(mocks.storeRecording).not.toHaveBeenCalled()
  })

  it("refuses in a blocked region", async () => {
    expect((await POST(uploadRequest("CN"))).status).toBe(403)
  })

  it("refuses when storage is switched off", async () => {
    mocks.available.mockResolvedValue(false)
    expect((await POST(uploadRequest("US-NY"))).status).toBe(409)
  })

  it("rejects an audio type outside the allowlist", async () => {
    const res = await POST(uploadRequest("US-NY", { ...metadata, mimeType: "video/mp4" }))
    expect(res.status).toBe(400)
  })
})

describe("PUT /api/voice-data/consent", () => {
  const optIn = {
    style: "single-checkbox",
    purposes: { productImprovement: true, cuesModelTraining: true },
    ageConfirmed: true,
    signatureName: null,
    disclosuresShown: ["us-transfer"],
    version: VOICE_CONSENT_VERSION,
  }

  it("records an opt-in without deleting anything", async () => {
    const res = await PUT(decisionRequest("US-NY", optIn))
    expect(res.status).toBe(200)
    expect(mocks.saveVoiceConsent).toHaveBeenCalledOnce()
    expect(mocks.deleteUserRecordings).not.toHaveBeenCalled()
  })

  it("rejects an Illinois opt-in without a signature", async () => {
    const res = await PUT(
      decisionRequest("US-IL", { ...optIn, disclosuresShown: ["us-transfer", "illinois-bipa"] })
    )
    expect(res.status).toBe(400)
    expect(mocks.saveVoiceConsent).not.toHaveBeenCalled()
  })

  it("rejects a single-checkbox opt-in from the EU and accepts the full form there", async () => {
    const euDisclosures = ["us-transfer", "gdpr-explicit", "ai-act-transparency"]
    const single = { ...optIn, disclosuresShown: euDisclosures }
    expect((await PUT(decisionRequest("DE", single))).status).toBe(400)
    expect(mocks.saveVoiceConsent).not.toHaveBeenCalled()

    const explicit = { ...single, style: "explicit" }
    expect((await PUT(decisionRequest("DE", explicit))).status).toBe(200)
  })

  it("rejects a decision without a consent style", async () => {
    const { style: _style, ...noStyle } = optIn
    expect((await PUT(decisionRequest("US-NY", noStyle))).status).toBe(400)
  })

  it("treats choosing no purposes as a withdrawal and deletes recordings", async () => {
    const withdrawal = {
      ...optIn,
      purposes: { productImprovement: false, cuesModelTraining: false },
    }
    const res = await PUT(decisionRequest("US-NY", withdrawal))
    expect(res.status).toBe(200)
    expect(mocks.deleteUserRecordings).toHaveBeenCalledWith("user-1")
  })

  it("accepts a withdrawal even when storage is off", async () => {
    mocks.available.mockResolvedValue(false)
    const withdrawal = {
      ...optIn,
      purposes: { productImprovement: false, cuesModelTraining: false },
    }
    expect((await PUT(decisionRequest("CN", withdrawal))).status).toBe(200)
  })

  it("refuses an opt-in when storage is off", async () => {
    mocks.available.mockResolvedValue(false)
    expect((await PUT(decisionRequest("US-NY", optIn))).status).toBe(409)
  })
})

describe("voice data events", () => {
  const eventTypes = () => mocks.recordVoiceDataEvent.mock.calls.map(([event]) => event.type)

  it("logs an opt-in with its form and location", async () => {
    await PUT(
      decisionRequest("US-NY", {
        style: "single-checkbox",
        purposes: { productImprovement: true, cuesModelTraining: true },
        ageConfirmed: true,
        signatureName: null,
        disclosuresShown: ["us-transfer"],
        version: VOICE_CONSENT_VERSION,
      })
    )
    expect(mocks.recordVoiceDataEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "consent_given", userId: "user-1", style: "single-checkbox" })
    )
    expect(eventTypes()).not.toContain("recordings_deleted")
  })

  it("logs a withdrawal and the deletion it triggered, with the count", async () => {
    await PUT(
      decisionRequest("US-NY", {
        style: "explicit",
        purposes: { productImprovement: false, cuesModelTraining: false },
        ageConfirmed: false,
        signatureName: null,
        disclosuresShown: [],
        version: VOICE_CONSENT_VERSION,
      })
    )
    expect(eventTypes()).toEqual(["consent_withdrawn", "recordings_deleted"])
    expect(mocks.recordVoiceDataEvent).toHaveBeenLastCalledWith({
      type: "recordings_deleted",
      userId: "user-1",
      reason: "withdrawal",
      count: 2,
    })
  })

  it("logs a user's own delete-all as a user request", async () => {
    const res = await DELETE(new Request("https://codesparring.dev/api") as unknown as NextRequest)
    expect(res.status).toBe(200)
    expect(mocks.recordVoiceDataEvent).toHaveBeenCalledWith({
      type: "recordings_deleted",
      userId: "user-1",
      reason: "user_request",
      count: 2,
    })
  })

  it("logs nothing for a refused opt-in", async () => {
    mocks.available.mockResolvedValue(false)
    await PUT(
      decisionRequest("US-NY", {
        style: "single-checkbox",
        purposes: { productImprovement: true, cuesModelTraining: true },
        ageConfirmed: true,
        signatureName: null,
        disclosuresShown: ["us-transfer"],
        version: VOICE_CONSENT_VERSION,
      })
    )
    expect(mocks.recordVoiceDataEvent).not.toHaveBeenCalled()
  })
})
