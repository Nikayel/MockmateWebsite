"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react"
import {
  SYSTEM_DESIGN_TRACKS,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"
import type { LearnNavTree } from "@/lib/tutorials/learn-nav-types"

interface LearnNavContextValue {
  navTree: LearnNavTree | null
  trackId: SystemDesignTrackId
  setTrackId: (next: SystemDesignTrackId) => void
  savedOnly: boolean
  setSavedOnly: (next: boolean) => void
}

const LearnNavContext = createContext<LearnNavContextValue>({
  navTree: null,
  trackId: "full",
  setTrackId: () => {},
  savedOnly: false,
  setSavedOnly: () => {},
})

/**
 * Provides the build-time course navigation tree once per course layout (`app/learn/{course}/layout.tsx`)
 * so navigating across lessons never re-serializes the full sidebar manifest, while preserving
 * the active `?track=` filter and Saved-only toggle across client transitions.
 */
export function LearnNavProvider({
  navTree,
  children,
}: {
  navTree: LearnNavTree
  children: ReactNode
}) {
  const [trackId, setTrackIdState] = useState<SystemDesignTrackId>("full")
  const [savedOnly, setSavedOnly] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const param = new URLSearchParams(window.location.search).get("track")
    if (param && SYSTEM_DESIGN_TRACKS.some((t) => t.id === param)) {
      setTrackIdState(param as SystemDesignTrackId)
    }
  }, [])

  const setTrackId = useCallback((next: SystemDesignTrackId) => {
    setTrackIdState(next)
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      if (next === "full") url.searchParams.delete("track")
      else url.searchParams.set("track", next)
      window.history.replaceState({}, "", url.toString())
    }
  }, [])

  const value = useMemo<LearnNavContextValue>(
    () => ({ navTree, trackId, setTrackId, savedOnly, setSavedOnly }),
    [navTree, trackId, setTrackId, savedOnly]
  )

  return <LearnNavContext.Provider value={value}>{children}</LearnNavContext.Provider>
}

export function useLearnNav() {
  return useContext(LearnNavContext)
}
