"use client"

import { useEffect, useRef, useState } from "react"
import { fetchDesignAnswer, saveDesignAnswer } from "@/lib/tutorials/design-answers-client"
import type { DesignExercise } from "@/lib/tutorials/types"

/**
 * A System Design lesson's written answers: the server copy, a local draft that survives a reload
 * or a failed save, and the load/save states the answer panel shows.
 *
 * The server answer is primary. A local draft wins only while it differs from what was saved, and a
 * load that finishes after the learner started typing never overwrites what they typed.
 */
const draftStorageKey = (exerciseId: string) => `cs_sd_draft_${exerciseId}`

function readLocalDraft(exerciseId: string): string | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(draftStorageKey(exerciseId))
    return raw && raw.trim().length > 0 ? raw : null
  } catch {
    return null
  }
}

function writeLocalDraft(exerciseId: string, value: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(draftStorageKey(exerciseId), value)
  } catch {
    // Storage disabled or quota full: server save remains primary.
  }
}

function clearLocalDraft(exerciseId: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(draftStorageKey(exerciseId))
  } catch {
    // Ignore cleanup errors.
  }
}

export function useDesignAnswers({
  lessonId,
  applyExercise,
  practiceExercise,
  activeExercise,
}: {
  lessonId: string
  applyExercise: DesignExercise
  practiceExercise: DesignExercise
  /** The exercise on screen; its answer is (re)loaded whenever it changes. */
  activeExercise: DesignExercise
}) {
  const [answerByExercise, setAnswerByExercise] = useState<Record<string, string>>({
    [applyExercise.id]: applyExercise.starterAnswer ?? "",
  })
  const [savedAnswerByExercise, setSavedAnswerByExercise] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loadNonce, setLoadNonce] = useState(0)
  const [saveError, setSaveError] = useState<string | null>(null)
  const touched = useRef(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    setSaveError(null)
    touched.current = false
    fetchDesignAnswer(activeExercise.id)
      .then((saved) => {
        if (cancelled) return
        const localDraft = readLocalDraft(activeExercise.id)
        if (saved) {
          setSavedAnswerByExercise((prev) => ({ ...prev, [activeExercise.id]: saved.answer }))
          if (!touched.current) {
            setAnswerByExercise((prev) => ({
              ...prev,
              [activeExercise.id]: localDraft ?? saved.answer,
            }))
          }
        } else if (!touched.current) {
          setAnswerByExercise((prev) => ({
            ...prev,
            [activeExercise.id]:
              localDraft ?? prev[activeExercise.id] ?? activeExercise.starterAnswer ?? "",
          }))
        }
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setLoading(false)
        setLoadError(
          "Could not load your saved design answer. Retry before editing so we don't overwrite a previous draft."
        )
      })
    return () => {
      cancelled = true
    }
  }, [activeExercise.id, activeExercise.starterAnswer, loadNonce])

  // Prefetch Practice's saved status alongside Apply so the `Push harder (saved)` badge appears
  // immediately on lesson revisit without waiting for a tab click.
  useEffect(() => {
    let cancelled = false
    fetchDesignAnswer(practiceExercise.id)
      .then((saved) => {
        if (!cancelled && saved) {
          setSavedAnswerByExercise((prev) =>
            prev[practiceExercise.id] !== undefined
              ? prev
              : { ...prev, [practiceExercise.id]: saved.answer }
          )
        }
      })
      .catch(() => {
        // Non-blocking prefetch; switching to Push harder handles errors explicitly.
      })
    return () => {
      cancelled = true
    }
  }, [practiceExercise.id])

  const setAnswer = (exerciseId: string, value: string) => {
    touched.current = true
    setSaveError(null)
    if (value.trim().length === 0 || value === savedAnswerByExercise[exerciseId]) {
      clearLocalDraft(exerciseId)
    } else {
      writeLocalDraft(exerciseId, value)
    }
    setAnswerByExercise((prev) => ({ ...prev, [exerciseId]: value }))
  }

  /** Save the on-screen answer. Resolves false (with `saveError` set) when the server refused. */
  const save = async (text: string): Promise<boolean> => {
    setSaveError(null)
    const saved = await saveDesignAnswer({
      exerciseId: activeExercise.id,
      lessonId,
      answer: text,
    })
    if (!saved) {
      setSaveError("Could not save to the server. Your draft is safe locally. Try Save again.")
      return false
    }
    clearLocalDraft(activeExercise.id)
    setSavedAnswerByExercise((prev) => ({ ...prev, [activeExercise.id]: saved.answer }))
    return true
  }

  return {
    answerFor: (exercise: DesignExercise) =>
      answerByExercise[exercise.id] ?? exercise.starterAnswer ?? "",
    setAnswer,
    save,
    isSaved: (exerciseId: string) => savedAnswerByExercise[exerciseId] !== undefined,
    savedAnswerFor: (exerciseId: string) => savedAnswerByExercise[exerciseId],
    loading,
    loadError,
    retryLoad: () => setLoadNonce((n) => n + 1),
    saveError,
  }
}
