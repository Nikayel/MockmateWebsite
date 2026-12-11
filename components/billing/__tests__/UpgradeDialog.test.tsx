/** @vitest-environment jsdom */

import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const trackEvent = vi.fn()
vi.mock("@/lib/analytics", () => ({ trackEvent: (...args: unknown[]) => trackEvent(...args) }))

const { UpgradeDialog } = await import("../UpgradeDialog")
const { openUpgradePrompt, useUpgradePrompt } = await import("@/lib/billing/upgrade-prompt-store")

describe("UpgradeDialog", () => {
  beforeEach(() => {
    trackEvent.mockClear()
    act(() => useUpgradePrompt.getState().close())
  })

  it("renders nothing until something asks for it", () => {
    render(<UpgradeDialog />)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("shows the caller's reason with the shared Pro pitch, and logs where it came from", () => {
    render(<UpgradeDialog />)
    act(() =>
      openUpgradePrompt({
        source: "chat-limit",
        code: "TOKEN_RATE_LIMIT_EXCEEDED",
        title: "The interviewer needs a moment",
        description: "Send it again in 20 seconds.",
      })
    )

    const dialog = screen.getByRole("dialog")
    expect(dialog.textContent).toContain("The interviewer needs a moment")
    expect(dialog.textContent).toContain("Send it again in 20 seconds.")
    expect(dialog.textContent).toContain("100 sessions/month")
    expect(trackEvent).toHaveBeenCalledWith("upgrade_prompt_shown", {
      source: "chat-limit",
      code: "TOKEN_RATE_LIMIT_EXCEEDED",
    })

    const link = screen.getByRole("link", { name: "See Pro plans" })
    expect(link.getAttribute("href")).toBe("/upgrade")
    fireEvent.click(link)
    expect(trackEvent).toHaveBeenCalledWith("upgrade_prompt_clicked", {
      source: "chat-limit",
      code: "TOKEN_RATE_LIMIT_EXCEEDED",
    })
  })

  it("closes on Keep practicing, leaving the round where it was", () => {
    render(<UpgradeDialog />)
    act(() => openUpgradePrompt({ source: "chat-limit", title: "t", description: "d" }))
    fireEvent.click(screen.getByRole("button", { name: "Keep practicing" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(useUpgradePrompt.getState().request).toBeNull()
  })
})
