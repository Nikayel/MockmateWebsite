import type { SystemDesignScenario } from "../types"

export const pastebinScenario: SystemDesignScenario = {
  id: "system-design-pastebin",
  title: "Design a Pastebin Service",
  type: "system-design",
  difficulty: "easy",
  companies: ["Google", "Amazon", "Microsoft", "Meta", "Cloudflare"],
  roles: ["intern", "new-grad", "junior", "swe", "fdse"],
  description:
    "Design a scalable text-sharing service like Pastebin or GitHub Gist with short links, TTL expiration, and read-heavy caching",
  tags: ["system-design", "intern", "object-storage", "caching", "hashing"],
  estimatedTime: 35,
  problemStatement: `Design a Pastebin-like service that lets users upload plain text or code snippets and receive a short, shareable URL. Anyone with the URL can read the paste until it expires.

This is a classic 35-minute intern and new-grad interview prompt. Walk cleanly from requirements and API contracts to metadata vs blob storage separation, read caching, expiration cleanup, and abuse protection.`,
  functionalRequirements: [
    "Users can submit a text snippet (up to 10 MB) and receive a short unique URL",
    "Anyone with the short URL can fetch and view the paste content",
    "Users can optionally specify a custom alias and a TTL expiration window",
    "Pastes can be marked public or unlisted, with optional view-count tracking",
    "Expired pastes should stop being served and have their storage reclaimed",
  ],
  nonFunctionalRequirements: [
    "Read-heavy workload (roughly 10:1 read-to-write ratio) with low read latency (< 100 ms p95)",
    "High availability (99.9% uptime) on the read path",
    "Short paste keys should be hard to enumerate sequentially",
    "Durability: once a paste creation returns 201, the text must not be lost",
    "Abuse resilience: rate limiting and safe content-type headers to avoid XSS",
  ],
  constraints: [
    "1M new pastes created per day (~12 writes/sec average, ~50 writes/sec peak)",
    "10M paste reads per day (~115 reads/sec average, ~500 reads/sec peak)",
    "Average paste size is 10 KB, maximum paste size is 10 MB",
    "Roughly 10 GB of new paste bodies per day (~3.6 TB/year before cleanup)",
    "Default retention is 1 year unless a shorter TTL is chosen",
  ],
  keyComponents: [
    "API Gateway / Load Balancer with Rate Limiter",
    "Stateless Paste API Servers",
    "Relational Metadata Database (PostgreSQL)",
    "Object Storage (S3 / GCS) for Paste Bodies",
    "Cache Layer (Redis) and CDN for Hot Pastes",
    "Key Generation Service or CSPRNG Base62 Token Generator",
    "Background Expiration / Lifecycle Cleanup Worker",
  ],
  hints: [
    "Separate small metadata rows (short key, object URI, expires_at, visibility) from large paste bodies in object storage",
    "Size the storage first: 10 GB/day fits comfortably in S3 while metadata stays small in Postgres",
    "Use 7-to-8 character random Base62 keys (or a key pool) so URLs cannot be scraped sequentially",
    "Check expires_at lazily on read so expired pastes disappear immediately even before async cleanup deletes the blob",
    "Cache hot small pastes in Redis and CDN, and serve raw text with text/plain plus X-Content-Type-Options: nosniff",
  ],
  evaluationCriteria: [
    {
      category: "Requirements & Capacity Math",
      description: "Scoped features cleanly and estimated QPS and daily storage volume",
      weight: 15,
    },
    {
      category: "API & Data Model",
      description: "Defined clean REST endpoints and separated metadata from blob payloads",
      weight: 20,
    },
    {
      category: "High-Level Architecture",
      description: "Connected load balancer, stateless API, Postgres, S3, and cache coherently",
      weight: 25,
    },
    {
      category: "Read Scaling & Expiration",
      description: "Addressed hot-paste caching, lazy expiration checks, and async storage cleanup",
      weight: 20,
    },
    {
      category: "Security & Trade-offs",
      description:
        "Covered non-enumerable keys, rate limiting, XSS safety, and database trade-offs",
      weight: 20,
    },
  ],
  exampleSolution: {
    overview:
      "A read-optimized Pastebin architecture that stores lightweight paste metadata in PostgreSQL and immutable paste bodies in S3 object storage. Random Base62 keys prevent enumeration, Redis and a CDN absorb viral paste reads, and lazy read-time expiration combined with S3 lifecycle policies reclaims expired storage.",
    architecture: [
      "CDN / Edge Cache: Serves hot public pastes close to readers with cache headers bounded by remaining TTL",
      "Load Balancer & API Gateway: Terminates TLS, enforces per-IP write rate limits and 10 MB payload caps",
      "Stateless Paste Service: Handles paste creation, key generation, metadata lookups, and signed or proxied reads",
      "PostgreSQL (Primary + Read Replicas): Stores paste metadata indexed by short_key and expires_at",
      "Object Storage (S3): Stores immutable, gzip-compressed paste bodies keyed by content hash or paste ID",
      "Redis Cache: Caches metadata and small hot paste bodies (< 64 KB) using cache-aside with TTL",
      "Cleanup Worker: Periodically deletes expired metadata rows and triggers S3 object deletion",
    ],
    dataModel: [
      "pastes table: { short_key (PK), object_key, size_bytes, content_hash, visibility, created_at, expires_at, user_id? }",
      "Partial index on expires_at WHERE expires_at IS NOT NULL for efficient cleanup scans",
      "Object store key: pastes/{yyyy}/{mm}/{short_key}.txt.gz for immutable payload storage",
      "Redis key: paste:meta:{short_key} and paste:body:{short_key} (only for pastes under 64 KB)",
    ],
    apiDesign: [
      "POST /api/v1/pastes - Body: { content, customAlias?, ttlSeconds?, visibility } -> 201 { shortKey, url, expiresAt }",
      "GET /api/v1/pastes/{shortKey} - Returns paste metadata and text (or 404/410 if missing or expired)",
      "GET /raw/{shortKey} - Streams text/plain with X-Content-Type-Options: nosniff",
      "DELETE /api/v1/pastes/{shortKey} - Authenticated delete for paste owner, invalidates cache",
    ],
    scalability: [
      "Keep database rows tiny by offloading multi-kilobyte/megabyte bodies to S3 instead of Postgres TEXT columns",
      "Use read replicas and Redis cache-aside to handle viral snippets without overloading the primary DB",
      "Write object to S3 before committing the Postgres row so no metadata record points to a missing blob",
      "Cap cached body size in Redis (for example 64 KB) so a few 10 MB pastes do not evict thousands of hot snippets",
      "Batch analytics view counts asynchronously via a queue or Redis counters flushed periodically",
    ],
    tradeoffs: [
      "Blob storage (S3) vs storing text in Postgres: S3 keeps DB backups and buffer pool lean at the cost of a two-step write",
      "Random CSPRNG Base62 keys vs auto-increment IDs: random keys prevent sequential scraping at the cost of checking for rare collisions",
      "Lazy expiration on read vs eager cron deletion: lazy checks guarantee instant expiry accuracy while background jobs reclaim space",
      "Direct S3 presigned URL redirect vs proxying reads: presigned URLs save app bandwidth for large pastes, while proxying keeps custom headers simple",
    ],
  },
  discussionPoints: [
    "Why is storing 10 MB paste bodies inside PostgreSQL a poor fit as traffic grows?",
    "What happens if the write to S3 succeeds but the Postgres metadata insert fails?",
    "How do you make sure an expired paste is never returned even if the cleanup job is delayed?",
    "Why are sequential auto-increment IDs risky for unlisted pastes?",
    "How would you stop a single viral 10 MB paste from evicting your entire Redis cache?",
    "What HTTP headers prevent a malicious HTML/JS paste from executing in a viewer's browser?",
  ],
}
