/**
 * Server-side persistence for tutorial progress (Admin SDK, server-only).
 *
 * Mirrors `lib/labs/case-lab-runs.ts`: a Zod input schema that omits server-owned fields
 * (`userId`, timestamps), ownership-checked reads, and an upsert that stamps `updatedAt`,
 * preserves `startedAt`, sets `completedAt` on completion, and OMITS undefined fields (Firestore
 * rejects `undefined`). One small doc per user-per-lesson at `user_tutorial_progress/${uid}__${lessonId}`.
 *
 * MUST stay server-only — it imports the Firebase Admin SDK. Client code uses `progress-client.ts`.
 */
import { z } from "zod"
import { adminDb } from "@/lib/firebase-admin"
import { recordLearningActivity } from "@/lib/learning-state"
import { logger } from "@/lib/logger"
import { courseIdFromLessonId } from "./course-id"
import { tutorialLevelIdSchema } from "./level-id-schema"
import type { TutorialLessonProgress } from "./types"

const COLLECTION = "user_tutorial_progress"

/** Deterministic, per-user-per-lesson document id. */
export function progressDocId(userId: string, lessonId: string): string {
  return `${userId}__${lessonId}`
}

const sectionStatusSchema = z.enum(["not_started", "in_progress", "completed"])

/**
 * Accepted from the client. `userId`, `startedAt`, and `updatedAt` are server-owned and never
 * trusted from the body. `completedAt` may be passed but the server overrides it on completion.
 */
export const tutorialProgressInputSchema = z.object({
  lessonId: z.string().min(1),
  // Python ships L1-4, SQL L1-6, and System Design L0-11 (L0 is the interview-method level).
  // The accepted range is owned by ./level-id-schema so this endpoint and the item-response
  // endpoint cannot disagree about which levels exist.
  levelId: tutorialLevelIdSchema,
  sections: z.object({
    teach: sectionStatusSchema,
    apply: sectionStatusSchema,
    practice: sectionStatusSchema,
  }),
  lessonStatus: sectionStatusSchema,
  lastExerciseScore: z.number().min(0).max(100).optional(),
  completedAt: z.string().optional(),
})

export type TutorialProgressInput = z.infer<typeof tutorialProgressInputSchema>

/** Max lessons accepted by one batch toggle (covers the largest single System Design level). */
export const MAX_PROGRESS_BATCH_SIZE = 50

export const tutorialProgressBatchInputSchema = z.object({
  items: z.array(tutorialProgressInputSchema).min(1).max(MAX_PROGRESS_BATCH_SIZE),
})

export type TutorialProgressBatchInput = z.infer<typeof tutorialProgressBatchInputSchema>

function composeProgress(
  userId: string,
  input: TutorialProgressInput,
  timestamps: { startedAt: string; updatedAt: string }
): TutorialLessonProgress {
  const completedAt =
    input.lessonStatus === "completed" ? (input.completedAt ?? timestamps.updatedAt) : undefined
  return {
    userId,
    lessonId: input.lessonId,
    courseId: courseIdFromLessonId(input.lessonId),
    levelId: input.levelId,
    sections: input.sections,
    lessonStatus: input.lessonStatus,
    // `lastExerciseScore` can legitimately be 0, so omit only when truly undefined.
    ...(input.lastExerciseScore !== undefined
      ? { lastExerciseScore: input.lastExerciseScore }
      : {}),
    startedAt: timestamps.startedAt,
    updatedAt: timestamps.updatedAt,
    // Omit `completedAt` when undefined — Firestore rejects undefined values.
    ...(completedAt ? { completedAt } : {}),
  }
}

/** Read one lesson's progress, ownership-checked. Returns null if missing or not owned. */
export async function getLessonProgress(
  userId: string,
  lessonId: string
): Promise<TutorialLessonProgress | null> {
  const snap = await adminDb.collection(COLLECTION).doc(progressDocId(userId, lessonId)).get()
  if (!snap.exists) return null
  const data = snap.data() as TutorialLessonProgress | undefined
  if (!data || data.userId !== userId) return null
  return data
}

/**
 * All of a user's progress docs (powers the level/dashboard % overlay). Queries by `userId`
 * only (auto single-field index) and sorts newest-first in memory — no composite index needed.
 */
export async function listUserProgress(userId: string): Promise<TutorialLessonProgress[]> {
  const query = await adminDb.collection(COLLECTION).where("userId", "==", userId).get()
  return query.docs
    .map((doc) => doc.data() as TutorialLessonProgress)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/**
 * Create or update a lesson's progress. Stamps `updatedAt`, preserves the original `startedAt`,
 * and throws `Error("UNAUTHORIZED")` if an existing doc is owned by someone else (the route maps
 * that to 403). Full overwrite via `ref.set` — the doc is small and fully client-derived.
 */
export async function upsertLessonProgress(
  userId: string,
  input: TutorialProgressInput
): Promise<TutorialLessonProgress> {
  const now = new Date().toISOString()
  const ref = adminDb.collection(COLLECTION).doc(progressDocId(userId, input.lessonId))
  const snap = await ref.get()

  let progress: TutorialLessonProgress
  let newlyCompleted = false

  if (snap.exists) {
    const existing = snap.data() as TutorialLessonProgress
    if (existing.userId !== userId) throw new Error("UNAUTHORIZED")
    progress = composeProgress(userId, input, {
      startedAt: existing.startedAt ?? now,
      updatedAt: now,
    })
    newlyCompleted = existing.lessonStatus !== "completed" && progress.lessonStatus === "completed"
    await ref.set(progress)
  } else {
    progress = composeProgress(userId, input, { startedAt: now, updatedAt: now })
    newlyCompleted = progress.lessonStatus === "completed"
    await ref.set(progress)
  }

  // Only credit the unified streak and daily/weekly goal once per lesson completion;
  // best-effort so a streak write issue never fails saving the learner's progress.
  if (newlyCompleted) {
    try {
      await recordLearningActivity(userId, progress.completedAt ?? now)
    } catch (error) {
      logger.warn("[Tutorial Progress] Failed to record unified learning activity", {
        userId,
        lessonId: input.lessonId,
        error,
      })
    }
  }

  return progress
}

/**
 * Atomically upsert up to `MAX_PROGRESS_BATCH_SIZE` lessons in one Firestore WriteBatch.
 * Powers 1-click "Mark module / level as known" and Undo without N+1 requests or duplicate
 * daily-streak credits (credits unified learning activity at most once per batch).
 */
export async function upsertLessonProgressBatch(
  userId: string,
  items: readonly TutorialProgressInput[]
): Promise<TutorialLessonProgress[]> {
  // Keep the last entry per lessonId if a caller sends duplicates.
  const deduped = new Map<string, TutorialProgressInput>()
  for (const item of items) deduped.set(item.lessonId, item)
  const uniqueItems = Array.from(deduped.values())
  if (uniqueItems.length === 0) return []

  const now = new Date().toISOString()
  const refs = uniqueItems.map((item) =>
    adminDb.collection(COLLECTION).doc(progressDocId(userId, item.lessonId))
  )
  const snaps = await Promise.all(refs.map((ref) => ref.get()))

  const writes: Array<{
    ref: (typeof refs)[number]
    progress: TutorialLessonProgress
  }> = []
  let anyNewlyCompleted = false

  for (let i = 0; i < uniqueItems.length; i++) {
    const input = uniqueItems[i]!
    const ref = refs[i]!
    const snap = snaps[i]!

    if (snap.exists) {
      const existing = snap.data() as TutorialLessonProgress
      if (existing.userId !== userId) throw new Error("UNAUTHORIZED")
      const progress = composeProgress(userId, input, {
        startedAt: existing.startedAt ?? now,
        updatedAt: now,
      })
      if (existing.lessonStatus !== "completed" && progress.lessonStatus === "completed") {
        anyNewlyCompleted = true
      }
      writes.push({ ref, progress })
    } else {
      const progress = composeProgress(userId, input, { startedAt: now, updatedAt: now })
      if (progress.lessonStatus === "completed") anyNewlyCompleted = true
      writes.push({ ref, progress })
    }
  }

  if (typeof adminDb.batch === "function") {
    const batch = adminDb.batch()
    for (const { ref, progress } of writes) batch.set(ref, progress)
    await batch.commit()
  } else {
    await Promise.all(writes.map(({ ref, progress }) => ref.set(progress)))
  }

  if (anyNewlyCompleted) {
    try {
      await recordLearningActivity(userId, now)
    } catch (error) {
      logger.warn("[Tutorial Progress] Failed to record batch unified learning activity", {
        userId,
        count: writes.length,
        error,
      })
    }
  }

  return writes.map((w) => w.progress)
}
