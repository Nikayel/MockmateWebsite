import { isSkipReason, type SkipReasonId } from "./debugging-path"

/**
 * Per-browser path state. Signed-in completions come from interview_sessions; this adds the two
 * things nothing else stores: skips, and rounds a guest finished (guests have no completion list).
 * Browser storage can be missing or throw (private windows, blocked site data), so every read
 * falls back to empty and every write is best effort.
 */
const STORAGE_KEY = "codesparring:debugging-path:v1"

interface StoredPath {
  skips: Record<string, SkipReasonId>
  finished: string[]
}

const EMPTY: StoredPath = { skips: {}, finished: [] }

export function readPathState(): StoredPath {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<StoredPath>
    const skips: Record<string, SkipReasonId> = {}
    for (const [key, reason] of Object.entries(parsed.skips ?? {})) {
      if (isSkipReason(reason)) skips[key] = reason
    }
    const finished = Array.isArray(parsed.finished)
      ? parsed.finished.filter((id): id is string => typeof id === "string")
      : []
    return { skips, finished }
  } catch {
    return EMPTY
  }
}

function writePathState(next: StoredPath) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Best effort: the path still renders from the signed-in completion list.
  }
}

export function saveSkip(key: string, reason: SkipReasonId): StoredPath {
  const state = readPathState()
  const next = { ...state, skips: { ...state.skips, [key]: reason } }
  writePathState(next)
  return next
}

export function clearSkip(key: string): StoredPath {
  const state = readPathState()
  const skips = { ...state.skips }
  delete skips[key]
  const next = { ...state, skips }
  writePathState(next)
  return next
}

/** Called when a round's feedback is generated, signed in or not. */
export function rememberRoundFinished(scenarioId: string) {
  if (typeof window === "undefined") return
  const state = readPathState()
  if (state.finished.includes(scenarioId)) return
  writePathState({ ...state, finished: [...state.finished, scenarioId].slice(-200) })
}
