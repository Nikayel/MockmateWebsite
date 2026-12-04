import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { listAllSystemDesignLessons, listSystemDesignLevels } from "../registry"
import {
  LEVEL_PREREQUISITES,
  ROADMAP_TIERS,
  SYSTEM_DESIGN_TRACKS,
  appendTrackParam,
  getSystemDesignTrack,
  sortByTrackOrder,
} from "../tracks"

const REPO_ROOT = join(__dirname, "..", "..", "..", "..")

describe("system-design tracks & roadmap integrity", () => {
  const levels = listSystemDesignLevels()
  const levelIds = new Set<number>(levels.map((l) => l.id))
  const lessons = listAllSystemDesignLessons()
  const lessonIds = new Set(lessons.map((l) => l.id))

  it("places every registered level in exactly one roadmap tier", () => {
    const tierLevelIds = ROADMAP_TIERS.flatMap((t) => [...t.levelIds])
    expect(new Set(tierLevelIds).size).toBe(tierLevelIds.length)
    expect(new Set(tierLevelIds)).toEqual(levelIds)
  })

  it("defines prerequisites only for registered levels", () => {
    for (const id of levelIds) {
      const prereqs = LEVEL_PREREQUISITES[id]
      expect(prereqs, `missing LEVEL_PREREQUISITES entry for level ${id}`).toBeDefined()
      for (const p of prereqs) {
        expect(levelIds.has(p), `invalid prereq ${p} for level ${id}`).toBe(true)
      }
    }
  })

  it("resolves every curated track levelId and lessonId against the live registry", () => {
    for (const track of SYSTEM_DESIGN_TRACKS) {
      for (const id of track.levelIds) {
        expect(levelIds.has(id), `track "${track.id}" references unknown level ${id}`).toBe(true)
      }
      if (track.lessonIds) {
        expect(new Set(track.lessonIds).size).toBe(track.lessonIds.length)
        const missing = track.lessonIds.filter((id) => !lessonIds.has(id))
        expect(missing, `track "${track.id}" references unknown lessons`).toEqual([])
      }
    }
  })

  it("resolves every local lesson illustration path to an existing file in public/", () => {
    const missingImages: string[] = []
    const imgPattern = /!\[[^\]]*\]\((\/images\/[^)\s]+)\)/g
    for (const lesson of lessons) {
      for (const match of lesson.teach.markdown.matchAll(imgPattern)) {
        const rel = match[1]
        const abs = join(REPO_ROOT, "public", rel)
        if (!existsSync(abs)) {
          missingImages.push(`${lesson.id}: ${rel}`)
        }
      }
    }
    expect(missingImages).toEqual([])
  })

  it("sorts curated tracks in pedagogical order and threads track params only for focused tracks", () => {
    const intern = getSystemDesignTrack("intern")
    const l0Ids = [
      { id: "sd-l0-clarify-scope" },
      { id: "sd-l0-single-server-to-millions" },
      { id: "sd-l0-intern-30min-playbook" },
    ]
    expect(sortByTrackOrder(l0Ids, intern).map((x) => x.id)).toEqual([
      "sd-l0-single-server-to-millions",
      "sd-l0-intern-30min-playbook",
      "sd-l0-clarify-scope",
    ])
    expect(appendTrackParam("/learn/system-design", "full")).toBe("/learn/system-design")
    expect(appendTrackParam("/learn/system-design", "intern")).toBe(
      "/learn/system-design?track=intern"
    )
    expect(appendTrackParam("/learn/system-design?x=1", "crypto")).toBe(
      "/learn/system-design?x=1&track=crypto"
    )
  })
})
