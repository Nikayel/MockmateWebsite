// @vitest-environment jsdom
/**
 * System Design on the shared lesson flow: Apply and Practice share one Design screen, the reading
 * page's `?start=apply` lands there with Read done, and "done" is an explicit click that finishes
 * the whole lesson (a free-text design is never auto-graded).
 */
import type { ReactNode } from "react"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { freshSections, useTutorialStore } from "@/lib/stores/tutorial-store"

vi.mock("../useTutorialProgressSync", () => ({
  useTutorialProgressSync: () => ({ reload: vi.fn() }),
}))
vi.mock("../useLearnTimeTracker", () => ({ useLearnTimeTracker: () => {} }))
vi.mock("../useCompletedLessons", () => ({
  useCompletedLessons: () => new Set<string>(),
  notifyLessonCompletedChange: vi.fn(),
}))
vi.mock("@/lib/tutorials/design-answers-client", () => ({
  fetchDesignAnswer: vi.fn(async () => null),
  saveDesignAnswer: vi.fn(),
}))
vi.mock("../LessonTelemetryProvider", () => ({
  LessonTelemetryProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock("../LessonWorkspaceShell", () => ({
  LessonWorkspaceShell: ({ children, active }: { children: ReactNode; active: string }) => (
    <div data-active={active} data-testid="shell">
      {children}
    </div>
  ),
}))
vi.mock("../LessonHeader", () => ({ LessonHeader: () => null }))
vi.mock("../TeachPanel", () => ({ TeachPanel: () => <p>read phase</p> }))
vi.mock("../DesignAnswerPanel", () => ({
  DesignAnswerPanel: ({ onReady }: { onReady: () => void }) => (
    <button type="button" onClick={onReady}>
      design ready
    </button>
  ),
}))

const { SystemDesignLessonPlayer } = await import("../SystemDesignLessonPlayer")

const ex = (id: string) => ({ id, prompt: "", starterAnswer: "" })
const lesson = {
  id: "sd-x",
  title: "X",
  skills: [],
  teach: { markdown: "" },
  apply: ex("a"),
  practice: ex("p"),
} as never
const level = { id: 0, slug: "l0", title: "L0" } as never
const nav = {
  lessonNumber: 1,
  totalInLevel: 2,
  levelLessonIds: ["sd-x"],
  upNext: [],
  nextStep: { kind: "finished" },
} as never

beforeEach(() => {
  useTutorialStore.setState({
    lessonId: "sd-x",
    sections: freshSections(),
    isLoading: false,
    error: null,
  })
})
afterEach(cleanup)

describe("SystemDesignLessonPlayer flow", () => {
  it("lands on Design with Read done when arriving from the reading page", async () => {
    render(<SystemDesignLessonPlayer lesson={lesson} level={level} nav={nav} entryPhase="apply" />)
    await waitFor(() => expect(screen.getByTestId("shell").dataset.active).toBe("apply"))
    expect(useTutorialStore.getState().sections.teach).toBe("completed")
  })

  it("keeps done an explicit click that finishes the lesson", async () => {
    render(<SystemDesignLessonPlayer lesson={lesson} level={level} nav={nav} entryPhase="apply" />)
    fireEvent.click(await screen.findByText("design ready"))
    expect(useTutorialStore.getState().sections.apply).not.toBe("completed")
    fireEvent.click(screen.getByText("Mark as done"))
    const { sections } = useTutorialStore.getState()
    expect([sections.apply, sections.practice]).toEqual(["completed", "completed"])
    expect(screen.getByText("You finished the course")).toBeTruthy()
  })
})
