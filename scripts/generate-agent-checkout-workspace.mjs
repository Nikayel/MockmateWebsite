#!/usr/bin/env node
// Builds the agent-checkout debugging round's TypeScript modules from the raw files in
// scenario-sources/agent-checkout/. Authoring Python inside TS template literals by hand is
// error-prone, so the Python, docs and tests live as real files and this script embeds them.
//
//   node scripts/generate-agent-checkout-workspace.mjs           write the generated modules
//   node scripts/generate-agent-checkout-workspace.mjs --check   exit 1 if they are stale
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import prettier from "prettier"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const SOURCES = join(REPO, "scenario-sources/agent-checkout")
const OUT_DIR = join(REPO, "lib/scenarios/real-world/bugfix/agent-checkout")
const OUTPUTS = {
  workspace: join(OUT_DIR, "workspace-files.generated.ts"),
  reference: join(OUT_DIR, "reference-files.generated.server.ts"),
  variants: join(OUT_DIR, "__tests__/variants.generated.ts"),
}
const HEADER =
  "// generated, do not edit. Source: scenario-sources/agent-checkout/. Regenerate with `pnpm gen:agent-checkout`.\n"

const DESCRIPTIONS = {
  "README.md": "Service overview, layout and how tests run.",
  "task.md": "On-call inbox: the three open tickets and what to do.",
  "AGENT_NOTES.md": "The coding agent's PR summary for SHW-412.",
  "logs/api-2026-12-03.log": "Production log excerpt from the day after the deploy.",
  "app/services/checkout_service.py": "Checkout flow: pricing, stock check, charge, order, email.",
  "app/services/availability.py": "Stock badges for the quick-add widget.",
  "app/services/order_history.py": "Paged order history for the account page.",
  "app/core/retry.py": "Retry helper for upstream calls.",
  "app/clients/inventory.py": "Inventory service v2 client.",
  "app/clients/payments.py": "Payments gateway client.",
  "tests/conftest.py": "Test harness: running_service() and shared helpers.",
}

const TOP_LEVEL_ORDER = [
  "README.md",
  "task.md",
  "AGENT_NOTES.md",
  "tickets",
  "docs",
  "logs",
  "app",
  "mocks",
  "tests",
]
const LANGUAGES = { py: "python", md: "markdown", json: "json", log: "text", txt: "text" }

function walk(root) {
  const files = {}
  if (!existsSync(root)) return files
  const visit = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "__pycache__" || entry.name === ".DS_Store") continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) visit(full)
      else files[relative(root, full).split(sep).join("/")] = readFileSync(full, "utf8")
    }
  }
  visit(root)
  return files
}

function roleFor(path) {
  if (path.startsWith("app/")) return "editable"
  if (path.startsWith("mocks/")) return "readonly"
  if (path.startsWith("tests/")) return "test"
  const docs = ["README.md", "task.md", "AGENT_NOTES.md"]
  if (docs.includes(path) || /^(tickets|docs|logs)\//.test(path)) return "docs"
  throw new Error(`No role rule for ${path}`)
}

function isHidden(path) {
  return path.startsWith("tests/hidden/") || path === "tests/run_workspace_tests.py"
}

function languageFor(path) {
  const language = LANGUAGES[path.split(".").pop()]
  if (!language) throw new Error(`No language rule for ${path}`)
  return language
}

function sortKey(path) {
  const top = path.split("/")[0]
  const rank = TOP_LEVEL_ORDER.indexOf(top)
  return `${String(rank === -1 ? 99 : rank).padStart(2, "0")}:${path}`
}

function fileEntry(path, content) {
  const lines = [
    `  {`,
    `    path: ${JSON.stringify(path)},`,
    `    role: ${JSON.stringify(roleFor(path))},`,
    `    language: ${JSON.stringify(languageFor(path))},`,
  ]
  if (isHidden(path)) lines.push(`    hidden: true,`)
  if (DESCRIPTIONS[path]) lines.push(`    description: ${JSON.stringify(DESCRIPTIONS[path])},`)
  lines.push(`    content: ${JSON.stringify(content)},`, `  },`)
  return lines.join("\n")
}

function fileArray(files) {
  return Object.keys(files)
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
    .map((path) => fileEntry(path, files[path]))
    .join("\n")
}

export function buildRawOutputs() {
  const starter = walk(join(SOURCES, "starter"))
  const reference = walk(join(SOURCES, "reference"))
  for (const path of Object.keys(reference)) {
    if (!(path in starter)) throw new Error(`Reference file has no starter counterpart: ${path}`)
    if (roleFor(path) !== "editable")
      throw new Error(`Reference may only replace editable files: ${path}`)
  }

  const expected = JSON.parse(readFileSync(join(SOURCES, "variants/EXPECTED.json"), "utf8"))
  const variantEntries = Object.entries(expected)
    .filter(([name]) => !name.startsWith("$"))
    .map(([name, spec]) => {
      const overlay = {}
      for (const path of spec.fromReference ?? []) {
        if (!(path in reference)) throw new Error(`${name}: ${path} is not a reference file`)
        overlay[path] = reference[path]
      }
      Object.assign(overlay, walk(join(SOURCES, "variants", name)))
      for (const path of Object.keys(overlay)) {
        if (!(path in starter)) throw new Error(`${name}: overlay file not in starter: ${path}`)
      }
      return [
        `  ${JSON.stringify(name)}: {`,
        `    expect: ${JSON.stringify(spec.expect)},`,
        `    files: [`,
        ...Object.keys(overlay)
          .sort()
          .map(
            (path) =>
              `      { path: ${JSON.stringify(path)}, content: ${JSON.stringify(overlay[path])} },`
          ),
        `    ],`,
        `  },`,
      ].join("\n")
    })

  return {
    [OUTPUTS.workspace]: `${HEADER}import type { WorkspaceScenarioFile } from "@/lib/scenarios/types"

/** Starter workspace exactly as the candidate sees it, plus hidden tests and the runner. */
export const agentCheckoutWorkspaceFiles: WorkspaceScenarioFile[] = [
${fileArray(starter)}
]
`,
    [OUTPUTS.reference]: `${HEADER}import type { WorkspaceScenarioFile } from "@/lib/scenarios/types"

if (typeof window !== "undefined") {
  throw new Error("Sealed reference files must never load in the browser.")
}

/** Reference solution: only the files it changes. Import from the sealed server module only. */
export const agentCheckoutReferenceFiles: WorkspaceScenarioFile[] = [
${fileArray(reference)}
]
`,
    [OUTPUTS.variants]: `${HEADER}/** Verification overlays applied on top of the starter, with the expected result per suite. */
export interface AgentCheckoutVariant {
  expect: Record<string, boolean>
  files: { path: string; content: string }[]
}

export const agentCheckoutVariants: Record<string, AgentCheckoutVariant> = {
${variantEntries.join("\n")}
}
`,
  }
}

/** Raw outputs formatted with the repo's prettier config, so the files pass format checks. */
export async function buildOutputs() {
  const formatted = {}
  for (const [path, raw] of Object.entries(buildRawOutputs())) {
    const options = (await prettier.resolveConfig(path)) ?? {}
    formatted[path] = await prettier.format(raw, { ...options, filepath: path })
  }
  return formatted
}

async function main() {
  const check = process.argv.includes("--check")
  const stale = []
  for (const [path, content] of Object.entries(await buildOutputs())) {
    const current = existsSync(path) ? readFileSync(path, "utf8") : null
    if (current === content) continue
    if (check) {
      stale.push(relative(REPO, path))
    } else {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, content)
      console.log(`wrote ${relative(REPO, path)}`)
    }
  }
  if (check && stale.length) {
    console.error(`Stale generated files (run pnpm gen:agent-checkout):\n  ${stale.join("\n  ")}`)
    process.exit(1)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main()
