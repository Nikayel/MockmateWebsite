import { describe, expect, it } from "vitest"
import { getSpacedRepetitionEmailHtml, getSpacedRepetitionEmailText } from "../templates"

const data = {
  userName: "Sam Lee",
  topic: "Webhook idempotency",
  daysSinceReview: 4,
  scenarioId: "stripe-webhook-idempotency",
  appUrl: "https://www.codesparring.dev",
}

describe("spaced repetition review link", () => {
  it("opens the round through the practice deep link, not the nonexistent /interview/<id>", () => {
    const expected =
      "https://www.codesparring.dev/interview?scenario=stripe-webhook-idempotency&amp;practice=true"
    const html = getSpacedRepetitionEmailHtml(data as never)
    const text = getSpacedRepetitionEmailText(data as never)
    expect(html).not.toContain("/interview/stripe-webhook-idempotency")
    expect(html.includes(expected) || html.includes(expected.replace("&amp;", "&"))).toBe(true)
    expect(text).toContain(
      "https://www.codesparring.dev/interview?scenario=stripe-webhook-idempotency&practice=true"
    )
  })
})
