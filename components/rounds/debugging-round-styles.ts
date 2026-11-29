import type { DifficultyLevel } from "@/lib/scenarios/types"

export const DIFFICULTY_ORDER: readonly DifficultyLevel[] = ["easy", "medium", "hard"]

export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
}

export const DIFFICULTY_BADGE_CLASSES: Record<DifficultyLevel, string> = {
  easy: "border-success/30 bg-success/10 text-success",
  medium: "border-warning/30 bg-warning/10 text-warning",
  hard: "border-destructive/30 bg-destructive/10 text-destructive",
}
