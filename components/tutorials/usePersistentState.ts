"use client"

import { useEffect, useRef, useState } from "react"

/**
 * A `useState` whose value survives reloads via `localStorage`. Hydrates from storage *after* mount
 * (never during render) so server and first client render agree — no hydration mismatch. Best-effort:
 * a disabled/full/blocked storage simply degrades to in-memory state. Used by the Python Executor to
 * keep the editor code, the pasted problem, and the scratchpad across reloads (HANDOFF §4).
 */
export function usePersistentState(
  key: string,
  initialValue: string
): [string, (value: string) => void] {
  const [value, setValue] = useState(initialValue)
  // Track which key has been hydrated so changing `key` never writes the old key's value into
  // the new key before reading storage for the new key.
  const hydratedKey = useRef<string | null>(null)

  useEffect(() => {
    hydratedKey.current = null
    try {
      const stored = window.localStorage.getItem(key)
      setValue(stored !== null ? stored : initialValue)
    } catch {
      setValue(initialValue)
    }
    hydratedKey.current = key
  }, [key, initialValue])

  useEffect(() => {
    if (hydratedKey.current !== key) return
    try {
      window.localStorage.setItem(key, value)
    } catch {
      // Storage full/blocked — the value still works in memory this session.
    }
  }, [key, value])

  return [value, setValue]
}
