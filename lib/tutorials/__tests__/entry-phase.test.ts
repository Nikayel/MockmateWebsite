import { describe, expect, it } from "vitest"
import { parseEntryPhase, resolveEntrySection } from "../entry-phase"
import { lessonWorkspacePath } from "../lesson-routes"
import type { LessonSection, SectionStatus } from "../types"

const ORDER: LessonSection[] = ["teach", "apply", "practice"]
const s = (teach: SectionStatus, apply: SectionStatus, practice: SectionStatus) => ({
  teach,
  apply,
  practice,
})

describe("parseEntryPhase", () => {
  it("accepts only apply", () => {
    expect(parseEntryPhase("apply")).toBe("apply")
    expect(parseEntryPhase(["apply"])).toBe("apply")
    expect(parseEntryPhase("practice")).toBeNull()
    expect(parseEntryPhase(undefined)).toBeNull()
  })
})

describe("resolveEntrySection", () => {
  it("skips Read for a learner who came from the reading page", () => {
    expect(
      resolveEntrySection(s("not_started", "not_started", "not_started"), ORDER, "apply")
    ).toEqual({
      section: "apply",
      skipRead: true,
    })
  })

  it("resumes at the first open phase without the param", () => {
    expect(
      resolveEntrySection(s("not_started", "not_started", "not_started"), ORDER, null)
    ).toEqual({
      section: "teach",
      skipRead: false,
    })
  })

  it("never moves a learner backwards past progress they already have", () => {
    expect(resolveEntrySection(s("completed", "completed", "in_progress"), ORDER, "apply")).toEqual(
      {
        section: "practice",
        skipRead: false,
      }
    )
  })
})

describe("lessonWorkspacePath", () => {
  it("adds the entry phase only when asked", () => {
    expect(lessonWorkspacePath("python", "l1", "x")).toBe("/learn/python/l1/x/workspace")
    expect(lessonWorkspacePath("python", "l1", "x", { start: "apply" })).toBe(
      "/learn/python/l1/x/workspace?start=apply"
    )
  })
})
