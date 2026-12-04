"use client"

import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth-context"
import { fetchAllProgress } from "@/lib/tutorials/progress-client"

/**
 * Short-lived inflight/value cache keyed by uid so sibling components on the same page
 * (e.g., `LevelSelector` + `ResumeLearning`, or `SystemDesignPath` + progress header) share
 * one `GET /api/tutorials/progress` request instead of firing duplicates.
 */
const CACHE_TTL_MS = 10_000
let cachedUid: string | null = null
let cachedSet: Set<string> | null = null
let cachedAt = 0
let inflight: Promise<Set<string>> | null = null

function loadCompleted(uid: string): Promise<Set<string>> {
  const now = Date.now()
  if (cachedUid === uid && cachedSet && now - cachedAt < CACHE_TTL_MS) {
    return Promise.resolve(cachedSet)
  }
  if (cachedUid === uid && inflight) return inflight

  cachedUid = uid
  inflight = fetchAllProgress()
    .then((items) => {
      const set = new Set(
        items.filter((p) => p.lessonStatus === "completed").map((p) => p.lessonId)
      )
      cachedSet = set
      cachedAt = Date.now()
      inflight = null
      return set
    })
    .catch(() => {
      inflight = null
      return new Set<string>()
    })
  return inflight
}

/**
 * The set of the current user's completed lesson ids, hydrated once from saved progress.
 * Stays empty (without hitting the network) when signed out or before auth initializes.
 */
export function useCompletedLessons(): Set<string> {
  const { user, initialized } = useAuth()
  const [completed, setCompleted] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!initialized || !user) {
      setCompleted(new Set())
      return
    }
    let active = true
    loadCompleted(user.id).then((set) => {
      if (active) setCompleted(set)
    })
    return () => {
      active = false
    }
  }, [initialized, user])

  return completed
}
