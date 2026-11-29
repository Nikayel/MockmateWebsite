import { describe, expect, it } from "vitest"
import { isAnnouncementForViewer } from "../audience"

const guest = { userId: null, tier: "free" }
const freeUser = { userId: "u1", tier: "free" }
const proUser = { userId: "u2", tier: "pro" }

describe("isAnnouncementForViewer", () => {
  // Regression: a "Debugging Bug" toast targeted at "all" covered the logo and
  // menu for every first-time phone visitor, because guests were treated as
  // the free tier and no audience could exclude them.
  it("hides an 'all' announcement from guests unless it opts in", () => {
    expect(isAnnouncementForViewer({ targetAudience: "all" }, guest)).toBe(false)
    expect(isAnnouncementForViewer({}, guest)).toBe(false)
  })

  it("shows an opted-in 'all' announcement to guests", () => {
    expect(isAnnouncementForViewer({ targetAudience: "all", showToGuests: true }, guest)).toBe(true)
  })

  it("never shows tier or specific announcements to guests, even when opted in", () => {
    expect(isAnnouncementForViewer({ targetAudience: "free", showToGuests: true }, guest)).toBe(
      false
    )
    expect(
      isAnnouncementForViewer(
        { targetAudience: "specific", targetUserIds: ["u1"], showToGuests: true },
        guest
      )
    ).toBe(false)
  })

  it("shows 'all' to every signed-in user", () => {
    expect(isAnnouncementForViewer({ targetAudience: "all" }, freeUser)).toBe(true)
    expect(isAnnouncementForViewer({}, proUser)).toBe(true)
  })

  it("matches tier announcements on the signed-in user's tier", () => {
    expect(isAnnouncementForViewer({ targetAudience: "pro" }, proUser)).toBe(true)
    expect(isAnnouncementForViewer({ targetAudience: "pro" }, freeUser)).toBe(false)
    expect(isAnnouncementForViewer({ targetAudience: "free" }, freeUser)).toBe(true)
  })

  it("matches specific announcements on user id", () => {
    const a = { targetAudience: "specific", targetUserIds: ["u1"] }
    expect(isAnnouncementForViewer(a, freeUser)).toBe(true)
    expect(isAnnouncementForViewer(a, proUser)).toBe(false)
    expect(isAnnouncementForViewer({ targetAudience: "specific" }, freeUser)).toBe(false)
  })
})
