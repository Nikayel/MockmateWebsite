import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { listCourseEntries } from "@/lib/tutorials/course-catalog"
import { scenarios } from "@/lib/scenarios"
import { groupScenarioVariants } from "@/lib/scenarios/variants"
import { INTERVIEW_TRACKS } from "@/components/interview/interview-tracks"
import { scenariosInTrackView } from "@/components/interview/interview-track-browsing"
import { PRODUCT_FORMATS } from "../format-showcase"

const byId = Object.fromEntries(PRODUCT_FORMATS.map((f) => [f.id, f]))

/** How the track page counts its own size: independent rounds, variants grouped. */
function trackSize(id: "dsa" | "debugging") {
  const track = INTERVIEW_TRACKS.find((t) => t.id === id)!
  return groupScenarioVariants(scenariosInTrackView(track, scenarios, false)).length
}

describe("homepage format counts", () => {
  // The homepage states these numbers to visitors; they must match what the product ships.
  it.each(["dsa", "debugging"] as const)("%s matches the track page", (id) => {
    expect(byId[id].count).toBe(trackSize(id))
  })

  it.each(["python", "data-engineering", "system-design"] as const)(
    "%s matches the course catalog",
    (id) => {
      expect(byId[id].count).toBe(listCourseEntries(id).length)
    }
  )
})

describe("homepage format captures", () => {
  it("has a light and a dark capture for every format", () => {
    for (const f of PRODUCT_FORMATS) {
      for (const theme of ["light", "dark"]) {
        const file = join(process.cwd(), "public/landing/product", `${f.shot}-${theme}.jpg`)
        expect(existsSync(file), file).toBe(true)
      }
    }
  })

  it("uses no em dashes in visitor-facing copy", () => {
    for (const f of PRODUCT_FORMATS) expect(`${f.title} ${f.blurb} ${f.alt}`).not.toContain("—")
  })
})
