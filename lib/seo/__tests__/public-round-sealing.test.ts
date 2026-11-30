// @vitest-environment node
/**
 * Security sealing gate for public debugging round pages (`/rounds/debugging/[scenarioId]`).
 *
 * Every debugging and feature-addition round is statically generated from `PublicRound`.
 * Anything that survives `toPublicRound` is published to crawlers and end users permanently,
 * so this suite checks EVERY round in the live registry against:
 *   1. Exact allowlisted keys and forbidden gated field names at any depth.
 *   2. Every sealed `bugDescription`, `groundTruth`, `rootCauseRubric`, `solutionMd`,
 *      `minimalFix`, `bugSummary`, `bugLocation`, `redHerrings`, `phase2`, `buggyOutput`,
 *      and `referenceFiles` from `lib/scenarios/sealed/`.
 *   3. Every hidden test file, editable source file, hint, and pack `expectedOutput` oracle.
 *   4. Canary tests proving the leak detector fails when a secret is deliberately leaked.
 */
import { describe, expect, it } from "vitest"

import type { SealedPackContent } from "@/lib/bugfix/packs/types"
import { scenarios as allScenarios } from "@/lib/scenarios"
import { addFunctionalityScenarios } from "@/lib/scenarios/add-functionality"
import { bugfixScenarios } from "@/lib/scenarios/real-world/bugfix/all"
import {
  loadSealedLegacyBugfix,
  type SealedLegacyScenario,
} from "@/lib/scenarios/sealed/legacy-registry.server"
import { loadSealedPack } from "@/lib/scenarios/sealed/registry.server"
import {
  ALLOWED_PUBLIC_ROUND_KEYS,
  canonicalPublicRoundId,
  GATED_ROUND_FIELD_NAMES,
  getPublicRoundById,
  getRelatedPublicRounds,
  listPublicRounds,
  publicRoundMetaDescription,
  publicRoundMetadata,
  publicRoundPath,
  startRoundHref,
  type DebuggingScenario,
  type PublicRound,
} from "../public-round"

const ALL_RAW_DEBUGGING: DebuggingScenario[] = [...bugfixScenarios, ...addFunctionalityScenarios]
const RAW_BY_ID = new Map<string, DebuggingScenario>(ALL_RAW_DEBUGGING.map((s) => [s.id, s]))

/** Minimum snippet length for line-level code/prose leak matching to avoid generic stopwords. */
const MIN_SNIPPET_LENGTH = 28

function collectKeys(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, into)
    return
  }
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      into.add(key)
      collectKeys(child, into)
    }
  }
}

function collectStrings(value: unknown, into: string[]): void {
  if (typeof value === "string") {
    into.push(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, into)
    return
  }
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) collectStrings(child, into)
  }
}

function normalizeForMatch(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase()
}

/**
 * Extract distinctive executable code lines (skipping plain prose docstrings and comments,
 * which sometimes repeat the incident description from task.md).
 */
function extractDistinctiveCodeLines(text: string): string[] {
  const withoutTripleQuotes = text.replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, "")
  return withoutTripleQuotes
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length >= MIN_SNIPPET_LENGTH)
    .filter(
      (line) => !line.startsWith("#") && !line.startsWith("//") && !line.startsWith("import ")
    )
    .filter((line) => /[=(){}[\]:;]|\b(def|class|function|const|let|return|assert)\b/.test(line))
}

interface LeakMatch {
  source: string
  snippet: string
}

/**
 * Scan one `PublicRound` (both raw string leaves and JSON-serialized output) against all sealed
 * and non-public strings for its scenario. Checking both raw leaves and JSON ensures secrets with
 * quotes or newlines cannot evade matching via JSON escaping.
 */
function findPublicRoundLeaks(
  round: PublicRound,
  raw: DebuggingScenario,
  sealedPack: SealedPackContent | null,
  sealedLegacy: SealedLegacyScenario | null
): LeakMatch[] {
  const leaks: LeakMatch[] = []
  const leaves: string[] = []
  collectStrings(round, leaves)
  const haystack = normalizeForMatch(`${leaves.join("\n")}\n${JSON.stringify(round)}`)

  const checkString = (source: string, secret: string | undefined): void => {
    if (!secret) return
    const normalized = normalizeForMatch(secret)
    if (normalized.length < 16) return
    if (haystack.includes(normalized)) {
      leaks.push({ source, snippet: normalized.slice(0, 90) })
    }
  }

  const checkCodeLines = (source: string, code: string | undefined): void => {
    if (!code) return
    checkString(source, code)
    for (const line of extractDistinctiveCodeLines(code)) {
      const normalized = normalizeForMatch(line)
      if (haystack.includes(normalized)) {
        leaks.push({ source: `${source} (line)`, snippet: normalized.slice(0, 90) })
        break
      }
    }
  }

  // 1. Sealed legacy scenario secrets (bugfix + add-functionality)
  if (sealedLegacy) {
    checkString("sealedLegacy.bugDescription", sealedLegacy.bugDescription)
    checkString("sealedLegacy.groundTruth", sealedLegacy.groundTruth)
    checkString("sealedLegacy.fixTradeoffs", sealedLegacy.fixTradeoffs)
    for (const rubricItem of sealedLegacy.rootCauseRubric ?? []) {
      checkString("sealedLegacy.rootCauseRubric", rubricItem)
    }
    for (const refFile of sealedLegacy.referenceFiles) {
      checkCodeLines(`sealedLegacy.referenceFiles:${refFile.path}`, refFile.content)
    }
  }

  // 2. Sealed pack secrets
  if (sealedPack) {
    checkString("sealedPack.bugSummary", sealedPack.bugSummary)
    checkString("sealedPack.minimalFix", sealedPack.minimalFix)
    checkString("sealedPack.bugLocation", sealedPack.bugLocation)
    checkString("sealedPack.solutionMd", sealedPack.solutionMd)
    checkString("sealedPack.survivalStory", sealedPack.survivalStory)
    checkString("sealedPack.buggyOutput", sealedPack.buggyOutput)
    checkString("sealedPack.phase2.specPatch", sealedPack.phase2.specPatch)
    checkString("sealedPack.phase2.fixturePatch", sealedPack.phase2.fixturePatch)
    checkString("sealedPack.phase2.expectedOutputV2", sealedPack.phase2.expectedOutputV2)
    for (const item of sealedPack.debriefRubric) {
      checkString("sealedPack.debriefRubric", item)
    }
    for (const herring of sealedPack.redHerrings) {
      checkString("sealedPack.redHerrings.looksWrongBecause", herring.looksWrongBecause)
      checkString("sealedPack.redHerrings.provablyInnocentBecause", herring.provablyInnocentBecause)
    }
  }

  // 3. Pack expected-output oracle (never publish on public pages)
  if (raw.type === "bugfix" && raw.pack) {
    checkString("pack.expectedOutput", raw.pack.expectedOutput)
    const oracleLines = raw.pack.expectedOutput
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length >= 12 && !line.startsWith("==="))
    for (const oracleLine of oracleLines) {
      if (haystack.includes(normalizeForMatch(oracleLine))) {
        leaks.push({ source: "pack.expectedOutput (line)", snippet: oracleLine })
        break
      }
    }
  }

  // 4. Hints, raw source code, hidden tests, and test runners
  for (const hint of raw.hints) {
    checkString("scenario.hints", hint)
  }

  if (raw.type === "bugfix") {
    for (const [lang, code] of Object.entries(raw.buggyCode)) {
      checkCodeLines(`buggyCode.${lang}`, code)
    }
  } else {
    for (const [lang, code] of Object.entries(raw.existingCode)) {
      checkCodeLines(`existingCode.${lang}`, code)
    }
  }

  if (raw.workspace) {
    const hiddenPaths = new Set<string>(raw.workspace.hiddenTestPaths)
    if (raw.workspace.testRunnerPath) hiddenPaths.add(raw.workspace.testRunnerPath)

    for (const file of raw.workspace.files) {
      if (file.hidden || hiddenPaths.has(file.path)) {
        checkCodeLines(`hiddenFile:${file.path}`, file.content)
      } else if (file.role === "editable" || file.role === "test") {
        checkCodeLines(`workspaceFile:${file.path}`, file.content)
      }
    }
    for (const refFile of raw.workspace.referenceFiles ?? []) {
      checkCodeLines(`workspace.referenceFiles:${refFile.path}`, refFile.content)
    }
  }

  return leaks
}

describe("public debugging round sealing", () => {
  const publicRounds = listPublicRounds()

  it("covers every bugfix and add-functionality scenario and excludes DSA and system design", () => {
    expect(publicRounds.length).toBe(ALL_RAW_DEBUGGING.length)
    expect(publicRounds.length).toBeGreaterThanOrEqual(32)

    const ids = publicRounds.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)

    const nonDebugging = allScenarios.filter(
      (s) => s.type !== "bugfix" && s.type !== "add-functionality"
    )
    expect(nonDebugging.length).toBeGreaterThan(50)
    for (const scenario of nonDebugging) {
      expect(getPublicRoundById(scenario.id), `should exclude ${scenario.id}`).toBeUndefined()
    }
  })

  it("exposes only exact allowlisted keys and zero gated field names at any depth", () => {
    for (const round of publicRounds) {
      expect(Object.keys(round).sort(), `keys for ${round.id}`).toEqual([
        ...ALLOWED_PUBLIC_ROUND_KEYS,
      ])

      const allKeys = new Set<string>()
      collectKeys(round, allKeys)
      for (const gated of GATED_ROUND_FIELD_NAMES) {
        expect(allKeys.has(gated), `${round.id} leaked key ${gated}`).toBe(false)
      }
    }
  })

  it("lists only visible workspace file names and never hidden test or runner paths", () => {
    for (const round of publicRounds) {
      const raw = RAW_BY_ID.get(round.id)!
      expect(round.fileNames.length, `${round.id} should list files`).toBeGreaterThan(0)
      const hiddenPaths = new Set<string>([
        ...(raw.workspace?.hiddenTestPaths ?? []),
        ...(raw.workspace?.testRunnerPath ? [raw.workspace.testRunnerPath] : []),
        ...(raw.workspace?.files.filter((f) => f.hidden).map((f) => f.path) ?? []),
      ])
      for (const name of round.fileNames) {
        expect(hiddenPaths.has(name), `${round.id} listed hidden file ${name}`).toBe(false)
      }
    }
  })

  it("emits unique title, description, canonical URL, and no em/en dashes for every round", () => {
    const titles = new Set<string>()
    const descriptions = new Set<string>()
    const canonicals = new Set<string>()

    for (const round of publicRounds) {
      const serialized = JSON.stringify(round)
      expect(serialized, `${round.id} contains em/en dash`).not.toMatch(/[—–]/)
      expect(round.incidentBrief.length, `${round.id} brief too short`).toBeGreaterThan(100)
      expect(
        round.whatIsAssessed.length,
        `${round.id} missing assessment dimensions`
      ).toBeGreaterThan(0)

      const metadata = publicRoundMetadata(round)
      const title =
        metadata.title && typeof metadata.title === "object" && "absolute" in metadata.title
          ? metadata.title.absolute
          : ""
      const description = publicRoundMetaDescription(round)
      const canonical = String(metadata.alternates?.canonical ?? "")

      expect(title.length).toBeGreaterThan(0)
      expect(description.length).toBeLessThanOrEqual(160)
      // A language twin's canonical is its primary's page.
      expect(canonical).toContain(publicRoundPath(canonicalPublicRoundId(round.id)))
      expect(startRoundHref(round.id)).toBe(
        `/interview?track=debugging&scenario=${encodeURIComponent(round.id)}&practice=true`
      )

      titles.add(title)
      // A twin shares its primary's summary, and its canonical is the primary's page anyway.
      if (canonicalPublicRoundId(round.id) === round.id) descriptions.add(description)
      if (canonicalPublicRoundId(round.id) === round.id) canonicals.add(canonical)

      const related = getRelatedPublicRounds(round, 3)
      expect(related).toHaveLength(3)
      expect(related.some((r) => r.id === round.id)).toBe(false)
    }

    expect(titles.size).toBe(publicRounds.length)
    const primaries = publicRounds.filter((round) => canonicalPublicRoundId(round.id) === round.id)
    expect(descriptions.size).toBe(primaries.length)
    expect(canonicals.size).toBe(primaries.length)
  })

  it("never leaks bugDescription, root cause, reference code, hidden tests, hints, or oracles on any round", async () => {
    const allLeaks: string[] = []
    let checkedSealedLegacy = 0
    let checkedSealedPacks = 0

    for (const round of publicRounds) {
      const raw = RAW_BY_ID.get(round.id)!
      const [sealedPack, sealedLegacy] = await Promise.all([
        loadSealedPack(round.id),
        loadSealedLegacyBugfix(round.id),
      ])
      if (sealedPack) checkedSealedPacks += 1
      if (sealedLegacy) checkedSealedLegacy += 1

      const leaks = findPublicRoundLeaks(round, raw, sealedPack, sealedLegacy)
      for (const leak of leaks) {
        allLeaks.push(`${round.id} [${leak.source}]: ${leak.snippet}`)
      }
    }

    // Ensure the sealing registries actually loaded so this suite can never pass vacuously.
    expect(checkedSealedPacks).toBeGreaterThanOrEqual(14)
    expect(checkedSealedLegacy).toBeGreaterThanOrEqual(18)
    expect(allLeaks).toEqual([])
  })

  describe("canary checks: the leak detector fails when any secret is deliberately leaked", () => {
    it("catches a leaked sealed bugDescription", async () => {
      const id = "bugfix-search-race"
      const round = getPublicRoundById(id)!
      const raw = RAW_BY_ID.get(id)!
      const sealedLegacy = await loadSealedLegacyBugfix(id)
      expect(sealedLegacy?.bugDescription).toBeTruthy()

      const leaked: PublicRound = {
        ...round,
        incidentBrief: `${round.incidentBrief}\n${sealedLegacy!.bugDescription}`,
      }
      const matches = findPublicRoundLeaks(leaked, raw, null, sealedLegacy)
      expect(matches.some((m) => m.source === "sealedLegacy.bugDescription")).toBe(true)
    })

    it("catches leaked sealed reference solution code", async () => {
      const id = "add-feature-support-ticket-search"
      const round = getPublicRoundById(id)!
      const raw = RAW_BY_ID.get(id)!
      const sealedLegacy = await loadSealedLegacyBugfix(id)
      expect(sealedLegacy?.referenceFiles.length).toBeGreaterThan(0)

      const leaked: PublicRound = {
        ...round,
        incidentBrief: `${round.incidentBrief}\n${sealedLegacy!.referenceFiles[0].content}`,
      }
      const matches = findPublicRoundLeaks(leaked, raw, null, sealedLegacy)
      expect(matches.some((m) => m.source.startsWith("sealedLegacy.referenceFiles"))).toBe(true)
    })

    it("catches leaked hidden test content", async () => {
      const id = "bugfix-billing-webhook-idempotency"
      const round = getPublicRoundById(id)!
      const raw = RAW_BY_ID.get(id)!
      const hiddenFile = raw.workspace!.files.find((f) => f.hidden)!
      expect(hiddenFile).toBeDefined()

      const leaked: PublicRound = {
        ...round,
        incidentBrief: `${round.incidentBrief}\n${hiddenFile.content}`,
      }
      const matches = findPublicRoundLeaks(leaked, raw, null, null)
      expect(matches.some((m) => m.source.startsWith("hiddenFile:"))).toBe(true)
    })

    it("catches a leaked pack oracle expectedOutput or sealed minimalFix", async () => {
      const id = "stripe-webhook-idempotency"
      const round = getPublicRoundById(id)!
      const raw = RAW_BY_ID.get(id)!
      const sealedPack = await loadSealedPack(id)
      expect(sealedPack?.minimalFix).toBeTruthy()
      expect(raw.type === "bugfix" && raw.pack?.expectedOutput).toBeTruthy()

      const leakedOracle: PublicRound = {
        ...round,
        incidentBrief: `${round.incidentBrief}\n${raw.type === "bugfix" ? raw.pack!.expectedOutput : ""}`,
      }
      expect(
        findPublicRoundLeaks(leakedOracle, raw, sealedPack, null).some((m) =>
          m.source.startsWith("pack.expectedOutput")
        )
      ).toBe(true)

      const leakedFix: PublicRound = {
        ...round,
        incidentBrief: `${round.incidentBrief}\n${sealedPack!.minimalFix}`,
      }
      expect(
        findPublicRoundLeaks(leakedFix, raw, sealedPack, null).some(
          (m) => m.source === "sealedPack.minimalFix"
        )
      ).toBe(true)
    })
  })
})
