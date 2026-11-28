/**
 * User Learning State Management
 *
 * Handles tracking user progress for spaced repetition:
 * - Updates learning state after session completion
 * - Calculates next review dates using SM-2 algorithm
 * - Tracks streak days
 * - Integrates with problem-level mastery tracking
 */

import { adminDb, FieldValue } from "./firebase-admin"
import type {
  UserLearningState,
  TopicLearningState,
  Profile,
  SpacedRepetitionMasteryLevel,
} from "./types"
import type { DSAPattern } from "./types/dsa-patterns"
import type { Difficulty } from "./spaced-repetition/sm2-algorithm"
import type { ProblemMastery } from "./spaced-repetition/scheduler"
import { logger } from "./logger"
import { DEFAULT_TIMEZONE, getDateInTimezone } from "./email/timezone"
import { advanceStreak, recordDailyActivityCount } from "./spaced-repetition/streak"
import { invalidateBehavioralProfileCache } from "./rag/behavioral-analysis"

/**
 * Firestore may store a timestamp as an ISO string (our canonical form) or as a
 * Firestore Timestamp (legacy writes used FieldValue.serverTimestamp). Coalesce
 * either into an ISO string so readers see one shape.
 */
function toIsoTimestamp(value: unknown): string | undefined {
  if (typeof value === "string") return value
  if (value && typeof (value as { toDate?: unknown }).toDate === "function") {
    return (value as { toDate: () => Date }).toDate().toISOString()
  }
  return undefined
}

/**
 * Tolerant read for a `user_learning_state` document.
 *
 * Historically three separate writers persisted this document with mixed field
 * spellings: the identity/timestamp fields were written as snake_case by two
 * writers (`user_id`, `created_at`, `updated_at`) and as camelCase by the
 * session-metrics writer (`userId`, `createdAt`, `updatedAt`). This coalesces
 * both spellings into the canonical snake_case contract so no reader depends on
 * which writer last touched the document. Prefer this (or `getUserLearningState`)
 * over reading raw document data.
 */
export function normalizeLearningStateDoc(
  raw: FirebaseFirestore.DocumentData | undefined | null
): UserLearningState | null {
  if (!raw) return null

  const createdAt = toIsoTimestamp(raw.created_at ?? raw.createdAt)
  const updatedAt = toIsoTimestamp(raw.updated_at ?? raw.updatedAt)

  return {
    ...(raw as UserLearningState),
    user_id: (raw.user_id ?? raw.userId) as string,
    ...(createdAt ? { created_at: createdAt } : {}),
    ...(updatedAt ? { updated_at: updatedAt } : {}),
  }
}

/**
 * Build the canonical identity + timestamp fields for a `user_learning_state`
 * document. Every writer funnels these fields through here so the document never
 * accumulates the legacy camelCase spellings (`userId` / `createdAt` /
 * `updatedAt`) alongside the canonical ones. `created_at` is only emitted for a
 * brand-new document; `updated_at` is always refreshed.
 */
export function learningStateMeta(
  userId: string,
  options: { isNew: boolean; now?: Date }
): { user_id: string; updated_at: string; created_at?: string } {
  const iso = (options.now ?? new Date()).toISOString()
  const meta: { user_id: string; updated_at: string; created_at?: string } = {
    user_id: userId,
    updated_at: iso,
  }
  if (options.isNew) meta.created_at = iso
  return meta
}

/**
 * Single canonical writer for `user_learning_state` documents.
 *
 * Merges the caller's domain fields with canonical snake_case identity/timestamp
 * meta (see {@link learningStateMeta}). Used by non-transactional callers such as
 * the mastery-summary rollup. Transactional writers instead spread
 * {@link learningStateMeta} into their own transaction payloads so they can keep
 * atomic increments and dot-path topic updates.
 */
export async function writeUserLearningState(
  userId: string,
  fields: Partial<UserLearningState> & Record<string, unknown>,
  options: { isNew?: boolean; now?: Date } = {}
): Promise<void> {
  const learningStateRef = adminDb.collection("user_learning_state").doc(userId)
  await learningStateRef.set(
    {
      ...fields,
      ...learningStateMeta(userId, { isNew: options.isNew ?? false, now: options.now }),
    },
    { merge: true }
  )
}

/**
 * Get user's timezone from their profile
 */
async function getUserTimezone(userId: string): Promise<string> {
  try {
    const profileDoc = await adminDb.collection("profiles").doc(userId).get()
    if (profileDoc.exists) {
      const profile = profileDoc.data() as Profile
      return profile.notification_preferences?.timezone || DEFAULT_TIMEZONE
    }
  } catch (error) {
    logger.warn("Failed to fetch user timezone, using default", { userId })
  }
  return DEFAULT_TIMEZONE
}

/**
 * Calculate next review date using SM-2 spaced repetition algorithm
 */
function calculateNextReview(
  previousInterval: number,
  easeFactor: number,
  qualityScore: number // 0-100 scale
): { nextIntervalDays: number; newEaseFactor: number } {
  // Convert 0-100 score to 0-5 quality for SM-2
  const quality = Math.round((qualityScore / 100) * 5)

  let nextInterval: number
  let newEaseFactor = easeFactor

  if (quality < 3) {
    // Failed review - reset to beginning
    nextInterval = 1
  } else {
    // Successful review - increase interval
    if (previousInterval === 0) {
      nextInterval = 1
    } else if (previousInterval === 1) {
      nextInterval = 3
    } else {
      nextInterval = Math.round(previousInterval * easeFactor)
    }

    // Adjust ease factor based on performance
    newEaseFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    newEaseFactor = Math.max(1.3, newEaseFactor)
  }

  // Cap at 180 days max interval
  nextInterval = Math.min(nextInterval, 180)

  return {
    nextIntervalDays: nextInterval,
    newEaseFactor: newEaseFactor,
  }
}

/**
 * Update user's learning state after completing a session
 */
export async function updateLearningStateAfterSession(
  userId: string,
  sessionData: {
    topic: string
    scenarioId?: string
    pattern?: string
    performanceScore: number
    completedAt: string
  }
): Promise<void> {
  const learningStateRef = adminDb.collection("user_learning_state").doc(userId)

  const now = new Date()
  const topicId = sessionData.scenarioId || sessionData.topic.toLowerCase().replace(/\s+/g, "-")

  // Fetch user's timezone BEFORE the transaction to avoid nested reads
  const userTimezone = await getUserTimezone(userId)

  await adminDb.runTransaction(async (transaction) => {
    const doc = await transaction.get(learningStateRef)

    let learningState: UserLearningState
    let existingTopic: TopicLearningState | undefined

    if (doc.exists) {
      // Tolerant read: coalesce any legacy camelCase identity/timestamp fields.
      learningState = normalizeLearningStateDoc(doc.data())!
      existingTopic = learningState.topics?.[topicId]
    } else {
      // Create new learning state
      learningState = {
        topics: {},
        streak_days: 0,
        ...learningStateMeta(userId, { isNew: true, now }),
      } as UserLearningState
    }

    // Advance the streak via the shared write-side helper (single source of
    // truth in spaced-repetition/streak.ts). It compares calendar days in the
    // user's timezone (so 11 PM then 1 AM counts as consecutive days) and is
    // idempotent for same-day / repeat writes.
    const newStreakDays = advanceStreak(
      learningState.streak_days,
      learningState.last_session_at,
      userTimezone,
      now
    )
    const longestStreakDays = Math.max(learningState.longest_streak_days || 0, newStreakDays)
    const todayDate = getDateInTimezone(sessionData.completedAt, userTimezone)
    const dailyActivityCounts = recordDailyActivityCount(
      learningState.daily_activity_counts,
      sessionData.completedAt,
      userTimezone,
      now
    )

    // Calculate next review using SM-2
    const previousInterval = existingTopic?.interval_days || 0
    const previousEaseFactor = existingTopic?.ease_factor || 2.5
    const reviewCount = (existingTopic?.review_count || 0) + 1

    const { nextIntervalDays, newEaseFactor } = calculateNextReview(
      previousInterval,
      previousEaseFactor,
      sessionData.performanceScore
    )

    const nextReviewAt = new Date(now.getTime() + nextIntervalDays * 24 * 60 * 60 * 1000)

    // Update topic state
    const updatedTopic: TopicLearningState = {
      topic_name: sessionData.topic,
      pattern: sessionData.pattern,
      scenario_id: sessionData.scenarioId,
      last_practiced_at: sessionData.completedAt,
      performance_score: sessionData.performanceScore,
      review_count: reviewCount,
      next_review_at: nextReviewAt.toISOString(),
      interval_days: nextIntervalDays,
      ease_factor: newEaseFactor,
    }

    // Prepare update (canonical snake_case meta via learningStateMeta).
    // Uses a Firestore dot-path key for the topic, so the object is typed as a
    // field-path map rather than a strict UserLearningState.
    const updateData: Record<string, unknown> = {
      [`topics.${topicId}`]: updatedTopic,
      last_session_at: sessionData.completedAt,
      last_session_date: todayDate,
      streak_days: newStreakDays,
      longest_streak_days: longestStreakDays,
      daily_activity_counts: dailyActivityCounts,
      ...learningStateMeta(userId, { isNew: false, now }),
    }

    if (doc.exists) {
      transaction.update(learningStateRef, updateData)
    } else {
      learningState.topics[topicId] = updatedTopic
      learningState.last_session_at = sessionData.completedAt
      learningState.last_session_date = todayDate
      learningState.streak_days = newStreakDays
      learningState.longest_streak_days = longestStreakDays
      learningState.daily_activity_counts = dailyActivityCounts
      transaction.set(learningStateRef, learningState)
    }
  })
}

/**
 * Record a non-interview practice completion (such as finishing a /learn lesson)
 * against the user's unified streak and daily/weekly activity counters without
 * creating spaced-repetition review cards.
 */
export async function recordLearningActivity(
  userId: string,
  completedAt: string = new Date().toISOString()
): Promise<void> {
  const learningStateRef = adminDb.collection("user_learning_state").doc(userId)
  const now = new Date()
  const userTimezone = await getUserTimezone(userId)

  await adminDb.runTransaction(async (transaction) => {
    const doc = await transaction.get(learningStateRef)
    const learningState = doc.exists
      ? normalizeLearningStateDoc(doc.data())!
      : ({
          topics: {},
          streak_days: 0,
          ...learningStateMeta(userId, { isNew: true, now }),
        } as UserLearningState)

    const newStreakDays = advanceStreak(
      learningState.streak_days,
      learningState.last_session_at,
      userTimezone,
      now
    )
    const longestStreakDays = Math.max(learningState.longest_streak_days || 0, newStreakDays)
    const activityDate = getDateInTimezone(completedAt, userTimezone)
    const dailyActivityCounts = recordDailyActivityCount(
      learningState.daily_activity_counts,
      completedAt,
      userTimezone,
      now
    )

    if (doc.exists) {
      transaction.update(learningStateRef, {
        last_session_at: completedAt,
        last_session_date: activityDate,
        streak_days: newStreakDays,
        longest_streak_days: longestStreakDays,
        daily_activity_counts: dailyActivityCounts,
        ...learningStateMeta(userId, { isNew: false, now }),
      })
    } else {
      transaction.set(learningStateRef, {
        ...learningState,
        last_session_at: completedAt,
        last_session_date: activityDate,
        streak_days: newStreakDays,
        longest_streak_days: longestStreakDays,
        daily_activity_counts: dailyActivityCounts,
      })
    }
  })
}

/**
 * Get user's learning state
 */
export async function getUserLearningState(userId: string): Promise<UserLearningState | null> {
  const doc = await adminDb.collection("user_learning_state").doc(userId).get()

  if (!doc.exists) {
    return null
  }

  // Tolerant read: coalesce legacy camelCase identity/timestamp fields.
  return normalizeLearningStateDoc(doc.data())
}

/**
 * Get topics that are due for review
 */
export async function getTopicsDueForReview(userId: string): Promise<TopicLearningState[]> {
  const learningState = await getUserLearningState(userId)

  if (!learningState) {
    return []
  }

  const now = new Date()
  const dueTopics: TopicLearningState[] = []

  for (const topicId in learningState.topics) {
    const topic = learningState.topics[topicId]
    const nextReviewAt = new Date(topic.next_review_at)

    if (nextReviewAt <= now) {
      dueTopics.push(topic)
    }
  }

  // Sort by most overdue first
  return dueTopics.sort((a, b) => {
    return new Date(a.next_review_at).getTime() - new Date(b.next_review_at).getTime()
  })
}

/**
 * Get user's current streak
 */
export async function getUserStreak(userId: string): Promise<number> {
  const learningState = await getUserLearningState(userId)
  return learningState?.streak_days || 0
}

/**
 * Reset daily email counter (call at midnight)
 */
export async function resetDailyEmailCounters(): Promise<void> {
  // Get all profiles with emails sent today > 0
  const profilesSnap = await adminDb.collection("profiles").where("emails_sent_today", ">", 0).get()

  const batch = adminDb.batch()

  profilesSnap.docs.forEach((doc) => {
    batch.update(doc.ref, { emails_sent_today: 0 })
  })

  await batch.commit()
}

/**
 * Update user's longest streak if current streak exceeds it
 */
export async function updateLongestStreak(userId: string): Promise<void> {
  const learningState = await getUserLearningState(userId)

  if (!learningState) return

  const currentStreak = learningState.streak_days || 0
  const longestStreak = (learningState as any).longest_streak_days || 0

  if (currentStreak > longestStreak) {
    await adminDb.collection("user_learning_state").doc(userId).update({
      longest_streak_days: currentStreak,
      updated_at: new Date().toISOString(),
    })
  }
}

/**
 * Complete session and update both topic-level and problem-level mastery
 * This is the main entry point for recording completed practice sessions
 *
 * IMPORTANT: This also records research events for A/B testing analytics
 */
export async function completeSessionWithMastery(
  userId: string,
  sessionData: {
    scenarioId: string
    title: string
    pattern: DSAPattern
    difficulty: Difficulty
    performanceScore: number // Full interview score (includes communication)
    masteryScore?: number // Technical-only score for spaced repetition
    timeSpentMinutes?: number
    hintsUsed?: number
    completedAt?: string
  }
): Promise<{
  nextReviewAt: string
  intervalDays: number
  masteryLevel: string
  streakDays: number
}> {
  const completedAt = sessionData.completedAt || new Date().toISOString()

  // Update topic-level learning state (legacy)
  await updateLearningStateAfterSession(userId, {
    topic: sessionData.title,
    scenarioId: sessionData.scenarioId,
    pattern: sessionData.pattern,
    performanceScore: sessionData.performanceScore,
    completedAt,
  })

  // Update problem-level mastery
  const { initializeProblemMasteryFromSession, updateProblemMastery } =
    await import("./spaced-repetition/scheduler")
  const { mapScoreToQuality } = await import("./spaced-repetition/sm2-algorithm")
  // Route repeat reviews through the algorithm router (SM-2 OR FSRS per the user's
  // assignment), not SM-2 directly. Previously this path hardcoded SM-2, so an
  // FSRS-assigned user was scheduled with FSRS only on a problem's first attempt
  // and silently fell back to SM-2 on every later review.
  const {
    recordReviewEvent,
    getUserAlgorithm,
    calculateNextReview,
    reconstructState,
    prepareStateForStorage,
    estimateRetentionForAlgorithm,
  } = await import("./spaced-repetition")

  // Check if problem mastery exists. The document ID is the scenario ID (see the
  // scheduler writers), so read that one document directly instead of scanning
  // the user's entire problem_mastery collection just to find it.
  const masteryDoc = await adminDb
    .collection("problem_mastery")
    .doc(userId)
    .collection("problems")
    .doc(sessionData.scenarioId)
    .get()
  const existingMastery = masteryDoc.exists ? (masteryDoc.data() as ProblemMastery) : undefined

  let masteryResult
  const now = new Date()

  if (existingMastery) {
    // Calculate new interval using enhanced SM-2
    const learningState = await getUserLearningState(userId)
    const streakDays = learningState?.streak_days || 0

    const lastReviewAt = new Date(existingMastery.last_reviewed_at)
    const nextReviewAt = new Date(existingMastery.next_review_at)
    const hoursSinceLastReview = (now.getTime() - lastReviewAt.getTime()) / (1000 * 60 * 60)
    const daysSinceLastReview = Math.floor(hoursSinceLastReview / 24)
    const daysUntilDue = Math.floor(
      (nextReviewAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    )
    const daysOverdue =
      nextReviewAt < now
        ? Math.floor((now.getTime() - nextReviewAt.getTime()) / (1000 * 60 * 60 * 24))
        : 0
    const isEarlyReview = nextReviewAt > now

    // HYBRID REVIEW CATEGORIZATION SYSTEM
    // Distinguishes between massed practice, early practice, and legitimate SR reviews
    // Based on: Bjork (1994) desirable difficulties, Ebbinghaus (1885) spacing effect

    // 1. MASSED PRACTICE: < 12 hours since last review
    // Cramming doesn't improve long-term retention
    // BUT: If problem was due/overdue, always run full SR algorithm to update schedule
    const isMassedPractice = hoursSinceLastReview < 12
    const wasDueOrOverdue = daysUntilDue <= 0 || daysOverdue > 0

    if (isMassedPractice && !wasDueOrOverdue) {
      logger.info("Massed practice detected (early) - updating score only, not interval", {
        userId,
        problemId: sessionData.scenarioId,
        hoursSinceLastReview: hoursSinceLastReview.toFixed(2),
        lastReviewAt: lastReviewAt.toISOString(),
        daysUntilDue,
      })

      // Update scores: performance_score for history/average, last_score for display
      // last_score should be the technical/mastery score (what user sees in practice page)
      masteryResult = await updateProblemMastery(userId, sessionData.scenarioId, {
        performance_score: sessionData.performanceScore,
        last_score: sessionData.masteryScore ?? sessionData.performanceScore, // Technical score for display
        time_spent_minutes: sessionData.timeSpentMinutes,
        hints_used: sessionData.hintsUsed,
        increment_review_count: false, // Not a valid SR review
      })

      return {
        nextReviewAt: existingMastery.next_review_at,
        intervalDays: existingMastery.interval_days,
        masteryLevel: existingMastery.mastery_level,
        streakDays,
      }
    }

    // If massed practice but problem was due, log it and continue to full SR algorithm
    if (isMassedPractice && wasDueOrOverdue) {
      logger.info("Massed practice detected but problem was due - proceeding with full SR update", {
        userId,
        problemId: sessionData.scenarioId,
        hoursSinceLastReview: hoursSinceLastReview.toFixed(2),
        daysUntilDue,
        daysOverdue,
      })
    }

    // 2. EARLY PRACTICE: More than 3 days before due date
    // User practicing from interview section, not scheduled SR review
    const isEarlyPractice = daysUntilDue > 3
    const scoreForSR = sessionData.masteryScore ?? sessionData.performanceScore

    if (isEarlyPractice) {
      logger.info("Early practice session detected", {
        userId,
        problemId: sessionData.scenarioId,
        daysUntilDue,
        score: scoreForSR,
        originalInterval: existingMastery.interval_days,
      })

      // Safety mechanism: Low score early indicates potential forgetting
      if (scoreForSR < 60) {
        logger.warn("Early practice with low score - resetting interval for safety", {
          score: scoreForSR,
          originalInterval: existingMastery.interval_days,
          action: "Will calculate new shorter interval",
        })
        // Fall through to full SR algorithm (will shorten interval)
      } else {
        // High score on early practice = preserve SR schedule
        // User just wants to practice, not disrupt spaced repetition
        logger.info("Early practice with high score - preserving SR schedule", {
          score: scoreForSR,
          preservedInterval: existingMastery.interval_days,
          nextReview: existingMastery.next_review_at,
          reason: "High performance, not at forgetting threshold yet",
        })

        masteryResult = await updateProblemMastery(userId, sessionData.scenarioId, {
          performance_score: sessionData.performanceScore,
          last_score: scoreForSR, // Technical/mastery score for display in practice page
          time_spent_minutes: sessionData.timeSpentMinutes,
          hints_used: sessionData.hintsUsed,
          increment_review_count: false, // Practice session, not SR review
        })

        return {
          nextReviewAt: existingMastery.next_review_at,
          intervalDays: existingMastery.interval_days,
          masteryLevel: existingMastery.mastery_level,
          streakDays,
        }
      }
    }

    // 3. LEGITIMATE REVIEW: Within due window or overdue
    // Run the full spaced repetition algorithm via the router so the schedule uses
    // the user's assigned algorithm (SM-2 or FSRS), not SM-2 unconditionally.
    const userAlgorithm = await getUserAlgorithm(userId)

    logger.info("Legitimate SR review - running full algorithm", {
      userId,
      problemId: sessionData.scenarioId,
      algorithm: userAlgorithm,
      daysUntilDue,
      daysOverdue,
      reviewType: daysOverdue > 0 ? "overdue" : isEarlyReview ? "slightly-early" : "on-time",
    })

    // Reconstruct the stored algorithm state. FSRS fields MUST be passed or the card
    // is rebuilt from defaults (difficulty=5, stability=interval) and the learned
    // difficulty/stability/lapses are lost on every review — mirrors the /complete route.
    const currentState = reconstructState(userAlgorithm, {
      interval_days: existingMastery.interval_days,
      next_review_at: existingMastery.next_review_at,
      review_count: existingMastery.review_count,
      mastery_level: existingMastery.mastery_level as SpacedRepetitionMasteryLevel,
      confidence: existingMastery.confidence,
      ease_factor: existingMastery.ease_factor,
      last_reviewed_at: existingMastery.last_reviewed_at,
      scores_history: existingMastery.scores_history,
      fsrs_difficulty: existingMastery.fsrs_difficulty,
      fsrs_stability: existingMastery.fsrs_stability,
      fsrs_state: existingMastery.fsrs_state,
      fsrs_lapses: existingMastery.fsrs_lapses,
    })

    const predictedRetention = estimateRetentionForAlgorithm(
      userAlgorithm,
      currentState,
      daysSinceLastReview
    )

    const reviewResult = await calculateNextReview(userId, currentState, {
      performance_score: sessionData.performanceScore,
      mastery_score: scoreForSR, // Code-focused score for SR calculations
      time_spent_minutes: sessionData.timeSpentMinutes || 0,
      hints_used: sessionData.hintsUsed || 0,
      problem_difficulty: sessionData.difficulty,
      is_early_review: isEarlyReview,
      days_overdue: daysOverdue,
      streak_days: streakDays,
    })

    // Persist the algorithm-computed schedule (SM-2 ease_factor, or the FSRS card
    // fields). review_count is dropped here and incremented atomically below.
    const storageData = prepareStateForStorage({
      algorithm: reviewResult.algorithm,
      interval_days: reviewResult.next_interval_days,
      next_review_at: reviewResult.next_review_at,
      review_count: existingMastery.review_count + 1,
      mastery_level: reviewResult.mastery_level,
      confidence: reviewResult.confidence,
      ease_factor: reviewResult.ease_factor,
      fsrs_state: reviewResult.fsrs_state,
    })
    const { review_count: _reviewCount, ...storageDataWithoutCount } = storageData as Record<
      string,
      unknown
    >

    masteryResult = await updateProblemMastery(userId, sessionData.scenarioId, {
      performance_score: sessionData.performanceScore,
      last_score: scoreForSR, // Technical/mastery score for display in practice page
      time_spent_minutes: sessionData.timeSpentMinutes,
      hints_used: sessionData.hintsUsed,
      increment_review_count: true, // Atomic increment (mirrors the /complete route)
      ...storageDataWithoutCount,
    })

    // Record research event for A/B testing analytics
    // This populates the research dashboard with real user data
    try {
      await recordReviewEvent({
        userId,
        problemId: sessionData.scenarioId,
        scenarioId: sessionData.scenarioId,
        pattern: sessionData.pattern,
        difficulty: sessionData.difficulty,
        score: sessionData.performanceScore, // Full interview score
        masteryScore: scoreForSR, // Code-focused score for research comparison
        qualityRating: reviewResult.quality_rating,
        timeSpentMinutes: sessionData.timeSpentMinutes || 0,
        hintsUsed: sessionData.hintsUsed || 0,
        preReviewState: {
          intervalDays: existingMastery.interval_days,
          daysSinceLastReview,
          daysOverdue,
          easeFactor: existingMastery.ease_factor,
          stability: currentState.fsrs_state?.stability,
          predictedRetention,
          masteryLevel: existingMastery.mastery_level as SpacedRepetitionMasteryLevel,
        },
        postReviewState: {
          newIntervalDays: reviewResult.next_interval_days,
          newEaseFactor: reviewResult.ease_factor,
          newStability: reviewResult.fsrs_state?.stability,
          masteryLevel: reviewResult.mastery_level,
        },
        isEarlyReview,
        isFirstReview: false,
        sessionNumber: existingMastery.review_count + 1,
      })
    } catch (error) {
      // Don't fail session completion if research tracking fails
      console.error("[Learning State] Failed to record research event:", error)
    }
  } else {
    // Initialize new problem mastery
    // performance_score goes to history/average, mastery_score goes to last_score for display
    const scoreForSR = sessionData.masteryScore ?? sessionData.performanceScore

    masteryResult = await initializeProblemMasteryFromSession(userId, {
      scenario_id: sessionData.scenarioId,
      title: sessionData.title,
      pattern: sessionData.pattern,
      difficulty: sessionData.difficulty,
      performance_score: sessionData.performanceScore,
      mastery_score: scoreForSR, // Technical score for last_score display in practice page
      time_spent_minutes: sessionData.timeSpentMinutes,
      hints_used: sessionData.hintsUsed,
    })

    // Record research event for first review
    try {
      const qualityRating = mapScoreToQuality(scoreForSR) // Use mastery score for SR quality rating

      await recordReviewEvent({
        userId,
        problemId: sessionData.scenarioId,
        scenarioId: sessionData.scenarioId,
        pattern: sessionData.pattern,
        difficulty: sessionData.difficulty,
        score: sessionData.performanceScore, // Full interview score
        masteryScore: sessionData.masteryScore ?? sessionData.performanceScore, // Use actual mastery score when available
        qualityRating,
        timeSpentMinutes: sessionData.timeSpentMinutes || 0,
        hintsUsed: sessionData.hintsUsed || 0,
        preReviewState: {
          intervalDays: 0,
          daysSinceLastReview: 0,
          daysOverdue: 0,
          predictedRetention: 0,
          masteryLevel: "new",
        },
        postReviewState: {
          newIntervalDays: masteryResult.interval_days,
          newEaseFactor: masteryResult.ease_factor,
          masteryLevel: masteryResult.mastery_level as any,
        },
        isEarlyReview: false,
        isFirstReview: true,
        sessionNumber: 1,
      })
    } catch (error) {
      console.error("[Learning State] Failed to record first review research event:", error)
    }
  }

  // Learner model: if this card had a pending challenge, THIS review is its
  // verification — record whether the learner's dispute held up.
  //
  // This is the choke point both families /knowledge renders flow through: DSA via
  // app/api/generate-feedback/route.ts and Case Labs via lib/labs/case-lab-mastery.ts.
  // Without it, `resolveVerificationForReview` was reachable only from
  // /api/spaced-repetition/complete, which only the SYSTEM DESIGN feedback path
  // calls — so for every other card a challenge stayed "pending_verification"
  // forever. The dialog promised "a quick verification review is scheduled — if
  // you're right, the correction sticks" about a check nothing would ever perform,
  // and the study's key dependent variable was silently never collected.
  //
  // Non-fatal and mirrors the shape at complete/route.ts: a failure here must never
  // cost the user their completed session.
  try {
    const { resolveVerificationForReview } = await import("./learner-model/verification")
    await resolveVerificationForReview(userId, sessionData.scenarioId, {
      masteryScore: sessionData.masteryScore ?? sessionData.performanceScore,
      reviewedAt: completedAt,
    })
  } catch (verificationError) {
    console.error("[Learning State] Failed to resolve challenge verification:", verificationError)
  }

  // Update longest streak
  await updateLongestStreak(userId)

  // Invalidate behavioral profile cache (will recompute on next request)
  invalidateBehavioralProfileCache(userId).catch(() => {
    // Best-effort cache invalidation
  })

  // Get updated streak
  const updatedLearningState = await getUserLearningState(userId)

  return {
    nextReviewAt: masteryResult.next_review_at,
    intervalDays: masteryResult.interval_days,
    masteryLevel: masteryResult.mastery_level,
    streakDays: updatedLearningState?.streak_days || 1,
  }
}
