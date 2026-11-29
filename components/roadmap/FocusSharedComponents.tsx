"use client"

import { Check, Star } from "lucide-react"
import { DailyPlan } from "@/lib/data/company-questions/types"
import { cn } from "@/lib/utils"

interface DifficultyBadgeProps {
  difficulty: "easy" | "medium" | "hard"
  small?: boolean
}

export function DifficultyBadge({ difficulty, small = false }: DifficultyBadgeProps) {
  return (
    <span
      className={cn(
        "rounded-full font-medium",
        small ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs",
        difficulty === "easy" && "bg-success/10 text-success",
        difficulty === "medium" && "bg-warning/10 text-warning",
        difficulty === "hard" && "bg-destructive/10 text-destructive"
      )}
    >
      {difficulty}
    </span>
  )
}

interface CompletedQuestionCardProps {
  question: DailyPlan["questions"][0]
}

export function CompletedQuestionCard({ question }: CompletedQuestionCardProps) {
  return (
    <div className="bg-success/50 border-success/50 rounded-lg border p-3">
      <div className="flex items-center gap-3">
        <div className="bg-success flex h-7 w-7 shrink-0 items-center justify-center rounded-lg">
          <Check className="h-4 w-4 text-white" />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-foreground/80 truncate text-sm font-medium">{question.title}</h4>
          <div className="mt-0.5 flex items-center gap-2">
            <DifficultyBadge difficulty={question.difficulty} small />
            {question.score !== undefined && (
              <span className="text-success flex items-center gap-1 text-xs font-medium">
                <Star className="h-3 w-3 fill-current" />
                {question.score}%
              </span>
            )}
            <span className="text-muted-foreground text-xs">{question.estimatedMinutes} min</span>
          </div>
        </div>
      </div>
    </div>
  )
}
