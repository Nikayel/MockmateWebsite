/**
 * System Design - Level 11, Module 8: Forward Deployed Engineering (FDE) & Enterprise AI.
 *
 * Covers ambiguous operational decomposition, operational Ontologies and safe legacy writeback,
 * customer-VPC/BYOC and air-gapped enclave deployments, and pilot-to-production enterprise AI
 * rollouts with SME golden evals, shadow mode, ACL-enforced retrieval, and HITL queues.
 */
import type { DesignModule } from "@/lib/tutorials/types"

const fdeDecompositionTeach = `
## Why FDE decomposition differs from classic system design

Classic system design rounds start with crisp functional specs and web-scale targets like 100M DAU. Forward Deployed Engineering (FDE) rounds at companies like Palantir, OpenAI, and Anthropic start from messy operational pain: "Our regional warehouses lose $14M per year to stockouts, late vendor deliveries, and manual spreadsheet overrides." There is no clean API contract waiting for you.

Your first move is not drawing microservices; it is **shadowing operational stakeholders** (dispatchers, compliance reviewers, plant supervisors, and IT gatekeepers) to uncover how work actually gets done. Official ERP diagrams almost never show the real control loop: tribal workarounds, email approvals, and local Excel sheets that hold the business together. Capture those manual exceptions early, because any system that ignores them gets bypassed on launch day.

## Carving a Day-1 pilot slice instead of an 18-month rewrite

The fastest way to fail an FDE deployment is proposing an 18-month ERP replacement or greenfield data lake before delivering value to a single operator. Enterprise sponsors rarely sustain budget or political cover past 60 to 90 days without measurable operational proof.

Instead, isolate a **thin Day-1 vertical slice** that ships in two weeks for one warehouse, one business unit, or one high-cost exception class. Leave the legacy system of record untouched at first: ingest read-only exports, reconcile the high-value subset, surface prioritized actions in a lightweight operator UI, and measure cycle-time gains before earning trust for deeper platform integration.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Two-week FDE discovery-to-pilot pipeline",
  "stages": [
    {
      "label": "Shadow operators",
      "note": "Map real workarounds, spreadsheets, and approval bottlenecks"
    },
    {
      "label": "Pin Day-1 KPI",
      "note": "Lock one measurable operational metric and pre-pilot baseline"
    },
    {
      "label": "Quarantine dirty data",
      "note": "Ingest raw exports and route broken rows to exceptions"
    },
    {
      "label": "Ship thin workflow",
      "note": "Deliver one decision queue to one pilot site in 14 days"
    },
    {
      "label": "Expand with proof",
      "note": "Use measured ROI to unlock legacy writeback and multi-site rollout"
    }
  ],
  "highlight": [
    "Pin Day-1 KPI",
    "Ship thin workflow"
  ],
  "caption": "An FDE pilot earns platform scope by proving operational impact at one site in two weeks rather than pitching a multi-year rewrite upfront."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "fde-day1-vs-platform",
  "prompt": "Sort each deliverable into a 2-week Day-1 pilot slice or Phase-2 platform work (3 to 12 months).",
  "buckets": [
    "Day-1 pilot slice",
    "Phase-2 platform work"
  ],
  "items": [
    {
      "label": "Ingest one warehouse's daily CSV into a triage queue",
      "bucket": "Day-1 pilot slice",
      "feedback": "Scoping ingestion to one site gets real data in front of operators within days."
    },
    {
      "label": "Replace the core SAP ERP database across 14 global subsidiaries",
      "bucket": "Phase-2 platform work",
      "feedback": "Multi-subsidiary ERP replacement takes years and delivers zero Day-1 feedback."
    },
    {
      "label": "Capture dispatcher override reason codes with an audit trail",
      "bucket": "Day-1 pilot slice",
      "feedback": "Logging real human overrides exposes edge cases and measures pilot adoption."
    },
    {
      "label": "Build a real-time CDC streaming mesh across 25 mainframe tables",
      "bucket": "Phase-2 platform work",
      "feedback": "Real-time CDC is valuable after the workflow proves ROI, not as a Day-1 blocker."
    },
    {
      "label": "Track baseline vs pilot hours spent resolving invoice mismatches",
      "bucket": "Day-1 pilot slice",
      "feedback": "Baseline operational KPI tracking is essential from week one to prove ROI."
    }
  ]
}
\`\`\`

## Modeling messy reality: dirty feeds and quarantine queues

Enterprise feeds are perpetually imperfect: late vendor CSVs, missing join keys, inconsistent SKU padding, duplicate deliveries, and ad-hoc manual overrides. Classic engineering instincts fail on both extremes. A strict fail-closed pipeline aborts the entire morning run whenever 2% of rows are malformed, starving operators of data. Conversely, silently dropping bad rows or coercing nulls to zero causes quiet financial drift and failed audits.

The FDE default is **partial progress with an explicit quarantine queue**. Normalize deterministic keys (trimming whitespace, standardizing SKU prefixes), auto-reconcile clean records, and route missing-ID or conflicting rows into a typed **exceptions queue** that preserves the raw source payload and states the exact validation failure for an operations steward to resolve.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-dirty-feed-handling",
  "prompt": "On day four of a hospital supply pilot, a vendor SFTP drop arrives with 3% of rows missing facility IDs and 1% showing unit prices that conflict with the ERP. Which ingestion behavior protects inventory while keeping the pilot running?",
  "options": [
    {
      "label": "Abort the batch until the vendor sends a clean file",
      "feedback": "Failing the whole batch blocks the 96% of valid supply rows and forces staff straight back to manual spreadsheets."
    },
    {
      "label": "Commit clean rows and isolate bad entries in a review queue",
      "correct": true,
      "feedback": "Right. Partial progress with explicit quarantine lets operators act on valid shipments immediately while preserving raw faulty rows and reason codes for targeted resolution."
    },
    {
      "label": "Skip broken rows silently and overwrite ERP prices with newer vendor CSV values",
      "feedback": "Silent drops hide missing supplies and blind overwrites corrupt audited ERP pricing without human approval."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "steps",
  "title": "Carving a 2-Week Day-1 Pilot Slice From $14M Warehouse Pain",
  "frames": [
    {
      "note": "Start by shadowing dispatchers and plant supervisors, not sketching microservices. The real control loop hides in local Excel sheets, email approvals, and late vendor CSVs.",
      "rows": [
        {
          "label": "Executive brief",
          "cells": [
            { "text": "$14M/yr warehouse loss", "state": "active" },
            { "text": "14 regional sites", "state": "normal" },
            { "text": "No API contract", "state": "dim" }
          ]
        },
        {
          "label": "Shadow IT reality",
          "cells": [
            { "text": "Local Excel overrides", "state": "new" },
            { "text": "Email approvals", "state": "new" },
            { "text": "Late vendor CSVs", "state": "new" }
          ]
        },
        {
          "label": "Wrong instinct",
          "cells": [
            { "text": "18-month ERP rewrite", "state": "dropped" },
            { "text": "25-table CDC mesh", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "note": "Break the vague $14M pain into ranked sub-problems by dollar impact and data readiness. Pick one high-value exception class at a single warehouse instead of blocking on a global rewrite.",
      "rows": [
        {
          "label": "Stockout alerts",
          "cells": [
            { "text": "$6.2M/yr impact", "state": "active" },
            { "text": "CSV export ready", "state": "new" },
            { "text": "1 pilot site", "state": "new" }
          ]
        },
        {
          "label": "Invoice disputes",
          "cells": [
            { "text": "$4.1M/yr impact", "state": "normal" },
            { "text": "ERP + EDI join", "state": "dim" }
          ]
        },
        {
          "label": "Carrier SLA fines",
          "cells": [
            { "text": "$2.3M/yr impact", "state": "dim" },
            { "text": "Phase 2", "state": "dim" }
          ]
        },
        {
          "label": "Global ERP swap",
          "cells": [
            { "text": "$1.4M/yr impact", "state": "dropped" },
            { "text": "18-month block", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "The morning warehouse CSV arrives with 2% malformed SKU rows. What should the Day-1 ingestion pipeline do?",
        "options": [
          "Fail closed and abort the whole batch",
          "Auto-reconcile 98% and quarantine 2%",
          "Drop bad rows silently and coerce nulls"
        ]
      },
      "note": "Ship a 2-week vertical slice for one site leaving SAP read-only. Normalize clean records into the operator triage queue while routing the 2% malformed rows to an explicit quarantine lane with raw payloads and error codes.",
      "rows": [
        {
          "label": "Clean rows (98%)",
          "cells": [
            { "text": "Trim & normalize SKU", "state": "normal" },
            { "text": "Auto-reconcile", "state": "active" },
            { "text": "Operator triage UI", "state": "new" }
          ]
        },
        {
          "label": "Bad rows (2%)",
          "cells": [
            { "text": "Missing ID / price clash", "state": "active" },
            { "text": "Quarantine queue", "state": "new" },
            { "text": "Raw payload + reason", "state": "new" }
          ]
        },
        {
          "label": "Legacy SAP ERP",
          "cells": [
            { "text": "Read-only CSV export", "state": "dim" },
            { "text": "Untouched on Day 1", "state": "dim" }
          ]
        }
      ]
    },
    {
      "note": "Gate Phase-2 platform expansion on measured operational ROI within 60 days, not login counts. Treat immediate CSV exports back into Excel as a product bug signaling missing workflow actions.",
      "rows": [
        {
          "label": "Operational KPI",
          "cells": [
            { "text": "48h stockout catches", "state": "active" },
            { "text": "Reconcile hrs/shift", "state": "active" },
            { "text": "Measured vs baseline", "state": "new" }
          ]
        },
        {
          "label": "Adoption signal",
          "cells": [
            { "text": "In-app actions logged", "state": "normal" },
            { "text": "Override reasons", "state": "normal" },
            { "text": "CSV exports -> 0", "state": "new" }
          ]
        },
        {
          "label": "Phase-2 unlock",
          "cells": [
            { "text": "Multi-site rollout", "state": "new" },
            { "text": "Governed ERP writeback", "state": "new" }
          ]
        }
      ]
    }
  ],
  "caption": "Step through how an FDE decomposes ambiguous $14M operational pain into a shippable 2-week vertical slice with quarantine handling and a 60-day ROI gate."
}
\`\`\`

## Defining measurable operational ROI and adoption gates

Deployed software is not delivered value. Tie every FDE pilot to a concrete **operational KPI** agreed on before launch: reconciliation hours saved per shift, percentage of stockouts intercepted 48 hours early, or invoice disputes resolved within SLA. Vanity metrics like total page views, model accuracy on synthetic samples, or API endpoint counts rarely survive executive renewal reviews.

Instrument real workflow adoption alongside business impact: track actions completed in-app, override frequency, and CSV export volume. When operators log in daily only to export tables right back into Excel, your UI is missing a critical field, cross-check, or approval step. Treat every shadow-spreadsheet export as a product bug to fix in the next sprint.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-roi-signal",
  "prompt": "Six weeks into a logistics triage pilot, daily logins sit at 95%, yet operators export every view to CSV within two minutes of signing in. What does this telemetry signal?",
  "options": [
    {
      "label": "A missing action forces staff back into spreadsheet workarounds",
      "correct": true,
      "feedback": "Right. Exporting right after login signals that a critical edit, cross-reference, or approval still lives outside your app. Shadow operators again to close the gap."
    },
    {
      "label": "The rollout succeeded because daily logins hit 95%",
      "feedback": "Login counts measure access, not workflow completion. Immediate CSV exports show the tool is acting only as a data dump."
    },
    {
      "label": "The nightly SFTP feed must be rewritten onto a real-time Kafka cluster immediately",
      "feedback": "Streaming freshness will not fix a missing operator action; staff are leaving the UI to perform steps the workflow omitted."
    }
  ]
}
\`\`\`

**Recap:** interview real operators to expose shadow IT, ship a 2-week Day-1 vertical slice for one site, handle dirty feeds with partial progress plus quarantine queues, and gate expansion on measured operational ROI rather than login counts.

**Sources:** [Palantir Foundry Architecture Overview](https://www.palantir.com/docs/foundry/architecture-center/overview/) · [AWS Strangler Fig Pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/strangler-fig.html) · [Martin Fowler, Strangler Fig Application](https://martinfowler.com/bliki/StranglerFigApplication.html)
`.trim()

const fdeOntologyTeach = `
## The operational Ontology: Objects, Links, Actions, and ACLs

Large enterprises rarely store business truth in one database. Customer, order, and facility state lives scattered across SAP ERP tables, COBOL mainframe nightly drops, partner SFTP folders, and SaaS webhooks. Querying raw tables directly forces every downstream app and AI agent to re-implement fragile joins and permission checks.

An **operational Ontology** replaces ad-hoc table joins with a unified domain layer built from four primitives: typed **Objects** (Facility, Shipment, PurchaseOrder), typed **Links** (Facility holds InventoryLot), governed **Actions** (ApproveTransfer, HoldShipment), and **row-level ACLs** enforced uniformly across dashboards, APIs, and agents. Unlike a read-only BI semantic layer that only computes metrics, an operational Ontology governs state transitions with validation rules, role checks, and immutable audit logs.

![Enterprise ontology and safe writeback loop: messy legacy feeds pass through schema-drift quarantine into a unified ACL-enforced ontology, while AI-proposed mutations require confidence checks and human approval before audited writeback](/images/learn/system-design/fde-ontology-writeback.svg)

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Operational Ontology and safe legacy writeback",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "erp", "label": "SAP ERP & Mainframe Drops", "kind": "external" },
    { "id": "sftp", "label": "SFTP Feeds & Webhooks", "kind": "external" },
    { "id": "resolver", "label": "Entity Resolution & Lineage", "kind": "service" },
    { "id": "quarantine", "label": "Schema-Drift Quarantine", "kind": "queue" },
    { "id": "ontology", "label": "Operational Ontology (Objects, Links, ACLs)", "kind": "db" },
    { "id": "actions", "label": "Action Service & HITL Approval", "kind": "service" },
    { "id": "outbox", "label": "Idempotent Writeback Outbox", "kind": "queue" },
    { "id": "connector", "label": "Legacy Writeback Connector", "kind": "service" }
  ],
  "edges": [
    { "from": "erp", "to": "resolver", "kind": "async", "label": "batch / CDC" },
    { "from": "sftp", "to": "resolver", "kind": "async", "label": "file drop" },
    { "from": "resolver", "to": "quarantine", "kind": "async", "label": "contract breach" },
    { "from": "resolver", "to": "ontology", "kind": "sync", "label": "golden objects" },
    { "from": "ontology", "to": "actions", "kind": "sync", "label": "ACL-checked read" },
    { "from": "actions", "to": "outbox", "kind": "sync", "label": "idempotency token" },
    { "from": "outbox", "to": "connector", "kind": "async", "label": "retryable dispatch" },
    { "from": "connector", "to": "erp", "kind": "feedback", "label": "governed writeback" }
  ],
  "groups": [
    { "id": "sources", "label": "Legacy Source Systems", "nodes": ["erp", "sftp"] },
    { "id": "semantic", "label": "Unified Ontology Plane", "nodes": ["resolver", "quarantine", "ontology"] },
    { "id": "writeback", "label": "Governed Writeback Path", "nodes": ["actions", "outbox", "connector"] }
  ],
  "caption": "Reads normalize fragmented feeds into audited golden Objects with quarantine protection; writes flow back through an idempotent outbox and HITL approval path."
}
\`\`\`

## Deterministic and probabilistic entity resolution with provenance

Legacy systems almost never share primary keys. SAP records a clinic as \`CUST-00419\`, while a regional warehouse drop lists \`St. Jude N. Wing\` with an abbreviated street address. Entity resolution bridges those silos in two stages: **deterministic matching** first (tax ID, DUNS, verified crosswalk tables), followed by **probabilistic matching** (blocking by ZIP code or region, then scoring weighted name, address, and phone similarity).

Route probabilistic scores into three bands: auto-merge above a high confidence threshold, send borderline pairs to a human data-steward queue, and keep low scores separate. Crucially, every golden Object must retain immutable source records plus **field-level provenance** (source system, batch timestamp, and survivorship priority). Without provenance, operators cannot trust why an address changed and engineers cannot unmerge false-positive matches cleanly.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-entity-resolution-provenance",
  "prompt": "Two regional clinics with similar names in the same ZIP code are mistakenly auto-merged into one golden Facility object during a nightly load. Which design choice lets engineers reverse the error cleanly without corrupting downstream audits?",
  "options": [
    {
      "label": "Overwrite raw rows on ingest to keep storage compact",
      "feedback": "Overwriting source records destroys the history needed to separate the two facilities and reconstruct prior snapshots."
    },
    {
      "label": "Keep immutable source records with field lineage and unmerge",
      "correct": true,
      "feedback": "Right. Storing immutable source records alongside golden survivorship pointers lets stewards split a false merge and trace every affected field cleanly."
    },
    {
      "label": "Turn off probabilistic matching forever and ask every clinic to migrate to shared UUID keys",
      "feedback": "Legacy vendors and acquired clinics rarely adopt a unified external UUID quickly, so you still need safe probabilistic matching with reversibility."
    }
  ]
}
\`\`\`

## Schema-drift quarantine and contract boundaries

Upstream ERP admins and third-party vendors regularly rename CSV headers, inject currency symbols into numeric fields, or shift fixed-width mainframe columns with zero warning. Enforce versioned schema contracts right at the ingestion edge. Additive nullable fields can log a warning and pass; breaking changes (missing join keys, type failures, or sudden 90% row-count drops) must route to a **schema-drift quarantine** queue while the Ontology continues serving its last known good snapshot with a visible staleness badge.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "fde-ontology-layer-duties",
  "prompt": "Assign each responsibility to either the Read & Resolution Layer or the Governed Writeback Layer.",
  "buckets": [
    "Read & Resolution Layer",
    "Governed Writeback Layer"
  ],
  "items": [
    {
      "label": "Normalize vendor SKUs and store field-level source provenance",
      "bucket": "Read & Resolution Layer",
      "feedback": "Normalization and lineage tracking happen while assembling golden Objects from raw source feeds."
    },
    {
      "label": "Check row-level RBAC and hold high-dollar changes for human sign-off",
      "bucket": "Governed Writeback Layer",
      "feedback": "Authorization checks and HITL approval gates protect state-mutating Actions before dispatch."
    },
    {
      "label": "Isolate a vendor CSV whose required quantity header was renamed",
      "bucket": "Read & Resolution Layer",
      "feedback": "Schema-drift quarantine sits at the ingestion contract boundary so broken drops never poison live Objects."
    },
    {
      "label": "Attach deterministic idempotency keys and reversal actions for ERP retries",
      "bucket": "Governed Writeback Layer",
      "feedback": "Outbox idempotency tokens and compensating actions make retries against legacy APIs safe."
    }
  ]
}
\`\`\`

## Safe bidirectional writeback to legacy systems

Reading legacy data carries modest blast radius; **writing back** to SAP, Oracle, or a decades-old mainframe is where enterprise rollouts fail hard. Legacy endpoints routinely lack native idempotency, lock tables during overnight batch windows, or drop connections after committing internally.

Hardened FDE writeback rests on four controls: **idempotency tokens** persisted in a durable outbox so retries never duplicate orders; **dry-run diffs** displaying exact before/after changes to operators before submission; **human-in-the-loop (HITL) approval queues** for mutations above risk or dollar limits; and **compensating actions** (explicit credit or cancellation entries) when a cross-system workflow fails mid-flight, since distributed two-phase commit rarely exists across legacy ERP boundaries.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-writeback-timeout",
  "prompt": "An Ontology action submits a $250,000 purchase-order release to a legacy SAP BAPI endpoint, and the gateway times out after 30 seconds with no response body. What is the safest next step?",
  "options": [
    {
      "label": "Retry the POST right away with a brand-new request ID",
      "feedback": "Generating a new request ID guarantees a duplicate $250,000 order if SAP committed the first call before the gateway timed out."
    },
    {
      "label": "Query SAP by correlation key before retrying or reconciling",
      "correct": true,
      "feedback": "Right. A timeout leaves commit state unknown. Check the legacy system by your deterministic external correlation key (or idempotency table) before re-submitting or triggering a compensating action."
    },
    {
      "label": "Mark the order canceled locally and ask the buyer to submit a fresh request tomorrow",
      "feedback": "Local cancellation leaves a silent split-brain if SAP actually committed the first release, leading to an untracked $250,000 shipment."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Safe Bidirectional Legacy ERP Writeback: Dry-Run, Idempotency & Outbox",
  "actors": [
    { "id": "operator", "label": "Operator UI" },
    { "id": "ontology", "label": "Ontology API" },
    { "id": "idemp_db", "label": "Idempotency DB" },
    { "id": "outbox", "label": "Writeback Outbox" },
    { "id": "sap_erp", "label": "SAP ERP" }
  ],
  "toggles": [
    {
      "id": "no_idempotency",
      "label": "Skip idempotency ledger",
      "description": "Retry submits a fresh POST request ID without reconciling SAP by correlation key"
    },
    {
      "id": "skip_dry_run",
      "label": "Bypass dry-run & HITL gate",
      "description": "Auto-dispatch the $250k writeback without an operator diff approval"
    }
  ],
  "steps": [
    {
      "from": "operator",
      "to": "ontology",
      "kind": "request",
      "label": "Approve dry-run diff for PO 88412 ($250k)",
      "when": "!skip_dry_run",
      "state": { "po_88412": "HITL_APPROVED" }
    },
    {
      "from": "ontology",
      "kind": "note",
      "status": "error",
      "label": "Auto-dispatch $250k PO without diff review",
      "when": "skip_dry_run",
      "state": { "po_88412": "UNREVIEWED_WRITE" }
    },
    {
      "from": "ontology",
      "to": "idemp_db",
      "kind": "request",
      "label": "Reserve key 'po-88412-v1'",
      "when": "!no_idempotency",
      "state": { "po_88412": "KEY_LOCKED" }
    },
    {
      "from": "ontology",
      "to": "outbox",
      "kind": "event",
      "label": "Persist durable outbox row + key",
      "when": "!no_idempotency",
      "state": { "po_88412": "QUEUED_WITH_KEY" }
    },
    {
      "from": "ontology",
      "to": "outbox",
      "kind": "event",
      "status": "error",
      "label": "Enqueue raw POST (no ledger key)",
      "when": "no_idempotency",
      "state": { "po_88412": "UNTRACKED" }
    },
    {
      "from": "outbox",
      "to": "sap_erp",
      "kind": "request",
      "label": "POST release PO 88412 ($250k)",
      "state": { "po_88412": "SENT_TO_SAP" }
    },
    {
      "from": "sap_erp",
      "kind": "note",
      "label": "SAP commits doc #99104 internally",
      "state": { "po_88412": "SAP_COMMITTED_1X" }
    },
    {
      "from": "sap_erp",
      "to": "outbox",
      "kind": "response",
      "status": "lost",
      "label": "TCP reset after 30s (no HTTP body)",
      "state": { "po_88412": "OUTBOX_UNKNOWN" }
    },
    {
      "from": "outbox",
      "kind": "timer",
      "status": "late",
      "label": "Backoff expires; worker retries",
      "predict": {
        "question": "SAP committed doc #99104 before the TCP socket reset at 30s. What stops the outbox retry from creating a second $250k order?",
        "options": [
          "Query SAP by correlation key 'po-88412-v1' before retrying",
          "Generate a new UUID and re-POST immediately",
          "Mark PO 88412 canceled locally in the Ontology"
        ]
      }
    },
    {
      "from": "outbox",
      "to": "sap_erp",
      "kind": "request",
      "label": "Lookup correlation key 'po-88412-v1'",
      "when": "!no_idempotency"
    },
    {
      "from": "sap_erp",
      "to": "outbox",
      "kind": "response",
      "status": "ok",
      "label": "Found doc #99104 (skip duplicate POST)",
      "when": "!no_idempotency",
      "state": { "po_88412": "RECONCILED_1X" }
    },
    {
      "from": "outbox",
      "to": "operator",
      "kind": "event",
      "status": "ok",
      "label": "Audit sealed: single $250k commit",
      "when": "!no_idempotency",
      "state": { "po_88412": "DONE_SAFE" }
    },
    {
      "from": "outbox",
      "to": "sap_erp",
      "kind": "request",
      "status": "error",
      "label": "Blind retry POST with fresh UUID",
      "when": "no_idempotency"
    },
    {
      "from": "sap_erp",
      "to": "outbox",
      "kind": "response",
      "status": "error",
      "label": "Commits doc #99105 ($500k total!)",
      "when": "no_idempotency",
      "state": { "po_88412": "DUPLICATE_PO_2X" }
    },
    {
      "from": "outbox",
      "to": "operator",
      "kind": "event",
      "status": "error",
      "label": "Compensating credit memo required",
      "when": "no_idempotency",
      "state": { "po_88412": "NEEDS_REVERSAL" }
    }
  ],
  "caption": "Step through a 30-second SAP TCP drop after commit, then toggle 'Skip idempotency ledger' to see how blind retries double-book legacy ERPs."
}
\`\`\`

**Recap:** model fragmented legacy feeds as governed Ontology Objects, Links, Actions, and ACLs; preserve source provenance for reversible entity resolution; quarantine schema drift at ingest; and guard every legacy writeback with idempotency tokens, dry-run diffs, HITL approvals, and compensating actions.

**Sources:** [Palantir Foundry Ontology Overview](https://www.palantir.com/docs/foundry/ontology/overview/) · [Microservices.io, Saga Pattern](https://microservices.io/patterns/data/saga.html) · [Stripe Engineering, Designing Robust Idempotency](https://stripe.com/blog/idempotency)
`.trim()

const fdeVpcAirgappedTeach = `
## Three enterprise deployment topologies and trust boundaries

In healthcare, banking, and defense, security architecture decides whether an FDE project ever leaves staging. Regulated buyers frequently prohibit sensitive records, embeddings, or prompts from touching a vendor's multi-tenant cloud. Rather than maintaining incompatible code forks per customer, mature FDE platforms ship one containerized product across three deployment tiers: **Multi-Tenant SaaS**, **Customer VPC (BYOC)**, and **Air-Gapped Enclave**. Choosing the narrowest tier that clears legal and infosec review preserves upgrade velocity while avoiding needless enclave overhead.

![Three enterprise AI deployment trust boundaries: multi-tenant Vendor SaaS, Customer VPC (BYOC) keeping data and KMS keys inside the customer perimeter, and Air-Gapped Enclaves with zero outbound egress](/images/learn/system-design/fde-vpc-trust-boundaries.svg)

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Dimension",
    "Multi-Tenant SaaS",
    "Customer VPC (BYOC)",
    "Air-Gapped Enclave"
  ],
  "rows": [
    [
      "Data residency & keys",
      "Vendor cloud & vendor KMS",
      "Customer VPC & customer KMS (CMK)",
      "On-prem enclave & hardware HSM"
    ],
    [
      "Network egress",
      "Public HTTPS & SaaS APIs",
      "PrivateLink / PSC, zero public egress",
      "Zero external connectivity (diode)"
    ],
    [
      "LLM inference boundary",
      "Vendor API with ZDR contract",
      "VPC-private Bedrock, Vertex, or vLLM",
      "Local self-hosted weights on enclave GPUs"
    ],
    [
      "Release cadence",
      "Continuous (daily)",
      "Pull-based weekly signed releases",
      "Quarterly signed OCI bundle + SBOM"
    ],
    [
      "Support & telemetry",
      "Live vendor APM & traces",
      "Scrubbed metrics via support token",
      "Redacted offline diagnostic bundle"
    ]
  ],
  "highlightCols": [
    "Customer VPC (BYOC)",
    "Air-Gapped Enclave"
  ],
  "caption": "Choosing a deployment tier trades release velocity and support convenience for stricter data residency, key ownership, and network isolation."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "fde-deployment-model-fit",
  "prompt": "Match each customer requirement to the narrowest deployment topology that satisfies it.",
  "buckets": [
    "Multi-Tenant SaaS",
    "Customer VPC (BYOC)",
    "Air-Gapped Enclave"
  ],
  "items": [
    {
      "label": "Fast-growing SaaS buyer accepting SOC 2 Type II multi-tenant hosting",
      "bucket": "Multi-Tenant SaaS",
      "feedback": "When multi-tenant compliance is accepted, SaaS maximizes shipping speed and minimizes customer ops cost."
    },
    {
      "label": "Global bank requiring customer-owned KMS keys and AWS PrivateLink only",
      "bucket": "Customer VPC (BYOC)",
      "feedback": "BYOC keeps all data, keys, and inference inside the bank's VPC without the operational cost of full air-gapping."
    },
    {
      "label": "Defense intelligence team on a classified network with zero internet routes",
      "bucket": "Air-Gapped Enclave",
      "feedback": "Classified networks with zero external routing require self-contained air-gapped OCI bundles and local weights."
    },
    {
      "label": "Hospital running private Bedrock inference inside its own HIPAA cloud account",
      "bucket": "Customer VPC (BYOC)",
      "feedback": "VPC-private managed LLM endpoints fit cleanly into a Customer VPC (BYOC) zero-egress architecture."
    }
  ]
}
\`\`\`

## Control-plane vs data-plane split, ZDR, and ACL mirroring

In a **Customer VPC (BYOC)** deployment, the data plane (app runtimes, vector stores, Ontology databases, object buckets, and customer-managed KMS keys) runs exclusively inside the customer's cloud account with **zero public internet egress**. A thin vendor control plane communicates only over **AWS PrivateLink** or **GCP Private Service Connect** to publish signed release manifests, collect scrubbed liveness heartbeats, and verify license status. Raw documents, embeddings, prompts, and query outputs never cross out of the customer VPC.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Customer VPC (BYOC) zero-egress architecture",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "ctrl", "label": "Vendor Control Plane (Manifests & Health)", "kind": "external" },
    { "id": "privlink", "label": "PrivateLink / PSC Endpoint", "kind": "lb" },
    { "id": "idp", "label": "Customer IdP & ACL Mirror (RBAC/ABAC)", "kind": "service" },
    { "id": "app", "label": "Customer-VPC App & Agent Runtime", "kind": "service" },
    { "id": "kms", "label": "Customer KMS (CMK Envelope Keys)", "kind": "cache" },
    { "id": "vdb", "label": "Private Vector & Ontology Store", "kind": "db" },
    { "id": "llm", "label": "VPC-Local LLM Endpoint (ZDR)", "kind": "service" },
    { "id": "diag", "label": "Redacted Diagnostic Bundle Export", "kind": "queue" }
  ],
  "edges": [
    { "from": "ctrl", "to": "privlink", "kind": "async", "label": "signed digest" },
    { "from": "privlink", "to": "app", "kind": "async", "label": "pull release" },
    { "from": "idp", "to": "app", "kind": "sync", "label": "RBAC/ABAC claims" },
    { "from": "app", "to": "vdb", "kind": "sync", "label": "ACL-filtered query" },
    { "from": "kms", "to": "vdb", "kind": "sync", "label": "CMK decrypt" },
    { "from": "app", "to": "llm", "kind": "sync", "label": "ZDR inference" },
    { "from": "app", "to": "diag", "kind": "async", "label": "scrubbed bundle" }
  ],
  "groups": [
    { "id": "vendor", "label": "Vendor Cloud (Metadata Only)", "nodes": ["ctrl"] },
    {
      "id": "custvpc",
      "label": "Customer VPC (Zero Public Egress)",
      "nodes": ["privlink", "idp", "app", "kms", "vdb", "llm", "diag"]
    }
  ],
  "caption": "Customer data, customer KMS keys, ACL-filtered indexes, and ZDR LLM inference stay strictly inside the customer VPC."
}
\`\`\`

Two AI-specific boundaries are non-negotiable here. First, enforce **Zero Data Retention (ZDR)** on LLM endpoints: disable prompt/completion persistence, human abuse review, and model training reuse, backed by VPC-private endpoints (AWS Bedrock, GCP Vertex Private Service Connect, or self-hosted vLLM nodes) rather than public API gateways. Second, continuously mirror **RBAC and ABAC document ACLs** (group memberships, clearance levels, and regional ethical walls) from Okta, Active Directory, or SharePoint into index metadata so unauthorized chunks are filtered at query time before entering the model context window. Relying on VPC peering with broad CIDR routes is an anti-pattern; prefer unidirectional PrivateLink endpoints so customer subnets remain unreachable from vendor infrastructure.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-byoc-acl-enforcement",
  "prompt": "A bank deploys a BYOC search assistant over SharePoint and Confluence. A developer suggests placing the user's department in the system prompt and telling the LLM never to quote restricted documents. Why does security block launch?",
  "options": [
    {
      "label": "SharePoint group memberships cannot be queried through OAuth inside a customer-owned cloud account",
      "feedback": "Enterprise connectors routinely sync SharePoint and Active Directory ACLs inside the customer VPC; the failure here is relying on probabilistic prompt instructions for access control."
    },
    {
      "label": "System prompts add latency to every private model call",
      "feedback": "A few dozen prompt tokens barely move latency; the real objection is a fundamental authorization vulnerability."
    },
    {
      "label": "Prompt rules are bypassable; ACL filters must run pre-retrieval",
      "correct": true,
      "feedback": "Right. Once unauthorized chunks enter the LLM context, prompt injection or indirect phrasing can leak them. Document ACLs must be enforced deterministically inside the retrieval query."
    }
  ]
}
\`\`\`

## Air-gapped supply chain and zero-SSH diagnostics

Inside an **air-gapped enclave**, every hidden internet assumption crashes at startup: floating \`:latest\` Docker tags, runtime Hugging Face tokenizer fetches, external OCSP revocation checks, and SaaS error trackers all fail closed. Your release pipeline must package a reproducible **OCI artifact bundle**: immutable SHA-256 image digests, Helm charts, database migrations, local model weights, a machine-readable **SBOM** (SPDX or CycloneDX), and **Sigstore/Cosign signatures** verified by the enclave admission controller before mirroring into an offline registry.

Because FDEs cannot SSH into customer enclaves or stream live logs outward, build a deterministic **diagnostic bundle generator** into the product. One CLI or admin command exports pod health, queue depths, schema-drift counters, and latency histograms while stripping PII and raw payloads via strict field allowlists, allowing the customer's security officer to inspect and hand off a single scrubbed archive.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Tracing Trust Boundaries: SaaS to BYOC PrivateLink to Air-Gapped Enclave",
  "frames": [
    {
      "note": "Tier 1 (Multi-Tenant SaaS): Vendor hosts both control and data planes. Shipping speed is daily and live APM traces flow straight to vendor engineers, relying on SOC 2 isolation and ZDR API contracts.",
      "rows": [
        {
          "label": "Prompts & vectors",
          "cells": [
            { "text": "Vendor cloud (multi-tenant)", "state": "active" },
            { "text": "ZDR LLM API", "state": "normal" }
          ]
        },
        {
          "label": "KMS keys",
          "cells": [
            { "text": "Vendor KMS", "state": "normal" }
          ]
        },
        {
          "label": "Control telemetry",
          "cells": [
            { "text": "Live vendor APM & traces", "state": "normal" }
          ]
        },
        {
          "label": "Container images",
          "cells": [
            { "text": "Daily CI push", "state": "normal" }
          ]
        }
      ]
    },
    {
      "note": "Tier 2 (Customer VPC / BYOC): Data, vectors, CMK envelope keys, and ZDR inference move inside the customer VPC with zero public internet egress. Only signed release digests and scrubbed health signals cross PrivateLink.",
      "rows": [
        {
          "label": "Prompts & vectors",
          "cells": [
            { "text": "Customer VPC only", "state": "new" },
            { "text": "VPC-private Bedrock / vLLM", "state": "active" }
          ]
        },
        {
          "label": "KMS keys",
          "cells": [
            { "text": "Customer KMS (CMK)", "state": "new" },
            { "text": "Vendor KMS", "state": "dropped" }
          ]
        },
        {
          "label": "Control telemetry",
          "cells": [
            { "text": "Unidirectional PrivateLink", "state": "active" },
            { "text": "Scrubbed heartbeats only", "state": "normal" }
          ]
        },
        {
          "label": "Container images",
          "cells": [
            { "text": "Pull-based signed digests", "state": "new" }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "You deploy the same container stack into a zero-egress Air-Gapped Enclave. Which runtime dependency crashes startup immediately if left unbundled?",
        "options": [
          "Floating :latest tags, Hugging Face tokenizer downloads, and OCSP checks",
          "Local Kubernetes service DNS resolving pods inside the enclave",
          "Hardware HSM envelope decryption on local NVMe disks"
        ]
      },
      "note": "Tier 3 (Air-Gapped Enclave): Every hidden internet assumption fails closed. Floating :latest tags, runtime Hugging Face tokenizer fetches, external OCSP revocation checks, and SaaS telemetry must be eliminated.",
      "rows": [
        {
          "label": "Hidden internet assumptions",
          "cells": [
            { "text": "Floating :latest tag", "state": "dropped" },
            { "text": "HF tokenizer fetch", "state": "dropped" },
            { "text": "External OCSP check", "state": "dropped" },
            { "text": "SaaS error tracker", "state": "dropped" }
          ]
        },
        {
          "label": "Enclave network",
          "cells": [
            { "text": "Zero external routes", "state": "active" },
            { "text": "No inbound SSH", "state": "active" }
          ]
        },
        {
          "label": "LLM weights",
          "cells": [
            { "text": "Self-hosted on enclave GPUs", "state": "new" }
          ]
        }
      ]
    },
    {
      "note": "Hardened Air-Gapped Operations: Ship immutable SHA-256 OCI bundles with SBOMs and Sigstore/Cosign signatures verified at admission, and diagnose stalls via allowlist-redacted offline diagnostic archives.",
      "rows": [
        {
          "label": "Prompts & vectors",
          "cells": [
            { "text": "On-prem enclave only", "state": "active" }
          ]
        },
        {
          "label": "KMS keys",
          "cells": [
            { "text": "Hardware HSM", "state": "new" }
          ]
        },
        {
          "label": "Control telemetry",
          "cells": [
            { "text": "Redacted diagnostic archive", "state": "new" },
            { "text": "Security officer review", "state": "normal" }
          ]
        },
        {
          "label": "Container images",
          "cells": [
            { "text": "SHA-256 OCI + SBOM", "state": "new" },
            { "text": "Cosign signature verified", "state": "active" }
          ]
        }
      ]
    }
  ],
  "caption": "Trace where prompts, KMS keys, telemetry, and container artifacts move as security boundaries tighten from SaaS to BYOC PrivateLink to a zero-egress enclave."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-airgap-diagnostics",
  "prompt": "An air-gapped defense deployment stalls during nightly indexing, and enclave policy forbids inbound SSH and outbound telemetry. Which support mechanism lets FDE engineers diagnose the failure fastest without violating security rules?",
  "options": [
    {
      "label": "Ask for a temporary firewall hole to stream Datadog logs",
      "feedback": "Air-gapped enclaves forbid outbound telemetry tunnels by policy; requesting a firewall exception stalls incident response for weeks."
    },
    {
      "label": "Export an allowlist-redacted diagnostic archive for reviewed transfer",
      "correct": true,
      "feedback": "Right. A built-in diagnostic bundle with strict field allowlists gives FDEs queue depths, latency stats, and sanitized error codes while letting the security officer audit every byte before transfer."
    },
    {
      "label": "Have the on-site administrator read raw container stderr lines aloud over a voice call",
      "feedback": "Verbal log reading is slow, error-prone, and risks accidentally disclosing sensitive enclave payloads over an unapproved channel."
    }
  ]
}
\`\`\`

**Recap:** pick the narrowest deployment topology that meets compliance, isolate customer data and ZDR inference inside the customer VPC, enforce mirrored ACLs before retrieval, and ship signed offline OCI bundles plus redacted diagnostic exports for air-gapped support.

**Sources:** [AWS PrivateLink Documentation](https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html) · [Sigstore Cosign Verification](https://docs.sigstore.dev/cosign/verifying/verify/) · [NIST SP 800-204D, Software Supply Chain Security](https://csrc.nist.gov/pubs/sp/800/204/d/final)
`.trim()

const fdeEnterpriseAiRolloutTeach = `
## Golden eval sets built with customer domain SMEs

Enterprise AI prototypes regularly fall into the **80% demo trap**: impressive on ten cherry-picked executive prompts, yet unshippable on amended contracts, conflicting SOP revisions, or unanswerable edge cases. Before tuning agent loops, FDEs sit down with two or three customer **domain SMEs** to build a **golden eval set** of 100 to 300 real historical tasks stratified across routine tickets, high-liability edge cases, and explicit abstention cases where the system must refuse to guess.

Split scoring into two layers: fast deterministic assertions first (zero ACL violations, valid output schema, verified citations to retrieved document IDs, policy dollar caps) followed by SME-calibrated quality rubrics. Every prompt change, retrieval tweak, or model swap must pass this golden gate before reaching operators.

## Shadow-mode dual runs and ACL-enforced retrieval

Never cut straight from a human operational workflow to live AI automation. Run the entire pipeline in **shadow mode** (dual run) for two to four weeks: production tickets stream through the AI stack in parallel with human teams, predictions and drafted actions are logged beside actual human outcomes, and zero automated writes touch the system of record.

Shadow runs expose the hardest failure mode in enterprise AI: **false confidence**, where the model emits a 94% confidence score on a subtle policy exception that an experienced human reviewer rejects. Throughout both shadow and live runs, enforce **document-level ACLs inside the retrieval query** (tenant, department, clearance, effective date) so a Finance analyst can never pull a Legal or HR chunk into context.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-shadow-mode-purpose",
  "prompt": "Before enabling automated claims triage for an insurer, an FDE team runs the AI pipeline for three weeks in parallel with adjusters without showing AI outputs to them. What failure mode does this dual run catch that offline benchmarks miss?",
  "options": [
    {
      "label": "Whether the vector index query syntax compiles cleanly",
      "feedback": "Syntax and unit checks run in CI in seconds; a multi-week parallel shadow run is meant to measure live decision fidelity."
    },
    {
      "label": "Overconfident errors on messy live cases against real outcomes",
      "correct": true,
      "feedback": "Right. Comparing shadow predictions against actual human adjuster decisions reveals real-world distribution shift and false-confidence gaps before any customer-facing write occurs."
    },
    {
      "label": "Whether the enclave GPU rack needs extra liquid cooling capacity during afternoon traffic peaks",
      "feedback": "Hardware thermal sizing is tested with synthetic load generators, whereas shadow mode evaluates real decision agreement against human experts."
    }
  ]
}
\`\`\`

## Confidence-gated HITL queues and cost-per-resolution SLAs

Production enterprise AI is a **graded automation funnel**, not an all-or-nothing switch. High-confidence, low-risk tasks auto-resolve with grounded citations and full audit logs. Low-confidence outputs, missing citations, restricted policy actions, or high-dollar mutations route into a **Human-in-the-Loop (HITL) escalation queue** where reviewers inspect pre-fetched evidence, approve or correct in one click, and feed labeled corrections directly back into the golden eval set.

Enterprise buyers evaluate **total cost per resolution** and reviewer headcount, not token prices in isolation. Use the calculator below to see how daily task volume, auto-resolution rate, and LLM cost per task jointly determine monthly API spend and required HITL staffing.

\`\`\`cswidget
{
  "type": "calc",
  "title": "FDE AI Pilot Economics & Human Queue Estimator",
  "predictPrompt": {
    "question": "At 2,000 tasks/day, 65% auto-resolution, and 4 cents per LLM task (with 80 escalations per reviewer/day), which cost dominates monthly operations?",
    "options": [
      "Monthly LLM API spend far exceeds human review staffing",
      "Human review staffing (9 FTEs) dwarfs the $2,400/mo LLM bill",
      "Both costs are almost identical at roughly $2,400/mo each"
    ]
  },
  "workedExample": "At 2,000 tasks/day and 65% auto-resolution, 700 tasks/day escalate to humans, requiring 9 full-time reviewers (at 80 reviews/day each), while the LLM API costs $2,400/mo at 4 cents/task. Lower auto-resolution to 40% to save a couple cents per call and human escalations jump to 1,200/day (15 FTEs), proving why accuracy-driven auto-resolution usually matters far more to enterprise ROI than shaving raw token spend.",
  "inputs": [
    {
      "kind": "slider",
      "id": "tickets_per_day",
      "label": "Daily task volume",
      "min": 100,
      "max": 50000,
      "scale": "log",
      "initial": 2000,
      "unit": "tasks/day"
    },
    {
      "kind": "slider",
      "id": "auto_resolve_pct",
      "label": "Auto-resolution rate",
      "min": 20,
      "max": 90,
      "scale": "linear",
      "step": 5,
      "initial": 65,
      "unit": "%"
    },
    {
      "kind": "slider",
      "id": "llm_cents_per_task",
      "label": "LLM cost per task",
      "min": 1,
      "max": 25,
      "scale": "linear",
      "step": 1,
      "initial": 4,
      "unit": "cents"
    }
  ],
  "outputs": [
    {
      "id": "human_escalations",
      "label": "Daily HITL escalations",
      "expr": "tickets_per_day * (100 - auto_resolve_pct) / 100",
      "format": "number",
      "unit": "/day",
      "sparkline": { "over": "auto_resolve_pct" }
    },
    {
      "id": "monthly_llm_usd",
      "label": "Monthly LLM spend",
      "expr": "tickets_per_day * 30 * llm_cents_per_task / 100",
      "format": "number",
      "unit": "USD/mo"
    },
    {
      "id": "reviewers_needed",
      "label": "HITL reviewers needed (80/day)",
      "expr": "max(1, ceil(human_escalations / 80))",
      "format": "number",
      "unit": "FTEs"
    }
  ],
  "caption": "Every 10-point drop in auto-resolution adds substantial HITL headcount. Sweep auto-resolution and volume to see why accuracy and escalation design drive enterprise AI unit economics."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "fde-ai-routing-decisions",
  "prompt": "Route each enterprise AI runtime event to either automatic resolution or the HITL escalation queue.",
  "buckets": [
    "Auto-resolve with audit log",
    "Route to HITL escalation queue"
  ],
  "items": [
    {
      "label": "Shipment status lookup at 0.94 confidence with verified ERP citation",
      "bucket": "Auto-resolve with audit log",
      "feedback": "Read-only, high-confidence, grounded responses are ideal for safe auto-resolution."
    },
    {
      "label": "Wire-transfer beneficiary bank change requested at 0.91 confidence",
      "bucket": "Route to HITL escalation queue",
      "feedback": "High-blast-radius financial mutations require human sign-off regardless of model confidence."
    },
    {
      "label": "Warranty coverage answer at 0.61 confidence citing conflicting PDFs",
      "bucket": "Route to HITL escalation queue",
      "feedback": "Low confidence and conflicting evidence must escalate to a reviewer rather than risk a wrong denial."
    },
    {
      "label": "IT password-reset guide matched to public handbook at 0.96 confidence",
      "bucket": "Auto-resolve with audit log",
      "feedback": "Low-risk informational answers with strong grounding safely stay on the automated path."
    }
  ]
}
\`\`\`

## Model fallback routing and production governance

Enterprise workflows cannot freeze when a hosted model hits rate limits, spikes p95 latency, or shifts JSON adherence after a silent provider update. Place a **model gateway** between your workflow and inference backends to run tiered routing (fast low-cost model for routine classification, frontier model for complex reasoning), automatic failover to a secondary region or VPC-hosted open-weights model on 5xx/latency breaches, and strict schema validation before any downstream action. If all model tiers degrade, route incoming tasks cleanly into the HITL queue so operations degrade smoothly instead of halting.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-cost-vs-hitl-tradeoff",
  "prompt": "An FDE team switches a 5,000-ticket/day workflow to a cheaper LLM, cutting API spend by $1,500/month, but auto-resolution drops from 70% to 55% (80 escalations per reviewer/day). What happens to total operating cost?",
  "options": [
    {
      "label": "Total cost drops by $1,500 per month right away",
      "feedback": "API bills alone ignore the operational staffing triggered when more tickets fall out of automation."
    },
    {
      "label": "Total cost climbs because 750 extra escalations add 10 FTEs",
      "correct": true,
      "feedback": "Right. Dropping from 70% to 55% auto-resolution raises daily escalations from 1,500 to 2,250, pushing reviewer staffing from 19 to 29 FTEs and swamping the $1,500 API savings."
    },
    {
      "label": "Total cost stays flat because existing reviewers absorb extra tickets with zero SLA slippage",
      "feedback": "A 50% jump in human queue volume cannot be absorbed at fixed capacity without severe SLA breaches or additional hires."
    }
  ]
}
\`\`\`

**Recap:** anchor launches to SME-curated golden evals, validate live fidelity through shadow-mode dual runs, enforce ACLs inside retrieval, gate side effects with HITL queues, and optimize total cost per resolution with fallback routing.

**Sources:** [Anthropic, Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents) · [OpenAI, Working with Evals](https://platform.openai.com/docs/guides/evals) · [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework)
`.trim()

export const level11FdeModule: DesignModule = {
  id: "sd-l11-m8",
  title: "Forward Deployed Engineering (FDE) & Enterprise AI",
  description:
    "Decomposition, messy legacy integration, enterprise ontologies, customer-VPC/air-gapped deployments, and taking enterprise AI from pilot to production.",
  lessons: [
    {
      id: "sd-l11-fde-decomposition-playbook",
      title: "FDE Decomposition: Ambiguous Pain to Production",
      summary:
        "Decompose messy enterprise operations into a 2-week Day-1 pilot slice, handle dirty data with quarantine queues, and tie architecture to operational ROI.",
      estimatedMinutes: 14,
      difficulty: "medium",
      skills: ["fde-decomposition", "enterprise-integration", "product-scoping"],
      teach: {
        markdown: fdeDecompositionTeach,
        demoCode: `import csv
import io

ERP_CSV = "sku,warehouse,unit_price\\nSKU-101,WH-EAST,12.50\\nSKU-202,WH-EAST,45.00\\nSKU-303,WH-WEST,19.00\\n"
WH_CSV = "sku,warehouse,unit_price,qty\\n sku-101 ,WH-EAST,12.50,40\\nSKU-202,WH-EAST,49.99,15\\n,WH-WEST,19.00,10\\nSKU-303,WH-WEST,19.00,25\\n"

erp_prices = {
    (r["sku"].strip().upper(), r["warehouse"].strip()): float(r["unit_price"])
    for r in csv.DictReader(io.StringIO(ERP_CSV))
}

reconciled, quarantine = [], []
for idx, row in enumerate(csv.DictReader(io.StringIO(WH_CSV)), start=1):
    sku = row["sku"].strip().upper()
    wh, price = row["warehouse"].strip(), float(row["unit_price"])
    if not sku or (sku, wh) not in erp_prices:
        quarantine.append((idx, sku or "<MISSING>", "missing_or_unknown_sku"))
    elif erp_prices[(sku, wh)] != price:
        quarantine.append((idx, sku, f"price_conflict:{price}!={erp_prices[(sku, wh)]}"))
    else:
        reconciled.append((sku, wh, int(row["qty"])))

total = len(reconciled) + len(quarantine)
print(f"Day-1 match rate: {len(reconciled)}/{total} ({len(reconciled)/total:.0%})")
print("Reconciled rows :", reconciled)
print("Quarantine queue:", quarantine)`,
        estimatedMinutes: 7,
      },
      apply: {
        id: "sd-l11-fde-decomposition-playbook-apply",
        prompt:
          "Architect a 2-week Day-1 pilot plan for a regional freight carrier losing $8M/year to mismatched carrier invoices, late EDI files, and manual Excel dispute tracking across 12 terminals.",
        thinkAbout: [
          "Which operational stakeholders do you shadow on days 1 to 3, and what shadow-IT artifacts do you collect?",
          "How do you scope a 2-week vertical slice without waiting for a full 12-terminal ERP migration?",
          "How should ingestion handle late or malformed EDI drops without halting daily billing?",
          "Which baseline operational KPI and adoption metrics prove the pilot deserves Phase-2 expansion?",
        ],
        modelAnswerOutline: [
          "Assumptions: 12 freight terminals, nightly EDI 210 invoice drops plus carrier CSVs, billing clerks currently reconcile rate mismatches in shared Excel workbooks, and executive sponsorship has a 60-day proof window.",
          "**Days 1 to 3 stakeholder discovery:** Shadow two senior billing clerks, one terminal manager, and an EDI/IT lead at the highest-volume terminal. Collect the actual Excel dispute trackers, email escalation templates, and rate-card exceptions to uncover the real matching rules and manual overrides.",
          "**Two-week Day-1 vertical slice:** Scope exclusively to Terminal 1 and the top two mismatch types (fuel-surcharge discrepancy and duplicate bill-of-lading). Read nightly EDI/CSV exports without modifying the legacy accounting ERP yet, and ship a single exception-triage UI where clerks approve, dispute, or log reason codes.",
          "**Dirty-data handling and quarantine:** Normalize carrier codes and shipment IDs deterministically, auto-match clean invoices, and route malformed EDI rows, missing BOL numbers, or multi-rate conflicts into an explicit quarantine queue holding the raw payload and reason code so valid invoices still clear on time.",
          "**Measurable operational ROI and adoption telemetry:** Establish a pre-pilot baseline for clerk hours per 100 invoices, average dispute turnaround time, and dollars recovered before payment cutoffs. Track in-app resolution rate, override reason distribution, and CSV export volume to catch Excel relapse immediately.",
          "**Phase-2 expansion path:** Once Terminal 1 demonstrates measurable hours saved and recovered billing leakage over 30 days, add automated ERP writeback with approval thresholds and roll out to the remaining 11 terminals.",
          "Common wrong turn: pitching a 12-month real-time EDI replacement across all 12 terminals upfront or failing the nightly batch whenever one carrier sends a malformed column.",
        ],
        rubric: [
          {
            name: "Stakeholder and workflow discovery",
            weak: "Jumps straight into database schemas and APIs without shadowing operators or inspecting existing spreadsheets.",
            adequate:
              "Mentions interviewing business stakeholders but misses shadow-IT overrides, email approvals, or clerk workarounds.",
            strong:
              "Shadows billing clerks, terminal leads, and IT upfront to capture real Excel overrides, approval rules, and exception codes.",
          },
          {
            name: "Day-1 pilot scoping vs rewrite",
            weak: "Proposes replacing the legacy ERP or migrating all 12 terminals before shipping any operator workflow.",
            adequate:
              "Narrows scope to a pilot phase but still couples launch to multi-month infrastructure or risky ERP writes.",
            strong:
              "Isolates a 2-week vertical slice for one terminal and top dispute classes over read-only feeds before earning writeback.",
          },
          {
            name: "Dirty data and measurable ROI",
            weak: "Assumes clean EDI feeds and measures pilot success by logins, pages shipped, or endpoints built.",
            adequate:
              "Adds basic input validation and names a broad revenue goal without a pre-pilot baseline or relapse tracking.",
            strong:
              "Pairs partial-progress quarantine queues with baseline operational KPIs and CSV-export telemetry to detect Excel relapse.",
          },
        ],
      },
      practice: {
        id: "sd-l11-fde-decomposition-playbook-practice",
        prompt:
          "Evaluate a proposed 9-month FDE rollout where the team plans to rebuild a hospital network's scheduling ERP from scratch before onboarding any clinic, fails the nightly ingestion job whenever a spreadsheet has missing columns, and tracks success by number of API endpoints migrated. Identify the three fatal FDE failure modes and specify a corrective 14-day pilot plan.",
        thinkAbout: [
          "Why does a 9-month big-bang rebuild fail politically and technically inside a hospital network?",
          "What happens to clinic trust when a strict ingestion job aborts the entire morning schedule over 1% bad rows?",
          "Why is migrated API endpoint count a dangerous proxy for operational value?",
        ],
        modelAnswerOutline: [
          "Assumptions: multi-clinic hospital network with legacy scheduling ERP, clinic coordinators maintaining manual Excel shift/room overrides, and strict clinical continuity requirements.",
          "**Failure mode 1 (9-month big-bang rewrite):** Delivering zero operator value for nine months invites budget cuts, shifting executive sponsors, and massive requirement drift because real clinical workarounds are never tested against live users.",
          "**Failure mode 2 (fail-closed ingestion):** Aborting the full nightly schedule whenever one spreadsheet drops a column leaves every clinic blind at 7 AM, guaranteeing immediate abandonment back to paper and Excel.",
          "**Failure mode 3 (vanity technical metric):** Counting migrated API endpoints rewards engineering churn even if room utilization, overtime hours, or patient no-show gaps do not improve.",
          "**Corrective 14-day Day-1 pilot plan:** Pick one high-friction outpatient clinic, shadow scheduling coordinators for 48 hours, ingest read-only ERP exports plus the clinic's override sheet with a quarantine queue for malformed rows, and ship a single unfilled-slot and conflict triage view measured against baseline coordinator hours and unfilled-slot recovery rate.",
          "Common wrong turn: keeping the 9-month rebuild intact and only loosening the CSV parser without carving an immediate vertical pilot slice.",
        ],
      },
    },
    {
      id: "sd-l11-fde-ontology-legacy-integration",
      title: "Enterprise Ontologies & Messy Legacy Integration",
      summary:
        "Unify fragmented ERP, mainframe, and SFTP feeds into an operational Ontology with entity resolution, schema-drift quarantine, and safe idempotent writeback.",
      estimatedMinutes: 15,
      difficulty: "hard",
      skills: ["enterprise-ontology", "entity-resolution", "legacy-writeback"],
      teach: {
        markdown: fdeOntologyTeach,
        demoCode: `import hashlib
import re

SOURCES = [
    {"src": "SAP", "ext_id": "CUST-419", "name": "St. Jude N. Wing", "zip": "60611"},
    {"src": "WMS", "ext_id": "W-882", "name": "St Jude N Wing!", "zip": "60611"},
]

ontology, writeback_log = {}, {}
for rec in SOURCES:
    clean = re.sub(r"[^a-z0-9]+", "", rec["name"].lower())
    gid = "FAC-" + hashlib.sha256(f"{clean}:{rec['zip']}".encode()).hexdigest()[:6]
    obj = ontology.setdefault(gid, {"id": gid, "sources": [], "name": None, "provenance": {}})
    obj["sources"].append(f"{rec['src']}:{rec['ext_id']}")
    if obj["provenance"].get("name") != "SAP":  # SAP wins canonical name
        obj["name"], obj["provenance"]["name"] = rec["name"], rec["src"]

def dispatch_writeback(action_id: str, facility_id: str, payload: dict) -> str:
    if action_id in writeback_log:
        return f"DEDUPED ({action_id} -> {writeback_log[action_id]})"
    writeback_log[action_id] = {"facility": facility_id, **payload}
    return f"COMMITTED ({action_id})"

gid = next(iter(ontology))
print("Golden objects:", list(ontology.values()))
print("Attempt 1:", dispatch_writeback("act-9001", gid, {"hold": True}))
print("Attempt 2:", dispatch_writeback("act-9001", gid, {"hold": True}))`,
        estimatedMinutes: 8,
      },
      apply: {
        id: "sd-l11-fde-ontology-legacy-integration-apply",
        prompt:
          "Specify an operational Ontology and bidirectional writeback layer for a medical-device distributor reconciling inventory across an on-prem SAP ERP, three regional warehouse SFTP drops, and a cloud CRM.",
        thinkAbout: [
          "What core Objects, Links, Actions, and row-level ACL boundaries belong in the Ontology?",
          "How do you resolve mismatched facility and SKU identifiers while keeping merges reversible?",
          "How do you stop an unexpected warehouse CSV header change from zeroing out live stock counts?",
          "What controls make order-release and lot-hold writebacks into SAP safe under timeouts and retries?",
        ],
        modelAnswerOutline: [
          "Assumptions: SAP is the financial system of record, three regional warehouses drop nightly CSVs over SFTP, Salesforce CRM holds account ownership, and lot holds are FDA-regulated actions.",
          "**Ontology model (Objects, Links, Actions, ACLs):** Define golden Objects (`Facility`, `DeviceLot`, `InventoryBalance`, `TransferOrder`) connected by typed Links (`Facility -> holds -> DeviceLot`). Attach row-level ACLs by region and compliance role so regional reps see only assigned accounts while QA officers can execute `PlaceLotHold` and `ReleaseTransfer` Actions.",
          "**Two-tier entity resolution with provenance:** Match deterministically first via SAP customer numbers and GS1 UDI barcodes, then fall back to ZIP-blocked probabilistic matching for unmapped SFTP rows (auto-merge >= 0.92, steward queue 0.75-0.92, split < 0.75). Retain immutable raw source rows and field-level survivorship metadata (`SAP > WMS > CRM` for compliance fields) so false merges can be split without losing audit lineage.",
          "**Schema-drift quarantine:** Validate every SFTP drop against a versioned schema contract plus row-count and null-rate guardrails. Route breaking drops to a quarantine bucket with operator alerts while serving the last valid Ontology snapshot tagged with a visible freshness timestamp.",
          "**Safe bidirectional writeback:** Persist approved Actions in a transactional outbox keyed by a deterministic `idempotency_key`. Show dry-run before/after diffs to operators, require QA/Finance HITL sign-off above risk or dollar limits, query SAP by external correlation ID on gateway timeouts before retrying, and model explicit compensating Actions (`CancelTransfer` / `ReverseHold`) for partial cross-system failures.",
          "Common wrong turn: overwriting raw warehouse rows in place during ETL or retrying timed-out SAP BAPI writes with new request IDs.",
        ],
        rubric: [
          {
            name: "Ontology schema and provenance",
            weak: "Exposes raw joined ERP and CSV tables directly without typed Objects, Actions, ACLs, or source lineage.",
            adequate:
              "Defines core domain Objects and Links but omits governed Actions, row-level ACLs, or field-level provenance.",
            strong:
              "Models typed Objects, Links, ACL-gated Actions, and immutable source lineage with explicit survivorship rules.",
          },
          {
            name: "Entity resolution and drift handling",
            weak: "Assumes matching primary keys across all systems and lets malformed SFTP columns overwrite live counts.",
            adequate:
              "Combines deterministic and fuzzy matching or basic schema checks without steward review bands or last-good fallback.",
            strong:
              "Uses deterministic-then-probabilistic bands with reversible merges plus versioned schema-drift quarantine preserving last-good snapshots.",
          },
          {
            name: "Safe legacy writeback mechanics",
            weak: "Issues direct synchronous POST retries into SAP with no idempotency keys, approvals, or failure recovery.",
            adequate:
              "Mentions retries or approval queues but does not resolve unknown timeout states or partial multi-system writes.",
            strong:
              "Uses an outbox with deterministic idempotency tokens, dry-run diffs, HITL thresholds, timeout lookup, and compensating actions.",
          },
        ],
      },
      practice: {
        id: "sd-l11-fde-ontology-legacy-integration-practice",
        prompt:
          "Walk through an incident postmortem where an overnight vendor CSV changed 'qty_on_hand' to 'quantity_available', causing the ingestion script to coerce missing counts to zero and trigger 400 automated restock orders in SAP, 35 of which duplicated after gateway timeouts. Diagnose every control failure and propose the hardened architecture.",
        thinkAbout: [
          "Where should the renamed CSV header have been caught before reaching inventory state?",
          "Why were 400 automated restock orders able to fire without a human or anomaly circuit breaker?",
          "How did gateway timeouts turn 35 orders into duplicates inside SAP, and how do you reconcile them now?",
        ],
        modelAnswerOutline: [
          "Assumptions: nightly vendor CSV feeds an automated reorder job connected to SAP BAPI over an HTTP proxy; no schema registry or outbox exists today.",
          "**Control failure 1 (silent null coercion instead of schema-drift quarantine):** Missing required column `qty_on_hand` should have failed contract validation at ingest, quarantined the drop, paged the data steward, and preserved the prior snapshot instead of coercing missing fields to `0`.",
          "**Control failure 2 (unbounded autonomous writeback):** Zeroing out an entire warehouse caused a massive order spike. A volume/dollar anomaly circuit breaker plus dry-run diff and HITL approval queue for batch surges (>2x normal daily spend) would have halted all 400 erroneous orders before dispatch.",
          "**Control failure 3 (non-idempotent retries on timeout):** Retrying timed-out SAP calls without a persisted deterministic correlation key caused 35 duplicate POs. Hardening requires a durable writeback outbox with deterministic idempotency tokens and a lookup-before-retry reconciliation check against SAP.",
          "**Immediate recovery and compensating actions:** Pause the reorder connector, export SAP POs created in the incident window matched by correlation/timestamp, issue compensating cancellation/credit Actions for the 35 duplicates and erroneous zero-stock orders, and backfill the quarantined CSV under the updated schema mapping.",
          "Common wrong turn: only adding an alias for `quantity_available` in the CSV parser without fixing silent coercion, writeback circuit breakers, and retry idempotency.",
        ],
      },
    },
    {
      id: "sd-l11-fde-vpc-airgapped-deployments",
      title: "Customer VPC, BYOC & Air-Gapped Deployments",
      summary:
        "Architect SaaS, Customer VPC/BYOC, and air-gapped enclave deployments with signed OCI bundles, ZDR LLM boundaries, ACL mirroring, and offline diagnostics.",
      estimatedMinutes: 15,
      difficulty: "hard",
      skills: ["byoc-architecture", "air-gapped-deployments", "enterprise-security"],
      teach: {
        markdown: fdeVpcAirgappedTeach,
        estimatedMinutes: 8,
      },
      apply: {
        id: "sd-l11-fde-vpc-airgapped-deployments-apply",
        prompt:
          "Architect a Customer VPC (BYOC) deployment for a healthcare AI assistant that indexes 40 million clinical notes, enforces Active Directory group permissions, prohibits PHI from leaving the hospital's AWS account, and still receives biweekly platform updates.",
        thinkAbout: [
          "Which components run in the hospital's AWS VPC versus the vendor's control plane?",
          "How do you guarantee zero public internet egress while serving LLM inference and biweekly releases?",
          "How do Active Directory group permissions stay enforced as clinicians change departments?",
          "How do FDEs troubleshoot indexing or latency regressions without SSH access or PHI leakage?",
        ],
        modelAnswerOutline: [
          "Assumptions: HIPAA-regulated hospital system on AWS, 40M clinical notes in S3/EHR exports, Active Directory/Okta identity provider, customer-managed KMS keys (CMK), and zero public egress allowed.",
          "**Control-plane vs data-plane split:** Keep all PHI, clinical note chunks, vector indexes, Ontology state, and app compute inside private subnets of the hospital's AWS VPC encrypted under hospital-owned KMS CMKs. Run a minimal vendor control plane externally that exchanges only signed release manifests, license state, and scrubbed health heartbeats over AWS PrivateLink.",
          "**Zero-egress LLM inference with ZDR:** Route inference strictly over AWS PrivateLink to Amazon Bedrock (under a HIPAA BAA with ZDR enabled) or to VPC-local vLLM GPU nodes inside the hospital account. Block `0.0.0.0/0` internet routes via VPC endpoints and egress security policies.",
          "**Continuous ACL mirroring:** Sync Active Directory group memberships and document ACLs incrementally into the vector/search index metadata. Authenticate every clinician query via OIDC/SAML claims and apply mandatory pre-retrieval metadata filters so unauthorized clinical notes never enter the prompt context.",
          "**Signed biweekly updates and zero-SSH diagnostics:** Pull digest-pinned OCI container images and Cosign-verified Helm manifests through a PrivateLink registry mirror into staging before production rollout. Provide a built-in diagnostic bundle generator that exports allowlist-redacted metrics, queue depths, and error codes (zero PHI/prompts) for hospital security sign-off.",
          "Common wrong turn: calling a public LLM API over TLS and claiming encryption in transit satisfies zero-egress PHI residency, or filtering department permissions in the system prompt.",
        ],
        rubric: [
          {
            name: "Control-plane vs data-plane split",
            weak: "Places clinical indexes or document storage in the vendor cloud or allows open outbound internet egress.",
            adequate:
              "Runs storage and compute in the customer VPC but leaves control-plane boundaries or CMK ownership unspecified.",
            strong:
              "Isolates all PHI, indexes, compute, and CMK encryption inside the customer VPC with metadata-only PrivateLink control.",
          },
          {
            name: "ZDR inference and ACL enforcement",
            weak: "Calls public multi-tenant LLM endpoints or relies on system prompt instructions to hide restricted notes.",
            adequate:
              "Uses a private LLM endpoint or RBAC checks but omits ZDR guarantees or incremental AD group synchronization.",
            strong:
              "Pairs VPC-private ZDR inference with continuously mirrored Active Directory ACLs enforced deterministically pre-retrieval.",
          },
          {
            name: "Updates and zero-SSH diagnostics",
            weak: "Assumes engineers can SSH into customer clusters, pull live public tags, or stream raw logs to vendor APM.",
            adequate:
              "Uses versioned container updates or scrubbed logs without cryptographic verification or an offline support bundle.",
            strong:
              "Delivers digest-pinned Cosign-verified pull releases and an allowlist-redacted diagnostic bundle audited before export.",
          },
        ],
      },
      practice: {
        id: "sd-l11-fde-vpc-airgapped-deployments-practice",
        prompt:
          "Evaluate a startup's first attempt to package its SaaS agent for an air-gapped financial enclave: the Helm chart references ':latest' Docker Hub tags, downloads Hugging Face tokenizer configs on pod startup, calls an external Sentry DSN for stack traces, and ships no SBOM. List every failure that will break on Day 1 inside the enclave and specify the reproducible offline packaging and support workflow.",
        thinkAbout: [
          "What fails immediately at pod startup and admission control inside a zero-egress enclave?",
          "Why will bank security reject unsigned images without an SBOM?",
          "How should the startup replace live Sentry stack traces without blinding on-call support?",
        ],
        modelAnswerOutline: [
          "Assumptions: zero inbound/outbound internet routing, internal Harbor/Artifactory registry mirror, strict security admission gate (Kyverno/OPA + vulnerability scanner), and no vendor SSH.",
          "**Day-1 breakages:** (1) `:latest` Docker Hub tags fail to pull with zero internet and violate immutable digest admission policies; (2) runtime Hugging Face tokenizer downloads hang or crash-loop every inference pod at startup; (3) external Sentry DSN calls time out, block shutdown hooks, and trigger DLP security alarms; (4) missing SBOM and signatures fail bank supply-chain intake before deployment even begins.",
          "**Reproducible air-gapped OCI packaging:** Pin every container image by immutable SHA-256 digest, bake model weights and tokenizer files directly into versioned offline artifacts (or mounted read-only volumes), bundle Helm charts + migrations + images into one signed OCI/Zarf archive, generate an SPDX/CycloneDX SBOM, and sign all artifacts with Sigstore/Cosign so the bank verifies integrity before mirroring into its offline registry.",
          "**Zero-SSH support replacement:** Route stack traces and structured metrics to an in-enclave observability sink (Prometheus/Loki) and ship an admin-triggered diagnostic bundle CLI that collects allowlist-scrubbed logs, pod status, and error counters into a reviewable offline archive.",
          "Common wrong turn: asking the bank to whitelist Hugging Face and Sentry domains through a proxy instead of making the runtime genuinely self-contained.",
        ],
      },
    },
    {
      id: "sd-l11-fde-enterprise-ai-rollout",
      title: "Forward-Deployed Enterprise AI: Pilot to Prod",
      summary:
        "Move enterprise AI from prototype to audited production with SME golden evals, shadow-mode runs, ACL-enforced retrieval, HITL queues, and cost-SLA routing.",
      estimatedMinutes: 15,
      difficulty: "hard",
      skills: ["enterprise-ai-rollout", "hitl-workflows", "ai-unit-economics"],
      teach: {
        markdown: fdeEnterpriseAiRolloutTeach,
        demoCode: `DOCS = [
    {"id": "FIN-1", "acl": {"finance"}, "text": "Net-30 payment terms for Tier-1 vendors"},
    {"id": "LEG-9", "acl": {"legal"}, "text": "Confidential M&A settlement draft"},
    {"id": "OPS-4", "acl": {"ops", "finance"}, "text": "Standard freight delay credit: $50"},
]

def retrieve_acl(user_groups: set[str], query_word: str) -> list[dict]:
    return [
        d for d in DOCS
        if (d["acl"] & user_groups) and query_word.lower() in d["text"].lower()
    ]

def route_decision(user_groups: set[str], query: str, action: str, conf: float) -> dict:
    hits = retrieve_acl(user_groups, query)
    if not hits:
        return {"route": "HITL_QUEUE", "reason": "no_authorized_citation"}
    if action in {"wire_change", "refund_over_500"} or conf < 0.85:
        return {"route": "HITL_QUEUE", "reason": f"policy_or_low_conf({conf:.2f})", "cites": [h["id"] for h in hits]}
    return {"route": "AUTO_RESOLVE", "cites": [h["id"] for h in hits]}

cases = [
    ({"finance"}, "payment", "answer_faq", 0.93),
    ({"finance"}, "settlement", "answer_faq", 0.95),
    ({"ops"}, "delay", "refund_over_500", 0.92),
    ({"ops"}, "delay", "answer_faq", 0.72),
]
for groups, q, act, conf in cases:
    print(f"{sorted(groups)} | {q:10s} | {act:15s} ->", route_decision(groups, q, act, conf))`,
        estimatedMinutes: 8,
      },
      apply: {
        id: "sd-l11-fde-enterprise-ai-rollout-apply",
        prompt:
          "Architect the pilot-to-production rollout for an enterprise procurement AI assistant handling 4,000 supplier inquiries and contract-clause checks per day across Legal, Finance, and Operations, with strict department ACLs and a $0.05/task LLM budget.",
        thinkAbout: [
          "How do you construct and stratify the SME golden eval set before writing complex prompts?",
          "How does a 3-week shadow run prove readiness and calibrate your confidence threshold?",
          "How do you prevent Finance or Operations users from retrieving confidential Legal contract clauses?",
          "How do you stay within $0.05/task while keeping HITL reviewer headcount bounded and handling model outages?",
        ],
        modelAnswerOutline: [
          "Assumptions: 4,000 daily procurement tasks (roughly 120k/month), $0.05/task LLM budget ($6,000/month API ceiling), three departments with separate document ACLs, and high liability on contract edits.",
          "**SME golden eval set:** Partner with Legal, Finance, and Procurement SMEs to curate 200 real historical cases spanning routine status inquiries, redline clause checks, cross-department boundary traps, and unanswerable requests. Gate CI on deterministic assertions (zero ACL leaks, verified document citations, valid structured output) plus SME-calibrated scoring.",
          "**Shadow-mode dual run (3 weeks):** Stream live inquiries through the AI pipeline in parallel with staff without displaying drafts to suppliers. Compare shadow outputs against final human resolutions to calibrate the auto-resolve confidence threshold (for example >= 0.88 on read-only inquiries) and catch false-confidence failures.",
          "**ACL-enforced retrieval and HITL escalation:** Attach department ACL tags to every indexed chunk and filter deterministically inside the vector/hybrid query before generation. Auto-resolve only grounded, high-confidence, read-only inquiries; route contract-clause modifications, low-confidence answers, and missing-citation queries into a HITL review queue whose edits feed back into the golden eval set.",
          "**Unit economics and fallback routing:** Use a tiered model gateway: route routine classification and FAQ retrieval to a ~$0.01/task model and escalate only complex clause comparison (~25% of volume) to a frontier model, landing near ~$0.03/task average. Size HITL staffing explicitly (for example 70% auto-resolve leaves 1,200 escalations/day -> ~15 FTEs at 80/day) and configure automatic regional/provider fallback plus graceful HITL spillover if inference error budgets trip.",
          "Common wrong turn: picking the cheapest single model to save $1,000/month in API spend when a 10% drop in auto-resolution adds five extra human reviewers.",
        ],
        rubric: [
          {
            name: "SME golden evals and shadow run",
            weak: "Launches straight to production from synthetic demo prompts without SME evals or parallel shadow validation.",
            adequate:
              "Builds an offline eval set or short beta test but omits abstention cases or live comparison against human outcomes.",
            strong:
              "Partners with SMEs on stratified golden evals (including abstentions) and runs a multi-week shadow mode to calibrate confidence.",
          },
          {
            name: "ACL-enforced retrieval and HITL",
            weak: "Filters permissions after generation or allows autonomous contract edits without risk-gated human approval.",
            adequate:
              "Applies retrieval ACLs or a review queue but leaves high-blast-radius actions governed solely by confidence scores.",
            strong:
              "Enforces pre-retrieval department ACLs and routes low-confidence, uncited, or high-liability actions to a HITL feedback queue.",
          },
          {
            name: "Unit economics and fallback routing",
            weak: "Ignores cost per resolution, HITL staffing math, and single-provider inference outages.",
            adequate:
              "Estimates token spend or adds retries without linking auto-resolution rates to reviewer FTEs or tiered model fallback.",
            strong:
              "Models tiered LLM cost alongside HITL FTE staffing and adds multi-provider fallback with graceful HITL degradation.",
          },
        ],
      },
      practice: {
        id: "sd-l11-fde-enterprise-ai-rollout-practice",
        prompt:
          "Evaluate an enterprise AI launch where a consulting team skipped shadow mode, tested on 15 synthetic prompts, filtered department permissions after LLM generation via regex, and allowed the agent to issue refunds up to $25,000 autonomously. Identify each production risk and specify the rollout gates required before turning writes back on.",
        thinkAbout: [
          "Why does post-generation regex filtering fail to stop cross-department data leaks?",
          "What concrete losses happen when $25,000 autonomous refunds run without shadow calibration or eval gates?",
          "In what order should the team re-enable read-only drafts, low-value writes, and higher-value workflows?",
        ],
        modelAnswerOutline: [
          "Assumptions: live customer/internal support assistant currently connected to a refund API with broad document access; writes must be halted immediately.",
          "**Risk 1 (cross-department leakage via post-gen regex):** Once restricted chunks enter the prompt context, the LLM can paraphrase confidential facts without matching literal regex keywords. Fix: enforce deterministic ACL metadata filtering inside the retrieval store prior to generation, backed by automated cross-tenant negative tests.",
          "**Risk 2 (unvalidated behavior from 15 synthetic prompts and zero shadow mode):** Synthetic prompts hide messy edge cases, policy conflicts, and false-confidence hallucinations. Fix: freeze writes, build a 150-to-300-case SME golden eval set from real tickets, and run 2 to 4 weeks in shadow mode measuring agreement and false-confidence rate against human agents.",
          "**Risk 3 (unbounded $25,000 autonomous writeback):** A single prompt injection or misread invoice can trigger immediate five-figure cash loss. Fix: enforce deterministic policy caps (for example auto-approve only verified refunds under $100 with idempotency tokens), route everything above threshold or below confidence gate into a HITL approval queue, and require audit trails on every write.",
          "**Phased re-enablement gates:** Stage 1: ACL-filtered read-only copilot drafts reviewed by humans. Stage 2: low-risk automated responses after shadow agreement and citation checks clear SLA. Stage 3: strictly capped, idempotent low-dollar refunds with anomaly circuit breakers and rollback alerts.",
          "Common wrong turn: lowering the autonomous refund cap from $25,000 to $5,000 while keeping post-generation regex filtering and no shadow validation.",
        ],
      },
    },
  ],
}
