import "server-only"

import { adminDb } from "@/lib/firebase-admin"
import { getUserQuota } from "@/lib/quota-enforcement"
import { syncSubscriptionFromStripe } from "@/lib/stripe-helpers"
import { normalizeLearningStateDoc } from "@/lib/learning-state"
import { reconcileStreak, summarizePracticeActivity } from "@/lib/spaced-repetition/streak"
import { DEFAULT_TIMEZONE } from "@/lib/email/timezone"
import type { Profile } from "@/lib/types"
import type { AccountOverviewResponse } from "./overview"
import { logger } from "@/lib/logger"

const DEFAULT_DAILY_GOAL = 1
const DEFAULT_WEEKLY_GOAL = 3

function needsSubscriptionReconciliation(profile: Profile): boolean {
  return (
    profile.subscription_tier === "free" &&
    Boolean(profile.stripe_customer_id || profile.stripe_subscription_id)
  )
}

/**
 * Builds the subscription and quota snapshot shown in signed-in account surfaces.
 *
 * Stripe remains the payment authority, but Firestore is the entitlement record.
 * A Free profile that already has a Stripe link is reconciled before its quota is
 * resolved so the two values cannot describe different billing states.
 */
export async function getAccountOverview(userId: string): Promise<AccountOverviewResponse> {
  try {
    const profileSnapshot = await adminDb.collection("profiles").doc(userId).get()
    if (!profileSnapshot.exists) {
      return {
        status: "missing_profile",
        message: "We couldn't find your account profile. Please try again shortly.",
      }
    }

    let profile = profileSnapshot.data() as Profile
    if (needsSubscriptionReconciliation(profile)) {
      const reconciledProfile = await syncSubscriptionFromStripe(userId)
      if (reconciledProfile) profile = reconciledProfile
    }

    const [quota, learningStateSnapshot] = await Promise.all([
      getUserQuota(userId, profile),
      adminDb
        .collection("user_learning_state")
        .doc(userId)
        .get()
        .catch((error) => {
          logger.warn("Account overview learning state lookup failed", { userId, error })
          return null
        }),
    ])
    if (!quota) {
      logger.error("Account overview quota lookup failed", { userId })
      return {
        status: "unavailable",
        message: "We couldn't load your current session allowance. Please try again.",
      }
    }

    const learningState = learningStateSnapshot?.exists
      ? normalizeLearningStateDoc(learningStateSnapshot.data())
      : null
    const timezone = profile.notification_preferences?.timezone || DEFAULT_TIMEZONE
    const streakDays = reconcileStreak(
      learningState?.streak_days,
      learningState?.last_session_at,
      timezone
    )
    const longestStreakDays = Math.max(learningState?.longest_streak_days || 0, streakDays)
    const { todayCount, weeklyCount } = summarizePracticeActivity(
      learningState?.daily_activity_counts,
      learningState?.last_session_at,
      timezone
    )
    const dailyGoal = Math.max(1, learningState?.daily_goal || DEFAULT_DAILY_GOAL)
    const weeklyGoal = Math.max(1, profile.weekly_goal || DEFAULT_WEEKLY_GOAL)

    return {
      status: "ready",
      overview: {
        profile,
        usage: {
          used: quota.sessionsUsed,
          limit: quota.sessionsLimit,
          allowed: quota.sessionsUsed < quota.sessionsLimit || quota.freeOpensRemaining > 0,
          periodEnd: quota.periodEnd,
          freeOpensRemaining: quota.freeOpensRemaining,
        },
        practice: {
          streakDays,
          longestStreakDays,
          todayCount,
          dailyGoal,
          weeklyCount,
          weeklyGoal,
          practicedToday: todayCount > 0,
          lastActivityAt: learningState?.last_session_at ?? null,
        },
      },
    }
  } catch (error) {
    logger.error("Account overview lookup failed", { userId, error })
    return {
      status: "unavailable",
      message: "We couldn't load your account details. Please try again.",
    }
  }
}
