// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: null, initialized: true }),
}))
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("sonner", () => ({ toast: vi.fn() }))

import { resetSavedLessonsCacheForTest } from "@/components/tutorials/useSavedLessons"
import { resetCompletedLessonsCacheForTest } from "@/components/tutorials/useCompletedLessons"
import type { LearnNavTree } from "@/lib/tutorials/learn-nav-types"
import { LearnNavProvider } from "../LearnNavContext"
import { LearnStudyShell } from "../LearnStudyShell"

const SAMPLE_TREE: LearnNavTree = {
  courseId: "system-design",
  courseLabel: "System Design",
  courseHref: "/learn/system-design",
  totalLessons: 2,
  groups: [
    {
      id: "overview",
      title: "Overview & Prep Plans",
      defaultOpen: true,
      items: [
        {
          id: "sd-guide-fast-track",
          title: "Fast Track & Prep Plans",
          kind: "guide",
          levelId: 0,
          levelSlug: "guides",
          href: "/learn/system-design/guides/fast-track",
          estimatedMinutes: 6,
          skills: ["overview"],
          modalities: { hasSim: false, hasPlate: false, hasCode: false },
        },
        {
          id: "sd-l0-single-server-to-millions",
          title: "1 Server to 10M Users",
          kind: "lesson",
          levelId: 0,
          levelSlug: "interview-method",
          href: "/learn/system-design/interview-method/sd-l0-single-server-to-millions",
          workspaceHref:
            "/learn/system-design/interview-method/sd-l0-single-server-to-millions/workspace",
          estimatedMinutes: 15,
          skills: ["scaling"],
          modalities: { hasSim: true, hasPlate: true, hasCode: false },
        },
      ],
    },
    {
      id: "agentic-ai",
      title: "Modern & Agentic AI Systems",
      defaultOpen: false,
      items: [
        {
          id: "sd-l11-rag-architecture",
          title: "RAG Architecture",
          kind: "lesson",
          levelId: 11,
          levelSlug: "specialized-systems",
          href: "/learn/system-design/specialized-systems/sd-l11-rag-architecture",
          workspaceHref:
            "/learn/system-design/specialized-systems/sd-l11-rag-architecture/workspace",
          estimatedMinutes: 20,
          skills: ["rag"],
          modalities: { hasSim: true, hasPlate: true, hasCode: false },
        },
      ],
    },
  ],
}

describe("LearnStudyShell", () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetSavedLessonsCacheForTest()
    resetCompletedLessonsCacheForTest()
  })

  it("emits real anchor hrefs even inside collapsed groups during SSR", () => {
    const html = renderToStaticMarkup(
      <LearnNavProvider navTree={SAMPLE_TREE}>
        <LearnStudyShell
          courseId="system-design"
          activeItemId="sd-l0-single-server-to-millions"
          breadcrumb={[{ label: "Learn", href: "/learn" }, { label: "1 Server to 10M Users" }]}
          headings={[{ id: "stage-1", text: "Stage 1", level: 2 }]}
        >
          <p>Lesson body</p>
        </LearnStudyShell>
      </LearnNavProvider>
    )

    expect(html).toContain("/learn/system-design/guides/fast-track")
    expect(html).toContain("/learn/system-design/specialized-systems/sd-l11-rag-architecture")
    expect(html).toContain("Lesson contents")
    expect(html).toContain("Stage 1")
  })

  it("filters sidebar lessons by track and toggles Save bookmark state", () => {
    render(
      <LearnNavProvider navTree={SAMPLE_TREE}>
        <LearnStudyShell
          courseId="system-design"
          activeItemId="sd-l0-single-server-to-millions"
          breadcrumb={[{ label: "Learn", href: "/learn" }, { label: "1 Server to 10M Users" }]}
          saveTarget={{ id: "sd-l0-single-server-to-millions", title: "1 Server to 10M Users" }}
          headings={[{ id: "stage-1", text: "Stage 1", level: 2 }]}
          modalities={{ hasSim: true, hasPlate: true, hasCode: false }}
        >
          <p>Lesson body</p>
        </LearnStudyShell>
      </LearnNavProvider>
    )

    // Both lessons visible initially on Full Roadmap
    expect(screen.getByText("RAG Architecture")).toBeTruthy()
    expect(screen.getByText("Interactive sim")).toBeTruthy()
    expect(screen.getByText("Visual plate")).toBeTruthy()

    // Filter to Intern track -> hides RAG Architecture, keeps Intern lesson and Fast Track guide
    const trackSelect = screen.getByLabelText("Select System Design track")
    fireEvent.change(trackSelect, { target: { value: "intern" } })
    expect(screen.queryByText("RAG Architecture")).toBeNull()
    expect(screen.getByText("Fast Track & Prep Plans")).toBeTruthy()

    // Toggle Save button
    const saveBtn = screen.getByRole("button", { name: /^Save$/i })
    fireEvent.click(saveBtn)
    expect(screen.getByRole("button", { name: /^Saved$/i }).getAttribute("aria-pressed")).toBe(
      "true"
    )
  })
})
