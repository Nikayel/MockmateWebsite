"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth-context"
import {
  buildLessonCompletionInput,
  fetchAllProgress,
  saveLessonProgress,
  saveLessonProgressBatch,
} from "@/lib/tutorials/progress-client"
import type { TutorialLevelId } from "@/lib/tutorials/types"

export interface LessonCompletionTarget {
  lessonId: string
  levelId: TutorialLevelId
}

/**
 * Shared client cache & lightweight pub-sub keyed by uid ("__local__" when signed out).
 * Keeps sibling components (hero ring, roadmap cards, slide-over sheet, command palette,
 * and level index) instantaneously in sync on 1-click checkoffs without duplicate fetches.
 */
const CACHE_TTL_MS = 10_000
const LOCAL_STORAGE_KEY = "codesparring.learn.localCompleted.v1"
const LOCAL_KEY = "__local__"

let cachedKey: string | null = null
let cachedSet: Set<string> | null = null
let cachedAt = 0
let inflight: Promise<Set<string>> | null = null

const listeners = new Set<(next: Set<string>) => void>()

function emit(next: Set<string>) {
  cachedSet = next
  cachedAt = Date.now()
  for (const listener of listeners) listener(next)
}

function readLocalCompleted(): Set<string> {
  if (typeof window === "undefined") return new Set()
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((item): item is string => typeof item === "string"))
  } catch {
    return new Set()
  }
}

function writeLocalCompleted(ids: ReadonlySet<string>) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(Array.from(ids)))
  } catch {
    // Private browsing or quota limits — keep in-memory state working cleanly.
  }
}

function loadCompleted(uid: string): Promise<Set<string>> {
  const now = Date.now()
  if (cachedKey === uid && cachedSet && now - cachedAt < CACHE_TTL_MS) {
    return Promise.resolve(cachedSet)
  }
  if (cachedKey === uid && inflight) return inflight

  cachedKey = uid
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

/** Notify the shared cache after an external completion save (e.g. LessonWorkspace autosave). */
export function notifyLessonCompletedChange(lessonId: string, completed: boolean) {
  const base = cachedSet ? new Set(cachedSet) : new Set<string>()
  if (completed) base.add(lessonId)
  else base.delete(lessonId)
  if (cachedKey === LOCAL_KEY) writeLocalCompleted(base)
  emit(base)
}

/** Test-only reset to prevent cross-test module cache leakage. */
export function resetCompletedLessonsCacheForTest() {
  cachedKey = null
  cachedSet = null
  cachedAt = 0
  inflight = null
  listeners.clear()
}

/**
 * The set of the current user's completed lesson ids, hydrated once from saved progress
 * (or local browser storage when signed out). Stays empty during SSR so hydration never shifts.
 */
export function useCompletedLessons(): Set<string> {
  const { user, initialized } = useAuth()
  const [completed, setCompleted] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    listeners.add(setCompleted)
    return () => {
      listeners.delete(setCompleted)
    }
  }, [])

  useEffect(() => {
    if (!initialized) return
    if (!user) {
      cachedKey = LOCAL_KEY
      const local = readLocalCompleted()
      cachedSet = local
      cachedAt = Date.now()
      setCompleted(local)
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

/**
 * Direct-manipulation completion controller for `/learn` roadmaps, sheets, and workspaces.
 * Supports 1-click single toggles, batch "Already know all" toggles, optimistic progress rings,
 * server rollback on error, local persistence when signed out, and 5-second Undo toasts.
 */
export function useLessonCompletion() {
  const { user, initialized } = useAuth()
  const completed = useCompletedLessons()
  const signedIn = initialized && Boolean(user)

  const persistTargets = useCallback(
    async (
      targets: readonly LessonCompletionTarget[],
      nextSet: ReadonlySet<string>
    ): Promise<boolean> => {
      if (!signedIn) {
        writeLocalCompleted(nextSet)
        return true
      }
      if (targets.length === 0) return true
      if (targets.length === 1) {
        const target = targets[0]!
        const saved = await saveLessonProgress(
          buildLessonCompletionInput(target.lessonId, target.levelId, nextSet.has(target.lessonId))
        )
        return saved !== null
      }
      // Chunk defensively if a caller ever passes >50 lessons.
      const payloads = targets.map((target) =>
        buildLessonCompletionInput(target.lessonId, target.levelId, nextSet.has(target.lessonId))
      )
      for (let i = 0; i < payloads.length; i += 50) {
        const saved = await saveLessonProgressBatch(payloads.slice(i, i + 50))
        if (saved === null) return false
      }
      return true
    },
    [signedIn]
  )

  const applyWithUndo = useCallback(
    async (
      targets: readonly LessonCompletionTarget[],
      markCompleted: boolean,
      toastMessage: string
    ) => {
      if (targets.length === 0) return
      const previous = new Set(cachedSet ?? completed)
      const next = new Set(previous)
      for (const t of targets) {
        if (markCompleted) next.add(t.lessonId)
        else next.delete(t.lessonId)
      }

      emit(next)
      const ok = await persistTargets(targets, next)
      if (!ok) {
        emit(previous)
        toast.error("Couldn't save progress. Please try again.", { position: "bottom-center" })
        return
      }

      toast(toastMessage, {
        id: "learn-completion-undo",
        position: "bottom-center",
        duration: 5000,
        style: {
          background: "var(--card)",
          color: "var(--foreground)",
          border: "1px solid var(--border)",
          opacity: 1,
        },
        description: signedIn ? undefined : "Saved on this browser · Sign in to sync",
        action: {
          label: "Undo",
          onClick: () => {
            const restored = new Set(cachedSet ?? next)
            for (const t of targets) {
              if (previous.has(t.lessonId)) restored.add(t.lessonId)
              else restored.delete(t.lessonId)
            }
            emit(restored)
            void persistTargets(targets, restored)
          },
        },
      })
    },
    [completed, persistTargets, signedIn]
  )

  const toggleLesson = useCallback(
    (target: LessonCompletionTarget, title?: string) => {
      const current = cachedSet ?? completed
      const willComplete = !current.has(target.lessonId)
      const label = title ? `"${title}"` : "lesson"
      void applyWithUndo(
        [target],
        willComplete,
        willComplete ? `Marked ${label} done` : `Unmarked ${label}`
      )
    },
    [applyWithUndo, completed]
  )

  const setLessonsCompleted = useCallback(
    (targets: readonly LessonCompletionTarget[], markCompleted: boolean, label: string) => {
      if (targets.length === 0) return
      const msg = markCompleted
        ? `Marked ${label} as known (${targets.length})`
        : `Reset ${label} (${targets.length})`
      void applyWithUndo(targets, markCompleted, msg)
    },
    [applyWithUndo]
  )

  return {
    completed,
    signedIn,
    hasLocalOnlyProgress: !signedIn && completed.size > 0,
    toggleLesson,
    setLessonsCompleted,
  }
}
