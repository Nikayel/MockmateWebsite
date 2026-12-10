/** @vitest-environment jsdom */

import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { scenarios } from "@/lib/scenarios"

const trackEvent = vi.fn()
vi.mock("@/lib/analytics", () => ({ trackEvent: (...args: unknown[]) => trackEvent(...args) }))
// The up-next card is the shared scenario card; its internals are tested elsewhere.
vi.mock("../ScenarioPracticeChoice", () => ({
  ScenarioPracticeChoice: ({ variants }: { variants: { id: string }[] }) => (
    <p data-testid="up-next">{variants[0].id}</p>
  ),
}))

const { DebuggingPath } = await import("../DebuggingPath")
const { DEBUGGING_PATH_STAGES } = await import("../debugging-path")
const debugging = scenarios.filter(
  (scenario) => scenario.type === "bugfix" || scenario.type === "add-functionality"
)

function renderPath(completedProblems: string[] = [], autoStartNext = false) {
  const onStart = vi.fn()
  const element = (completed: string[]) => (
    <DebuggingPath
      catalog={debugging}
      completedProblems={completed}
      usageLimit={null}
      isStarting={false}
      selectedScenarioId={null}
      onSelect={() => {}}
      onStart={onStart}
      allRoundsHref="/interview?track=debugging&view=all"
      autoStartNext={autoStartNext}
    />
  )
  const { rerender } = render(element(completedProblems))
  return Object.assign(onStart, { rerender: (completed: string[]) => rerender(element(completed)) })
}

describe("DebuggingPath", () => {
  beforeEach(() => {
    window.localStorage.clear()
    trackEvent.mockClear()
  })

  it("puts the warm-up up next and counts finished rounds", () => {
    renderPath()
    expect(screen.getByTestId("up-next").textContent).toBe("bugfix-onboarding")
    expect(screen.getByText("0 of 11 rounds done")).toBeTruthy()
    expect(screen.getByText("Final round")).toBeTruthy()
  })

  it("asks for a reason before skipping, records it, and moves the path on", () => {
    renderPath(["bugfix-onboarding"])
    expect(screen.getByTestId("up-next").textContent).toBe("generic-log-error-rollup")

    fireEvent.click(screen.getByRole("button", { name: /Skip this round/ }))
    const submit = screen.getByRole("button", { name: "Skip round" }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.click(screen.getByLabelText("Too long for today"))
    fireEvent.click(submit)

    expect(screen.getByTestId("up-next").textContent).toBe("datadog-endpoint-latency-peak")
    expect(screen.getByText("Skipped: Too long for today")).toBeTruthy()
    expect(trackEvent).toHaveBeenCalledWith(
      "debugging_path_round_skipped",
      expect.objectContaining({ scenario_id: "generic-log-error-rollup", skip_reason: "too-long" })
    )
    // A skip is not progress.
    expect(screen.getByText("1 of 11 rounds done")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", { name: /Undo skip/ }))
    expect(screen.getByTestId("up-next").textContent).toBe("generic-log-error-rollup")
  })

  it("lets any round start out of order and logs that it was out of order", () => {
    const onStart = renderPath()
    const finale = screen.getByText(/Shelfwise/).closest("li")!
    fireEvent.click(within(finale).getByRole("button", { name: /Start:/ }))
    expect(onStart).toHaveBeenCalledWith(
      expect.objectContaining({ id: "bugfix-agent-checkout-fastapi" })
    )
    expect(trackEvent).toHaveBeenCalledWith(
      "debugging_path_round_started",
      expect.objectContaining({ path_position: 11, in_order: false })
    )
  })

  it("counts a round a guest finished in this browser", () => {
    window.localStorage.setItem(
      "codesparring:debugging-path:v1",
      JSON.stringify({ skips: {}, finished: ["bugfix-onboarding"] })
    )
    renderPath()
    expect(screen.getByText("1 of 11 rounds done")).toBeTruthy()
  })

  describe("first round after sign-up (autoStartNext)", () => {
    it("starts the next round on its own, once, and says it came from onboarding", () => {
      window.history.replaceState({}, "", "/interview?track=debugging&start=next")
      const onStart = renderPath([], true)
      expect(onStart).toHaveBeenCalledTimes(1)
      expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ id: "bugfix-onboarding" }))
      expect(trackEvent).toHaveBeenCalledWith(
        "debugging_path_round_started",
        expect.objectContaining({ scenario_id: "bugfix-onboarding", entry: "onboarding" })
      )
      // Dropped from the address so leaving the round does not start it again.
      expect(window.location.search).toBe("?track=debugging")

      onStart.rerender(["generic-log-error-rollup"])
      expect(onStart).toHaveBeenCalledTimes(1)
    })

    it("skips a round the user already finished as a guest", () => {
      const onStart = renderPath(["bugfix-onboarding"], true)
      expect(onStart).toHaveBeenCalledWith(
        expect.objectContaining({ id: "generic-log-error-rollup" })
      )
    })

    it("starts nothing when every round is done", () => {
      const onStart = renderPath(
        DEBUGGING_PATH_STAGES.flatMap((stage) => stage.roundIds),
        true
      )
      expect(onStart).not.toHaveBeenCalled()
    })

    it("starts nothing without the flag", () => {
      expect(renderPath()).not.toHaveBeenCalled()
    })
  })
})
