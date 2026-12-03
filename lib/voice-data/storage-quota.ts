/**
 * Hard caps on saved voice audio, so R2 never leaves its free tier (server-only).
 *
 * Cloudflare has no spending limit, so the limit lives here. Every upload first
 * reserves its bytes against two counters in one transaction:
 *   - `voice_data_meta/storage`: everything held, capped below R2's 10 GB free tier
 *   - `voice_storage_usage/{uid}`: one user's share, so nobody can fill the budget
 * Bytes are released only AFTER the audio is deleted. Every failure therefore leaves
 * the counters too high, never too low: we may refuse a recording we had room for,
 * but we cannot store past the cap.
 */
import { FieldValue } from "firebase-admin/firestore"
import { adminDb } from "@/lib/firebase-admin"

/** R2 bills past 10 GB-month (binary GB). 8 decimal GB leaves ~2.7 GB of margin. */
export const VOICE_STORAGE_TOTAL_CAP_BYTES = 8_000_000_000
/** About 14 hours of speech at the recorder's 16 kbps. */
export const VOICE_STORAGE_USER_CAP_BYTES = 100_000_000

export const VOICE_STORAGE_TOTAL_DOC = "voice_data_meta/storage"
export const VOICE_STORAGE_USAGE_COLLECTION = "voice_storage_usage"

export type QuotaDecision = "ok" | "total-full" | "user-full"

/** Pure, so the cap rules are testable without Firestore. */
export function decideQuota(totalBytes: number, userBytes: number, bytes: number): QuotaDecision {
  if (totalBytes + bytes > VOICE_STORAGE_TOTAL_CAP_BYTES) return "total-full"
  if (userBytes + bytes > VOICE_STORAGE_USER_CAP_BYTES) return "user-full"
  return "ok"
}

const totalRef = () => adminDb.doc(VOICE_STORAGE_TOTAL_DOC)
const userRef = (userId: string) => adminDb.collection(VOICE_STORAGE_USAGE_COLLECTION).doc(userId)
const bytesOf = (snap: FirebaseFirestore.DocumentSnapshot) =>
  (snap.get("bytes") as number | undefined) ?? 0

/** Reserve room for one recording. Returns why not if either cap would be passed. */
export async function reserveVoiceStorage(userId: string, bytes: number): Promise<QuotaDecision> {
  return adminDb.runTransaction(async (tx) => {
    const [total, user] = await Promise.all([tx.get(totalRef()), tx.get(userRef(userId))])
    const decision = decideQuota(bytesOf(total), bytesOf(user), bytes)
    if (decision !== "ok") return decision
    tx.set(totalRef(), { bytes: FieldValue.increment(bytes) }, { merge: true })
    tx.set(userRef(userId), { bytes: FieldValue.increment(bytes) }, { merge: true })
    return "ok"
  })
}

/** Give bytes back. Call only once the audio is gone. */
export async function releaseVoiceStorage(userId: string, bytes: number): Promise<void> {
  if (bytes <= 0) return
  const batch = adminDb.batch()
  batch.set(totalRef(), { bytes: FieldValue.increment(-bytes) }, { merge: true })
  batch.set(userRef(userId), { bytes: FieldValue.increment(-bytes) }, { merge: true })
  await batch.commit()
}

export async function voiceStorageUserBytes(userId: string): Promise<number> {
  return bytesOf(await userRef(userId).get())
}

export async function voiceStorageUsedBytes(): Promise<number> {
  return bytesOf(await totalRef().get())
}
