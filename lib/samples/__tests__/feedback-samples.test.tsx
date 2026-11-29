/** @vitest-environment jsdom */
import { cleanup, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import TwoSum from "@/app/samples/two-sum-excellent/page"
import BinaryTree from "@/app/samples/binary-tree-good/page"
import DynamicProgramming from "@/app/samples/dynamic-programming-needs-work/page"
import { SAMPLE_NOTE } from "../feedback-samples"

vi.mock("@/components/header", () => ({ Header: () => null }))
vi.mock("@/components/footer", () => ({ Footer: () => null }))

afterEach(cleanup)

const pages = [
  ["Two Sum", TwoSum, "A+"],
  ["Binary Tree Inorder Traversal", BinaryTree, "B+"],
  ["Longest Increasing Subsequence", DynamicProgramming, null],
] as const

describe("sample feedback pages", () => {
  it.each(pages)("%s renders the real report with the illustrative note", (title, Page, grade) => {
    const fetchSpy = vi.fn()
    vi.stubGlobal("fetch", fetchSpy)
    const { container } = render(<Page />)
    expect(container.textContent).toContain(SAMPLE_NOTE)
    expect(container.textContent).toContain(title)
    expect(container.querySelector('section[aria-label="Interview feedback"]')).not.toBeNull()
    if (grade) expect(container.textContent).toContain(`Grade ${grade}`)
    expect(container.textContent).not.toContain("—")
    expect(fetchSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
