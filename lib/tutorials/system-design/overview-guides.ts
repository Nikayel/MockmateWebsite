/**
 * Full authored content for the three System Design Overview anchor guides:
 *  - `/learn/system-design/guides/fast-track`
 *  - `/learn/system-design/guides/cheat-sheet`
 *  - `/learn/system-design/guides/rubric`
 *
 * Server-only content module: metadata lives in `./archetypes.ts` so client components
 * never pull this markdown into browser bundles.
 */
import { SYSTEM_DESIGN_OVERVIEW_GUIDES, type SystemDesignOverviewGuideMeta } from "./archetypes"

export interface StudySprintPlan {
  id: string
  title: string
  duration: string
  audience: string
  lessonCountLabel: string
  startHref: string
  trackHref: string
  highlights: string[]
}

export interface SystemDesignOverviewGuide extends SystemDesignOverviewGuideMeta {
  eyebrow: string
  callout: {
    title: string
    body: string
  }
  sprints?: StudySprintPlan[]
  markdown: string
  nextGuideHref: string
  nextGuideTitle: string
}

const FAST_TRACK_SPRINTS: StudySprintPlan[] = [
  {
    id: "intern-2wk",
    title: "2-Week Intern & New Grad Sprint",
    duration: "14 days · ~15h",
    audience: "Internships, return-offer loops, and entry-level SWE rounds (30-35m clock).",
    lessonCountLabel: "37 curated lessons",
    startHref: "/learn/system-design/interview-method/sd-l0-single-server-to-millions?track=intern",
    trackHref: "/learn/system-design?track=intern",
    highlights: [
      "1 Server to 10M Users scaling ladder & QPS capacity math",
      "Request lifecycle, REST/APIs, Redis caching, queues, and OAuth/PKCE",
      "6 starter case studies: URL Shortener, Pastebin, Booking, Rate Limiter",
    ],
  },
  {
    id: "ai-4wk",
    title: "4-Week Modern & Agentic AI Sprint",
    duration: "28 days · ~35h",
    audience: "Applied AI, ML Infrastructure, and frontier AI lab system design rounds.",
    lessonCountLabel: "41 AI & frontier lessons",
    startHref: "/learn/system-design/specialized-systems/sd-l11-rag-architecture?track=ai-infra",
    trackHref: "/learn/system-design?track=ai-infra",
    highlights: [
      "ACL-aware hybrid RAG, HNSW/IVF vector search, and chunking economics",
      "Prefill/decode disaggregation, KV-cache concurrency, and prefix caching",
      "MCP transports, Firecracker sandboxes, prompt injection defense, and evals",
    ],
  },
  {
    id: "fde-3wk",
    title: "3-Week FDE & Enterprise AI Sprint",
    duration: "21 days · ~13h",
    audience: "Forward Deployed Engineer (Palantir, OpenAI, Anthropic FDE) architecture rounds.",
    lessonCountLabel: "28 curated lessons",
    startHref:
      "/learn/system-design/specialized-systems/sd-l11-fde-decomposition-playbook?track=fde",
    trackHref: "/learn/system-design?track=fde",
    highlights: [
      "Customer problem decomposition & 2-week Day-1 pilot scoping",
      "Operational ontologies, quarantine gates, and audited legacy ERP writeback",
      "BYOC PrivateLink, customer KMS, air-gapped VPCs, and HITL rollout",
    ],
  },
  {
    id: "senior-8wk",
    title: "8-Week Full Senior / Staff Loop",
    duration: "56 days · ~85h",
    audience: "L5/L6 backend, distributed systems, and platform infrastructure interviews.",
    lessonCountLabel: "268 lessons across 13 levels",
    startHref: "/learn/system-design/interview-method/sd-l0-clarify-scope",
    trackHref: "/learn/system-design?track=scaling",
    highlights: [
      "Sharding, replication lag, Raft consensus, Kafka internals, and shuffle sharding",
      "SLOs, error budgets, multi-region failover, and zero-trust security",
      "38 end-to-end case studies + timed AI mock interview drills",
    ],
  },
]

const FAST_TRACK_MD = `
## What changed in 2026-2027 system design interviews

Interview prompts still sound familiar ("Design a URL shortener", "Design a ticket booking system", "Design an enterprise RAG copilot"), but the evaluation bar shifted sharply. Memorized box templates no longer pass. Interviewers separate strong candidates by three habits:

- **Constraint-first scoping:** earning every component from real QPS, latency, or write-ceiling math instead of drawing Kafka and sharding for 500 users.
- **Failure recovery and invariants:** explaining what happens when a payment captures two minutes after a seat hold expires, when a hot Redis key stampedes, or when an indirect prompt injection tries to exfiltrate credentials from a coding sandbox.
- **Modern AI systems fluency:** reasoning quantitatively about prefill vs. decode GPU pools, KV-cache memory budgets, pre-retrieval ACL filtering, and prompt prefix cache invalidation.

![Four stages of scaling a web application from 100 users on one box to 10K with CDN and replica, 1M with stateless fleet, Redis, and async queue, and 10M+ with sharded databases](/images/learn/system-design/intern-scaling-ladder.svg)

## How CodeSparring lessons work

Every lesson in this curriculum skips passive video walls in favor of active engineering practice:

1. **Read & visualize:** concise prose paired with architectural plates and structured diagrams.
2. **Manipulate live simulators:** predict what breaks before dragging QPS, cache TTL, queue depth, quorum, or KV-cache sliders.
3. **Write a free-response design:** draft your architecture and trade-off matrix in the Practice workspace, then compare against a concrete model answer.
4. **Test under a clock:** graduate to timed AI mock interview drills that challenge your weakest bottleneck live.

## How to pick your track in the sidebar

Use the **Track selector** at the top of the left sidebar to narrow all 268 lessons to your exact interview loop. Switching tracks updates the sidebar progress meter and keeps your saved bookmarks intact across every page.

- **Under 2 weeks until an intern or new-grad loop?** Choose **Intern & New Grad** and start with [1 Server to 10M Users](/learn/system-design/interview-method/sd-l0-single-server-to-millions?track=intern).
- **Interviewing for AI engineering or LLM infrastructure?** Choose **AI & Frontier** and start with [ACL-Aware Hybrid RAG](/learn/system-design/specialized-systems/sd-l11-rag-architecture?track=ai-infra).
- **Preparing for Forward Deployed Engineer rounds?** Choose **FDE & Applied AI** and start with [Customer Decomposition Playbook](/learn/system-design/specialized-systems/sd-l11-fde-decomposition-playbook?track=fde).
- **Benchmarking your pacing before a round?** Read the [Numbers & Cheat Sheet](/learn/system-design/guides/cheat-sheet) and [Interview Scoring Rubric](/learn/system-design/guides/rubric) next.
`.trim()

const CHEAT_SHEET_MD = `
## Core latency ladder

Never memorize exact microsecond tables; remember the **order-of-magnitude cliffs** that decide whether an operation belongs on the synchronous request path or behind an async queue.

\`\`\`csdiagram
{
  "type": "ladder",
  "title": "Latency magnitudes from CPU cache to LLM generation",
  "scale": "log",
  "unit": "ms",
  "bands": [
    { "label": "Main memory (RAM) read", "value": 0.0001, "note": "~100 ns" },
    { "label": "NVMe SSD random read", "value": 0.1, "note": "~100 us" },
    { "label": "Redis in-AZ lookup", "value": 0.5, "note": "Sub-millisecond hot reads" },
    { "label": "Postgres indexed PK query", "value": 3, "note": "Single-digit ms in-AZ" },
    { "label": "Same-region service hop", "value": 10, "note": "TLS + serialize + RPC" },
    { "label": "Cross-continent RTT", "value": 120, "note": "Speed of light floor" },
    { "label": "LLM Time to First Token", "value": 350, "note": "Prefill + queueing" }
  ],
  "caption": "Each order-of-magnitude jump dictates where caching, async buffering, or edge termination pays for itself."
}
\`\`\`

## Back-of-the-envelope QPS & storage shortcuts

Keep mental math clean in interviews by rounding 86,400 seconds/day to 100,000 when estimating out loud, then checking exact capacity constraints.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Metric", "Quick rule of thumb", "Practical scaling trigger"],
  "rows": [
    ["Seconds per day", "86,400 s (~10^5 s for mental math)", "10M req/day is ~115 avg QPS, ~350 peak QPS (3x)"],
    ["Dynamic app server", "~500 to 2,000 req/s per instance", "Add LB + stateless fleet once peak crosses 1 box"],
    ["Single Postgres primary", "~5K to 15K indexed writes/s", "Add read replicas for reads; shard only when writes saturate"],
    ["Single Redis node", "~50K to 100K ops/s (sub-ms)", "Use singleflight coalescing when a single hot key spikes"],
    ["Object storage + CDN", "Unlimited durable blob scale", "Always upload bytes via presigned URLs, never through app RAM"]
  ],
  "highlightCols": ["Practical scaling trigger"],
  "caption": "State your assumption explicitly before computing so the interviewer can nod or adjust it in two seconds."
}
\`\`\`

## Quick interactive QPS & bandwidth sanity check

Use this compact estimator to build intuition before your round so orders of magnitude feel automatic under whiteboard pressure.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Quick Interview QPS & Egress Bandwidth Estimator",
  "predictPrompt": {
    "question": "With 2M daily users, 30 requests/user/day, a 3x traffic peak, and 4 KB average payload, roughly what peak egress bandwidth do you need?",
    "options": [
      "Under 1 MB/s (fits on a home connection)",
      "Around 8 MB/s (modest single-region egress)",
      "Around 150 MB/s (needs CDN offload)",
      "Over 2 GB/s (multi-region backbone)"
    ]
  },
  "workedExample": "At 2,000,000 DAU, 30 req/user/day, and 3x peak, average traffic is 694 req/s and peak traffic is 2,083 req/s. At 4 KB per response, peak egress is about 8.33 MB/s, easily handled by a small stateless fleet without premature multi-region complexity.",
  "inputs": [
    {
      "kind": "slider",
      "id": "dau",
      "label": "Daily active users",
      "min": 1000,
      "max": 100000000,
      "scale": "log",
      "initial": 2000000,
      "unit": "users"
    },
    {
      "kind": "slider",
      "id": "reqs",
      "label": "Requests per user per day",
      "min": 5,
      "max": 100,
      "scale": "linear",
      "step": 5,
      "initial": 30,
      "unit": "req/day"
    },
    {
      "kind": "select",
      "id": "peak_mult",
      "label": "Peak multiplier",
      "options": [
        { "label": "2x steady", "value": 2 },
        { "label": "3x typical", "value": 3 },
        { "label": "5x spiky", "value": 5 }
      ],
      "initial": 1
    },
    {
      "kind": "select",
      "id": "payload_kb",
      "label": "Average response size",
      "options": [
        { "label": "1 KB JSON", "value": 1 },
        { "label": "4 KB feed", "value": 4 },
        { "label": "50 KB rich", "value": 50 },
        { "label": "500 KB media", "value": 500 }
      ],
      "initial": 1
    }
  ],
  "outputs": [
    {
      "id": "peak_qps",
      "label": "Peak QPS",
      "expr": "dau * reqs / 86400 * peak_mult",
      "format": "compact",
      "unit": "req/s"
    },
    {
      "id": "egress_bytes_s",
      "label": "Peak egress per second",
      "expr": "peak_qps * payload_kb * 1000",
      "format": "bytes",
      "sparkline": { "over": "dau" }
    }
  ],
  "caption": "Watch how payload size (JSON vs. media) multiplies egress bandwidth by 500x at the exact same QPS."
}
\`\`\`

## Modern AI & LLM system benchmarks

For 2026-2027 AI system design loops, anchor your math on these production numbers:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Subsystem", "Typical production figure", "Design lever"],
  "rows": [
    ["Prompt prefix caching", "Up to 90% input token discount on cached prefix", "Put static system prompt + tools + context strictly before user turn"],
    ["Voice AI turn budget", "< 500 ms mouth-to-ear target", "Stream WebRTC + VAD/STT + LLM token 1 + TTS concurrently; barge-in flush"],
    ["Firecracker microVM pool", "< 200 ms restore from warm snapshot", "Keep zero raw secrets inside guest VM; inject auth at host egress proxy"],
    ["Vector index quantization", "int8 gives 4x RAM cut; binary gives 32x cut", "Retrieve oversampled binary candidates, then rescore top-k with float32"],
    ["Long-CoT reasoning", "16K-64K hidden tokens -> 200s+ wall time", "Never block on 30s HTTP; use async job queue + Best-of-N token cap"]
  ],
  "highlightCols": ["Design lever"],
  "caption": "Bookmark this sheet via Save in the top-right bar for quick pre-interview review."
}
\`\`\`
`.trim()

const RUBRIC_MD = `
## How system design rounds are paced

An intern or new-grad round typically leaves **30 to 35 minutes** for design after intros, whereas a Senior or Staff loop runs **45 to 60 minutes**. Running a 6-phase senior script inside a 30-minute window is the #1 reason strong candidates run out of time before tracing a single working flow.

![Proportional 30-minute intern system design timeline across four phases: Scope (0-4m), API and Data (4-10m), Core Architecture (10-20m), and Scale and Limits (20-30m)](/images/learn/system-design/intern-interview-clock.jpg)

## Four rubric dimensions across levels

Interviewers score the same four engineering signals across every level, raising the expected depth of trade-off ownership as seniority increases.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Dimension", "Intern / New Grad", "Senior (L5)", "Staff / AI Infra (L6+)"],
  "rows": [
    ["1. Scoping", "Confirm 2-3 core flows, name exclusions, pick scale with a nod", "Quantify read/write ratio, p95 SLO, and consistency requirements upfront", "Surface hidden product/org constraints, multi-tenancy, and cost ceilings"],
    ["2. Baseline design", "Trace 1 clean write + 1 clean read across API, schema, and indexes", "Justify storage engine, partitioning key, idempotency, and cache invalidation", "Design clean control-plane vs. data-plane boundaries and schema evolution"],
    ["3. Bottlenecks", "Spot the top 1-2 limits (CDN, Redis, read replica, async queue)", "Address hot keys, replication lag, backpressure, and failure domains", "Model tail latency amplification, shuffle sharding, and GPU/KV economics"],
    ["4. Trade-offs", "Explain why you did NOT add sharding or Kafka prematurely", "Compare 2 concrete alternatives with explicit operational costs", "Tie architecture choices to blast radius, rollout safety, and team velocity"]
  ],
  "highlightCols": ["Intern / New Grad", "Senior (L5)"],
  "caption": "Finishing a clean baseline with 10 minutes left to harden one real bottleneck always beats an unfinished 15-box diagram."
}
\`\`\`

## Five fast ways to lose signal (and the recovery move)

- **Jumping straight into boxes:** Pause for 3 minutes, write down 3 core user actions and 2 out-of-scope exclusions, and get an explicit nod.
- **Over-engineering for 250 users:** Start at Stage 1 (one app server + one relational DB) and narrate the traffic trigger before adding each new box.
- **Unconnected API and schema:** Verify every \`GET\` endpoint maps directly to a concrete primary key or composite B-tree index.
- **Ignoring failure paths:** Trace one timeout, one retry duplicate, or one cache stampede out loud before the interviewer asks.
- **Silent math spirals:** If back-of-the-envelope math takes more than 3 minutes, announce a quick round assumption ("I will assume ~1,000 peak QPS so we have time for the core design") and move forward.

## Put the rubric into practice

Pick a case study from the sidebar, draft your answer in **Practice** mode, and score your own write-up against the model outline — then test your pacing in a live [timed AI system design drill](/interview).
`.trim()

const GUIDE_MAP: Record<SystemDesignOverviewGuideMeta["slug"], SystemDesignOverviewGuide> = {
  "fast-track": {
    ...SYSTEM_DESIGN_OVERVIEW_GUIDES[0]!,
    eyebrow: "Overview · Start Here",
    callout: {
      title: "Built around interactive engineering practice",
      body: "Every CodeSparring System Design lesson pairs concise editorial reading with interactive math/protocol simulators, architectural SVG plates, and free-response design practice.",
    },
    sprints: FAST_TRACK_SPRINTS,
    markdown: FAST_TRACK_MD,
    nextGuideHref: "/learn/system-design/guides/cheat-sheet",
    nextGuideTitle: "Numbers & Cheat Sheet",
  },
  "cheat-sheet": {
    ...SYSTEM_DESIGN_OVERVIEW_GUIDES[1]!,
    eyebrow: "Overview · Quick Reference",
    callout: {
      title: "Pin this sheet for interview week",
      body: "Click Save in the top-right utility bar to keep these latency cliffs, QPS shortcuts, and LLM serving numbers one click away in your Saved filter.",
    },
    markdown: CHEAT_SHEET_MD,
    nextGuideHref: "/learn/system-design/guides/rubric",
    nextGuideTitle: "Interview Scoring Rubric",
  },
  rubric: {
    ...SYSTEM_DESIGN_OVERVIEW_GUIDES[2]!,
    eyebrow: "Overview · Calibration",
    callout: {
      title: "Design from constraints, not memorized templates",
      body: "Interviewers reward candidates who start simple, trace one complete write and read path end to end, and earn every extra component from a real bottleneck.",
    },
    markdown: RUBRIC_MD,
    nextGuideHref:
      "/learn/system-design/interview-method/sd-l0-single-server-to-millions?track=intern",
    nextGuideTitle: "Start Lesson 1: 1 Server to 10M Users",
  },
}

export function listSystemDesignOverviewGuides(): SystemDesignOverviewGuide[] {
  return SYSTEM_DESIGN_OVERVIEW_GUIDES.map((meta) => GUIDE_MAP[meta.slug])
}

export function getSystemDesignOverviewGuide(slug: string): SystemDesignOverviewGuide | undefined {
  if (slug === "fast-track" || slug === "cheat-sheet" || slug === "rubric") {
    return GUIDE_MAP[slug]
  }
  return undefined
}
