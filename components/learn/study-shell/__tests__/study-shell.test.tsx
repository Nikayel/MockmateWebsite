// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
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
import { LessonWorkspaceShell } from "@/components/tutorials/LessonWorkspaceShell"

const SAMPLE_TREE: LearnNavTree = {
  courseId: "system-design",
  courseLabel: "System Design",
  courseHref: "/learn/system-design",
  totalLessons: 2,
  tracks: [
    {
      id: "full",
      label: "Full Roadmap",
      description: "All lessons",
      estimatedHours: "~90h",
      levelIds: [],
    },
    {
      id: "intern",
      label: "Intern & New Grad",
      description: "Core essentials",
      estimatedHours: "~12h",
      levelIds: [0],
      lessonIds: ["sd-l0-single-server-to-millions"],
    },
  ],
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
    window.history.replaceState({}, "", "/")
    resetSavedLessonsCacheForTest()
    resetCompletedLessonsCacheForTest()
  })
  afterEach(cleanup)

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

    // Labeled "All courses" link back to /learn course selector, without unlabeled sibling course icons
    const allCoursesLinks = screen.getAllByRole("link", { name: /^All courses$/i })
    expect(allCoursesLinks[0]?.getAttribute("href")).toBe("/learn")
    expect(screen.queryByRole("link", { name: /^Python$/i })).toBeNull()
    expect(screen.queryByRole("link", { name: /^Data Engineering$/i })).toBeNull()

    // Both lessons visible initially on Full Roadmap
    expect(screen.getByText("RAG Architecture")).toBeTruthy()
    expect(screen.getByText("Interactive sim")).toBeTruthy()
    expect(screen.getByText("Visual plate")).toBeTruthy()

    // Filter to Intern track -> hides RAG Architecture, keeps Intern lesson and Fast Track guide
    const trackSelect = screen.getByLabelText("Select System Design track")
    fireEvent.change(trackSelect, { target: { value: "intern" } })
    expect(screen.queryByText("RAG Architecture")).toBeNull()
    expect(screen.getByText("Fast Track & Prep Plans")).toBeTruthy()

    // Toggle Save button -> course-scoped Saved (1) counter updates in sidebar
    const saveBtn = screen.getByRole("button", { name: /^Save$/i })
    fireEvent.click(saveBtn)
    expect(screen.getByRole("button", { name: /^Saved$/i }).getAttribute("aria-pressed")).toBe(
      "true"
    )
    expect(screen.getByRole("button", { name: /^Saved \(1\)$/i })).toBeTruthy()
  })

  it("renders LessonWorkspaceShell on the shared study shell with phase switching and wide editor toggle", () => {
    const onSelectSection = vi.fn()
    const centerRef = { current: null }
    const level = { id: 0, slug: "interview-method", title: "Interview Method" } as never

    const { rerender } = render(
      <LearnNavProvider navTree={SAMPLE_TREE}>
        <LessonWorkspaceShell
          courseId="system-design"
          lessonId="sd-l0-single-server-to-millions"
          lessonTitle="1 Server to 10M Users"
          level={level}
          levelProgressPercentage={50}
          sections={{ teach: "completed", apply: "not_started", practice: "not_started" }}
          active="teach"
          onSelectSection={onSelectSection}
          sectionOrder={["teach", "apply"]}
          sectionLabels={{ apply: "Practice" }}
          centerRef={centerRef}
          narrowContent
          calmChrome
          lessonProgressPercent={50}
          headings={[{ id: "stage-1", text: "Stage 1", level: 2 }]}
        >
          <p>Workspace body</p>
        </LessonWorkspaceShell>
      </LearnNavProvider>
    )

    // Read mode displays sticky TOC + derived modality chips from navTree
    expect(screen.getByText("Lesson contents")).toBeTruthy()
    expect(screen.getByText("Interactive sim")).toBeTruthy()
    // Sidebar links point to `/workspace` while inside the workspace (including collapsed groups)
    const ragLink = screen.getByRole("link", { name: /RAG Architecture/i, hidden: true })
    expect(ragLink.getAttribute("href")).toBe(
      "/learn/system-design/specialized-systems/sd-l11-rag-architecture/workspace"
    )

    // Clicking Practice fires phase transition callback
    fireEvent.click(screen.getByRole("button", { name: /^Practice$/i }))
    expect(onSelectSection).toHaveBeenCalledWith("apply")

    // Wide practice mode hides right TOC so editors have full horizontal space
    rerender(
      <LearnNavProvider navTree={SAMPLE_TREE}>
        <LessonWorkspaceShell
          courseId="system-design"
          lessonId="sd-l0-single-server-to-millions"
          lessonTitle="1 Server to 10M Users"
          level={level}
          levelProgressPercentage={50}
          sections={{ teach: "completed", apply: "in_progress", practice: "not_started" }}
          active="apply"
          onSelectSection={onSelectSection}
          sectionOrder={["teach", "apply"]}
          sectionLabels={{ apply: "Practice" }}
          centerRef={centerRef}
          narrowContent={false}
          calmChrome
          lessonProgressPercent={100}
          headings={[{ id: "stage-1", text: "Stage 1", level: 2 }]}
        >
          <p>Editor body</p>
        </LessonWorkspaceShell>
      </LearnNavProvider>
    )
    expect(screen.queryByText("Lesson contents")).toBeNull()
  })
})
