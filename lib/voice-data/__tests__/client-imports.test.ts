import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * The voice-data browser code must never value-import a module that reaches
 * firebase-admin. Vitest runs everything in Node, so a bad import passes every unit
 * test and only fails the production build: that is how a consent-prompt import of
 * status.ts (which imports consent.ts, which imports firebase-admin) broke the
 * 2026-12-03 deploy. Type-only imports are fine; they are erased.
 */
const SERVER_ONLY = [
  "@/lib/firebase-admin",
  "voice-data/consent",
  "voice-data/status",
  "voice-data/recordings-store",
  "voice-data/events",
  "voice-data/admin-readout",
  "voice-data/config",
  "./status",
  "../status",
  "./consent",
  "../consent",
]

const root = process.cwd()
const clientFiles = [
  ...readdirSync(join(root, "components/voice-data"))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `components/voice-data/${f}`),
  ...readdirSync(join(root, "lib/voice-data/client")).map((f) => `lib/voice-data/client/${f}`),
  "lib/voice-data/prompt-eligibility.ts",
  "components/account/VoiceDataConsentCard.tsx",
  "app/admin/voice-data/page.tsx",
]

function valueImports(source: string): string[] {
  const specifiers: string[] = []
  for (const match of source.matchAll(/^import\s+(?!type\s)[\s\S]*?from\s+["']([^"']+)["']/gm)) {
    specifiers.push(match[1])
  }
  return specifiers
}

describe("voice-data browser code imports no server-only module", () => {
  it.each(clientFiles)("%s", (file) => {
    const bad = valueImports(readFileSync(join(root, file), "utf8")).filter((spec) =>
      SERVER_ONLY.some((server) => spec === server || spec.endsWith(server))
    )
    expect(bad).toEqual([])
  })

  it("catches the import that broke the build", () => {
    expect(valueImports('import { shouldPrompt } from "@/lib/voice-data/status"')).toEqual([
      "@/lib/voice-data/status",
    ])
    expect(valueImports('import type { X } from "@/lib/voice-data/status"')).toEqual([])
  })
})
