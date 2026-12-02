import { describe, expect, it, vi } from "vitest"
import {
  authorizeGuestVoiceToken,
  GUEST_VOICE_LIMIT_CODE,
  GUEST_VOICE_TOKEN_LIMIT,
  isGuestSessionOwner,
} from "./guest-voice-auth"
import { GUEST_CHAT_TURN_LIMIT } from "@/lib/interview/guest-chat-limit"

const GUEST_ID = "guest-12345678-1234-1234-1234-123456789abc"
const OTHER_GUEST_ID = "guest-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
const SESSION_ID = "sess-guest-1"

function createFakeDb(initialDoc: Record<string, unknown> | null) {
  let docData = initialDoc ? { ...initialDoc } : null
  const snapshot = () => ({
    exists: docData !== null,
    data: () => (docData ? { ...docData } : undefined),
  })
  const ref = { id: SESSION_ID, get: async () => snapshot() }
  const db = {
    collection: vi.fn(() => ({ doc: vi.fn(() => ref) })),
    runTransaction: vi.fn(
      async <T>(
        fn: (tx: {
          get: () => Promise<unknown>
          update: (r: unknown, patch: Record<string, unknown>) => void
        }) => Promise<T>
      ) =>
        fn({
          get: async () => snapshot(),
          update: (_r, patch) => {
            if (docData) docData = { ...docData, ...patch }
          },
        })
    ),
  }
  return { db: db as unknown as FirebaseFirestore.Firestore, getDoc: () => docData }
}

const liveGuestSession = () => ({
  user_id: GUEST_ID,
  is_guest: true,
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
})

describe("authorizeGuestVoiceToken", () => {
  it("grants tokens for a live guest session up to the cap, then refuses with 403", async () => {
    const { db, getDoc } = createFakeDb(liveGuestSession())

    for (let i = 0; i < GUEST_VOICE_TOKEN_LIMIT; i++) {
      expect(
        await authorizeGuestVoiceToken({ guestId: GUEST_ID, sessionId: SESSION_ID }, db)
      ).toEqual({ kind: "allowed" })
    }
    expect(getDoc()?.guest_voice_tokens_granted).toBe(GUEST_VOICE_TOKEN_LIMIT)

    const blocked = await authorizeGuestVoiceToken({ guestId: GUEST_ID, sessionId: SESSION_ID }, db)
    expect(blocked).toMatchObject({
      kind: "denied",
      status: 403,
      body: { code: GUEST_VOICE_LIMIT_CODE },
    })
  })

  it("refuses once the guest's interviewer replies are used up", async () => {
    const { db, getDoc } = createFakeDb({
      ...liveGuestSession(),
      guest_chat_turns_used: GUEST_CHAT_TURN_LIMIT,
    })

    const result = await authorizeGuestVoiceToken({ guestId: GUEST_ID, sessionId: SESSION_ID }, db)

    expect(result).toMatchObject({ kind: "denied", status: 403 })
    expect(getDoc()?.guest_voice_tokens_granted).toBeUndefined()
  })

  it("refuses a finished or expired session", async () => {
    for (const patch of [
      { completed_at: new Date().toISOString() },
      { expires_at: new Date(Date.now() - 1000).toISOString() },
    ]) {
      const { db } = createFakeDb({ ...liveGuestSession(), ...patch })
      expect(
        await authorizeGuestVoiceToken({ guestId: GUEST_ID, sessionId: SESSION_ID }, db)
      ).toMatchObject({ kind: "denied", status: 403 })
    }
  })

  it("refuses with 401 when the session belongs to someone else or is not a guest session", async () => {
    for (const doc of [
      { ...liveGuestSession(), user_id: OTHER_GUEST_ID },
      { ...liveGuestSession(), is_guest: false },
      null,
    ]) {
      const { db } = createFakeDb(doc)
      expect(
        await authorizeGuestVoiceToken({ guestId: GUEST_ID, sessionId: SESSION_ID }, db)
      ).toMatchObject({ kind: "denied", status: 401 })
    }
  })

  it("refuses a malformed guest id or a missing session id without touching Firestore", async () => {
    const { db } = createFakeDb(liveGuestSession())

    expect(
      await authorizeGuestVoiceToken({ guestId: "user-1", sessionId: SESSION_ID }, db)
    ).toMatchObject({
      status: 401,
    })
    expect(
      await authorizeGuestVoiceToken({ guestId: GUEST_ID, sessionId: null }, db)
    ).toMatchObject({
      status: 401,
    })
    expect(db.runTransaction).not.toHaveBeenCalled()
  })
})

describe("isGuestSessionOwner", () => {
  it("is true only for the guest that owns the guest session, finished or not", async () => {
    const finished = createFakeDb({ ...liveGuestSession(), completed_at: new Date().toISOString() })
    expect(
      await isGuestSessionOwner({ guestId: GUEST_ID, sessionId: SESSION_ID }, finished.db)
    ).toBe(true)

    const other = createFakeDb({ ...liveGuestSession(), user_id: OTHER_GUEST_ID })
    expect(await isGuestSessionOwner({ guestId: GUEST_ID, sessionId: SESSION_ID }, other.db)).toBe(
      false
    )

    const live = createFakeDb(liveGuestSession())
    expect(await isGuestSessionOwner({ guestId: GUEST_ID, sessionId: undefined }, live.db)).toBe(
      false
    )
  })
})
