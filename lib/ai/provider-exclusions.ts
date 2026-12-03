/**
 * AI vendors that must not process this request because of where the user is.
 *
 * The rules live with the voice-data jurisdictions (lib/voice-data/jurisdictions):
 * today that is DeepSeek for the EU/EEA/Switzerland and the UK, whose data would
 * otherwise go to China without an adequacy decision or safeguards we can rely on.
 *
 * Location comes from the request's Vercel geo headers. Outside a request (cron,
 * background jobs, tests) there is nothing to read, so nothing is excluded: those
 * callers must pass the user's stored location themselves if they need the rule.
 */
import { locationFromHeaders } from "@/lib/voice-data/location"
import { resolveVoicePolicy } from "@/lib/voice-data/jurisdictions/resolve"

export async function aiProvidersExcludedForRequest(): Promise<string[]> {
  try {
    const { headers } = await import("next/headers")
    const policy = resolveVoicePolicy(locationFromHeaders(await headers()))
    return policy.excludedAiProviders
  } catch {
    return []
  }
}

/** True when `provider` (e.g. "deepseek-chat") belongs to an excluded vendor ("deepseek"). */
export function isProviderExcluded(provider: string, excluded: readonly string[]): boolean {
  return excluded.some((vendor) => provider === vendor || provider.startsWith(`${vendor}-`))
}
