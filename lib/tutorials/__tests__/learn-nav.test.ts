import { describe, expect, it } from "vitest"
import { COURSE_IDS, listCourseEntries } from "../course-catalog"
import { getCourseNavTree } from "../learn-nav"
import { isNavItemInTrack, resolveNavItemHref } from "../learn-nav-types"
import { lessonWorkspacePath } from "../lesson-routes"
import { SYSTEM_DESIGN_OVERVIEW_GUIDES } from "../system-design/archetypes"

describe("getCourseNavTree", () => {
  it("covers every lesson in every course exactly once with zero dropped or duplicated items", () => {
    for (const courseId of COURSE_IDS) {
      const tree = getCourseNavTree(courseId)
      const expectedIds = listCourseEntries(courseId).map(({ lesson }) => lesson.id)
      const lessonItems = tree.groups.flatMap((g) => g.items).filter((i) => i.kind !== "guide")
      const actualIds = lessonItems.map((i) => i.id)

      expect(tree.totalLessons, courseId).toBe(expectedIds.length)
      expect(actualIds.length, courseId).toBe(expectedIds.length)
      expect(new Set(actualIds), courseId).toEqual(new Set(expectedIds))
    }
  })

  it("includes all System Design overview anchor guides inside the Overview group", () => {
    const tree = getCourseNavTree("system-design")
    const overview = tree.groups.find((g) => g.id === "overview")
    expect(overview).toBeDefined()

    const guideIds = overview!.items.filter((i) => i.kind === "guide").map((i) => i.id)
    expect(guideIds).toEqual(SYSTEM_DESIGN_OVERVIEW_GUIDES.map((g) => g.id))
  })

  it("never leaks teach markdown, model answers, hints, or reference solutions into nav payloads", () => {
    for (const courseId of COURSE_IDS) {
      const serialized = JSON.stringify(getCourseNavTree(courseId))
      expect(serialized).not.toContain("modelAnswer")
      expect(serialized).not.toContain("referenceSolution")
      expect(serialized).not.toContain("thinkAbout")
      expect(serialized).not.toContain("```cswidget")
    }
  })

  it("detects interactive simulators and editorial plates truthfully on System Design lessons", () => {
    const tree = getCourseNavTree("system-design")
    const allItems = tree.groups.flatMap((g) => g.items)
    const scaling = allItems.find((i) => i.id === "sd-l0-single-server-to-millions")
    const rag = allItems.find((i) => i.id === "sd-l11-rag-architecture")

    expect(scaling?.modalities.hasSim).toBe(true)
    expect(scaling?.modalities.hasPlate).toBe(true)
    expect(rag?.modalities.hasSim).toBe(true)
    expect(rag?.modalities.hasPlate).toBe(true)
  })

  it("exposes data-driven track filters and resolves item hrefs consistently", () => {
    const tree = getCourseNavTree("system-design")
    expect(tree.tracks && tree.tracks.length).toBeGreaterThan(1)

    const internTrack = tree.tracks?.find((t) => t.id === "intern")
    const allItems = tree.groups.flatMap((g) => g.items)
    const guide = allItems.find((i) => i.kind === "guide")!
    const scaling = allItems.find((i) => i.id === "sd-l0-single-server-to-millions")!
    const rag = allItems.find((i) => i.id === "sd-l11-rag-architecture")!

    // Guides stay visible across every track and never pick up ?track= query params
    expect(isNavItemInTrack(guide, internTrack)).toBe(true)
    expect(resolveNavItemHref(guide, false, "intern", true)).toBe(guide.href)

    // Curated track filters lessons accurately and preserves ?track= on both read and workspace hrefs
    expect(isNavItemInTrack(scaling, internTrack)).toBe(true)
    expect(isNavItemInTrack(rag, internTrack)).toBe(false)
    expect(resolveNavItemHref(scaling, false, "intern", true)).toBe(`${scaling.href}?track=intern`)
    expect(resolveNavItemHref(scaling, true, "intern", true)).toBe(
      `${scaling.href}/workspace?track=intern`
    )
  })

  it("derives every workspace href exactly as lessonWorkspacePath builds it", () => {
    for (const courseId of COURSE_IDS) {
      const items = new Map(
        getCourseNavTree(courseId)
          .groups.flatMap((g) => g.items)
          .map((i) => [i.id, i])
      )
      for (const { level, lesson } of listCourseEntries(courseId)) {
        const item = items.get(lesson.id)!
        expect(resolveNavItemHref(item, true, "full", false), lesson.id).toBe(
          lessonWorkspacePath(courseId, level.slug, lesson.id)
        )
      }
    }
  })

  it("ships only the fields the sidebar, search, and track filter read", () => {
    // Every course page serializes the whole tree, so each extra field is paid ~270 times per page.
    const allowed = new Set([
      "id",
      "title",
      "kind",
      "levelId",
      "moduleTitle",
      "href",
      "skills",
      "modalities",
    ])
    for (const courseId of COURSE_IDS) {
      for (const item of getCourseNavTree(courseId).groups.flatMap((g) => g.items)) {
        for (const key of Object.keys(item))
          expect(allowed, `${courseId}:${item.id}.${key}`).toContain(key)
        for (const flag of Object.values(item.modalities)) expect(flag).toBe(true)
      }
    }
  })
})
