import { adminDb } from "@/lib/firebase-admin"
import { GUEST_CHAT_TURN_LIMIT, isValidGuestId } from "@/lib/interview/guest-chat-limit"

/**
 * Deepgram tokens a guest trial session may be granted. Each recording asks
 * for a fresh token, and a guest only gets {@link GUEST_CHAT_TURN_LIMIT}
 * interviewer replies, so this leaves room for retries (mic prompt, a dropped
 * connection) without letting one session farm transcription.
 */
export const GUEST_VOICE_TOKEN_LIMIT = 10

export const GUEST_VOICE_LIMIT_CODE = "GUEST_VOICE_LIMIT_REACHED" as const

export type GuestVoiceAuthResult =
  | { kind: "allowed" }
  | { kind: "denied"; status: 401 | 403; body: { error: string; code?: string } }

const notFound: GuestVoiceAuthResult = {
  kind: "denied",
  status: 401,
  body: { error: "Guest session not found" },
}

const limitReached: GuestVoiceAuthResult = {
  kind: "denied",
  status: 403,
  body: {
    error: "Create a free account to keep using voice.",
    code: GUEST_VOICE_LIMIT_CODE,
  },
}

function isLive(data: FirebaseFirestore.DocumentData): boolean {
  if (data.completed_at) return false
  if (typeof data.expires_at === "string") {
    const expiresMs = Date.parse(data.expires_at)
    if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) return false
  }
  return true
}

function readCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0
}

/**
 * Atomically checks that `guestId` owns a live trial session with interviewer
 * replies left, and reserves one Deepgram token grant on it.
 *
 * Voice is only worth having while the guest can still talk to the
 * interviewer, so the gate follows the chat allowance rather than adding a
 * second, independent budget.
 */
export async function authorizeGuestVoiceToken(
  input: { guestId: string; sessionId: string | null },
  db: FirebaseFirestore.Firestore = adminDb
): Promise<GuestVoiceAuthResult> {
  const { guestId, sessionId } = input
  if (!isValidGuestId(guestId) || !sessionId?.trim()) return notFound

  const ref = db.collection("interview_sessions").doc(sessionId)
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const data = snap.exists ? snap.data() : undefined
    if (!data?.is_guest || data.user_id !== guestId) return notFound
    if (!isLive(data)) return limitReached
    if (readCount(data.guest_chat_turns_used) >= GUEST_CHAT_TURN_LIMIT) return limitReached

    const grants = readCount(data.guest_voice_tokens_granted)
    if (grants >= GUEST_VOICE_TOKEN_LIMIT) return limitReached

    tx.update(ref, {
      guest_voice_tokens_granted: grants + 1,
      updated_at: new Date().toISOString(),
    })
    return { kind: "allowed" }
  })
}

/**
 * Whether `guestId` owns guest session `sessionId`. Used to attribute
 * reported voice minutes; it reserves nothing, because usage must be recorded
 * even after the session finishes.
 */
export async function isGuestSessionOwner(
  input: { guestId: string; sessionId: string | undefined },
  db: FirebaseFirestore.Firestore = adminDb
): Promise<boolean> {
  const { guestId, sessionId } = input
  if (!isValidGuestId(guestId) || !sessionId?.trim()) return false
  const snap = await db.collection("interview_sessions").doc(sessionId).get()
  const data = snap.exists ? snap.data() : undefined
  return Boolean(data?.is_guest && data.user_id === guestId)
}
