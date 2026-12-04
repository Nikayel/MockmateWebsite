/**
 * Curated goal-based learning tracks & visual roadmap topology for `/learn/system-design`.
 *
 * Pure metadata — zero imports from the authored curriculum files so client components can
 * import this without pulling megabytes of markdown into the browser bundle.
 */
import type { DifficultyLevel } from "@/lib/scenarios/types"

export type SystemDesignTrackId = "full" | "intern" | "fde" | "scaling" | "crypto" | "ai-infra"

export interface SystemDesignTrack {
  id: SystemDesignTrackId
  label: string
  shortLabel: string
  badge?: string
  description: string
  estimatedHours: string
  /** Level ids emphasized by this track. Empty means all levels. */
  levelIds: readonly number[]
  /**
   * Optional curated lesson allowlist for focused tracks (like Intern & New Grad Essentials).
   * When present, the roadmap highlights these exact lessons across the listed levels so a
   * student can prepare in ~10-12 hours instead of wading through 250+ lessons.
   */
  lessonIds?: readonly string[]
}

/** Curated Intern & New-Grad fast-track (37 bite-sized lessons spanning fundamentals -> starter case studies). */
export const INTERN_ESSENTIALS_LESSON_IDS: readonly string[] = [
  // Milestone 1: 30-min intern method & scaling ladder (L0)
  "sd-l0-single-server-to-millions",
  "sd-l0-intern-30min-playbook",
  "sd-l0-clarify-scope",
  "sd-l0-functional-requirements",
  "sd-l0-api-to-schema-bridge",
  "sd-l0-latency-numbers",
  "sd-l0-phased-delivery-clock",
  // Milestone 2: Networking, APIs & caching foundations (L1)
  "sd-l1-request-lifecycle",
  "sd-l1-dns",
  "sd-l1-tls-https",
  "sd-l1-api-paradigms",
  "sd-l1-idempotency-retries",
  "sd-l1-pagination-errors",
  "sd-l1-realtime-comms",
  "sd-l1-cdn-caching-foundations",
  // Milestone 3: Databases & practical scaling (L2, L3, L4)
  "sd-l2-relational-acid",
  "sd-l2-indexing-cost",
  "sd-l2-key-value",
  "sd-l2-blob-object-storage",
  "sd-l3-read-replicas",
  "sd-l3-caching-patterns",
  "sd-l3-consistent-hashing",
  "sd-l4-horizontal-stateless",
  "sd-l4-lb-algorithms",
  "sd-l4-rate-limit-algorithms",
  // Milestone 4: Async queues, reliability & auth essentials (L6, L7, L8)
  "sd-l6-sync-vs-async",
  "sd-l6-retries-dlq-backpressure",
  "sd-l7-timeouts-retries",
  "sd-l8-auth-credentials",
  "sd-l8-oauth-oidc",
  "sd-l8-sessions-tokens",
  // Milestone 5: Top intern & new-grad starter case studies (L10)
  "sd-l10-pastebin",
  "sd-l10-url-shortener",
  "sd-l10-polling-voting-app",
  "sd-l10-booking-reservations",
  "sd-l10-rate-limiter",
  "sd-l10-notification-system",
] as const

/** Curated Forward Deployed Engineer (FDE / FDSE) & Applied AI track (28 bite-sized & flagship lessons). */
export const FDE_ESSENTIALS_LESSON_IDS: readonly string[] = [
  // Milestone 1: Customer decomposition & scoping (L0, L11-M8)
  "sd-l11-fde-decomposition-playbook",
  "sd-l0-clarify-scope",
  "sd-l0-functional-requirements",
  "sd-l0-api-to-schema-bridge",
  // Milestone 2: Integration contracts, data modeling & durable pipelines (L1, L2, L6)
  "sd-l1-api-paradigms",
  "sd-l1-idempotency-retries",
  "sd-l2-relational-acid",
  "sd-l2-disaggregated-serverless-db",
  "sd-l6-sync-vs-async",
  "sd-l6-durable-execution-workflows",
  // Milestone 3: Enterprise security, tenancy, VPC/BYOC & ontology (L8, L11-M8)
  "sd-l8-authz-rbac-rebac",
  "sd-l8-multi-tenancy",
  "sd-l8-compliance-frameworks",
  "sd-l8-audit-supplychain",
  "sd-l11-fde-ontology-legacy-integration",
  "sd-l11-fde-vpc-airgapped-deployments",
  // Milestone 4: Applied AI, RAG, MCP, sandboxes, voice & evals (L11)
  "sd-l11-fde-enterprise-ai-rollout",
  "sd-l11-rag-architecture",
  "sd-l11-model-gateway",
  "sd-l11-constrained-decoding",
  "sd-l11-tool-protocol-mcp",
  "sd-l11-injection-safe-design",
  "sd-l11-sandboxed-code-execution",
  "sd-l11-realtime-voice-ai",
  "sd-l11-reasoning-test-time-compute",
  "sd-l11-trajectory-evals",
  // Milestone 5: End-to-end FDE & AI agent case studies (L10)
  "sd-l10-enterprise-ai-copilot-fde",
  "sd-l10-ai-coding-agent-platform",
] as const

export const SYSTEM_DESIGN_TRACKS: readonly SystemDesignTrack[] = [
  {
    id: "full",
    label: "Full Roadmap",
    shortLabel: "Full",
    description:
      "Every level from intern foundations through distributed systems, applied cryptography, scaling, and AI infrastructure.",
    estimatedHours: "All levels",
    levelIds: [],
  },
  {
    id: "intern",
    label: "Intern & New Grad",
    shortLabel: "Intern",
    badge: "Start here",
    description:
      "Curated 30-to-45 minute interview fast-track: 1 server to 10M users, APIs, schemas, caching, queues, auth, and the top intern design prompts.",
    estimatedHours: "~15h",
    levelIds: [0, 1, 2, 3, 4, 6, 7, 8, 10],
    lessonIds: INTERN_ESSENTIALS_LESSON_IDS,
  },
  {
    id: "fde",
    label: "FDE & Applied AI",
    shortLabel: "FDE",
    badge: "New",
    description:
      "Forward Deployed Engineer track (Palantir, OpenAI, Anthropic FDE): customer decomposition, ontologies, legacy writeback, BYOC/air-gapped VPCs, ACL-aware RAG, and agent rollouts.",
    estimatedHours: "~13h",
    levelIds: [0, 1, 2, 6, 8, 10, 11],
    lessonIds: FDE_ESSENTIALS_LESSON_IDS,
  },
  {
    id: "scaling",
    label: "Scaling & Distributed",
    shortLabel: "Scaling",
    description:
      "High-throughput backend systems: sharding, caching, load balancing, consensus, Kafka, durable execution, SRE cells, and multi-region scale.",
    estimatedHours: "~85h",
    levelIds: [1, 2, 3, 4, 5, 6, 7, 9, 10],
  },
  {
    id: "crypto",
    label: "Cryptography & Security",
    shortLabel: "Crypto",
    badge: "New",
    description:
      "Modern security & applied cryptography: AEAD, ECDH/Ed25519, E2EE Signal/Double Ratchet, MLS, Merkle logs, Threshold/MPC, ZKPs, TEEs, and Post-Quantum.",
    estimatedHours: "~14h",
    levelIds: [1, 8, 12, 10],
    lessonIds: [
      "sd-l1-tls-https",
      "sd-l8-auth-credentials",
      "sd-l8-passkeys-webauthn",
      "sd-l8-oauth-oidc",
      "sd-l8-sessions-tokens",
      "sd-l8-authz-rbac-rebac",
      "sd-l8-multi-tenancy",
      "sd-l8-encryption-transit-mtls",
      "sd-l8-encryption-rest-field",
      "sd-l8-secrets-kms",
      "sd-l8-ddos-rate-abuse",
      "sd-l8-bot-fraud-ato",
      "sd-l8-threat-modeling-zerotrust",
      "sd-l8-compliance-frameworks",
      "sd-l8-pii-dsar-privacy",
      "sd-l8-audit-supplychain",
      "sd-l8-incident-breach-response",
      "sd-l12-aead-symmetric",
      "sd-l12-asymmetric-signatures",
      "sd-l12-hashes-hmac-kdf",
      "sd-l12-randomness-key-hygiene",
      "sd-l12-diffie-hellman-handshake",
      "sd-l12-e2ee-signal-double-ratchet",
      "sd-l12-group-e2ee-mls",
      "sd-l12-e2ee-recovery-multidevice",
      "sd-l12-merkle-trees-proofs",
      "sd-l12-transparency-logs-ct-sigstore",
      "sd-l12-content-addressing-verifiable-storage",
      "sd-l12-shamir-threshold-mpc",
      "sd-l12-zero-knowledge-systems",
      "sd-l12-blind-signatures-privacy-tokens",
      "sd-l12-confidential-computing-tees",
      "sd-l12-post-quantum-threat-standards",
      "sd-l12-hybrid-pqc-crypto-agility",
      "sd-l12-cryptographic-failure-modes",
      "sd-l10-e2ee-messenger",
      "sd-l10-zk-password-manager",
      "sd-l10-verifiable-audit-log",
    ],
  },
  {
    id: "ai-infra",
    label: "AI & Frontier",
    shortLabel: "AI Infra",
    description:
      "2026 ML and GenAI infrastructure: vector search, RAG, GPU inference & distributed training, voice AI, reasoning models, sandboxed coding agents, MCP, and evals.",
    estimatedHours: "~55h",
    levelIds: [2, 3, 6, 9, 10, 11],
  },
] as const

export interface RoadmapTier {
  id: string
  step: string
  title: string
  subtitle: string
  levelIds: readonly number[]
}

/** Deterministic layered DAG tiers powering the visual roadmap on `/learn/system-design`. */
export const ROADMAP_TIERS: readonly RoadmapTier[] = [
  {
    id: "foundations",
    step: "Stage 1",
    title: "Start Here: Foundations & Intern Core",
    subtitle: "Interview structure, networking, API contracts, and choosing the right database.",
    levelIds: [0, 1, 2],
  },
  {
    id: "scale-distribute",
    step: "Stage 2",
    title: "Scale Data, Compute & Distributed Systems",
    subtitle: "Sharding, caching, load balancers, consensus, event streams, and durable execution.",
    levelIds: [3, 4, 5, 6],
  },
  {
    id: "harden-crypto",
    step: "Stage 3",
    title: "Reliability, Security, Cryptography & Cloud Architecture",
    subtitle: "SLOs, zero-trust auth, E2EE/Merkle/ZKPs/PQC, and cloud-native data delivery.",
    levelIds: [7, 8, 12, 9],
  },
  {
    id: "apply-frontier",
    step: "Stage 4",
    title: "Applied Case Studies & AI Infrastructure",
    subtitle: "End-to-end interview prompts from Pastebin to E2EE chat, plus LLM & agent systems.",
    levelIds: [10, 11],
  },
] as const

/** Prerequisite level ids per level, displayed as concise roadmap context chips. */
export const LEVEL_PREREQUISITES: Readonly<Record<number, readonly number[]>> = {
  0: [],
  1: [0],
  2: [1],
  3: [2],
  4: [1, 3],
  5: [3],
  6: [4, 5],
  7: [4, 5],
  8: [1],
  9: [4, 7],
  10: [3, 4, 7, 8],
  11: [2, 6, 9],
  12: [1, 8],
}

/** Lean client-side search index entry (zero markdown, zero answers). */
export interface LeanSearchLesson {
  id: string
  title: string
  summary: string
  difficulty: DifficultyLevel
  estimatedMinutes: number
  levelId: number
  levelSlug: string
  moduleId?: string
  moduleTitle?: string
  skills: string[]
}

export function getSystemDesignTrack(id: string | null | undefined): SystemDesignTrack {
  return SYSTEM_DESIGN_TRACKS.find((t) => t.id === id) ?? SYSTEM_DESIGN_TRACKS[0]!
}

export function isLevelInTrack(levelId: number, track: SystemDesignTrack): boolean {
  return track.levelIds.length === 0 || track.levelIds.includes(levelId)
}

export function isLessonInTrack(
  lessonId: string,
  levelId: number,
  track: SystemDesignTrack
): boolean {
  if (track.lessonIds) return track.lessonIds.includes(lessonId)
  return isLevelInTrack(levelId, track)
}

/** Append `?track=<id>` to an internal route when a focused track is active (no-op for `full`). */
export function appendTrackParam(href: string, trackId: SystemDesignTrackId): string {
  if (trackId === "full") return href
  const sep = href.includes("?") ? "&" : "?"
  return `${href}${sep}track=${encodeURIComponent(trackId)}`
}

/**
 * Sort lesson items into the track's curated pedagogical sequence when `track.lessonIds` is
 * defined (e.g. putting `sd-l0-single-server-to-millions` first on Intern Essentials instead of
 * raw module order). Preserves original order for non-curated tracks.
 */
export function sortByTrackOrder<T extends { id: string }>(
  items: readonly T[],
  track: SystemDesignTrack
): T[] {
  if (!track.lessonIds) return [...items]
  const rank = new Map(track.lessonIds.map((id, i) => [id, i]))
  return [...items].sort((a, b) => {
    const ra = rank.get(a.id) ?? Number.MAX_SAFE_INTEGER
    const rb = rank.get(b.id) ?? Number.MAX_SAFE_INTEGER
    return ra - rb
  })
}
