import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { deleteAudio, deleteAudioPrefix, putAudio } from "../audio-store"
import { voiceAudioStoreConfig } from "../config"

vi.mock("@/lib/feature-flags", () => ({ getFlagAsync: vi.fn() }))

const BASE = "https://acct123.r2.cloudflarestorage.com/voice-bucket"
const R2_ENV = {
  VOICE_RECORDINGS_BUCKET: "voice-bucket",
  R2_ACCOUNT_ID: "acct123",
  R2_ACCESS_KEY_ID: "test-key-id",
  R2_SECRET_ACCESS_KEY: "test-secret",
}

const listXml = (keys: string[], next?: string) =>
  `<ListBucketResult>${keys.map((k) => `<Contents><Key>${k}</Key></Contents>`).join("")}` +
  `<IsTruncated>${next ? "true" : "false"}</IsTruncated>` +
  (next ? `<NextContinuationToken>${next}</NextContinuationToken>` : "") +
  `</ListBucketResult>`

let fetchMock: ReturnType<typeof vi.fn>
const calls = () =>
  fetchMock.mock.calls.map(([req]) => {
    const r = req as Request
    return `${r.method} ${r.url}`
  })

beforeEach(() => {
  for (const [k, v] of Object.entries(R2_ENV)) vi.stubEnv(k, v)
  fetchMock = vi.fn()
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("voiceAudioStoreConfig", () => {
  it("is null unless the bucket and all three R2 credentials are set", () => {
    expect(voiceAudioStoreConfig()).not.toBeNull()
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "")
    expect(voiceAudioStoreConfig()).toBeNull()
  })
})

describe("R2 audio store", () => {
  it("uploads with a signed PUT and the audio content type", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }))
    await putAudio("voice-recordings/u1/r1.webm", Buffer.from("abc"), "audio/webm")
    const req = fetchMock.mock.calls[0][0] as Request
    expect(`${req.method} ${req.url}`).toBe(`PUT ${BASE}/voice-recordings/u1/r1.webm`)
    expect(req.headers.get("content-type")).toBe("audio/webm")
    expect(req.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=test-key-id\//)
  })

  it("throws when an upload fails, so no Firestore doc is written for missing audio", async () => {
    fetchMock.mockResolvedValue(new Response("denied", { status: 403 }))
    await expect(putAudio("k", Buffer.from("a"), "audio/webm")).rejects.toThrow(/403/)
  })

  it("treats deleting a missing object as success", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 404 }))
    await expect(deleteAudio("voice-recordings/u1/gone.webm")).resolves.toBeUndefined()
  })

  it("deletes every object under a prefix across list pages", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(listXml(["voice-recordings/u1/a.webm"], "tok&amp;1")))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(listXml(["voice-recordings/u1/b.webm"])))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    expect(await deleteAudioPrefix("voice-recordings/u1/")).toBe(2)
    expect(calls()).toEqual([
      `GET ${BASE}?list-type=2&prefix=voice-recordings%2Fu1%2F`,
      `DELETE ${BASE}/voice-recordings/u1/a.webm`,
      `GET ${BASE}?list-type=2&prefix=voice-recordings%2Fu1%2F&continuation-token=tok%261`,
      `DELETE ${BASE}/voice-recordings/u1/b.webm`,
    ])
  })

  it("refuses to run when R2 is not configured", async () => {
    vi.stubEnv("R2_ACCOUNT_ID", "")
    await expect(deleteAudio("k")).rejects.toThrow(/not configured/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
