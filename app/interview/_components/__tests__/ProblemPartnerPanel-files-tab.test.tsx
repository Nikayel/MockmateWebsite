/** @vitest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { ProblemColumnCtx } from "../ProblemColumn"
import type { WorkspaceContextFile } from "../../_types"

// The tree stays mounted (so opened folders survive tab switches); its panel is hidden by state.
const treePanelState = () =>
  screen.getByRole("tree", { hidden: true }).closest("[role=tabpanel]")?.getAttribute("data-state")

vi.mock("../ProblemColumn", () => ({ ProblemColumn: () => <p>incident brief</p> }))
vi.mock("../SparraPartnerWidget", () => ({ SparraPartnerWidget: () => <p>sparra chat</p> }))

const { ProblemPartnerPanel } = await import("../ProblemPartnerPanel")

const files: WorkspaceContextFile[] = [
  { path: "app/main.py", content: "" },
  { path: "task.md", content: "# Task", role: "docs" },
]

function renderPanel(scenario: object | null, onFileSelect = vi.fn()) {
  const ctx = {
    focusMode: false,
    selectedScenario: scenario,
    workspaceContext: scenario ? files : [],
    activeWorkspacePath: "app/main.py",
    onWorkspaceFileSelect: onFileSelect,
  } as unknown as ProblemColumnCtx
  render(
    <ProblemPartnerPanel
      problemCtx={ctx}
      hasPartner
      onPartnerExpandedChange={() => {}}
      onOpenPartner={() => {}}
      partner={{ expanded: false, isDebuggingScenario: true } as never}
    />
  )
  return onFileSelect
}

const workspaceScenario = { id: "w", type: "bugfix", executionMode: "workspace", workspace: { files } }

describe("ProblemPartnerPanel Files tab", () => {
  it("shows the brief first and the codebase on its own tab", () => {
    const onFileSelect = renderPanel(workspaceScenario)
    expect(screen.getByText("incident brief")).toBeTruthy()
    expect(treePanelState()).toBe("inactive")

    const filesTab = screen.getByRole("tab", { name: /Files, 2 in this workspace/ })
    expect(filesTab.getAttribute("data-bugfix-tour")).toBe("workspace-files")
    fireEvent.mouseDown(filesTab)
    fireEvent.click(filesTab)

    expect(treePanelState()).toBe("active")
    fireEvent.click(screen.getByText("task.md"))
    expect(onFileSelect).toHaveBeenCalledWith(expect.objectContaining({ path: "task.md" }))
    // Opening a file keeps the explorer on screen.
    expect(treePanelState()).toBe("active")
  })

  it("has no Files tab when there is no prepared codebase", () => {
    renderPanel({ id: "d", type: "dsa" })
    expect(screen.queryByRole("tab", { name: /Files/ })).toBeNull()
  })
})
