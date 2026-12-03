import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/firebase-admin", () => ({
  adminDb: {
    collection: () => ({ doc: () => ({ id: "rec1", set: docSet }) }),
  },
}))
vi.mock("@/lib/feature-flags", () => ({ getFlagAsync: vi.fn() }))
vi.mock("../events", () => ({ recordVoiceDataEvent: vi.fn() }))
vi.mock("../audio-store", () => ({
  putAudio: vi.fn(),
  deleteAudio: vi.fn(),
  deleteAudioPrefix: vi.fn(),
}))
vi.mock("../storage-quota", async (importActual) => ({
  ...(await importActual<typeof import("../storage-quota")>()),
  reserveVoiceStorage: vi.fn(),
  releaseVoiceStorage: vi.fn(),
}))

const docSet = vi.fn()

import { deleteAudio, putAudio } from "../audio-store"
import { resolveVoicePolicy } from "../jurisdictions/resolve"
import { VoiceStorageFullError, storeRecording } from "../recordings-store"
import { MAX_RECORDING_BYTES, MAX_RECORDING_DURATION_MS } from "../recording-schema"
import { VOICE } from "@/lib/constants"
import {
  VOICE_STORAGE_TOTAL_CAP_BYTES,
  VOICE_STORAGE_USER_CAP_BYTES,
  decideQuota,
  releaseVoiceStorage,
  reserveVoiceStorage,
} from "../storage-quota"
import type { VoiceDataConsent } from "../consent"

describe("decideQuota", () => {
  it("allows a recording that fits under both caps, exactly at the edge too", () => {
    expect(decideQuota(0, 0, 1000)).toBe("ok")
    expect(decideQuota(VOICE_STORAGE_TOTAL_CAP_BYTES - 10, 0, 10)).toBe("ok")
  })

  it("refuses past the total cap before the per-user cap", () => {
    expect(decideQuota(VOICE_STORAGE_TOTAL_CAP_BYTES - 10, 0, 11)).toBe("total-full")
    expect(decideQuota(VOICE_STORAGE_TOTAL_CAP_BYTES, VOICE_STORAGE_USER_CAP_BYTES, 1)).toBe(
      "total-full"
    )
  })

  it("refuses one user past their share", () => {
    expect(decideQuota(0, VOICE_STORAGE_USER_CAP_BYTES - 5, 6)).toBe("user-full")
  })

  it("keeps the total cap below R2's 10 GiB free tier with margin", () => {
    expect(VOICE_STORAGE_TOTAL_CAP_BYTES).toBeLessThanOrEqual(0.8 * 10 * 1024 ** 3)
  })
})

describe("recording limits follow the mic limit", () => {
  it("accepts the longest answer the mic allows, at Safari's bitrate", () => {
    expect(MAX_RECORDING_DURATION_MS).toBeGreaterThan(VOICE.MAX_RECORDING_SECONDS * 1000)
    expect(MAX_RECORDING_BYTES).toBeGreaterThanOrEqual(VOICE.MAX_RECORDING_SECONDS * 16_000)
  })
})

describe("storeRecording and the cap", () => {
  const consent = {
    version: "v",
    purposes: { productImprovement: true, cuesModelTraining: true },
    decidedAt: "2026-12-03T00:00:00.000Z",
    signature: null,
  } as unknown as VoiceDataConsent
  const params = {
    userId: "u1",
    audio: Buffer.from("abcd"),
    consent,
    policy: resolveVoicePolicy({ country: "US", region: "CA" }),
    upload: {
      sessionId: null,
      mimeType: "audio/webm",
      durationMs: 1000,
      transcriber: { provider: "deepgram" as const, model: "nova-3" },
      transcript: "hi",
      words: [],
      userAgent: null,
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(putAudio).mockResolvedValue(undefined)
    vi.mocked(deleteAudio).mockResolvedValue(undefined)
    vi.mocked(releaseVoiceStorage).mockResolvedValue(undefined)
    docSet.mockResolvedValue(undefined)
  })

  it("uploads nothing when the cap is reached", async () => {
    vi.mocked(reserveVoiceStorage).mockResolvedValue("total-full")
    await expect(storeRecording(params)).rejects.toBeInstanceOf(VoiceStorageFullError)
    expect(putAudio).not.toHaveBeenCalled()
    expect(docSet).not.toHaveBeenCalled()
  })

  it("reserves the audio's bytes before uploading", async () => {
    vi.mocked(reserveVoiceStorage).mockResolvedValue("ok")
    await storeRecording(params)
    expect(reserveVoiceStorage).toHaveBeenCalledWith("u1", 4)
    expect(vi.mocked(reserveVoiceStorage).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(putAudio).mock.invocationCallOrder[0]
    )
    expect(releaseVoiceStorage).not.toHaveBeenCalled()
  })

  it("gives the bytes back only after a failed save's audio is deleted", async () => {
    vi.mocked(reserveVoiceStorage).mockResolvedValue("ok")
    docSet.mockRejectedValueOnce(new Error("firestore down"))
    await expect(storeRecording(params)).rejects.toThrow("firestore down")
    expect(vi.mocked(deleteAudio).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(releaseVoiceStorage).mock.invocationCallOrder[0]
    )
  })

  it("keeps the bytes counted when the cleanup delete fails (never under-counts)", async () => {
    vi.mocked(reserveVoiceStorage).mockResolvedValue("ok")
    vi.mocked(putAudio).mockRejectedValueOnce(new Error("r2 down"))
    vi.mocked(deleteAudio).mockRejectedValueOnce(new Error("r2 still down"))
    await expect(storeRecording(params)).rejects.toThrow("r2 down")
    expect(releaseVoiceStorage).not.toHaveBeenCalled()
  })
})
