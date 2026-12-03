import type { VoiceLocation } from "./jurisdictions/types"

/**
 * Read the caller's location from the edge network's geo headers. Vercel sets
 * `x-vercel-ip-country` and `x-vercel-ip-country-region` on every production request.
 *
 * Local development has no geo headers. Set VOICE_DATA_DEV_LOCATION (for example
 * "US-CA" or "IN") to test a location; it is ignored in production.
 */
export function locationFromHeaders(headers: Headers): VoiceLocation {
  const devOverride = process.env.VOICE_DATA_DEV_LOCATION
  if (devOverride && process.env.NODE_ENV !== "production") {
    return parseLocationCode(devOverride)
  }
  return {
    country: normalizeCode(headers.get("x-vercel-ip-country")),
    region: normalizeCode(headers.get("x-vercel-ip-country-region")),
  }
}

/** "US-IL" → { country: "US", region: "IL" }; "IN" → { country: "IN", region: null }. */
export function parseLocationCode(code: string): VoiceLocation {
  const [country, region] = code.split("-")
  return { country: normalizeCode(country), region: normalizeCode(region) }
}

function normalizeCode(value: string | null | undefined): string | null {
  const trimmed = value?.trim().toUpperCase()
  // Vercel reports unknown as "XX"-style placeholders on some edges; treat anything
  // that is not a plain 1-3 character code as unknown.
  if (!trimmed || !/^[A-Z0-9]{1,3}$/.test(trimmed) || trimmed === "XX") return null
  return trimmed
}
