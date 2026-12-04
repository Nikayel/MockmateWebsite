// @vitest-environment jsdom
/**
 * The Python lesson flow between phases:
 *  - a pass saves the section on the spot (no "Mark as done" click) and offers one next step;
 *  - arriving from the public reading page (`?start=apply`) opens Apply with Read recorded as done.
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
vi.mock("@/lib/tutorials/level-preference", () => ({ rememberLevel: () => {} }))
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
vi.mock("../ExerciseRunner", () => ({
  ExerciseRunner: ({ onPass }: { onPass?: () => void }) => (
    <button type="button" onClick={() => onPass?.()}>
      pass the tests
    </button>
  ),
}))

const { LessonPlayer } = await import("../LessonPlayer")

const exercise = (id: string) => ({ id, starterCode: "", prompt: "", tests: [] })
const lesson = {
  id: "py-l1-x",
  title: "X",
  skills: [],
  teach: { markdown: "" },
  apply: exercise("a"),
  practice: exercise("p"),
} as never
const level = { id: 1, slug: "l1", title: "L1" } as never
const nav = {
  lessonNumber: 1,
  totalInLevel: 3,
  levelLessonIds: ["py-l1-x"],
  upNext: [],
  nextStep: { kind: "finished" },
} as never

beforeEach(() => {
  useTutorialStore.setState({
    lessonId: "py-l1-x",
    sections: freshSections(),
    isLoading: false,
    error: null,
  })
})
afterEach(cleanup)

describe("LessonPlayer phase flow", () => {
  it("opens Apply with Read done when the learner came from the reading page", async () => {
    render(<LessonPlayer lesson={lesson} level={level} nav={nav} entryPhase="apply" />)
    await waitFor(() => expect(screen.getByTestId("shell").dataset.active).toBe("apply"))
    expect(useTutorialStore.getState().sections.teach).toBe("completed")
  })

  it("opens on Read without the entry param", async () => {
    render(<LessonPlayer lesson={lesson} level={level} nav={nav} />)
    await waitFor(() => expect(screen.getByText("read phase")).toBeTruthy())
    expect(useTutorialStore.getState().sections.teach).toBe("not_started")
  })

  it("saves Apply on pass and offers one next step, with no Mark as done click", async () => {
    render(<LessonPlayer lesson={lesson} level={level} nav={nav} entryPhase="apply" />)
    fireEvent.click(await screen.findByText("pass the tests"))
    expect(useTutorialStore.getState().sections.apply).toBe("completed")
    expect(screen.queryByText("Mark as done")).toBeNull()
    fireEvent.click(screen.getByText("Continue to Practice"))
    expect(screen.getByTestId("shell").dataset.active).toBe("practice")
  })
})
