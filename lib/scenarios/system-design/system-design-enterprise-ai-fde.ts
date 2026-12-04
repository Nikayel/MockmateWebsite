import type { SystemDesignScenario } from "../types"

export const enterpriseAiFdeScenario: SystemDesignScenario = {
  id: "system-design-enterprise-ai-fde",
  title: "Design a Forward-Deployed Enterprise AI Platform",
  type: "system-design",
  difficulty: "hard",
  companies: ["Palantir", "Databricks", "Snowflake", "Salesforce", "Microsoft"],
  roles: ["fdse", "swe", "senior"],
  description:
    "Design a customer-VPC enterprise AI workflow platform unifying ERP, SharePoint, and Slack into an ACL-enforced ontology and RAG pipeline with human-gated writebacks",
  tags: ["system-design", "fde", "enterprise-ai", "rag", "security", "human-in-the-loop"],
  estimatedTime: 45,
  problemStatement: `Design a forward-deployed enterprise AI platform (like Palantir AIP or an OpenAI FDE deployment) for a Fortune 500 manufacturing and logistics customer.

The platform must ingest fragmented data across SAP/NetSuite ERP tables, SharePoint PDFs, and Slack incident channels into a unified domain ontology and hybrid retrieval layer inside the customer's VPC (BYOC with zero-data-retention model endpoints), enforce document- and row-level ACLs strictly before LLM context assembly, execute confidence-gated writebacks into ERP with human-in-the-loop approvals, and support SME shadow evaluations plus full audit lineage.`,
  functionalRequirements: [
    "Ingest and synchronize structured ERP records (purchase orders, inventory, suppliers) alongside unstructured SharePoint docs and Slack threads into a typed domain ontology",
    "Serve grounded Q&A and operational recommendations using hybrid search (BM25 + dense vector + ontology graph links) with source citations",
    "Enforce source-system ACLs (IdP groups, SharePoint permissions, ERP cost-center rules) at query time before any snippet enters the LLM prompt",
    "Execute operational actions back into ERP (release hold, expedite shipment, update PO) through a confidence- and risk-gated tool writeback engine with human-in-the-loop approvals",
    "Run SME shadow evaluations comparing candidate prompts or models against golden operational decisions before production rollout",
    "Record an immutable end-to-end audit log linking every AI suggestion and ERP writeback to prompt version, retrieved document hashes, confidence score, and human approver",
  ],
  nonFunctionalRequirements: [
    "Strict data residency: all customer data, indexes, and logs stay inside the customer VPC (BYOC) with zero-data-retention (ZDR) inference endpoints",
    "Zero cross-permission data leakage: revoked user permissions must take effect within seconds on retrieval and immediately on writeback execution",
    "Low interactive latency: < 3s p95 time-to-first-token for grounded copilot queries; ERP sync freshness < 2 minutes for high-priority operational tables",
    "High reliability for writebacks: idempotent action execution with zero duplicate purchase-order releases under network retries",
    "Support 10,000 enterprise employees, 50M indexed document chunks, and 500K ontology objects across 5 business units",
  ],
  constraints: [
    "Customer forbids sending raw proprietary documents to public multi-tenant SaaS LLM APIs that retain prompts or train on inputs",
    "Source systems have inconsistent schemas, missing foreign keys, and rate-limited APIs (e.g., SAP OData and Microsoft Graph)",
    "ERP writebacks exceeding $5,000 or carrying model confidence below 0.90 require explicit manager approval before mutation",
    "Security auditors can request the exact evidence chain behind any automated or approved ERP writeback from the past 7 years",
    "Forward-deployed engineers must onboard a new customer data source in days without rewriting core orchestration code",
  ],
  keyComponents: [
    "Customer VPC / BYOC Data Plane (PrivateLink, Customer-Managed KMS Keys, ZDR Model Endpoint)",
    "Connector & CDC Ingestion Pipeline (ERP OData/Debezium, SharePoint/Slack Incremental Sync)",
    "Canonical Domain Ontology & Entity Resolution Service (Typed Objects, Links, Action Specs)",
    "ACL-Aware Hybrid Retrieval Engine (BM25 + Vector Index with Pre-Retrieval Security Trimming)",
    "Agent Orchestrator & Policy-Gated Tool Writeback Gateway (Idempotency + Risk Rules)",
    "Human-in-the-Loop Approval Queue & Diff Preview Service",
    "SME Shadow Evaluation Harness & Immutable Audit Lineage Store",
  ],
  hints: [
    "Separate the control plane (deployment config, prompt templates, eval UI) from the customer-VPC data plane so raw customer records never cross tenant boundaries",
    "Explain why post-retrieval LLM filtering fails security audits: prompt injection or summarization can still leak unauthorized snippets unless ACLs filter candidates BEFORE prompt assembly",
    "Model ERP actions as typed Ontology Actions with JSON schemas, dry-run previews, idempotency keys, and deterministic policy thresholds rather than raw SQL/HTTP calls from the LLM",
    "Address ACL staleness directly: explain push-based IdP group sync plus live authorization re-checks before executing any state-mutating writeback",
    "Describe shadow-mode rollout where the copilot scores real tickets silently alongside SMEs until groundedness and action-agreement metrics clear the promotion gate",
  ],
  evaluationCriteria: [
    {
      category: "VPC Isolation & Data Plane Boundary",
      description:
        "Clearly separated customer-VPC data plane, KMS ownership, and ZDR inference from vendor control plane",
      weight: 20,
    },
    {
      category: "Ingestion & Domain Ontology",
      description:
        "Designed resilient multi-source connectors, entity resolution, and typed ontology objects/actions",
      weight: 20,
    },
    {
      category: "Pre-Retrieval ACLs & Hybrid RAG",
      description:
        "Enforced query-time security trimming before prompt assembly alongside BM25, vector, and graph retrieval",
      weight: 25,
    },
    {
      category: "Confidence-Gated Writebacks & HITL",
      description:
        "Designed policy gates, idempotent ERP mutations, dry-run previews, and human approval workflows",
      weight: 20,
    },
    {
      category: "Shadow Evals, Lineage & Trade-offs",
      description:
        "Covered SME golden evals, immutable decision lineage, ACL freshness, and deployment trade-offs",
      weight: 15,
    },
  ],
  exampleSolution: {
    overview:
      "A BYOC enterprise AI platform deployed inside the customer VPC that synchronizes ERP, SharePoint, and Slack into a canonical ontology and ACL-indexed hybrid store, enforces security trimming prior to prompt construction, gates all state-changing tool calls through deterministic policy and human approval workflows, and validates every release with SME shadow evals and immutable lineage.",
    architecture: [
      "BYOC Data Plane: Runs inside the customer VPC via PrivateLink with customer-managed KMS keys and private ZDR model endpoints (Azure OpenAI Private Endpoint, AWS Bedrock VPC, or self-hosted vLLM)",
      "Connector & Normalization Layer: Pulls incremental changes from SAP/NetSuite CDC, SharePoint Graph delta APIs, and Slack events; resolves cross-system IDs (supplier code, PO number, SKU) into canonical Ontology objects",
      "ACL-Enforced Hybrid Index: Stores chunk text, embeddings, BM25 terms, and synced principal ACL lists (group IDs / ReBAC tuples); query gateway resolves the caller's live IdP groups and injects mandatory pre-filters before top-K retrieval",
      "Orchestrator & Citation Engine: Combines hybrid chunks with live structured ontology lookups, calls the ZDR model with strict JSON action schemas, and attaches verifiable chunk-level citations",
      "Writeback Policy & Approval Gateway: Evaluates deterministic rules (dollar limit, action blast radius, model confidence, user RBAC) to either auto-execute idempotently, reject, or enqueue a diff preview for human sign-off",
      "Shadow Eval & Audit Lineage Plane: Replays production queries in shadow mode against SME-labeled outcomes and writes WORM audit records capturing prompt version, retrieved chunk hashes, model output, approver identity, and ERP transaction receipt",
    ],
    dataModel: [
      "ontology_objects: { object_type, object_id, canonical_fields_json, source_refs[], acl_principals[], updated_at }",
      "rag_chunks: { chunk_id, doc_id, source_system, content_hash, text, embedding_vec, acl_principals[], synced_at }",
      "writeback_requests: { request_id, idempotency_key, actor_id, action_type, target_object_id, diff_payload, confidence, status, approver_id, erp_tx_id }",
      "audit_lineage: { trace_id, user_id, prompt_version, model_id, retrieved_chunk_hashes[], tool_calls[], decision_status, created_at } (append-only WORM storage)",
    ],
    apiDesign: [
      "POST /v1/copilot/query - Runs live IdP ACL resolution, pre-filtered hybrid + ontology retrieval, and returns streamed cited response plus proposed action cards",
      "POST /v1/actions/propose - Validates typed ontology action parameters, computes ERP dry-run diff, and evaluates policy thresholds (auto-execute vs pending approval)",
      "POST /v1/approvals/{requestId}/decide - Records signed manager approve/reject decision, re-verifies live RBAC, and dispatches idempotent ERP writeback",
      "POST /v1/evals/shadow-run - Executes a candidate prompt/model bundle against historical or live-mirrored traffic without firing external writebacks",
    ],
    scalability: [
      "Partition vector and BM25 indexes by business unit or tenant namespace so security filters prune small candidate sets without high-selectivity ANN degradation",
      "Use incremental CDC and content hashing on SharePoint/Slack connectors so unchanged PDFs are never re-chunked or re-embedded",
      "Cache short-lived IdP group memberships (30-60s TTL) with webhook-driven invalidation on role revocation; always perform a live authorization check before any ERP writeback",
      "Use an outbox + idempotency key per approved writeback request so retries against slow SAP/NetSuite APIs never duplicate financial mutations",
    ],
    tradeoffs: [
      "Pre-retrieval ACL filtering vs post-retrieval filtering: pre-filtering guarantees unauthorized chunks never enter the prompt or leak via prompt injection, at the cost of syncing ACL metadata into the search index and handling selective ANN filtering",
      "BYOC VPC deployment vs multi-tenant SaaS: BYOC satisfies strict Fortune 500 compliance and data-residency mandates, but increases upgrade coordination and operational footprint across heterogeneous customer clouds",
      "Strict human approval thresholds vs full autonomy: requiring manager approval on high-value or low-confidence ERP writes adds human latency, but prevents silent six-figure supply-chain errors and builds SME trust during initial FDE deployment",
      "Ontology entity resolution vs raw document RAG: building canonical objects (Supplier, PO, Plant) requires upfront FDE modeling work, yet eliminates contradictory answers across stale PDFs and live ERP rows",
    ],
  },
  discussionPoints: [
    "Why is asking the LLM in its system prompt to ignore unauthorized documents fundamentally broken for enterprise security?",
    "How do you handle high-selectivity ACL filters in an HNSW vector index without returning zero results or scanning the entire corpus?",
    "What happens if an employee loses access to a SharePoint folder two minutes before querying the copilot, or before a manager approves their proposed ERP action?",
    "How do forward-deployed engineers measure whether an AI workflow is safe to graduate from shadow mode to human-in-the-loop production?",
    "How do you prevent duplicate purchase-order releases when the ERP API times out right after committing a writeback?",
    "How does your architecture keep customer data inside the VPC while still letting your engineering team debug prompt regressions and latency spikes?",
  ],
}
