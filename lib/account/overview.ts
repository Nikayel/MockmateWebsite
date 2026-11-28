import type { Profile } from "@/lib/types"

export interface AccountOverviewUsage {
  used: number
  limit: number
  allowed: boolean
  periodEnd: string
  freeOpensRemaining: number
}

export interface AccountOverviewPractice {
  streakDays: number
  longestStreakDays: number
  todayCount: number
  dailyGoal: number
  weeklyCount: number
  weeklyGoal: number
  practicedToday: boolean
  lastActivityAt: string | null
}

export interface AccountOverview {
  profile: Profile
  usage: AccountOverviewUsage
  practice: AccountOverviewPractice
}

export type AccountOverviewResponse =
  | { status: "ready"; overview: AccountOverview }
  | { status: "missing_profile"; message: string }
  | { status: "unavailable"; message: string }
