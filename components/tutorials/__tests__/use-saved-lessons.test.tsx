// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"

vi.mock("sonner", () => ({ toast: vi.fn() }))

import { resetSavedLessonsCacheForTest, useSavedLessons } from "../useSavedLessons"

describe("useSavedLessons", () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetSavedLessonsCacheForTest()
  })

  it("toggles saved state, persists to localStorage, and syncs sibling hooks", () => {
    const first = renderHook(() => useSavedLessons())
    const second = renderHook(() => useSavedLessons())

    expect(first.result.current.isSaved("sd-l11-rag-architecture")).toBe(false)

    act(() => {
      first.result.current.toggleSaved("sd-l11-rag-architecture", "RAG Architecture")
    })

    expect(first.result.current.isSaved("sd-l11-rag-architecture")).toBe(true)
    expect(second.result.current.isSaved("sd-l11-rag-architecture")).toBe(true)
    expect(window.localStorage.getItem("codesparring.learn.savedLessons.v1")).toContain(
      "sd-l11-rag-architecture"
    )

    act(() => {
      second.result.current.toggleSaved("sd-l11-rag-architecture")
    })

    expect(first.result.current.isSaved("sd-l11-rag-architecture")).toBe(false)
    expect(second.result.current.isSaved("sd-l11-rag-architecture")).toBe(false)
  })
})
