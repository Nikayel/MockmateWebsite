import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"

const mocks = vi.hoisted(() => ({
  apiRateLimit: vi.fn(),
  verifyAuth: vi.fn(),
  grantDeepgramAccessToken: vi.fn(),
  loggerWarn: vi.fn(),
  loggerError: vi.fn(),
  guestChatRateLimit: vi.fn(),
  authorizeGuestVoiceToken: vi.fn(),
}))

vi.mock("@/lib/rate-limiting", () => ({
  apiRateLimit: mocks.apiRateLimit,
  guestChatRateLimit: mocks.guestChatRateLimit,
}))

vi.mock("@/lib/voice/guest-voice-auth", () => ({
  authorizeGuestVoiceToken: mocks.authorizeGuestVoiceToken,
}))

vi.mock("@/lib/auth-helpers", () => ({
  verifyAuth: mocks.verifyAuth,
}))

vi.mock("@/lib/voice/deepgram-auth", () => ({
  grantDeepgramAccessToken: mocks.grantDeepgramAccessToken,
}))

vi.mock("@/lib/logger", () => ({
  logger: {
    warn: mocks.loggerWarn,
    error: mocks.loggerError,
  },
}))

function createRequest(
  headers: Record<string, string> = { Authorization: "Bearer valid-token" }
): NextRequest {
  return {
    headers: { get: (name: string) => headers[name] ?? null },
  } as unknown as NextRequest
}

const GUEST_ID = "guest-12345678-1234-1234-1234-123456789abc"
const guestRequest = () =>
  createRequest({ "X-Guest-Id": GUEST_ID, "X-Guest-Session-Id": "sess-guest-1" })

// The global vitest setup stubs NextResponse.json as a plain { data, status } object.
type StubResponse = { status: number; data?: Record<string, unknown> }

describe("/api/voice/token", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.apiRateLimit.mockResolvedValue(null) // allowed
    mocks.verifyAuth.mockResolvedValue({ authenticated: true, userId: "user-1" })
    mocks.guestChatRateLimit.mockResolvedValue(null)
    vi.stubEnv("DEEPGRAM_API_KEY", "account-key-secret")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("returns the granted access token and its lifetime", async () => {
    mocks.grantDeepgramAccessToken.mockResolvedValue({
      accessToken: "granted.jwt.value",
      expiresIn: 300,
    })
    const { GET } = await import("./route")

    const response = (await GET(createRequest())) as unknown as StubResponse

    expect(response.status).toBe(200)
    expect(response.data?.accessToken).toBe("granted.jwt.value")
    expect(response.data?.expiresIn).toBe(300)
    expect(mocks.grantDeepgramAccessToken).toHaveBeenCalledWith("account-key-secret")
  })

  it("returns 503 and NEVER the account key when the grant fails", async () => {
    mocks.grantDeepgramAccessToken.mockResolvedValue(null)
    const { GET } = await import("./route")

    const response = (await GET(createRequest())) as unknown as StubResponse

    expect(response.status).toBe(503)
    expect(response.data?.accessToken).toBeUndefined()
    expect(JSON.stringify(response.data)).not.toContain("account-key-secret")
    expect(mocks.loggerError).toHaveBeenCalled()
  })

  it("returns 503 when DEEPGRAM_API_KEY is not configured", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "")
    const { GET } = await import("./route")

    const response = await GET(createRequest())

    expect(response.status).toBe(503)
    expect(mocks.grantDeepgramAccessToken).not.toHaveBeenCalled()
  })

  it("returns 401 for unauthenticated requests", async () => {
    mocks.verifyAuth.mockResolvedValue({ authenticated: false })
    const { GET } = await import("./route")

    const response = await GET(createRequest())

    expect(response.status).toBe(401)
    expect(mocks.grantDeepgramAccessToken).not.toHaveBeenCalled()
  })

  it("short-circuits when the rate limiter blocks the request", async () => {
    const limited = new Response(null, { status: 429 })
    mocks.apiRateLimit.mockResolvedValue(limited)
    const { GET } = await import("./route")

    const response = await GET(createRequest())

    expect(response.status).toBe(429)
    expect(mocks.verifyAuth).not.toHaveBeenCalled()
  })

  describe("guests", () => {
    it("grants a token to a guest with a live trial session", async () => {
      mocks.authorizeGuestVoiceToken.mockResolvedValue({ kind: "allowed" })
      mocks.grantDeepgramAccessToken.mockResolvedValue({ accessToken: "guest.jwt", expiresIn: 300 })
      const { GET } = await import("./route")

      const response = (await GET(guestRequest())) as unknown as StubResponse

      expect(response.status).toBe(200)
      expect(response.data?.accessToken).toBe("guest.jwt")
      expect(mocks.authorizeGuestVoiceToken).toHaveBeenCalledWith({
        guestId: GUEST_ID,
        sessionId: "sess-guest-1",
      })
      expect(mocks.verifyAuth).not.toHaveBeenCalled()
    })

    it("passes the guest refusal through without granting", async () => {
      mocks.authorizeGuestVoiceToken.mockResolvedValue({
        kind: "denied",
        status: 403,
        body: { error: "Create a free account to keep using voice." },
      })
      const { GET } = await import("./route")

      const response = await GET(guestRequest())

      expect(response.status).toBe(403)
      expect(mocks.grantDeepgramAccessToken).not.toHaveBeenCalled()
    })

    it("applies the per-IP guest rate limit before touching the session", async () => {
      mocks.guestChatRateLimit.mockResolvedValue(new Response(null, { status: 429 }))
      const { GET } = await import("./route")

      const response = await GET(guestRequest())

      expect(response.status).toBe(429)
      expect(mocks.authorizeGuestVoiceToken).not.toHaveBeenCalled()
    })

    it("ignores the guest id when a bearer token is present", async () => {
      mocks.grantDeepgramAccessToken.mockResolvedValue({ accessToken: "user.jwt", expiresIn: 300 })
      const { GET } = await import("./route")

      await GET(createRequest({ Authorization: "Bearer valid-token", "X-Guest-Id": GUEST_ID }))

      expect(mocks.verifyAuth).toHaveBeenCalled()
      expect(mocks.authorizeGuestVoiceToken).not.toHaveBeenCalled()
    })
  })
})
