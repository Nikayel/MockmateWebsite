import type { generateAIResponse } from "@/lib/ai-providers"
import type { InterviewPhase } from "@/lib/interview/interview-phases"
import type { ChatRequestContext } from "./request-context"
import type { RateLimitTier } from "@/lib/rate-limiter"

export interface ChatGenerationContext {
  request: ChatRequestContext
  userId: string | undefined
  /** Plan for the per-minute AI cap; undefined means free. */
  userTier?: RateLimitTier
  systemPrompt: string
  fullUserMessage: string
  history: NonNullable<Parameters<typeof generateAIResponse>[2]>
  currentPhase: InterviewPhase
  signal: AbortSignal
}
