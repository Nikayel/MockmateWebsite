// @vitest-environment node
import { execFileSync } from "node:child_process"
import { describe, expect, it } from "vitest"
import { bugfixAgentCheckoutFastapiScenario as scenario } from "../../bugfix-agent-checkout-fastapi"
import { sealed } from "@/lib/scenarios/sealed/legacy/bugfix-agent-checkout-fastapi.server"
import {
  validateBugfixScenarioQuality,
  withBugfixIncidentDefaults,
} from "@/lib/scenarios/bugfix-quality"
import { validateWorkspaceScenario, isWorkspaceScenario } from "@/lib/workspace-execution"

const workspace = scenario.workspace!

describe("agent-checkout round", () => {
  it("generated modules match scenario-sources/agent-checkout", () => {
    // Throws (non-zero exit) when a source file changed without `pnpm gen:agent-checkout`.
    expect(() =>
      execFileSync("node", ["scripts/generate-agent-checkout-workspace.mjs", "--check"], {
        encoding: "utf8",
        stdio: "pipe",
      })
    ).not.toThrow()
  })

  it("passes workspace and bugfix quality validation with its sealed reference", () => {
    const hydrated = withBugfixIncidentDefaults({
      ...scenario,
      workspace: { ...workspace, referenceFiles: sealed.referenceFiles },
    })
    expect(isWorkspaceScenario(hydrated)).toBe(true)
    if (!isWorkspaceScenario(hydrated)) return
    expect(validateWorkspaceScenario(hydrated)).toEqual([])
    expect(validateBugfixScenarioQuality(hydrated)).toEqual([])
  })

  it("keeps answers sealed and the hidden runner out of the visible tests", () => {
    expect(scenario.bugDescription).toBe("")
    expect(scenario.groundTruth ?? "").toBe("")
    expect(workspace.runtime).toEqual({ profile: "fastapi-0.115" })
    expect(workspace.visibleTestPaths).toEqual([
      "tests/test_catalog_availability.py",
      "tests/test_checkout.py",
      "tests/test_order_history.py",
      "tests/test_smoke.py",
    ])
    expect(workspace.hiddenTestPaths).toEqual(["tests/hidden/test_acceptance.py"])
    expect(sealed.agentReviewRubric?.length).toBeGreaterThanOrEqual(3)
  })

  it("starts every ticket with the parsed front-matter header", () => {
    const tickets = workspace.files.filter((file) => file.path.startsWith("tickets/"))
    expect(tickets.map((file) => file.path)).toEqual([
      "tickets/SHW-412.md",
      "tickets/SHW-431.md",
      "tickets/SHW-433.md",
      "tickets/SHW-436.md",
    ])
    for (const ticket of tickets) {
      const id = ticket.path.slice("tickets/".length, -".md".length)
      const header = ticket.content.match(
        /^---\nid: (\S+)\ntitle: (.+)\npriority: (P[0-3])\nreporter: (.+)\nstatus: (Open|Done)\n---\n/
      )
      expect(header, ticket.path).not.toBeNull()
      expect(header![1]).toBe(id)
      expect(header![5]).toBe(id === "SHW-412" ? "Done" : "Open")
    }
  })

  it("uses no em or en dashes in learner-facing text", () => {
    const briefText = [
      scenario.title,
      scenario.description,
      scenario.task ?? "",
      scenario.userReport ?? "",
      scenario.problemStatement,
      ...(scenario.observedSymptoms ?? []),
      ...(scenario.reproductionSteps ?? []),
      ...(scenario.visibleLogs ?? []),
      ...(scenario.successCriteria ?? []),
      ...scenario.hints,
    ]
    const visibleFiles = workspace.files.filter((file) => !file.hidden).map((file) => file.content)
    for (const text of [...briefText, ...visibleFiles]) {
      expect(text).not.toMatch(/[–—]/)
    }
  })
})
