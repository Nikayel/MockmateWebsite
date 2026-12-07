/**
 * Runs a Python workspace in REAL Pyodide under Node, mirroring public/workers/python-sandbox-worker.js:
 * same profile (packages, wheels, bootstrap from public/workers/python-runtime-profiles.js), same
 * module purge, fresh workspace dir per run, exec of the entrypoint with fresh globals, then the
 * `__async_main__` convention. Use it to verify a scenario's reference solution and starter
 * against the runtime users actually get.
 *
 * Reuse one instance per test file (`getNodePyodide()`); a profile installs once per instance.
 */
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { loadPyodide, type PyodideInterface } from "pyodide"
import type { PythonRuntimeProfileId } from "../../runtime-profiles"
import type { WorkspaceTestResult } from "../../../types"

const ROOT = process.cwd()
const WORKER_SOURCE = readFileSync(join(ROOT, "public/workers/python-sandbox-worker.js"), "utf8")
const PROFILES = createRequire(import.meta.url)(
  join(ROOT, "public/workers/python-runtime-profiles.js")
) as Record<string, { pyodidePackages: string[]; wheels: string[]; bootstrap: string }>
const WORKSPACE_PREFIX = WORKER_SOURCE.match(/const WORKSPACE_ROOT_PREFIX = "([^"]+)"/)![1]
const RESULTS_PREFIX = "__WORKSPACE_TEST_RESULTS__:"

/** The worker's own purge Python, so the harness cannot drift from what ships. */
const PURGE_SOURCE = WORKER_SOURCE.match(
  /async function purgeWorkspaceModules\(pyodide\) \{\s*await pyodide\.runPythonAsync\(`([\s\S]*?)`\)\s*\}/
)![1].replace(/\$\{JSON\.stringify\(WORKSPACE_ROOT_PREFIX\)\}/g, JSON.stringify(WORKSPACE_PREFIX))

export interface NodePyodide {
  pyodide: PyodideInterface
  installed: Set<string>
  runCounter: number
}

export interface NodeWorkspaceRun {
  /** Parsed `__WORKSPACE_TEST_RESULTS__:` rows (empty if the runner printed none). */
  results: WorkspaceTestResult[]
  /** stdout lines other than result rows. */
  stdout: string[]
  stderr: string[]
  /** Set when the entrypoint (or `__async_main__`) raised; includes the Python traceback. */
  error?: string
}

export async function getNodePyodide(): Promise<NodePyodide> {
  // indexURL is explicit: under vitest, pyodide cannot locate its own assets from import.meta.url.
  const pyodide = await loadPyodide({
    indexURL: dirname(createRequire(import.meta.url).resolve("pyodide/package.json")),
    packageCacheDir: join(tmpdir(), "codesparring-pyodide-cache"),
  })
  return { pyodide, installed: new Set(), runCounter: 0 }
}

async function installProfile(ctx: NodePyodide, id: PythonRuntimeProfileId): Promise<void> {
  if (ctx.installed.has(id)) return
  const profile = PROFILES[id]
  if (!profile) throw new Error(`Unknown Python runtime profile: ${id}`)
  await ctx.pyodide.loadPackage(profile.pyodidePackages)
  for (const wheel of profile.wheels) {
    // new Uint8Array(...): Pyodide rejects a Node Buffer ("Unknown typed array type 'Buffer'").
    const bytes = new Uint8Array(readFileSync(join(ROOT, "public/pyodide/wheels", wheel)))
    ctx.pyodide.unpackArchive(bytes, "wheel", { extractDir: "/lib/python3.12/site-packages" })
  }
  await ctx.pyodide.runPythonAsync(profile.bootstrap)
  ctx.installed.add(id)
}

export async function runWorkspaceInNodePyodide(
  ctx: NodePyodide,
  opts: {
    files: { path: string; content: string }[]
    entrypoint: string
    runtimeProfile?: PythonRuntimeProfileId
  }
): Promise<NodeWorkspaceRun> {
  const { pyodide } = ctx
  if (opts.runtimeProfile) await installProfile(ctx, opts.runtimeProfile)

  const stdout: string[] = []
  const stderr: string[] = []
  pyodide.setStdout({ batched: (line) => stdout.push(line) })
  pyodide.setStderr({ batched: (line) => stderr.push(line) })

  await pyodide.runPythonAsync(PURGE_SOURCE)
  const root = `${WORKSPACE_PREFIX}${ctx.runCounter++}`
  pyodide.FS.mkdirTree(root)
  for (const file of opts.files) {
    const filePath = `${root}/${file.path.replace(/^\.?\//, "")}`
    pyodide.FS.mkdirTree(filePath.slice(0, filePath.lastIndexOf("/")))
    pyodide.FS.writeFile(filePath, file.content)
  }

  const namespace = pyodide.toPy({})
  const previousCwd = pyodide.FS.cwd()
  pyodide.FS.chdir(root)
  let error: string | undefined
  try {
    await pyodide.runPythonAsync(`exec(open(${JSON.stringify(opts.entrypoint)}).read())`, {
      globals: namespace,
    })
    if (namespace.get("__async_main__")) {
      await pyodide.runPythonAsync("await __async_main__()", { globals: namespace })
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  } finally {
    pyodide.FS.chdir(previousCwd)
    namespace.destroy()
    await pyodide.runPythonAsync(
      `import shutil; shutil.rmtree(${JSON.stringify(root)}, ignore_errors=True)`
    )
  }

  const results: WorkspaceTestResult[] = []
  const rest: string[] = []
  for (const line of stdout) {
    if (line.startsWith(RESULTS_PREFIX)) {
      try {
        const parsed = JSON.parse(line.slice(RESULTS_PREFIX.length))
        if (Array.isArray(parsed)) results.push(...parsed)
      } catch {
        rest.push(line)
      }
    } else {
      rest.push(line)
    }
  }
  return { results, stdout: rest, stderr, ...(error ? { error } : {}) }
}
