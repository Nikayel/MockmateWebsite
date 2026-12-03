/**
 * Admin readout for voice-recording consent (Admin SDK, server-only).
 *
 * Answers three questions: who has opted in or out, whether anything we hold is
 * past its deletion deadline, and what happened when. Every query here has a
 * matching index in firestore.indexes.json; the indexes test pins that.
 */
import { adminAuth, adminDb } from "@/lib/firebase-admin"
import { VOICE_CONSENT_COLLECTION, type VoiceDataConsent } from "./consent"
import {
  VOICE_DATA_EVENTS_COLLECTION,
  type StoredVoiceDataEvent,
  type VoiceDataEventType,
} from "./events"
import { BASELINE_RULE } from "./jurisdictions/baseline"
import { VOICE_RECORDINGS_COLLECTION, type VoiceRecordingDoc } from "./recordings-store"
import { VOICE_STORAGE_TOTAL_CAP_BYTES, voiceStorageUsedBytes } from "./storage-quota"

const DAY_MS = 24 * 60 * 60 * 1000

export interface VoiceConsentRow {
  userId: string
  email: string | null
  optedIn: boolean
  style: VoiceDataConsent["style"]
  purposes: VoiceDataConsent["purposes"]
  signed: boolean
  location: string
  decidedAt: string
  recordingCount: number
  /** Last time this user's voice was saved: their last voice-data interaction. */
  lastRecordingAt: string | null
  /** When the retention cron next deletes one of their recordings. */
  nextDeletionAt: string | null
  /**
   * Opted out: everything must be gone by decidedAt + 30 days (it is normally
   * deleted at once). Opted in: the next retention deadline. Null with nothing held.
   */
  deletionDeadline: string | null
  /** Something is still held past its deadline. Should always be false. */
  overdue: boolean
}

export interface DueRecordingRow {
  id: string
  userId: string
  createdAt: string
  deleteAfter: string
  durationMs: number
  overdue: boolean
}

export interface VoiceDataSummary {
  optedIn: number
  optedOut: number
  recordings: number
  overdueRecordings: number
  /** Saved audio held in R2, against the cap that keeps it inside the free tier. */
  storageBytes: number
  storageCapBytes: number
}

const recordings = () => adminDb.collection(VOICE_RECORDINGS_COLLECTION)

function formatLocation(location: VoiceDataConsent["location"]): string {
  if (!location?.country) return "unknown"
  return location.region ? `${location.country}-${location.region}` : location.country
}

async function emailsFor(userIds: string[]): Promise<Map<string, string>> {
  const emails = new Map<string, string>()
  for (let i = 0; i < userIds.length; i += 100) {
    const result = await adminAuth.getUsers(userIds.slice(i, i + 100).map((uid) => ({ uid })))
    for (const user of result.users) if (user.email) emails.set(user.uid, user.email)
  }
  return emails
}

async function recordingSummary(userId: string) {
  const [count, latest, nextDue] = await Promise.all([
    recordings().where("userId", "==", userId).count().get(),
    recordings().where("userId", "==", userId).orderBy("createdAt", "desc").limit(1).get(),
    recordings().where("userId", "==", userId).orderBy("deleteAfter", "asc").limit(1).get(),
  ])
  const first = (snap: FirebaseFirestore.QuerySnapshot) =>
    snap.empty ? null : (snap.docs[0].data() as VoiceRecordingDoc)
  return {
    recordingCount: count.data().count,
    lastRecordingAt: first(latest)?.createdAt ?? null,
    nextDeletionAt: first(nextDue)?.deleteAfter ?? null,
  }
}

/** Pure, so the deadline rules are testable without Firestore. */
export function deletionStatus(
  consent: Pick<VoiceDataConsent, "optedIn" | "decidedAt">,
  held: { recordingCount: number; nextDeletionAt: string | null },
  now: Date
): { deletionDeadline: string | null; overdue: boolean } {
  if (held.recordingCount === 0) return { deletionDeadline: null, overdue: false }
  const deadline = consent.optedIn
    ? held.nextDeletionAt
    : new Date(
        Date.parse(consent.decidedAt) + BASELINE_RULE.withdrawalDeletionDays * DAY_MS
      ).toISOString()
  return {
    deletionDeadline: deadline,
    overdue: deadline !== null && deadline <= now.toISOString(),
  }
}

export async function listVoiceConsents(
  optedIn: boolean,
  limit = 200,
  now: Date = new Date()
): Promise<VoiceConsentRow[]> {
  const snapshot = await adminDb
    .collection(VOICE_CONSENT_COLLECTION)
    .where("optedIn", "==", optedIn)
    .orderBy("decidedAt", "desc")
    .limit(limit)
    .get()
  const consents = snapshot.docs.map((doc) => doc.data() as VoiceDataConsent)
  const [emails, summaries] = await Promise.all([
    emailsFor(consents.map((c) => c.userId)),
    Promise.all(consents.map((c) => recordingSummary(c.userId))),
  ])

  return consents.map((consent, i) => {
    const held = summaries[i]
    return {
      userId: consent.userId,
      email: emails.get(consent.userId) ?? null,
      optedIn: consent.optedIn,
      style: consent.style,
      purposes: consent.purposes,
      signed: consent.signature !== null,
      location: formatLocation(consent.location),
      decidedAt: consent.decidedAt,
      ...held,
      ...deletionStatus(consent, held, now),
    }
  })
}

/** Recordings in deletion order. Anything overdue means the retention cron is not running. */
export async function listRecordingsDueForDeletion(
  limit = 100,
  now: Date = new Date()
): Promise<DueRecordingRow[]> {
  const snapshot = await recordings().orderBy("deleteAfter", "asc").limit(limit).get()
  return snapshot.docs.map((doc) => {
    const data = doc.data() as VoiceRecordingDoc
    return {
      id: doc.id,
      userId: data.userId,
      createdAt: data.createdAt,
      deleteAfter: data.deleteAfter,
      durationMs: data.audio?.durationMs ?? 0,
      overdue: data.deleteAfter <= now.toISOString(),
    }
  })
}

export async function listVoiceDataEvents(
  type: VoiceDataEventType | null,
  limit = 200
): Promise<StoredVoiceDataEvent[]> {
  let query: FirebaseFirestore.Query = adminDb.collection(VOICE_DATA_EVENTS_COLLECTION)
  if (type) query = query.where("type", "==", type)
  const snapshot = await query.orderBy("createdAt", "desc").limit(limit).get()
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as StoredVoiceDataEvent)
}

export async function voiceDataSummary(now: Date = new Date()): Promise<VoiceDataSummary> {
  const consents = adminDb.collection(VOICE_CONSENT_COLLECTION)
  const [optedIn, optedOut, total, overdue, storageBytes] = await Promise.all([
    consents.where("optedIn", "==", true).count().get(),
    consents.where("optedIn", "==", false).count().get(),
    recordings().count().get(),
    recordings().where("deleteAfter", "<=", now.toISOString()).count().get(),
    voiceStorageUsedBytes(),
  ])
  return {
    optedIn: optedIn.data().count,
    optedOut: optedOut.data().count,
    recordings: total.data().count,
    overdueRecordings: overdue.data().count,
    storageBytes,
    storageCapBytes: VOICE_STORAGE_TOTAL_CAP_BYTES,
  }
}
