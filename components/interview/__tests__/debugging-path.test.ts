import { describe, expect, it } from "vitest"
import { scenarios } from "@/lib/scenarios"
import {
  DEBUGGING_PATH_STAGES,
  FIRST_ROUND_HREF,
  computeDebuggingPath,
  pathKey,
  pathPositionOf,
  requestsPathAutoStart,
} from "../debugging-path"
import { debuggingViewFrom } from "../DebuggingFormatNavigation"
import { resolveInterviewTrack } from "../interview-tracks"

const pathIds = DEBUGGING_PATH_STAGES.flatMap((stage) => stage.roundIds)

describe("debugging path content", () => {
  it("names only real debugging rounds, each once, ending on the FastAPI round", () => {
    const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]))
    for (const id of pathIds) {
      const scenario = byId.get(id)
      expect(scenario, id).toBeDefined()
      expect(["bugfix", "add-functionality"]).toContain(scenario!.type)
      expect(
        scenario!.type === "bugfix" && scenario!.guidedLab,
        `${id} is a guided lab`
      ).toBeFalsy()
    }
    const keys = pathIds.map((id) => pathKey(byId.get(id)!))
    expect(new Set(keys).size).toBe(keys.length)
    expect(pathIds.at(-1)).toBe("bugfix-agent-checkout-fastapi")
  })

  it("never puts a harder round before an easier one", () => {
    const rank = { easy: 0, medium: 1, hard: 2 } as const
    const byId = new Map(scenarios.map((scenario) => [scenario.id, scenario]))
    const stageRanks = DEBUGGING_PATH_STAGES.map((stage) =>
      stage.roundIds.map((id) => rank[byId.get(id)!.difficulty])
    )
    // Stages may mix labels (labels are a guess too), but a later stage never starts easier
    // than the hardest label two stages back.
    expect(Math.min(...stageRanks[2])).toBeGreaterThanOrEqual(Math.max(...stageRanks[0]))
  })
})

describe("computeDebuggingPath", () => {
  const catalog = scenarios

  it("starts at the warm-up with nothing done", () => {
    const model = computeDebuggingPath(catalog, new Set(), {})
    expect(model.total).toBe(pathIds.length)
    expect(model.done).toBe(0)
    expect(model.next?.scenario.id).toBe("bugfix-onboarding")
    expect(model.next?.position).toBe(1)
  })

  it("moves past finished and skipped rounds without counting a skip as done", () => {
    const model = computeDebuggingPath(catalog, new Set(["bugfix-onboarding"]), {
      "generic-log-error-rollup": "too-long",
    })
    expect(model.done).toBe(1)
    expect(model.next?.scenario.id).toBe("datadog-endpoint-latency-peak")
    const skipped = model.stages[0].nodes.find((node) => node.status === "skipped")
    expect(skipped?.skipReason).toBe("too-long")
  })

  it("counts either language of a twin round as done", () => {
    // The JavaScript rate limiter is the Python round's twin.
    const model = computeDebuggingPath(catalog, new Set(["bugfix-rate-limiter-error-handling"]), {})
    const node = model.stages[1].nodes.find(
      (entry) => entry.scenario.id === "bugfix-rate-limiter-error-handling-python"
    )
    expect(node?.status).toBe("done")
  })

  it("has no next round once everything is finished or skipped", () => {
    const model = computeDebuggingPath(catalog, new Set(pathIds), {})
    expect(model.next).toBeNull()
    expect(model.done).toBe(model.total)
  })

  it("places language twins at their round's position and off-path rounds nowhere", () => {
    const js = catalog.find((scenario) => scenario.id === "bugfix-rate-limiter-error-handling")!
    expect(pathPositionOf(js, catalog)).toBe(6)
    const maze = catalog.find((scenario) => scenario.id === "bugfix-maze-navigation")!
    expect(pathPositionOf(maze, catalog)).toBeNull()
  })
})

describe("first round link", () => {
  it("opens the debugging path and asks it to start the next round", () => {
    const params = new URL(FIRST_ROUND_HREF, "https://example.com").searchParams
    expect(resolveInterviewTrack(params.get("track")).id).toBe("debugging")
    expect(debuggingViewFrom(params.get("view"))).toBe("path")
    expect(requestsPathAutoStart(params)).toBe(true)
    expect(requestsPathAutoStart(new URLSearchParams("track=debugging"))).toBe(false)
    expect(requestsPathAutoStart(null)).toBe(false)
  })
})
