/**
 * @vitest-environment jsdom
 *
 * The consent form must start with nothing ticked, show each region's notices, and
 * only let the user agree once a purpose, the age confirmation and (in Illinois) a
 * signature are given. Plain DOM reads: this repo does not carry jest-dom.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { VoiceDataConsentForm } from "../VoiceDataConsentForm"
import { DISCLOSURE_TEXT, VOICE_CONSENT_VERSION } from "@/lib/voice-data/consent-copy"
import type { VoiceConsentStatus } from "@/lib/voice-data/status"

afterEach(cleanup)

// Radix's checkbox measures itself; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

function statusFor(
  requiresSignature: boolean,
  consentStyle: "single-checkbox" | "explicit" = "explicit"
): VoiceConsentStatus {
  return {
    available: true,
    currentVersion: VOICE_CONSENT_VERSION,
    consent: null,
    canStore: false,
    policy: {
      storageAllowed: true,
      blockedReason: null,
      minAge: 18,
      maxRetentionDays: 365,
      requiresSignature,
      consentStyle,
      disclosures: requiresSignature ? ["us-transfer", "illinois-bipa"] : ["us-transfer"],
    },
  }
}

const submitButton = () =>
  screen.getByRole("button", { name: /save my choice/i }) as HTMLButtonElement

describe("VoiceDataConsentForm", () => {
  it("starts unticked and cannot be submitted until a purpose and age are confirmed", () => {
    const onSubmit = vi.fn()
    render(
      <VoiceDataConsentForm
        status={statusFor(false)}
        saving={false}
        onSubmit={onSubmit}
        declineLabel="No thanks"
        onDecline={vi.fn()}
      />
    )
    const boxes = screen.getAllByRole("checkbox")
    expect(boxes.every((box) => box.getAttribute("aria-checked") === "false")).toBe(true)
    expect(submitButton().disabled).toBe(true)

    fireEvent.click(screen.getByLabelText(/train CodeSparring's own speaking-cues model/i))
    expect(submitButton().disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/18 or older/i))
    expect(submitButton().disabled).toBe(false)

    fireEvent.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith({
      style: "explicit",
      purposes: { productImprovement: false, cuesModelTraining: true },
      ageConfirmed: true,
      signatureName: null,
    })
  })

  it("shows the Illinois notice and requires a typed signature there", () => {
    const onSubmit = vi.fn()
    render(
      <VoiceDataConsentForm
        status={statusFor(true)}
        saving={false}
        onSubmit={onSubmit}
        declineLabel="No thanks"
        onDecline={vi.fn()}
      />
    )
    expect(screen.getByText(DISCLOSURE_TEXT["illinois-bipa"])).toBeTruthy()

    fireEvent.click(screen.getByLabelText(/Store my voice recordings/i))
    fireEvent.click(screen.getByLabelText(/18 or older/i))
    expect(submitButton().disabled).toBe(true)

    fireEvent.change(screen.getByLabelText(/electronic signature/i), {
      target: { value: "Ada Lovelace" },
    })
    fireEvent.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ signatureName: "Ada Lovelace" })
    )
  })

  it("shows one unticked checkbox with a privacy policy link where allowed, meaning yes to both", () => {
    const onSubmit = vi.fn()
    render(
      <VoiceDataConsentForm
        status={statusFor(false, "single-checkbox")}
        saving={false}
        onSubmit={onSubmit}
        declineLabel="No thanks"
        onDecline={vi.fn()}
      />
    )
    const boxes = screen.getAllByRole("checkbox")
    expect(boxes).toHaveLength(1)
    expect(boxes[0].getAttribute("aria-checked")).toBe("false")
    expect(submitButton().disabled).toBe(true)
    expect(screen.getByRole("link", { name: /privacy policy/i }).getAttribute("href")).toBe(
      "/legal#voice-recordings"
    )
    expect(screen.getByText(DISCLOSURE_TEXT["us-transfer"])).toBeTruthy()

    fireEvent.click(boxes[0])
    fireEvent.click(submitButton())
    expect(onSubmit).toHaveBeenCalledWith({
      style: "single-checkbox",
      purposes: { productImprovement: true, cuesModelTraining: true },
      ageConfirmed: true,
      signatureName: null,
    })
  })

  it("lets the user decline without ticking anything", () => {
    const onDecline = vi.fn()
    render(
      <VoiceDataConsentForm
        status={statusFor(false)}
        saving={false}
        onSubmit={vi.fn()}
        declineLabel="No thanks"
        onDecline={onDecline}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: "No thanks" }))
    expect(onDecline).toHaveBeenCalledOnce()
  })
})
