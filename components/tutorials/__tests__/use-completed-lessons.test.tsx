// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"

const mockAuth = { user: null as { id: string } | null, initialized: true }
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => mockAuth,
}))

const mockSaveSingle = vi.fn()
const mockSaveBatch = vi.fn()
const mockFetchAll = vi.fn()

vi.mock("@/lib/tutorials/progress-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tutorials/progress-client")>()
  return {
    ...actual,
    fetchAllProgress: (...args: unknown[]) => mockFetchAll(...args),
    saveLessonProgress: (...args: unknown[]) => mockSaveSingle(...args),
    saveLessonProgressBatch: (...args: unknown[]) => mockSaveBatch(...args),
  }
})

const mockToast = vi.fn()
const mockToastError = vi.fn()
vi.mock("sonner", () => ({
  toast: Object.assign((...args: unknown[]) => mockToast(...args), {
    error: (...args: unknown[]) => mockToastError(...args),
  }),
}))

import { resetCompletedLessonsCacheForTest, useLessonCompletion } from "../useCompletedLessons"

describe("useLessonCompletion", () => {
  beforeEach(() => {
    resetCompletedLessonsCacheForTest()
    window.localStorage.clear()
    mockAuth.user = null
    mockAuth.initialized = true
    mockSaveSingle.mockReset()
    mockSaveBatch.mockReset()
    mockFetchAll.mockReset()
    mockToast.mockReset()
    mockToastError.mockReset()
  })

  it("persists local checkoffs when signed out and supports Undo", async () => {
    const { result } = renderHook(() => useLessonCompletion())
    expect(result.current.signedIn).toBe(false)
    expect(result.current.completed.size).toBe(0)

    await act(async () => {
      result.current.toggleLesson({ lessonId: "sd-l1-dns", levelId: 1 }, "DNS")
    })

    expect(result.current.completed.has("sd-l1-dns")).toBe(true)
    expect(result.current.hasLocalOnlyProgress).toBe(true)
    expect(mockSaveSingle).not.toHaveBeenCalled()
    expect(
      JSON.parse(window.localStorage.getItem("codesparring.learn.localCompleted.v1")!)
    ).toEqual(["sd-l1-dns"])

    // Trigger Undo action from toast payload.
    const toastOpts = mockToast.mock.calls[0]?.[1] as { action?: { onClick: () => void } }
    expect(toastOpts?.action).toBeDefined()
    await act(async () => {
      toastOpts.action!.onClick()
    })
    expect(result.current.completed.has("sd-l1-dns")).toBe(false)
  })

  it("uses batch API when signed in and rolls back optimistically on failure", async () => {
    mockAuth.user = { id: "u-42" }
    mockFetchAll.mockResolvedValue([])
    mockSaveBatch.mockResolvedValue(null) // simulate server failure

    const { result } = renderHook(() => useLessonCompletion())
    await waitFor(() => expect(mockFetchAll).toHaveBeenCalledTimes(1))

    await act(async () => {
      result.current.setLessonsCompleted(
        [
          { lessonId: "sd-l1-dns", levelId: 1 },
          { lessonId: "sd-l1-tls-https", levelId: 1 },
        ],
        true,
        "Level 1"
      )
    })

    expect(mockSaveBatch).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(result.current.completed.size).toBe(0))
    expect(mockToastError).toHaveBeenCalledTimes(1)
  })
})
