/**
 * The agent-checkout round runs on the fastapi-0.115 runtime profile, so the host-python scenario
 * gate skips it. This is its gate: every verification variant (starter, reference, single-ticket
 * fixes, and the tempting wrong fixes) runs in real Pyodide 0.26.4 with the shipped profile, and
 * each suite must pass or fail exactly as recorded in EXPECTED.json.
 */
import { beforeAll, describe, expect, it } from "vitest"
import { bugfixAgentCheckoutFastapiScenario as scenario } from "../../bugfix-agent-checkout-fastapi"
import {
  getNodePyodide,
  runWorkspaceInNodePyodide,
  type NodePyodide,
} from "@/lib/workspace-execution/python-sandbox/__tests__/helpers/node-pyodide"
import { agentCheckoutVariants } from "./variants.generated"

const workspace = scenario.workspace!

function overlay(files: { path: string; content: string }[]) {
  const replaced = new Map(files.map((file) => [file.path, file.content]))
  return workspace.files.map((file) => ({
    path: file.path,
    content: replaced.get(file.path) ?? file.content,
  }))
}

function suiteOutcomes(results: { suite?: string; input?: string; passed: boolean }[]) {
  const outcomes: Record<string, boolean> = {}
  for (const row of results) {
    const suite = row.suite ?? row.input ?? "unknown"
    outcomes[suite] = (outcomes[suite] ?? true) && row.passed
  }
  return outcomes
}

describe("agent-checkout round in real Pyodide", () => {
  let ctx: NodePyodide
  beforeAll(async () => {
    ctx = await getNodePyodide()
  }, 180_000)

  it("declares the fastapi runtime profile", () => {
    expect(workspace.runtime?.profile).toBe("fastapi-0.115")
  })

  for (const [name, variant] of Object.entries(agentCheckoutVariants)) {
    it(`${name}: each suite passes or fails as expected`, async () => {
      const run = await runWorkspaceInNodePyodide(ctx, {
        files: overlay(variant.files),
        entrypoint: workspace.testRunnerPath!,
        runtimeProfile: "fastapi-0.115",
      })
      expect(run.error, run.stderr).toBeUndefined()
      expect(run.results.length).toBeGreaterThan(0)
      expect(suiteOutcomes(run.results)).toEqual(variant.expect)
    }, 60_000)
  }

  it("prints pytest-style output that names visible failures but never hidden ones", async () => {
    const run = await runWorkspaceInNodePyodide(ctx, {
      files: overlay([]),
      entrypoint: workspace.testRunnerPath!,
      runtimeProfile: "fastapi-0.115",
    })
    const stdout = run.stdout.join("\n")
    expect(stdout).toContain("test session starts")
    expect(stdout).toContain("AttributeError")
    expect(stdout).toMatch(/hidden checks: \d+ of \d+ failed/)
    for (const row of run.results.filter((result) => result.isHidden)) {
      expect(stdout).not.toContain(row.name)
    }
  }, 60_000)
})
