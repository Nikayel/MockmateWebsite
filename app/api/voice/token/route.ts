/**
 * GET /api/voice/token
 *
 * Returns a short-lived Deepgram access token. Granting a token per request
 * keeps the long-lived account key server-side so the browser never receives
 * reusable, full-scope credentials.
 *
 * Signed-in users authenticate with a Firebase ID token. Guests send their
 * guest id and active trial session id, and get a token only while that
 * session still has interviewer replies left (see authorizeGuestVoiceToken).
 */

import { NextRequest, NextResponse } from "next/server"
import { verifyAuth } from "@/lib/auth-helpers"
import { apiRateLimit, guestChatRateLimit } from "@/lib/rate-limiting"
import { grantDeepgramAccessToken } from "@/lib/voice/deepgram-auth"
import { getFlagAsync } from "@/lib/feature-flags"
import { authorizeGuestVoiceToken } from "@/lib/voice/guest-voice-auth"
import { GUEST_SESSION_HEADER } from "@/lib/interview/guest-chat-limit"
import { logger } from "@/lib/logger"

export async function GET(request: NextRequest) {
  const rateLimitResult = await apiRateLimit(request)
  if (rateLimitResult) return rateLimitResult

  const guestId = request.headers.get("Authorization") ? null : request.headers.get("X-Guest-Id")
  let userId: string

  if (guestId) {
    const guestLimited = await guestChatRateLimit(request)
    if (guestLimited) return guestLimited
    const guestAuth = await authorizeGuestVoiceToken({
      guestId,
      sessionId: request.headers.get(GUEST_SESSION_HEADER),
    })
    if (guestAuth.kind === "denied") {
      return NextResponse.json(guestAuth.body, { status: guestAuth.status })
    }
    userId = guestId
  } else {
    const authResult = await verifyAuth(request)
    if (!authResult.authenticated || !authResult.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    userId = authResult.userId
  }

  // Kill switch, flippable from /admin/feature-flags without a deploy. Checked
  // after auth so an anonymous caller still gets 401 rather than learning the
  // platform's operational state. The awaited form is deliberate: a kill switch
  // read from a possibly-cold cache is the one case where the extra round trip
  // on a cold instance is worth paying for.
  if (await getFlagAsync("DISABLE_VOICE_MODE", userId)) {
    logger.info("[Voice Token] Refused: DISABLE_VOICE_MODE is on")
    return NextResponse.json(
      { error: "Voice transcription is currently disabled" },
      { status: 503 }
    )
  }

  const accountKey = process.env.DEEPGRAM_API_KEY
  if (!accountKey) {
    return NextResponse.json({ error: "Voice transcription not configured" }, { status: 503 })
  }

  const granted = await grantDeepgramAccessToken(accountKey)
  if (granted) {
    return NextResponse.json({
      accessToken: granted.accessToken,
      expiresIn: granted.expiresIn,
    })
  }

  // The grant failed. Refuse rather than hand the long-lived account key to the
  // browser: voice degrades to a visible client error while the credential
  // stays server-side.
  logger.error(
    "[Voice Token] Deepgram access-token grant failed; refusing to serve voice. " +
      "DEEPGRAM_API_KEY must be a valid key with at least Member permission."
  )
  return NextResponse.json(
    { error: "Voice transcription temporarily unavailable" },
    { status: 503 }
  )
}
