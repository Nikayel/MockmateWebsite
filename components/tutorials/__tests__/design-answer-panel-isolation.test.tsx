// @vitest-environment jsdom
/**
 * Regression guards for `DesignAnswerPanel` save failure handling and keyed reset
 * (prevents Practice model answers from leaking after saving Apply).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { DesignAnswerPanel } from "../DesignAnswerPanel"
import type { DesignExercise } from "@/lib/tutorials/types"

afterEach(cleanup)

const APPLY_EX: DesignExercise = {
  id: "sd-test-apply",
  prompt: "Design the primary service.",
  thinkAbout: ["What is the write path?"],
  modelAnswerOutline: ["Apply model answer line"],
}

const PRACTICE_EX: DesignExercise = {
  id: "sd-test-practice",
  prompt: "Now handle 10x scale.",
  thinkAbout: ["What breaks first?"],
  modelAnswerOutline: ["Secret practice model answer"],
}

describe("DesignAnswerPanel state isolation and error handling", () => {
  it("resets reveal and saved state when keyed by exercise id across Apply -> Practice", () => {
    const { rerender } = render(
      <DesignAnswerPanel
        key={APPLY_EX.id}
        exercise={APPLY_EX}
        answer="My apply answer"
        savedAnswer="My apply answer"
        onAnswerChange={vi.fn()}
      />
    )
    fireEvent.click(screen.getByRole("button", { name: /reveal model answer/i }))
    expect(screen.getByText(/Apply model answer line/)).toBeTruthy()

    rerender(
      <DesignAnswerPanel
        key={PRACTICE_EX.id}
        exercise={PRACTICE_EX}
        answer=""
        savedAnswer={undefined}
        onAnswerChange={vi.fn()}
      />
    )
    expect(screen.queryByText(/Secret practice model answer/)).toBeNull()
    expect(
      screen.getByRole("button", { name: /reveal model answer/i }).hasAttribute("disabled")
    ).toBe(true)
  })

  it("does not mark an answer saved when onSave resolves false", async () => {
    const onSave = vi.fn().mockResolvedValue(false)
    render(
      <DesignAnswerPanel
        key={APPLY_EX.id}
        exercise={APPLY_EX}
        answer="Draft answer"
        onAnswerChange={vi.fn()}
        onSave={onSave}
        saveError="Server save failed"
      />
    )
    fireEvent.click(screen.getByRole("button", { name: /save answer/i }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith("Draft answer"))
    expect(screen.queryByText("Answer saved")).toBeNull()
    expect(screen.getByRole("alert").textContent).toContain("Server save failed")
    expect(
      screen.getByRole("button", { name: /reveal model answer/i }).hasAttribute("disabled")
    ).toBe(true)
  })

  it("renders a loadError alert with a Retry button instead of an infinite skeleton", () => {
    const onRetry = vi.fn()
    render(
      <DesignAnswerPanel
        key={APPLY_EX.id}
        exercise={APPLY_EX}
        answer=""
        onAnswerChange={vi.fn()}
        loading={false}
        loadError="Could not load saved answer."
        onRetryLoad={onRetry}
      />
    )
    expect(screen.getByRole("alert").textContent).toContain("Could not load saved answer.")
    fireEvent.click(screen.getByRole("button", { name: /retry/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
