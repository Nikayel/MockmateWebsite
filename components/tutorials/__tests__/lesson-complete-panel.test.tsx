// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { LessonCompletePanel } from "../LessonCompletePanel"

afterEach(cleanup)

const base = {
  levelTitle: "Foundations",
  lessonHref: (slug: string, id: string) => `/w/${slug}/${id}`,
  roadmapHref: "/roadmap",
  finished: { href: "/practice", label: "Start practicing" },
}

describe("LessonCompletePanel", () => {
  it("leads with the next lesson", () => {
    render(
      <LessonCompletePanel
        {...base}
        nextStep={{ kind: "lesson", id: "b", title: "Loops", slug: "l1" }}
      />
    )
    const next = screen.getByRole("link", { name: /Next lesson: Loops/ })
    expect(next.getAttribute("href")).toBe("/w/l1/b")
    expect(screen.getByText("Lesson complete")).toBeTruthy()
  })

  it("names the finished level and starts the next one", () => {
    render(
      <LessonCompletePanel
        {...base}
        nextStep={{
          kind: "level-complete",
          id: "c",
          title: "X",
          slug: "l2",
          levelId: 2,
          levelTitle: "Data",
        }}
      />
    )
    expect(screen.getByText("You finished Foundations")).toBeTruthy()
    expect(screen.getByRole("link", { name: /Start Level 2/ }).getAttribute("href")).toBe("/w/l2/c")
  })

  it("keeps the drill secondary to moving on", () => {
    render(
      <LessonCompletePanel
        {...base}
        nextStep={{ kind: "finished" }}
        drill={{ id: "d", title: "Design a cache", estimatedTime: 30, href: "/drill" }}
      />
    )
    const links = screen.getAllByRole("link").map((a) => a.textContent)
    expect(links[0]).toContain("Start practicing")
    expect(links[1]).toContain("Timed AI round, 30 min")
  })
})
