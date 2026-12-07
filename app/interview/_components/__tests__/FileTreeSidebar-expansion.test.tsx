/** @vitest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { FileTreeSidebar } from "../FileTreeSidebar"
import type { WorkspaceContextFile } from "../../_types"

// 30 files: over the large-workspace threshold, so folders start collapsed.
function workspace(edit = ""): WorkspaceContextFile[] {
  const files: WorkspaceContextFile[] = [
    { path: "app/main.py", content: `app = None${edit}` },
    { path: "docs/inventory-api.md", content: "# Inventory" },
  ]
  for (let i = 0; i < 28; i += 1) files.push({ path: `app/services/s${i}.py`, content: "" })
  return files
}

describe("FileTreeSidebar in a large workspace", () => {
  it("keeps a folder the candidate opened expanded while they type", () => {
    const { rerender } = render(<FileTreeSidebar files={workspace()} activePath="app/main.py" />)
    expect(screen.queryByText("inventory-api.md")).toBeNull()

    fireEvent.click(screen.getByText("docs"))
    expect(screen.getByText("inventory-api.md")).toBeTruthy()

    // A keystroke rebuilds the files array with the same paths.
    rerender(<FileTreeSidebar files={workspace(" # edited")} activePath="app/main.py" />)
    expect(screen.getByText("inventory-api.md")).toBeTruthy()
  })
})
