/**
 * TS-side metadata for the named Pyodide runtime profiles. What a profile actually installs
 * (packages, wheels, bootstrap) lives ONLY in public/workers/python-runtime-profiles.js, which the
 * worker and the Node test harness both load. __tests__/runtime-profiles.test.ts fails if the two
 * sides disagree on ids, labels, or wheel files.
 */
export type PythonRuntimeProfileId = "fastapi-0.115"

export interface PythonRuntimeProfile {
  id: PythonRuntimeProfileId
  /** Shown in the console while the profile installs on first use. */
  label: string
  /** Execution budget once installed; app-level tests need more than the 5s default. */
  execTimeoutMs: number
}

export const PYTHON_RUNTIME_PROFILES: Record<PythonRuntimeProfileId, PythonRuntimeProfile> = {
  "fastapi-0.115": {
    id: "fastapi-0.115",
    label: "FastAPI 0.115.6, pydantic 2.7.0",
    execTimeoutMs: 20000,
  },
}

export function getPythonRuntimeProfile(id: string): PythonRuntimeProfile {
  const profile = (PYTHON_RUNTIME_PROFILES as Record<string, PythonRuntimeProfile | undefined>)[id]
  if (!profile) throw new Error(`Unknown Python runtime profile: ${id}`)
  return profile
}
