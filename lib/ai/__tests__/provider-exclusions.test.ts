import { afterEach, describe, expect, it, vi } from "vitest"

const headerValues = vi.hoisted(() => ({ current: new Headers() }))
vi.mock("next/headers", () => ({ headers: async () => headerValues.current }))

import { aiProvidersExcludedForRequest, isProviderExcluded } from "../provider-exclusions"

afterEach(() => {
  headerValues.current = new Headers()
})

describe("aiProvidersExcludedForRequest", () => {
  it("excludes DeepSeek for EU and UK requests", async () => {
    headerValues.current = new Headers({ "x-vercel-ip-country": "DE" })
    expect(await aiProvidersExcludedForRequest()).toEqual(["deepseek"])
    headerValues.current = new Headers({ "x-vercel-ip-country": "GB" })
    expect(await aiProvidersExcludedForRequest()).toEqual(["deepseek"])
  })

  it("excludes nothing for a US request", async () => {
    headerValues.current = new Headers({ "x-vercel-ip-country": "US" })
    expect(await aiProvidersExcludedForRequest()).toEqual([])
  })
})

describe("isProviderExcluded", () => {
  it("matches a vendor and its model-suffixed provider ids only", () => {
    expect(isProviderExcluded("deepseek", ["deepseek"])).toBe(true)
    expect(isProviderExcluded("deepseek-chat", ["deepseek"])).toBe(true)
    expect(isProviderExcluded("gemini", ["deepseek"])).toBe(false)
    expect(isProviderExcluded("deepseek-chat", [])).toBe(false)
  })
})
