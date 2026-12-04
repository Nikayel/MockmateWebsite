import type { SystemDesignScenario } from "../types"

export const aiCodingAgentScenario: SystemDesignScenario = {
  id: "system-design-ai-coding-agent",
  title: "Design a Cloud AI Coding Agent Platform",
  type: "system-design",
  difficulty: "hard",
  companies: ["Google", "Microsoft", "Meta", "Amazon", "Cloudflare"],
  roles: ["swe", "senior", "fdse"],
  description:
    "Design a cloud autonomous coding agent platform like Devin or Codex with durable workflow execution, warm Firecracker microVMs, prefix-cache routing, and credential-isolated proxies",
  tags: ["system-design", "ai-agents", "sandboxing", "durable-execution", "kv-cache"],
  estimatedTime: 45,
  problemStatement: `Design a cloud AI coding agent platform (like Devin, OpenAI Codex, or Cursor Background Agents) where developers assign multi-step software engineering tasks (bug fixes, refactors, test migrations) to autonomous agents that clone repositories, edit files, run test suites, iterate on failures, and open pull requests.

The platform must orchestrate long-running multi-turn agent loops reliably across worker failures, isolate untrusted builds in fast-starting sandboxes, maintain high LLM KV-cache hit rates, protect Git and CI secrets from sandbox compromise, stream live logs and diffs to users, and stop runaway loops or runaway token spend.`,
  functionalRequirements: [
    "Accept asynchronous coding tasks targeting a Git repository and branch, returning a live session stream",
    "Execute multi-turn agent loops (plan, search code, edit files, run shell/tests, inspect output, open PR) lasting from 2 minutes to 2 hours",
    "Support human steering mid-run: users can watch streaming terminal/diff logs, pause the agent, inject follow-up instructions, or cancel immediately",
    "Maintain repository code intelligence (symbol navigation, fast lexical and semantic search) synchronized with commit snapshots",
    "Clone private repositories, fetch dependencies, and push pull requests without exposing raw GitHub tokens or CI secrets inside the agent sandbox",
    "Enforce per-task token, wall-clock, step-count, and stuck-loop kill-switches with automatic escalation to the user",
  ],
  nonFunctionalRequirements: [
    "Fast sandbox startup: < 2s p95 from task acceptance to first agent tool call using warm pools and repository snapshots",
    "Strong multi-tenant isolation: hostile build scripts or prompt-injected packages inside one task must never escape to the host kernel or sibling tenants",
    "Durable execution: orchestrator crashes, deploys, or transient LLM 429s must resume cleanly from the last completed tool step without losing workspace edits or re-paying prior LLM turns",
    "Cost efficiency: preserve > 80% LLM prompt prefix-cache hit rate across 30 to 100 agent turns per task",
    "Scale to 50,000 concurrent active agent tasks and 500,000 tasks per day across customer repositories up to 5 GB",
  ],
  constraints: [
    "Agent sandboxes execute arbitrary build tools (npm, pip, cargo, dockerless test runners) that can fork-bomb, mine crypto, or attempt secret exfiltration",
    "Each agent turn sends a growing conversation prefix (20K to 150K tokens); cache misses multiply token cost by 5x to 10x and spike TTFT",
    "LLM API calls take 5 to 45 seconds and test commands can run for several minutes, making synchronous HTTP worker threads fragile",
    "Repositories may contain proprietary code and cannot share persistent disk volumes across customers",
    "A single misbehaving agent must never exceed its configured dollar or step budget (e.g., $10 or 60 tool steps)",
  ],
  keyComponents: [
    "Durable Workflow Orchestrator (Temporal-Style Event History & Activity Workers)",
    "Warm Firecracker MicroVM Pool & Copy-on-Write Repo Snapshot Manager",
    "Incremental Repository Indexer (Tree-Sitter AST + Trigram/Ripgrep + Commit-Keyed Embeddings)",
    "Prefix-Cache-Aware LLM Router (Consistent Session Affinity + Fallback Shedding)",
    "Credential-Isolated Git & Egress Proxy (Zero-Secret Sandbox + Short-Lived Scoped Tokens)",
    "Streaming Event Bus & Live Diff/Terminal Gateway (Kafka/Redis Streams + SSE/WebSocket)",
    "Budget Controller & Runaway-Loop Kill-Switch Supervisor",
  ],
  hints: [
    "Separate the durable orchestration plane (event-sourced workflow state machine) from the ephemeral execution plane (Firecracker microVM workers)",
    "Explain why plain Docker containers fail as the isolation boundary for AI coding agents running arbitrary untrusted tests and third-party dependencies",
    "Describe how copy-on-write filesystem snapshots of popular repo base commits shrink clone plus dependency-install time from minutes to under two seconds",
    "Walk through LLM prompt prefix-cache affinity: keep system prompt, tool schemas, and repo summary byte-identical across turns and route the session to the same inference replica",
    "Keep GitHub tokens and private registry credentials outside the microVM in an authenticating egress proxy so even a fully compromised sandbox cannot print or exfiltrate long-lived secrets",
  ],
  evaluationCriteria: [
    {
      category: "Durable Agent Orchestration",
      description:
        "Modeled multi-turn runs as event-sourced durable workflows surviving crashes, deploys, and LLM retries",
      weight: 20,
    },
    {
      category: "Sandbox Isolation & Fast Startup",
      description:
        "Chose microVM isolation (Firecracker/Kata), warm pools, and CoW repo/dependency snapshots with resource caps",
      weight: 25,
    },
    {
      category: "Prefix-Cache Routing & Repo Indexing",
      description:
        "Designed stable prompt prefixes, affinity routing for KV-cache hits, and commit-keyed code indexing",
      weight: 20,
    },
    {
      category: "Credential Isolation & Egress Security",
      description:
        "Removed raw secrets from the VM via an authenticating Git/package proxy and strict network allowlists",
      weight: 20,
    },
    {
      category: "Streaming UX & Kill-Switches",
      description:
        "Addressed reconnectable terminal/diff streams, mid-run steering, loop detection, and hard spend caps",
      weight: 15,
    },
  ],
  exampleSolution: {
    overview:
      "A cloud coding agent platform driven by a durable workflow engine that dispatches tool steps to warm Firecracker microVMs backed by copy-on-write repository snapshots, routes multi-turn LLM requests with prefix-cache affinity, brokers all Git and dependency traffic through a credential-injecting egress proxy, and enforces deterministic budget and loop kill-switches.",
    architecture: [
      "Durable Workflow Engine: Stores every task as an append-only event history (turn outputs, tool invocations, workspace snapshot IDs, user interrupts) so worker restarts replay state without re-running completed LLM calls or shell commands",
      "Warm MicroVM Pool & CoW Snapshots: Maintains pre-booted Firecracker microVMs with strict cgroups/pids/disk limits; attaches a per-task Copy-on-Write overlay layered over a cached base commit plus pre-installed dependency image for sub-2s readiness",
      "Commit-Keyed Repo Indexer: Incrementally indexes changed files per commit SHA (tree-sitter symbol graph + lexical trigram index + chunk embeddings) and layers uncommitted sandbox diffs on top at query time",
      "Prefix-Cache Affinity Router: Consistently hashes `session_id` (and base repo prefix hash) to a specific inference worker/provider route while keeping system instructions and tool definitions immutable so KV caches stay hot across dozens of turns",
      "Credential-Isolated Egress Proxy: Sandbox runs on an isolated virtual network with default-deny egress; outbound Git push, PR creation, and private npm/PyPI fetches route through a host-side proxy that validates repo/branch scope and injects short-lived tokens outside the VM",
      "Streaming Telemetry & Supervisor: Streams stdout, file diffs, and reasoning steps through an append-only event stream (SSE/WebSocket with cursor replay), while a supervisor tracks cumulative token spend, wall-clock time, and repeated failing commands to pause or abort runaway loops",
    ],
    dataModel: [
      "agent_tasks: { task_id, tenant_id, repo_id, base_sha, status, budget_usd_cap, spent_usd, step_count, max_steps, vm_lease_id }",
      "workflow_events: { task_id, seq_num, event_type, payload_json, token_usage, snapshot_ref, created_at } (append-only durable history)",
      "repo_snapshots: { repo_id, commit_sha, env_image_digest, block_snapshot_uri, index_version, created_at }",
      "sandbox_egress_policies: { task_id, allowed_domains[], allowed_git_ref_prefix, token_scope, expires_at }",
    ],
    apiDesign: [
      "POST /v1/tasks - Creates durable agent workflow with repo, base branch, prompt, and budget/step caps; returns `task_id`",
      "GET /v1/tasks/{taskId}/events?afterSeq=N - SSE stream delivering ordered terminal output, tool calls, diffs, and status updates with lossless reconnect",
      "POST /v1/tasks/{taskId}/signal - Injects human steering message, pauses execution, or triggers immediate kill-switch termination",
      "POST /internal/proxy/git-push - Host-side proxy endpoint verifying sandbox identity and branch prefix (`agent/*`) before injecting a scoped GitHub App token",
    ],
    scalability: [
      "Autoscale Firecracker host fleets on active task concurrency while snapshotting paused or waiting-for-human VMs to object storage so idle sessions cost near zero compute",
      "Deduplicate base repo plus dependency snapshots per `(repo_id, lockfile_hash)` using Copy-on-Write block storage so 500 concurrent tasks on one monorepo share read-only pages",
      "Use bounded consistent hashing with load-aware spillover on the prefix-cache router so hot inference pods shed overflow without thrashing KV caches across the entire fleet",
      "Compact older tool outputs (e.g., verbose test logs beyond the last N turns) at explicit checkpoint boundaries rather than mutating early prefix tokens every turn",
    ],
    tradeoffs: [
      "Firecracker microVMs vs hardened containers: microVMs add ~125ms boot overhead and slight memory cost per sandbox, but provide a dedicated guest kernel boundary essential when agents run arbitrary code and untrusted packages",
      "Sticky prefix-cache routing vs round-robin load balancing: sticky routing cuts prompt token cost and TTFT dramatically across 50-turn loops, at the risk of per-replica skew that requires bounded-load consistent hashing",
      "Durable event-sourced workflows vs simple worker queues: event history adds orchestration complexity and serialization rules, yet eliminates catastrophic lost work and double-billed LLM retries on long-running tasks",
      "Proxy-injected Git credentials vs mounting a scoped token in VM: keeping tokens out of the VM adds proxy engineering work, but prevents prompt-injected code from reading `/root/.git-credentials` and exfiltrating secrets",
    ],
  },
  discussionPoints: [
    "Why do stateless job queues break down for 45-minute coding agent runs, and how does durable event-sourced execution fix retries and human interrupts?",
    "How does mutating a timestamp or dynamic file tree at the top of the system prompt destroy prompt prefix-cache economics across a 60-turn run?",
    "If a malicious npm `postinstall` script runs inside the agent sandbox, what stops it from stealing the user's GitHub token or reaching internal metadata endpoints?",
    "How do you detect and stop an agent stuck in an edit-fail-edit loop without falsely killing a legitimate multi-file refactor?",
    "How do you cut sandbox readiness from 4 minutes (`git clone` + `pnpm install`) down to under 2 seconds for a 5 GB monorepo?",
    "When a user pauses a task for 3 hours while reviewing a diff, how do you avoid burning idle VM compute while still resuming instantaneously?",
  ],
}
