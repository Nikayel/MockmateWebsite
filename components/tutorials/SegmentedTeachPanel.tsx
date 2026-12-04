"use client"

import { TeachPanel } from "./TeachPanel"
import type { TeachSection } from "@/lib/tutorials/types"

/**
 * Thin alias over `TeachPanel` with segmentation enabled. Kept so existing imports and
 * `segmented-teach-panel.test.tsx` stay green while sharing one single micro-beat implementation.
 */
export function SegmentedTeachPanel({
  lessonId,
  teach,
  teachCompleted,
  onContinue,
  continueLabel = "I've got it — let me try",
}: {
  lessonId: string
  teach: TeachSection
  teachCompleted: boolean
  onContinue: () => void
  continueLabel?: string
}) {
  return (
    <TeachPanel
      lessonId={lessonId}
      teach={teach}
      teachCompleted={teachCompleted}
      onContinue={onContinue}
      continueLabel={continueLabel}
    />
  )
}
