/**
 * The worker (plain JS in public/) is the single source of truth for what a runtime profile
 * installs; the TS side mirrors id, label and timeout. This fails when they drift, when a listed
 * wheel is missing from public/pyodide/wheels, or when the worker stops wiring the profile in.
 */
import { describe, expect, it } from "vitest"
import { createRequire } from "node:module"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { getPythonRuntimeProfile, PYTHON_RUNTIME_PROFILES } from "../runtime-profiles"

const ROOT = process.cwd()
const workerProfiles = createRequire(import.meta.url)(
  join(ROOT, "public/workers/python-runtime-profiles.js")
) as Record<
  string,
  { label: string; pyodidePackages: string[]; wheels: string[]; bootstrap: string }
>
const WORKER = readFileSync(join(ROOT, "public/workers/python-sandbox-worker.js"), "utf8")

describe("python runtime profiles", () => {
  it("TS and worker sides list the same profile ids and labels", () => {
    expect(Object.keys(workerProfiles).sort()).toEqual(Object.keys(PYTHON_RUNTIME_PROFILES).sort())
    for (const [id, profile] of Object.entries(PYTHON_RUNTIME_PROFILES)) {
      expect(workerProfiles[id].label).toBe(profile.label)
    }
  })

  it("every wheel a profile lists is committed under public/pyodide/wheels", () => {
    for (const profile of Object.values(workerProfiles)) {
      for (const wheel of profile.wheels) {
        expect(existsSync(join(ROOT, "public/pyodide/wheels", wheel)), wheel).toBe(true)
      }
      expect(profile.pyodidePackages.length).toBeGreaterThan(0)
      expect(profile.bootstrap.trim().length).toBeGreaterThan(0)
    }
  })

  it("the fastapi profile gets a longer execution budget than the 5s default", () => {
    expect(getPythonRuntimeProfile("fastapi-0.115").execTimeoutMs).toBe(20000)
  })

  it("rejects an unknown profile id", () => {
    expect(() => getPythonRuntimeProfile("nope")).toThrow(/Unknown Python runtime profile/)
  })

  it("the worker loads the profiles and installs one before posting exec-start", () => {
    expect(WORKER).toContain('importScripts("/workers/python-runtime-profiles.js")')
    const install = WORKER.indexOf("await ensureRuntimeProfile(pyodide, runtime, ")
    const execStart = WORKER.indexOf('type: "exec-start"')
    expect(install).toBeGreaterThan(-1)
    expect(install).toBeLessThan(execStart)
    // Failed installs must not be cached.
    expect(WORKER).toContain("profileInstalls.delete(profileId)")
  })
})
