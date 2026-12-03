/**
 * AI Provider Abstraction Layer
 *
 * Implements multi-provider support with intelligent fallback:
 * - Gemini 2.5 Flash: Primary provider (current)
 * - Deepseek: Cost-effective fallback for routine tasks
 * - Claude: Premium fallback for complex reasoning
 *
 * Cost optimization strategy:
 * - Use Deepseek for simple chat interactions (cheapest)
 * - Use Gemini for standard interviews (balanced)
 * - Use Claude for complex feedback generation (highest quality)
 *
 * Includes:
 * - Response caching to reduce API costs
 * - Usage tracking for billing and analytics
 * - Rate limiting per user
 */

import { GoogleGenerativeAI } from "@google/generative-ai"
import { toGeminiTools } from "./ai/gemini-tools"
import {
  readOpenAIToolCalls,
  readAnthropicToolCalls,
  type ModelToolCall,
  type ModelToolDefinition,
} from "./ai/model-tools"
import {
  DEEPSEEK_MODELS,
  GEMINI_MODELS,
  OPENAI_MODELS,
  type OpenAIReasoningEffort,
} from "./ai/model-ids"
import { getOpenAIChatSamplingParameters } from "./ai/openai-chat-options"
import { generateCacheKey, getCachedResponse, setCachedResponse } from "./ai-cache"
import { trackUsageEvent, calculateCost } from "./usage-tracking"
import { SYSTEM_USER_ID, type UsageServiceId } from "./usage/services"
import { checkRequestCostAnomaly } from "./cost-anomaly-detection"
import {
  checkRateLimit,
  startRequestTracking,
  endRequestTracking,
  updateTokenCount,
  RateLimitTier,
} from "./rate-limiter"
import { logger } from "./logger"
import { aiProvidersExcludedForRequest, isProviderExcluded } from "./ai/provider-exclusions"

// Provider types
//
// The three `openai-*` entries are all GPT-6 Luna; the suffix is the REASONING
// EFFORT, not a model tier. Effort is encoded in the provider identity for the
// same reason `gemini-lite` is its own provider rather than a flag: FALLBACK_ORDER
// stays the single routing authority, no call signature has to carry it, and the
// usage events record which effort actually ran, so the admin tables can compare
// scoring spend against the `none` conversational baseline.
//
// `deepseek` and `deepseek-chat` keep their historical names on purpose. They are
// written into `ai_usage` events as the provider field, and `calculateCost` keys
// off that, so renaming them would silently reprice every stored row. The models
// behind them moved to V4 (see DEEPSEEK_MODELS); the names did not.
export type AIProvider =
  | "openai-none"
  | "openai-medium"
  | "openai-high"
  | "gemini"
  | "gemini-lite"
  | "deepseek"
  | "deepseek-chat"
  | "claude"
export type TaskComplexity = "simple" | "standard" | "complex" | "dialogue" | "code" | "critique"

// Response structure
export interface AIResponse {
  toolCalls?: ModelToolCall[]
  text: string
  provider: AIProvider
  tokensUsed?: number
  latencyMs: number
  /**
   * Provider-REPORTED token usage (Gemini usageMetadata, OpenAI-compatible
   * usage, Anthropic usage). Absent when the provider returned no usage data —
   * consumers must omit the fields rather than estimate. `tokensUsed` above is
   * the same measured total when the provider reported one, and falls back to
   * a 4-chars-per-token estimate only when it did not.
   */
  tokensIn?: number
  tokensOut?: number
}

/** Provider-reported usage for one completed call. Never estimated. */
interface ProviderTokenUsage {
  inputTokens: number
  outputTokens: number
  /** Vendor-reported prompt tokens served from its cache, when available. */
  cachedInputTokens?: number
}

/**
 * Accept provider-reported usage only when both halves are real numbers.
 *
 * A vendor that returns `null`, a string, or a negative count would otherwise
 * poison the cost ledger and the spend ceiling with NaN, and NaN >= ceiling is
 * false — a malformed usage payload would quietly disable the kill-switch. A
 * partial or malformed report falls back to the estimate instead.
 */
function normalizeProviderUsage(usage?: ProviderTokenUsage): ProviderTokenUsage | undefined {
  if (!usage) return undefined
  const { inputTokens, outputTokens } = usage
  const isValid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0
  if (!isValid(inputTokens) || !isValid(outputTokens)) return undefined
  const cachedInputTokens = usage.cachedInputTokens
  return {
    inputTokens,
    outputTokens,
    ...(isValid(cachedInputTokens) && cachedInputTokens <= inputTokens
      ? { cachedInputTokens }
      : {}),
  }
}

/** Text plus (when the provider exposes it) measured token usage. */
interface ProviderCallResult {
  toolCalls?: ModelToolCall[]
  text: string
  usage?: ProviderTokenUsage
}

// Provider configuration
interface ProviderConfig {
  name: AIProvider
  enabled: boolean
  apiKey: string | undefined
  baseUrl?: string
  model: string
  maxTokens: number
  temperature: number
  thinkingLevel?: "minimal" | "low" | "medium" | "high" // For Gemini 3.0 thinking mode
  /**
   * OpenAI `reasoning_effort`. Always set explicitly on an OpenAI config: the
   * API defaults to `medium` when omitted, which on a 20-turn interview is both
   * slower and dearer than anything we would choose deliberately.
   */
  reasoningEffort?: OpenAIReasoningEffort
}

/**
 * Provider configurations.
 *
 * Strategy (updated 2026-09-23): GPT-6 Luna is primary on every capability,
 * varied by reasoning effort rather than model tier, then DeepSeek V4, then
 * Gemini.
 *
 * The reason quality is bought with effort instead of a bigger model is purely
 * arithmetic. Reasoning tokens bill as OUTPUT tokens, so effort raises the token
 * count while the rate stays Luna's $0.50/1M. Routine work disables reasoning;
 * bounded scoring uses `medium`; only final feedback uses `high`.
 *
 * These configs carry NO cost figures. Rates live in exactly one place,
 * AI_PROVIDER_RATES in lib/pricing.ts, keyed by these same provider names.
 */
const OPENAI_BASE_URL = "https://api.openai.com/v1"

const PROVIDERS: Record<AIProvider, ProviderConfig> = {
  // --- OpenAI GPT-6 Luna, one entry per active reasoning effort ---
  "openai-none": {
    name: "openai-none",
    enabled: !!process.env.OPENAI_API_KEY,
    apiKey: process.env.OPENAI_API_KEY,
    baseUrl: OPENAI_BASE_URL,
    model: OPENAI_MODELS.luna,
    maxTokens: 1024,
    temperature: 0.7,
    // Hints, diagnosis, complexity analysis: short, mechanical, and on the
    // user's critical path. Thinking here buys nothing and costs latency.
    reasoningEffort: "none",
  },
  "openai-medium": {
    name: "openai-medium",
    enabled: !!process.env.OPENAI_API_KEY,
    apiKey: process.env.OPENAI_API_KEY,
    baseUrl: OPENAI_BASE_URL,
    model: OPENAI_MODELS.luna,
    maxTokens: 4096,
    temperature: 0.7,
    // Structured scoring and transcript analysis need judgment, but `high`
    // adds latency without enough value for these bounded rubric prompts.
    reasoningEffort: "medium",
  },
  "openai-high": {
    name: "openai-high",
    enabled: !!process.env.OPENAI_API_KEY,
    apiKey: process.env.OPENAI_API_KEY,
    baseUrl: OPENAI_BASE_URL,
    model: OPENAI_MODELS.luna,
    // This is a CAP, not a reservation, so headroom is free until it is used.
    maxTokens: 8192,
    temperature: 0.7,
    // Feedback generation: one call per session, the user is already waiting on
    // a results screen, and the output is the most visible artefact we produce.
    reasoningEffort: "high",
  },
  gemini: {
    name: "gemini",
    enabled: true,
    apiKey: process.env.GEMINI_API_KEY,
    model: GEMINI_MODELS.flash, // Gemini 3.6 Flash (see lib/ai/model-ids.ts for pin rationale)
    maxTokens: 4096, // Increased further to prevent feedback truncation
    temperature: 0.7,
    // gemini-3.6-flash always thinks and rejects a 0 budget; "low" caps the
    // spend at 1024 thought tokens so interview latency stays bounded.
    thinkingLevel: "low",
  },
  "gemini-lite": {
    name: "gemini-lite",
    enabled: true,
    apiKey: process.env.GEMINI_API_KEY,
    model: GEMINI_MODELS.flashLite, // Gemini 3.5 Flash-Lite: cheapest tier, no default thinking
    maxTokens: 1024,
    temperature: 0.7,
  },
  // The V4 tier split finally makes these two entries mean something. Both
  // pointed at the retired `deepseek-chat` before, so the quality distinction
  // FALLBACK_ORDER already drew between them was decorative.
  deepseek: {
    name: "deepseek",
    enabled: !!process.env.DEEPSEEK_API_KEY,
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseUrl: "https://api.deepseek.com/v1",
    model: DEEPSEEK_MODELS.pro, // V4 Pro - time/cache-priced in lib/pricing.ts
    maxTokens: 4096,
    temperature: 0.7,
  },
  "deepseek-chat": {
    name: "deepseek-chat",
    enabled: !!process.env.DEEPSEEK_API_KEY,
    apiKey: process.env.DEEPSEEK_API_KEY,
    baseUrl: "https://api.deepseek.com/v1",
    model: DEEPSEEK_MODELS.flash, // V4.1 Flash current API name - time/cache-priced in lib/pricing.ts
    maxTokens: 1024,
    temperature: 0.7,
  },
  claude: {
    name: "claude",
    enabled: !!process.env.ANTHROPIC_API_KEY,
    apiKey: process.env.ANTHROPIC_API_KEY,
    baseUrl: "https://api.anthropic.com/v1",
    model: "claude-haiku-4-5-20251001", // $1/1M input, $5/1M output - quality fallback
    maxTokens: 1024,
    temperature: 0.7,
  },
}

/**
 * Fallback order per capability: OpenAI -> DeepSeek -> Gemini.
 *
 * The first entry chooses the REASONING EFFORT for that capability, since every
 * `openai-*` provider is the same Luna model. Read the table as an effort dial:
 *
 *   simple    none    hints, diagnosis, complexity analysis
 *   dialogue  none    the live interviewer, ~20 turns a session
 *   code      none    code chat turns
 *   standard  none    case-lab chat, conversation validation
 *   complex   high    final feedback generation, one call a session
 *   critique  medium  scoring, structured extraction, transcript analysis
 *
 * `critique` gets bounded `medium` reasoning because its output becomes a score
 * attached to a real user's session. `complex` uses `high` only for the final,
 * once-per-session feedback artifact. Both stay on Luna rather than escalating
 * model tier without measured evidence.
 *
 * The DeepSeek rung mirrors the same quality split: V4 Pro (`deepseek`) backs
 * the two paths that produce scores, V4.1 Flash (`deepseek-chat`) backs the rest.
 * Gemini is the third rung everywhere and stays pinned to the models that were
 * latency-verified in the 2026-07-28 migration.
 *
 * Claude is deliberately absent. Three vendors is already a deeper chain than
 * the outage history justifies, and it is kept configured only so a preferred
 * provider override can still reach it.
 */
export const FALLBACK_ORDER: Record<TaskComplexity, AIProvider[]> = {
  simple: ["openai-none", "deepseek-chat", "gemini-lite"],
  standard: ["openai-none", "deepseek-chat", "gemini"],
  complex: ["openai-high", "deepseek", "gemini"],
  dialogue: ["openai-none", "deepseek-chat", "gemini"],
  code: ["openai-none", "deepseek-chat", "gemini"],
  critique: ["openai-medium", "deepseek", "gemini"],
}

/**
 * Which environment variable enables each provider.
 *
 * Exhaustive by type rather than an if-chain: the previous version fell through
 * to ANTHROPIC_API_KEY for anything it did not recognise, so a missing OpenAI key
 * would have told the operator to go set the wrong one.
 */
const ENV_KEY_FOR_PROVIDER: Record<AIProvider, string> = {
  "openai-none": "OPENAI_API_KEY",
  "openai-medium": "OPENAI_API_KEY",
  "openai-high": "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  "gemini-lite": "GEMINI_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
  "deepseek-chat": "DEEPSEEK_API_KEY",
  claude: "ANTHROPIC_API_KEY",
}

// Retry configuration
const MAX_RETRIES = 3
const RETRY_DELAYS = [1000, 2000, 4000] // Exponential backoff

/**
 * Check if an error is retryable
 * Quota errors should NOT be retried - they should immediately fallback to next provider
 */
function isRetryableError(error: any): boolean {
  const status = error?.status || error?.response?.status
  const message = (error?.message || "").toLowerCase()
  const errorString = JSON.stringify(error || {}).toLowerCase()

  // Quota errors should NOT be retried - fallback immediately
  if (
    message.includes("quota exceeded") ||
    message.includes("quota") ||
    errorString.includes("quota exceeded") ||
    errorString.includes("quota") ||
    message.includes("limit: 20") // Gemini free tier limit
  ) {
    return false
  }

  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    message.includes("503") ||
    message.includes("service unavailable") ||
    message.includes("overloaded") ||
    message.includes("rate limit") ||
    message.includes("timeout")
  )
}

/**
 * Call Gemini API
 */
async function callGemini(
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }>,
  config: ProviderConfig,
  abortSignal?: AbortSignal,
  tools?: ModelToolDefinition[]
): Promise<ProviderCallResult> {
  try {
    const genAI = new GoogleGenerativeAI(config.apiKey || "")

    // Build generation config - add thinkingLevel for Gemini 3.0 models
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens: config.maxTokens,
      temperature: config.temperature,
    }

    // Add thinking config for Gemini 3.x Flash
    // thinkingConfig must be set with thinkingBudget for MINIMAL to actually limit thinking
    // CAUTION: gemini-3.6-flash rejects thinkingBudget 0 (400 INVALID_ARGUMENT),
    // so "minimal" must not be used while that model is the flash pin.
    if (config.thinkingLevel && config.model.includes("gemini-3")) {
      const thinkingLevel = config.thinkingLevel.toUpperCase()
      const thinkingBudget =
        thinkingLevel === "MINIMAL"
          ? 0
          : thinkingLevel === "LOW"
            ? 1024
            : thinkingLevel === "MEDIUM"
              ? 8192
              : 24576
      generationConfig.thinkingConfig = { thinkingBudget }
      logger.debug("[Gemini] Thinking config applied", {
        model: config.model,
        thinkingLevel,
        thinkingBudget,
      })
    }

    const model = genAI.getGenerativeModel({
      model: config.model,
      systemInstruction: systemPrompt,
      generationConfig,
      ...(tools?.length ? { tools: toGeminiTools(tools) } : {}),
    })

    const geminiHistory = history.map((msg) => ({
      role: msg.role as "user" | "model",
      parts: [{ text: msg.content }],
    }))

    const chat = model.startChat({
      history:
        geminiHistory[0]?.role === "model"
          ? [
              {
                role: "user",
                parts: [
                  {
                    text: "[Session opened. The following attributed messages are prior transcript evidence.]",
                  },
                ],
              },
              ...geminiHistory,
            ]
          : geminiHistory,
    })

    const result = await chat.sendMessage(userMessage, { signal: abortSignal })
    const response = await result.response
    // Gemini reports measured usage on the response; thread it up so events
    // can carry real token counts (omitted when the SDK returns none).
    const usageMetadata = response.usageMetadata

    // Implicit prompt-cache visibility. Gemini 2.5+ caches the shared request
    // prefix (systemInstruction + early history) automatically and bills those
    // tokens at a steep discount; cachedContentTokenCount says how many landed.
    // Logged so production logs can answer "is prompt caching working?" -
    // the cost ledger still records the full promptTokenCount, a conservative
    // overestimate.
    const cachedTokens = (usageMetadata as { cachedContentTokenCount?: number } | undefined)
      ?.cachedContentTokenCount
    if (typeof cachedTokens === "number" && cachedTokens > 0) {
      logger.info("[Gemini] Prompt cache hit", {
        model: config.model,
        cachedTokens,
        promptTokens: usageMetadata?.promptTokenCount,
      })
    }
    // candidatesTokenCount EXCLUDES thought tokens on this SDK, and the flash
    // pin always thinks (thinkingBudget above). Thought tokens bill as output,
    // so leaving them out under-books every Gemini call by its thinking spend.
    const thoughtTokens = (usageMetadata as { thoughtsTokenCount?: number } | undefined)
      ?.thoughtsTokenCount
    const usage: ProviderTokenUsage | undefined =
      typeof usageMetadata?.promptTokenCount === "number" &&
      typeof usageMetadata?.candidatesTokenCount === "number"
        ? {
            inputTokens: usageMetadata.promptTokenCount,
            outputTokens:
              usageMetadata.candidatesTokenCount +
              (typeof thoughtTokens === "number" ? thoughtTokens : 0),
          }
        : undefined
    return {
      text: response.text(),
      usage,
      ...(tools?.length
        ? {
            toolCalls:
              response.functionCalls?.()?.map((call) => ({ name: call.name, args: call.args })) ??
              [],
          }
        : {}),
    }
  } catch (error: any) {
    // Extract error message from Gemini SDK error structure
    const errorMessage = error?.message || error?.toString() || "Unknown error"
    const errorDetails = error?.cause || error
    const errorString = JSON.stringify(errorDetails || {}).toLowerCase()

    // Check if it's a quota error (comprehensive detection)
    const isQuotaError =
      errorMessage.toLowerCase().includes("quota exceeded") ||
      errorMessage.toLowerCase().includes("quota") ||
      errorMessage.toLowerCase().includes("limit: 20") ||
      errorMessage.toLowerCase().includes("free_tier_requests") ||
      errorString.includes("quota") ||
      errorString.includes("limit: 20") ||
      errorString.includes("free_tier_requests") ||
      errorString.includes("quotafailure")

    if (isQuotaError) {
      logger.warn("[Gemini] Quota error detected", { message: errorMessage.substring(0, 200) })
      throw {
        status: 429,
        message: errorMessage,
        quotaExceeded: true,
        originalError: error,
      }
    }

    // Re-throw with consistent structure
    throw {
      status: error?.status || error?.response?.status || 500,
      message: errorMessage,
      originalError: error,
    }
  }
}

/**
 * Call Deepseek API (OpenAI-compatible)
 */
async function callDeepseek(
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }>,
  config: ProviderConfig,
  abortSignal?: AbortSignal,
  tools?: ModelToolDefinition[]
): Promise<ProviderCallResult> {
  try {
    if (!config.apiKey) {
      throw new Error("DeepSeek API key is not configured")
    }

    const messages = [
      { role: "system", content: systemPrompt },
      ...history.map((msg) => ({
        role: msg.role === "model" ? "assistant" : "user",
        content: msg.content,
      })),
      { role: "user", content: userMessage },
    ]

    logger.debug("[DeepSeek] Calling API", { model: config.model, messageCount: messages.length })

    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      signal: abortSignal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        max_tokens: config.maxTokens,
        temperature: config.temperature,
        ...(tools?.length ? { tools, tool_choice: "auto" } : {}),
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      let errorData: any = {}
      try {
        errorData = JSON.parse(errorText)
      } catch {
        errorData = { error: { message: errorText } }
      }

      const errorMessage = errorData.error?.message || errorData.message || response.statusText
      logger.error("[DeepSeek] API error", {
        status: response.status,
        message: errorMessage,
        fullResponse: errorText,
      })

      throw {
        status: response.status,
        message: `DeepSeek API error: ${errorMessage}`,
        originalError: errorData,
      }
    }

    const data = await response.json()
    const content = data.choices[0]?.message?.content || ""
    const toolCalls = tools?.length ? readOpenAIToolCalls(data.choices[0]?.message?.tool_calls) : []

    if (!content && !toolCalls.length) {
      logger.error("[DeepSeek] Empty response", { data })
      throw {
        status: 500,
        message: "DeepSeek returned empty response",
        originalResponse: data,
      }
    }

    logger.debug("[DeepSeek] Success", { responseLength: content.length })
    // OpenAI-compatible responses carry measured usage; omit when absent.
    const usage: ProviderTokenUsage | undefined =
      typeof data.usage?.prompt_tokens === "number" &&
      typeof data.usage?.completion_tokens === "number"
        ? {
            inputTokens: data.usage.prompt_tokens,
            outputTokens: data.usage.completion_tokens,
            cachedInputTokens:
              typeof data.usage.prompt_cache_hit_tokens === "number"
                ? data.usage.prompt_cache_hit_tokens
                : data.usage.prompt_tokens_details?.cached_tokens,
          }
        : undefined
    return { text: content, usage, ...(toolCalls.length ? { toolCalls } : {}) }
  } catch (error: any) {
    // Re-throw with better context
    if (error.status) {
      throw error
    }
    throw {
      status: 500,
      message: `DeepSeek API call failed: ${error?.message || "Unknown error"}`,
      originalError: error,
    }
  }
}

/**
 * Call the OpenAI chat completions API.
 *
 * Shares the OpenAI-compatible wire format with `callDeepseek`, and differs in
 * exactly two ways that matter:
 *
 * 1. `reasoning_effort` is sent explicitly. Omitting it means `medium`, which is
 *    not a default we would pick on any of the six capabilities.
 * 2. Reasoning tokens are billed as output but are NOT part of the returned
 *    text, so `completion_tokens` (which includes them) is the only honest
 *    output count. The 4-chars-per-token estimate that the legacy path falls
 *    back to cannot see thinking at all and would understate reasoning calls,
 *    which is the whole reason provider-reported usage is preferred downstream.
 */
async function callOpenAI(
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }>,
  config: ProviderConfig,
  abortSignal?: AbortSignal,
  tools?: ModelToolDefinition[]
): Promise<ProviderCallResult> {
  if (!config.apiKey) {
    throw new Error("OpenAI API key is not configured")
  }

  const messages = [
    { role: "system", content: systemPrompt },
    ...history.map((msg) => ({
      role: msg.role === "model" ? "assistant" : "user",
      content: msg.content,
    })),
    { role: "user", content: userMessage },
  ]

  logger.debug("[OpenAI] Calling API", {
    model: config.model,
    effort: config.reasoningEffort,
    messageCount: messages.length,
  })

  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    signal: abortSignal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      max_completion_tokens: config.maxTokens,
      ...getOpenAIChatSamplingParameters({
        model: config.model,
        reasoningEffort: config.reasoningEffort,
        temperature: config.temperature,
      }),
      reasoning_effort: config.reasoningEffort,
      ...(tools?.length ? { tools, tool_choice: "auto", parallel_tool_calls: false } : {}),
    }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    let errorData: any = {}
    try {
      errorData = JSON.parse(errorText)
    } catch {
      errorData = { error: { message: errorText } }
    }

    const errorMessage = errorData.error?.message || errorData.message || response.statusText
    logger.error("[OpenAI] API error", {
      status: response.status,
      message: errorMessage,
      model: config.model,
      effort: config.reasoningEffort,
    })

    throw {
      status: response.status,
      message: `OpenAI API error: ${errorMessage}`,
      originalError: errorData,
    }
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content || ""
  const toolCalls = tools?.length ? readOpenAIToolCalls(data.choices?.[0]?.message?.tool_calls) : []

  if (!content && !toolCalls.length) {
    // A high-effort call that spends its whole budget on thinking returns an
    // empty message with finish_reason "length". That is a real failure — fall
    // through to the next provider rather than handing an empty string to a
    // caller that will try to parse it as feedback or a score.
    logger.error("[OpenAI] Empty response", {
      finishReason: data.choices?.[0]?.finish_reason,
      effort: config.reasoningEffort,
    })
    throw {
      status: 500,
      message: `OpenAI returned empty response (finish_reason: ${
        data.choices?.[0]?.finish_reason ?? "unknown"
      })`,
      originalResponse: data,
    }
  }

  const usage: ProviderTokenUsage | undefined =
    typeof data.usage?.prompt_tokens === "number" &&
    typeof data.usage?.completion_tokens === "number"
      ? {
          inputTokens: data.usage.prompt_tokens,
          outputTokens: data.usage.completion_tokens,
          cachedInputTokens:
            typeof data.usage.prompt_tokens_details?.cached_tokens === "number"
              ? data.usage.prompt_tokens_details.cached_tokens
              : 0,
        }
      : undefined

  logger.debug("[OpenAI] Success", {
    responseLength: content.length,
    effort: config.reasoningEffort,
    reasoningTokens: data.usage?.completion_tokens_details?.reasoning_tokens,
  })

  return { text: content, usage, ...(toolCalls.length ? { toolCalls } : {}) }
}

/**
 * Call Claude API
 */
async function callClaude(
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }>,
  config: ProviderConfig,
  abortSignal?: AbortSignal,
  tools?: ModelToolDefinition[]
): Promise<ProviderCallResult> {
  const messages = [
    ...history.map((msg) => ({
      role: msg.role === "model" ? ("assistant" as const) : ("user" as const),
      content: msg.content,
    })),
    { role: "user" as const, content: userMessage },
  ]

  const response = await fetch(`${config.baseUrl}/messages`, {
    method: "POST",
    signal: abortSignal,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey || "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: config.maxTokens,
      system: systemPrompt,
      messages,
      ...(tools?.length
        ? {
            tools: tools.map(({ function: fn }) => ({
              name: fn.name,
              description: fn.description,
              input_schema: fn.parameters,
            })),
          }
        : {}),
    }),
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw { status: response.status, message: error.error?.message || response.statusText }
  }

  const data = await response.json()
  // Anthropic responses carry measured usage; omit when absent.
  const usage: ProviderTokenUsage | undefined =
    typeof data.usage?.input_tokens === "number" && typeof data.usage?.output_tokens === "number"
      ? { inputTokens: data.usage.input_tokens, outputTokens: data.usage.output_tokens }
      : undefined
  return {
    text: data.content
      .filter((block: { type: string }) => block.type === "text")
      .map((block: { text: string }) => block.text)
      .join(""),
    usage,
    ...(tools?.length ? { toolCalls: readAnthropicToolCalls(data.content) } : {}),
  }
}

/**
 * Call a specific provider
 */
async function callProvider(
  provider: AIProvider,
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }>,
  temperatureOverride?: number,
  abortSignal?: AbortSignal,
  tools?: ModelToolDefinition[]
): Promise<ProviderCallResult> {
  const config = { ...PROVIDERS[provider] }

  // Apply temperature override if provided
  if (temperatureOverride !== undefined) {
    config.temperature = temperatureOverride
  }

  if (!config.enabled || !config.apiKey) {
    throw new Error(`Provider ${provider} is not configured`)
  }

  switch (provider) {
    case "openai-none":
    case "openai-medium":
    case "openai-high":
      return callOpenAI(systemPrompt, userMessage, history, config, abortSignal, tools)
    case "gemini":
    case "gemini-lite":
      return callGemini(systemPrompt, userMessage, history, config, abortSignal, tools)
    case "deepseek":
    case "deepseek-chat":
      return callDeepseek(systemPrompt, userMessage, history, config, abortSignal, tools)
    case "claude":
      return callClaude(systemPrompt, userMessage, history, config, abortSignal, tools)
    default:
      throw new Error(`Unknown provider: ${provider}`)
  }
}

/**
 * Main function: Generate AI response with fallback
 * Now includes caching, rate limiting, and usage tracking
 */
export async function generateAIResponse(
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }> = [],
  options: {
    /**
     * WHICH product surface is spending this money. Required: every LLM call
     * must name its service (lib/usage/services.ts) so the cost ledger can
     * answer "where is the spend" below eventType granularity. Making it
     * required is the enforcement — a call site without a service does not
     * compile.
     */
    abortSignal?: AbortSignal
    tools?: ModelToolDefinition[]
    service: UsageServiceId
    complexity?: TaskComplexity
    preferredProvider?: AIProvider
    maxRetries?: number
    temperature?: number // Override default temperature (0.0-1.0)
    // Options for tracking and caching
    userId?: string
    userTier?: RateLimitTier
    sessionId?: string
    scenarioId?: string
    generationId?: string
    eventType?: "chat_message" | "feedback_generation" | "hint_request"
    skipCache?: boolean
    skipRateLimit?: boolean
  }
): Promise<AIResponse> {
  options.abortSignal?.throwIfAborted()
  const {
    service,
    complexity = "standard",
    preferredProvider,
    maxRetries = MAX_RETRIES,
    temperature,
    userId,
    userTier = "free",
    sessionId,
    scenarioId,
    generationId,
    eventType = "chat_message",
    skipCache = false,
    skipRateLimit = false,
  } = options

  const startTime = Date.now()
  const estimatedInputTokens = Math.ceil(
    (systemPrompt.length +
      userMessage.length +
      history.reduce((sum, message) => sum + message.content.length, 0) +
      (options.tools?.length ? JSON.stringify(options.tools).length : 0)) /
      4
  )
  const estimatedTokens = estimatedInputTokens + 500

  // 1. Check rate limit if userId provided
  if (userId && !skipRateLimit) {
    const rateLimitCheck = await checkRateLimit(userId, userTier, estimatedTokens)
    if (!rateLimitCheck.allowed) {
      throw new Error(rateLimitCheck.message || "Rate limit exceeded")
    }
  }

  // 2. Check cache if not skipped (skip chat_message events since context changes constantly)
  if (!skipCache && !options.tools?.length && eventType !== "chat_message") {
    const cacheKey = generateCacheKey({
      type: eventType,
      systemPrompt,
      userMessage,
      context: history.map((h) => h.content).join("|"),
      scenarioId,
    })

    const cached = await getCachedResponse(cacheKey)
    if (cached.hit && cached.response) {
      // Track cached usage (no cost) - fire-and-forget. Unattributed calls
      // record under the reserved system user so cache-hit rates stay honest
      // for every caller, not only signed-in ones.
      trackUsageEvent({
        userId: userId ?? SYSTEM_USER_ID,
        eventType,
        service,
        cached: true,
        ...(generationId ? { generationId } : {}),
        sessionId,
        scenarioId,
        latencyMs: Date.now() - startTime,
      }).catch(() => {
        // Usage tracking failure is non-critical - silent fail
      })

      return {
        text: cached.response,
        provider: "gemini", // Indicate it was from cache
        latencyMs: Date.now() - startTime,
        tokensUsed: 0,
      }
    }
  }

  // 3. Track the actual provider call separately from the route-level request bucket.
  // A submitted action consumes one request token even when validation or retries need
  // multiple model calls; each model call owns one concurrency slot and its token estimate.
  const shouldTrackConcurrency = Boolean(userId) && !skipRateLimit
  if (userId && shouldTrackConcurrency) {
    await startRequestTracking(userId, estimatedTokens)
  }

  // Determine provider order
  let providerOrder: AIProvider[]
  if (preferredProvider) {
    providerOrder = [
      preferredProvider,
      ...FALLBACK_ORDER[complexity].filter((p) => p !== preferredProvider),
    ]
  } else {
    providerOrder = FALLBACK_ORDER[complexity]
  }
  // Some vendors may not process data from some places (DeepSeek for EU/UK users).
  const excludedVendors = await aiProvidersExcludedForRequest()
  if (excludedVendors.length > 0) {
    providerOrder = providerOrder.filter((p) => !isProviderExcluded(p, excludedVendors))
  }

  // Filter to only enabled providers
  const enabledProviders = providerOrder.filter((p) => PROVIDERS[p].enabled)
  const disabledProviders = providerOrder.filter((p) => !PROVIDERS[p].enabled)

  // Log provider status for debugging (only in development)
  const providerStatuses = Object.fromEntries(
    providerOrder.map((p) => [p, PROVIDERS[p].enabled ? "enabled" : "disabled"])
  )
  logger.debug("[AI Provider] Provider status check", { providers: providerStatuses })

  if (disabledProviders.length > 0) {
    logger.debug("[AI Provider] Disabled providers will be skipped", {
      providers: disabledProviders,
    })
  }
  logger.debug("[AI Provider] Provider order", { order: enabledProviders })

  providerOrder = enabledProviders

  if (providerOrder.length === 0) {
    if (userId && shouldTrackConcurrency) await endRequestTracking(userId)
    const missingKeys = disabledProviders
      .map((p) => `${ENV_KEY_FOR_PROVIDER[p]} (for ${p})`)
      .join(", ")
    throw new Error(
      `No AI providers are configured. Please set at least one API key: ${missingKeys}`
    )
  }

  let lastError: any = null

  // Try each provider in order
  for (const provider of providerOrder) {
    logger.debug("[AI Provider] Attempting provider", {
      provider,
      model: PROVIDERS[provider].model,
    })
    // Retry loop for each provider
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        options.abortSignal?.throwIfAborted()
        if (attempt > 0) {
          logger.debug("[AI Provider] Retry attempt", {
            attempt: attempt + 1,
            maxRetries,
            provider,
          })
        }

        const {
          text,
          usage: providerUsage,
          toolCalls,
        } = await callProvider(
          provider,
          systemPrompt,
          userMessage,
          history,
          temperature,
          options.abortSignal,
          options.tools
        )

        const latencyMs = Date.now() - startTime

        // Fallback estimate (4 chars per token) for providers that report no
        // usage. Only ever used when `providerUsage` is absent.
        const estimatedOutputTokens = Math.ceil(
          (text.length + (toolCalls?.length ? JSON.stringify(toolCalls).length : 0)) / 4
        )

        // Prefer the provider's MEASURED usage for everything downstream.
        //
        // The estimate divides the RETURNED TEXT by four, and reasoning tokens
        // produce no returned text — they bill as output while leaving nothing
        // to measure. Every rung of the primary chain is a reasoning model
        // (Luna at explicit effort, Gemini 3.x with a thinking budget), so on a
        // high-effort call the estimate could be a small fraction of what we
        // were actually charged. Measured usage was already being fetched on
        // this exact code path and attached to the response as tokensIn/Out,
        // and simply not used for money: the ledger, the per-user budget cap,
        // the $250/day kill-switch and the single-request anomaly detector all
        // read the blind estimate instead.
        const measuredUsage = normalizeProviderUsage(providerUsage)
        const inputTokens = measuredUsage?.inputTokens ?? estimatedInputTokens
        const outputTokens = measuredUsage?.outputTokens ?? estimatedOutputTokens
        const totalTokens = inputTokens + outputTokens
        const cost = calculateCost(inputTokens, outputTokens, provider, {
          at: new Date(),
          cachedInputTokens: measuredUsage?.cachedInputTokens,
        })

        // Flag single-request cost anomalies (runaway calls, abuse) without
        // blocking the response. Strictly fire-and-forget: never awaited, so it
        // adds zero latency and can never fail the request path. recordAnomaly
        // dedups within 5 minutes to bound Firestore writes.
        void checkRequestCostAnomaly({
          cost,
          userId,
          sessionId,
          provider,
          model: PROVIDERS[provider].model,
          tokens: totalTokens,
          endpoint: eventType,
          service,
        }).catch(() => {
          // Cost anomaly detection is best-effort - never block the request path
        })

        // 4. Track usage. ALWAYS — an unattributed call records under the
        // reserved system user, so the ledger, the anomaly sweep and the admin
        // dashboards see every dollar, not only the signed-in ones. The global
        // daily kill-switch is fed from inside trackUsageEvent (do not add a
        // recordGlobalSpend call here: it would double-count the dollar).
        if (userId) {
          updateTokenCount(userId, totalTokens)
          if (shouldTrackConcurrency) await endRequestTracking(userId)
        }
        trackUsageEvent({
          userId: userId ?? SYSTEM_USER_ID,
          eventType,
          service,
          provider,
          model: PROVIDERS[provider].model,
          inputTokens,
          outputTokens,
          totalTokens,
          cost,
          latencyMs,
          cached: false,
          sessionId,
          scenarioId,
          // Lets a reconciliation separate measured rows from estimated ones
          // without re-deriving which providers report usage.
          ...(generationId ? { generationId } : {}),
          isExactTokenCount: measuredUsage !== undefined,
          ...(measuredUsage?.cachedInputTokens !== undefined
            ? { metadata: { cachedInputTokens: measuredUsage.cachedInputTokens } }
            : {}),
        }).catch(() => {
          // Usage tracking failure is non-critical - silent fail
        })

        // 5. Cache the response (skip chat_message events since context changes constantly)
        if (!skipCache && !options.tools?.length && eventType !== "chat_message") {
          const cacheKey = generateCacheKey({
            type: eventType,
            systemPrompt,
            userMessage,
            context: history.map((h) => h.content).join("|"),
            scenarioId,
          })
          // Fire-and-forget cache write - errors are non-critical
          setCachedResponse(cacheKey, text, eventType).catch(() => {
            // Cache write failure is non-critical - silent fail
          })
        }

        logger.info("[AI Provider] Success", { provider, latencyMs, tokens: totalTokens })
        return {
          ...(toolCalls?.length ? { toolCalls } : {}),
          text,
          provider,
          latencyMs,
          tokensUsed: totalTokens,
          // Measured, provider-reported usage — omitted entirely when the
          // provider gave none (or gave something malformed) so downstream
          // events never carry estimates dressed as measurements.
          ...(measuredUsage
            ? { tokensIn: measuredUsage.inputTokens, tokensOut: measuredUsage.outputTokens }
            : {}),
        }
      } catch (error: any) {
        if (options.abortSignal?.aborted) {
          if (userId && shouldTrackConcurrency) await endRequestTracking(userId)
          throw options.abortSignal.reason ?? new DOMException("Session paused", "AbortError")
        }
        lastError = error

        // Log error details for debugging
        const errorMessage = error?.message || error?.toString() || "Unknown error"
        const errorStatus = error?.status || "unknown"
        logger.warn("[AI Provider] Provider failed", {
          provider,
          attempt: attempt + 1,
          maxRetries,
          status: errorStatus,
          message: errorMessage.substring(0, 300),
          quotaExceeded: error?.quotaExceeded,
        })

        // Check if it's a quota error - immediately fallback to next provider
        const errorString = JSON.stringify(error || {}).toLowerCase()
        const errorCause = JSON.stringify(error?.cause || {}).toLowerCase()
        const errorOriginal = JSON.stringify(error?.originalError || {}).toLowerCase()

        // Comprehensive quota error detection
        const isQuotaError =
          error?.quotaExceeded ||
          errorMessage.toLowerCase().includes("quota exceeded") ||
          errorMessage.toLowerCase().includes("quota") ||
          errorMessage.toLowerCase().includes("limit: 20") || // Gemini free tier limit
          errorMessage.toLowerCase().includes("free_tier_requests") ||
          errorMessage.toLowerCase().includes("quota failure") ||
          errorString.includes("quota") ||
          errorString.includes("limit: 20") ||
          errorString.includes("free_tier_requests") ||
          errorString.includes("quotafailure") ||
          errorCause.includes("quota") ||
          errorCause.includes("limit: 20") ||
          errorOriginal.includes("quota") ||
          errorOriginal.includes("limit: 20")

        if (isQuotaError) {
          // Quota errors should immediately fallback - don't retry
          const remainingProviders = providerOrder.slice(providerOrder.indexOf(provider) + 1)
          logger.warn("[AI Provider] Quota exceeded, falling back", {
            provider,
            message: errorMessage.substring(0, 300),
            fallbackProviders: remainingProviders,
          })
          break
        }

        // Only retry if it's a retryable error
        if (isRetryableError(error) && attempt < maxRetries - 1) {
          const delay = RETRY_DELAYS[attempt] || RETRY_DELAYS[RETRY_DELAYS.length - 1]
          await new Promise((resolve) => setTimeout(resolve, delay))
        } else {
          // Move to next provider
          break
        }
      }
    }
  }

  // All providers failed
  if (userId && shouldTrackConcurrency) await endRequestTracking(userId)

  // Build helpful error message
  const isQuotaError =
    lastError?.quotaExceeded || (lastError?.message || "").toLowerCase().includes("quota")

  let errorMessage = `All AI providers failed.`

  if (isQuotaError && disabledProviders.length > 0) {
    const missingProviders = disabledProviders
      .map((p) => {
        const keyName =
          p === "gemini" || p === "gemini-lite"
            ? "GEMINI_API_KEY"
            : p === "deepseek"
              ? "DEEPSEEK_API_KEY"
              : "ANTHROPIC_API_KEY"
        return `${keyName} (for ${p})`
      })
      .join(", ")

    errorMessage =
      `Primary provider quota exceeded and no fallback providers available.\n\n` +
      `To enable fallback providers, add these environment variables to your .env.local file:\n` +
      `${missingProviders}\n\n` +
      `Last error: ${lastError?.message?.substring(0, 200) || "Unknown error"}`
  } else if (isQuotaError) {
    errorMessage =
      `All AI providers exceeded their quota limits. Please wait before retrying.\n\n` +
      `Last error: ${lastError?.message?.substring(0, 200) || "Unknown error"}`
  } else {
    errorMessage = `All AI providers failed. Last error: ${lastError?.message?.substring(0, 300) || "Unknown error"}`
  }

  throw new Error(errorMessage)
}

// generateChatResponse and generateInterviewResponse were deleted 2026-08-17:
// zero live callers, and keeping unattributable entry points around would have
// meant service-less holes in the required-service contract above.

/**
 * Convenience function for feedback generation (complex - needs quality)
 * Uses lower temperature (0.3) for more consistent, deterministic feedback
 */
export async function generateFeedbackResponse(
  systemPrompt: string,
  userMessage: string,
  history: Array<{ role: "user" | "model"; content: string }> = [],
  options: {
    service: UsageServiceId
    userId?: string
    sessionId?: string
    scenarioId?: string
  }
): Promise<AIResponse> {
  return generateAIResponse(systemPrompt, userMessage, history, {
    complexity: "complex",
    temperature: 0.3, // Lower temperature for consistent, data-driven feedback
    service: options.service,
    userId: options.userId,
    sessionId: options.sessionId,
    scenarioId: options.scenarioId,
    eventType: "feedback_generation",
  })
}

/**
 * Get available providers status
 */
export function getProviderStatus(): Record<
  AIProvider,
  { enabled: boolean; model: string; reasoningEffort?: OpenAIReasoningEffort }
> {
  // Derived from PROVIDERS rather than hand-enumerated. The literal version
  // silently omitted any provider added after it was written, so the startup log
  // and every status caller would have reported a chain that was missing its own
  // primary vendor.
  return Object.fromEntries(
    (Object.keys(PROVIDERS) as AIProvider[]).map((provider) => [
      provider,
      {
        enabled: PROVIDERS[provider].enabled,
        model: PROVIDERS[provider].model,
        reasoningEffort: PROVIDERS[provider].reasoningEffort,
      },
    ])
  ) as Record<
    AIProvider,
    { enabled: boolean; model: string; reasoningEffort?: OpenAIReasoningEffort }
  >
}

// Log provider status on module load (server-side only, development only via logger)
if (typeof window === "undefined") {
  const status = getProviderStatus()
  logger.info("[AI Providers] Configuration status", {
    providers: Object.fromEntries(
      Object.entries(status).map(([provider, config]) => [
        provider,
        { enabled: config.enabled, model: config.model },
      ])
    ),
  })
}

/**
 * Validate response relevance to the problem context
 */
export function validateResponseRelevance(
  response: string,
  problemContext: {
    title?: string
    type?: string
    keywords?: string[]
  }
): { valid: boolean; confidence: number; issues: string[] } {
  const issues: string[] = []
  let relevanceScore = 100

  // Check if response is too short (likely an error or non-answer)
  if (response.length < 20) {
    issues.push("Response too short")
    relevanceScore -= 50
  }

  // Check if response mentions the problem title (if provided)
  if (problemContext.title) {
    const titleWords = problemContext.title.toLowerCase().split(/\s+/)
    const responseWords = response.toLowerCase()
    const titleMatches = titleWords.filter(
      (word) => word.length > 3 && responseWords.includes(word)
    ).length

    if (titleMatches === 0 && titleWords.length > 0) {
      // Only flag if we have a meaningful title to check
      const meaningfulWords = titleWords.filter((w) => w.length > 3)
      if (meaningfulWords.length > 0) {
        issues.push("Response may not be relevant to the problem")
        relevanceScore -= 20
      }
    }
  }

  // Check for common hallucination patterns
  const hallucinations = [
    /I don't have access to/i,
    /I cannot see your/i,
    /as an AI language model/i,
    /I'm sorry, but I/i,
    /I apologize, but/i,
  ]

  for (const pattern of hallucinations) {
    if (pattern.test(response)) {
      issues.push("Response contains potential refusal/hallucination pattern")
      relevanceScore -= 30
      break
    }
  }

  // Check for code-related keywords if it's a coding problem
  if (problemContext.type === "dsa" || problemContext.type === "bugfix") {
    const codeKeywords = ["function", "return", "algorithm", "complexity", "approach", "solution"]
    const hasCodeContext = codeKeywords.some((keyword) => response.toLowerCase().includes(keyword))

    // If no code-related keywords in a long response, might be off-topic
    if (!hasCodeContext && response.length > 200) {
      issues.push("Response lacks code/algorithm context for technical problem")
      relevanceScore -= 15
    }
  }

  return {
    valid: relevanceScore >= 50,
    confidence: Math.max(0, relevanceScore),
    issues,
  }
}
