import { describe, expect, it } from "vitest"
import { parseLocationCode } from "../../location"
import { resolveVoicePolicy } from "../resolve"

const at = (code: string) => resolveVoicePolicy(parseLocationCode(code))

describe("resolveVoicePolicy", () => {
  it("applies the baseline everywhere storage is offered", () => {
    const policy = at("SG")
    expect(policy.storageAllowed).toBe(true)
    expect(policy.minAge).toBe(18)
    expect(policy.maxRetentionDays).toBe(365)
    expect(policy.withdrawalDeletionDays).toBe(30)
    expect(policy.requiresSignature).toBe(false)
    expect(policy.disclosures).toEqual(["us-transfer"])
    expect(policy.ruleVersions).toEqual(["baseline@1"])
  })

  it("requires a signed written release in Illinois, and only there", () => {
    const illinois = at("US-IL")
    expect(illinois.requiresSignature).toBe(true)
    expect(illinois.disclosures).toEqual(["us-transfer", "illinois-bipa"])
    expect(illinois.ruleVersions).toEqual(["baseline@1", "us-il@1"])
    expect(at("US-NY").requiresSignature).toBe(false)
  })

  it.each([
    ["US-CO", "colorado-biometric"],
    ["US-TX", "texas-cubi"],
    ["US-WA", "washington-health"],
    ["US-CA", "california-sensitive"],
    ["IN", "india-dpdp"],
    ["BR", "brazil-lgpd"],
    ["NG", "nigeria-ndpa"],
  ])("adds the %s disclosure", (code, disclosure) => {
    const policy = at(code)
    expect(policy.storageAllowed).toBe(true)
    expect(policy.disclosures).toContain(disclosure)
    expect(policy.disclosures).toContain("us-transfer")
  })

  it("treats EU, EEA and Swiss users under GDPR and the AI Act, and excludes DeepSeek", () => {
    for (const code of ["DE", "FR", "NO", "CH"]) {
      const policy = at(code)
      expect(policy.disclosures).toEqual(["us-transfer", "gdpr-explicit", "ai-act-transparency"])
      expect(policy.excludedAiProviders).toEqual(["deepseek"])
    }
  })

  it("excludes DeepSeek for UK users", () => {
    expect(at("GB").excludedAiProviders).toEqual(["deepseek"])
    expect(at("US-CA").excludedAiProviders).toEqual([])
  })

  it.each(["CA-QC", "CN"])("blocks storage in %s", (code) => {
    const policy = at(code)
    expect(policy.storageAllowed).toBe(false)
    expect(policy.blockedReason).toMatch(/Voice mode still works/)
  })

  it("allows the rest of Canada", () => {
    expect(at("CA-ON").storageAllowed).toBe(true)
  })

  it("blocks storage when the country is unknown", () => {
    const policy = resolveVoicePolicy({ country: null, region: null })
    expect(policy.storageAllowed).toBe(false)
  })
})

describe("consent style", () => {
  it("uses the full form in Illinois, the EU/EEA/Switzerland and the UK, one checkbox elsewhere", () => {
    const styleAt = (code: string) => resolveVoicePolicy(parseLocationCode(code)).consentStyle
    for (const code of ["US-IL", "DE", "FR", "NO", "CH", "GB"])
      expect(styleAt(code), code).toBe("explicit")
    for (const code of ["US-NY", "US-CA", "US-TX", "CA-ON", "IN"]) {
      expect(styleAt(code), code).toBe("single-checkbox")
    }
  })
})

describe("parseLocationCode", () => {
  it("splits country and region and rejects placeholders", () => {
    expect(parseLocationCode("us-il")).toEqual({ country: "US", region: "IL" })
    expect(parseLocationCode("IN")).toEqual({ country: "IN", region: null })
    expect(parseLocationCode("XX")).toEqual({ country: null, region: null })
  })
})
