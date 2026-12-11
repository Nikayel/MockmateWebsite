"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

/**
 * Shared client cache & pub-sub for bookmarked ("Saved") Learn lessons and overview guides.
 *
 * Hydrates strictly inside `useEffect` so SSR HTML stays byte-identical across all visitors,
 * keeping public lesson routes 100% CDN-cacheable while syncing instantaneously across the
 * top Save button, curriculum sidebar stars, and Saved filter rail.
 */
const STORAGE_KEY = "codesparring.learn.savedLessons.v1"

let cachedSet: Set<string> | null = null
const listeners = new Set<(next: Set<string>) => void>()

function readStorage(): Set<string> {
  if (typeof window === "undefined") return new Set()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((v): v is string => typeof v === "string"))
  } catch {
    return new Set()
  }
}

function writeStorage(next: ReadonlySet<string>) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)))
  } catch {
    // Private browsing or storage quota limits — keep in-memory state working cleanly.
  }
}

function emit(next: Set<string>) {
  cachedSet = next
  writeStorage(next)
  for (const listener of listeners) listener(next)
}

/** Test-only reset to avoid cross-test cache leakage. */
export function resetSavedLessonsCacheForTest() {
  cachedSet = null
  listeners.clear()
}

export function useSavedLessons() {
  const [saved, setSaved] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    listeners.add(setSaved)
    const initial = cachedSet ?? readStorage()
    cachedSet = initial
    setSaved(new Set(initial))

    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return
      const refreshed = readStorage()
      cachedSet = refreshed
      for (const listener of listeners) listener(new Set(refreshed))
    }
    window.addEventListener("storage", onStorage)
    return () => {
      listeners.delete(setSaved)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  const toggleSaved = useCallback((id: string, title?: string) => {
    const next = new Set(cachedSet ?? readStorage())
    const willSave = !next.has(id)
    if (willSave) next.add(id)
    else next.delete(id)
    emit(next)

    if (title) {
      toast(willSave ? `Saved "${title}"` : `Removed "${title}" from saved`, {
        id: "learn-saved-toast",
        position: "bottom-center",
        duration: 2800,
      })
    }
  }, [])

  return {
    saved,
    isSaved: useCallback((id: string) => saved.has(id), [saved]),
    toggleSaved,
  }
}
