// @vitest-environment jsdom
/**
 * Regression test for System Design Level 0 (`levelId: 0`): `!levelId` previously treated 0 as
 * falsy, silently disabling progress load, autosave, and funnel analytics on all 15 L0 lessons.
 */
import { cleanup, render, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useTutorialStore } from "@/lib/stores/tutorial-store"

const fetchLessonProgress = vi.fn()
const saveLessonProgress = vi.fn()
const trackEvent = vi.fn()

vi.mock("@/lib/tutorials/progress-client", () => ({
  fetchLessonProgress: (...args: unknown[]) => fetchLessonProgress(...args),
  saveLessonProgress: (...args: unknown[]) => saveLessonProgress(...args),
}))

vi.mock("@/lib/analytics", () => ({
  trackEvent: (...args: unknown[]) => trackEvent(...args),
}))

const { useTutorialProgressSync } = await import("../useTutorialProgressSync")

function Harness({ lessonId, levelId }: { lessonId: string; levelId: 0 | 1 }) {
  useTutorialProgressSync(lessonId, levelId)
  return null
}

beforeEach(() => {
  vi.clearAllMocks()
  useTutorialStore.setState({
    lessonId: null,
    levelId: null,
    sections: { teach: "not_started", apply: "not_started", practice: "not_started" },
    lessonStatus: "not_started",
    lastExerciseScore: undefined,
    isLoading: false,
    error: null,
  })
})

afterEach(cleanup)

describe("useTutorialProgressSync (Level 0 regression)", () => {
  it("loads and initializes progress when levelId is 0", async () => {
    fetchLessonProgress.mockResolvedValueOnce(null)
    render(<Harness lessonId="sd-l0-clarify-scope" levelId={0} />)

    await waitFor(() => {
      expect(fetchLessonProgress).toHaveBeenCalledWith("sd-l0-clarify-scope")
    })
    expect(useTutorialStore.getState().lessonId).toBe("sd-l0-clarify-scope")
    expect(useTutorialStore.getState().levelId).toBe(0)
  })

  it("saves progress on unmount flush when levelId is 0", async () => {
    fetchLessonProgress.mockResolvedValueOnce(null)
    saveLessonProgress.mockResolvedValueOnce(null)

    const { unmount } = render(<Harness lessonId="sd-l0-clarify-scope" levelId={0} />)
    await waitFor(() => expect(fetchLessonProgress).toHaveBeenCalledTimes(1))

    useTutorialStore.getState().completeSection("teach")
    await waitFor(() =>
      expect(trackEvent).toHaveBeenCalledWith("lesson_started", {
        lessonId: "sd-l0-clarify-scope",
        levelId: 0,
      })
    )

    unmount()
    expect(saveLessonProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        lessonId: "sd-l0-clarify-scope",
        levelId: 0,
      })
    )
  })
})
