"use client"

/**
 * Score Info Tooltip
 *
 * Provides helpful "?" icons that explain what each score/metric means.
 * Helps users understand the different scoring systems and mastery levels.
 */

import { HelpCircle } from "lucide-react"
import {
  INTERVIEW_AVERAGE_EXPLANATION,
  TECHNICAL_AVERAGE_EXPLANATION,
} from "@/lib/user-metrics/explanations"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

export type ScoreInfoType =
  | "interviewAverage"
  | "technicalAverage"
  | "overall"
  | "technical"
  | "mastery"
  | "mastered"
  | "reviewing"
  | "learning"
  | "new"
  | "testPassRate"
  | "understanding"
  | "problemSolving"
  | "codeQuality"
  | "communication"
  | "retrievability"

interface ScoreExplanation {
  title: string
  description: string
}

const SCORE_EXPLANATIONS: Record<ScoreInfoType, ScoreExplanation> = {
  interviewAverage: {
    title: "Average Interview Score",
    description: INTERVIEW_AVERAGE_EXPLANATION,
  },
  technicalAverage: {
    title: "Average Technical Score",
    description: TECHNICAL_AVERAGE_EXPLANATION,
  },
  overall: {
    title: "Mock Interview Score",
    description:
      "What you'd likely get in a real FAANG interview. Includes code quality (30%), problem-solving (25%), understanding (25%), and communication (20%). Communication is crucial - a silent optimal solution is a C at best.",
  },
  technical: {
    title: "Technical Score",
    description:
      "Objective coding ability based on measurable metrics: Test Pass Rate (60%), Time Efficiency (25%), and Independence (15%). Excludes communication - pure technical execution. Same as mastery score.",
  },
  mastery: {
    title: "Pattern Mastery",
    description:
      "How well you've learned this problem pattern. Based on correctness (60%), time efficiency (25%), and independence (15%). Higher mastery = longer intervals between reviews in spaced repetition.",
  },
  mastered: {
    title: "Mastered",
    description:
      "You've consistently solved this problem correctly over 21+ days. It's in your long-term memory! We'll check in occasionally to keep it fresh.",
  },
  reviewing: {
    title: "Reviewing",
    description:
      "You know this pattern but need occasional practice. We'll remind you before you forget - typically every 7-20 days.",
  },
  learning: {
    title: "Learning",
    description:
      "You're still building this skill. Practice regularly (every few days) to move it to long-term memory.",
  },
  new: {
    title: "New",
    description: "You haven't practiced this problem yet. Start here to begin building mastery!",
  },
  retrievability: {
    title: "Retrievability",
    description:
      "The system's estimate of the chance you could solve this cold right now, from the FSRS forgetting curve. It decays over time and resets when you review. If it looks wrong to you, you can challenge it on the Knowledge page.",
  },
  testPassRate: {
    title: "Test Pass Rate",
    description:
      "Percentage of test cases your solution passed. This is the primary measure of code correctness and drives your mastery level.",
  },
  understanding: {
    title: "Understanding",
    description:
      "How well you understood the problem before coding. Includes asking clarifying questions and identifying edge cases.",
  },
  problemSolving: {
    title: "Problem-Solving",
    description:
      "Your approach to solving the problem. Considers algorithm selection, optimization thinking, and handling constraints.",
  },
  codeQuality: {
    title: "Code Quality",
    description:
      "How clean, efficient, and maintainable your code is. Includes naming, structure, and following best practices.",
  },
  communication: {
    title: "Communication",
    description:
      "How well you explained your thinking. In real interviews, this is crucial - interviewers want to understand your thought process.",
  },
}

interface ScoreInfoTooltipProps {
  type: ScoreInfoType
  className?: string
  iconClassName?: string
  /** Use span instead of button - required when inside another interactive element */
  asSpan?: boolean
}

export function ScoreInfoTooltip({
  type,
  className = "",
  iconClassName = "",
  asSpan = false,
}: ScoreInfoTooltipProps) {
  const info = SCORE_EXPLANATIONS[type]

  const triggerClassName = `ml-1 rounded text-muted-foreground transition-colors hover:text-foreground focus:ring-1 focus:ring-ring focus:outline-none ${className}`

  return (
    <TooltipProvider>
      <Tooltip delayDuration={300}>
        <TooltipTrigger asChild>
          {asSpan ? (
            <span
              role="button"
              tabIndex={0}
              className={triggerClassName}
              aria-label={`Learn more about ${info.title}`}
            >
              <HelpCircle className={`h-3.5 w-3.5 ${iconClassName}`} />
            </span>
          ) : (
            <button
              type="button"
              className={triggerClassName}
              aria-label={`Learn more about ${info.title}`}
            >
              <HelpCircle className={`h-3.5 w-3.5 ${iconClassName}`} />
            </button>
          )}
        </TooltipTrigger>
        <TooltipContent className="border-border bg-card max-w-xs" side="top" sideOffset={5}>
          <p className="text-foreground text-sm font-medium">{info.title}</p>
          <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{info.description}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

/**
 * Inline score label with tooltip
 * Combines a label with the info tooltip for consistent styling
 */
interface ScoreLabelProps {
  type: ScoreInfoType
  label?: string // Override default label
  className?: string
}

export function ScoreLabel({ type, label, className = "" }: ScoreLabelProps) {
  const info = SCORE_EXPLANATIONS[type]
  const displayLabel = label ?? info.title

  return (
    <span className={`inline-flex items-center ${className}`}>
      <span>{displayLabel}</span>
      <ScoreInfoTooltip type={type} />
    </span>
  )
}
