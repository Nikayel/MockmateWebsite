// @vitest-environment jsdom
/**
 * The classify check keeps "Check answers" disabled until every item is sorted. A disabled button
 * with no stated reason read as broken in review, so it now says how many items are left.
 */
import { describe, it, expect, afterEach } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { parseWidgetSpec } from "@/lib/tutorials/widgets/schema"
import { WidgetBody } from "../WidgetBody"

afterEach(cleanup)

const spec = {
  type: "check",
  kind: "classify",
  prompt: "Sort each system by its behavior during a partition.",
  buckets: ["CP", "AP"],
  items: [
    { label: "etcd", bucket: "CP" },
    { label: "Cassandra (CL=ONE)", bucket: "AP" },
  ],
}

function renderClassify() {
  const parsed = parseWidgetSpec(JSON.stringify(spec))
  if (!parsed.ok) throw new Error(parsed.error)
  render(<WidgetBody spec={parsed.spec} />)
}

describe("classify check hint", () => {
  it("explains the disabled button and counts down as items are sorted", () => {
    renderClassify()
    const check = screen.getByRole("button", { name: "Check answers" }) as HTMLButtonElement
    expect(check.disabled).toBe(true)
    expect(screen.getByText("Sort 2 more items to check")).toBeDefined()
    expect(check.getAttribute("aria-describedby")).toBeTruthy()

    fireEvent.click(screen.getAllByRole("button", { name: "CP" })[0])
    expect(screen.getByText("Sort 1 more item to check")).toBeDefined()

    fireEvent.click(screen.getAllByRole("button", { name: "AP" })[1])
    expect(check.disabled).toBe(false)
    expect(screen.queryByText(/more item/)).toBeNull()
  })
})
