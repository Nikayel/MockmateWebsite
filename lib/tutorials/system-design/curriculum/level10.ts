/**
 * System Design — Level 10: Applied Case Studies.
 *
 * Authored by AGENT-2 from `docs/system-design-curriculum/content/sd-l10-m*.md` with lesson ids
 * verbatim from `docs/system-design-curriculum/curriculum-map.json` §L10. 28 lessons across 5
 * modules (sd-l10-m1..m5) — the largest level. Same lesson shape as the earlier levels: `apply`
 * and `practice` are both required by `TutorialLesson<E>`; the player completes them together (one
 * design write per lesson), with `practice` authored as a harder real-world variant.
 */
import type { DesignLevel } from "@/lib/tutorials/types"

const urlShortenerTeach = `
## The canonical warm-up

The URL shortener is the canonical warm-up because it forces you to demonstrate estimation, key generation, a KV data model, and a read-heavy cache path in about 20 minutes, and it punishes anyone who reaches for a relational database by reflex.

## Estimate first

At 100M new links per day, writes are 100M / 86,400s which is roughly 1,160 writes/sec, call it about 1.2K QPS write (queries per second, the unit [Level 0 sizes systems in](/learn/system-design/interview-method/sd-l0-qps-read-write)). At 100:1 read:write that is roughly 116K reads/sec. Storage: each row is a short key (7 bytes), a long URL (say ~500 bytes), plus metadata, call it ~600 bytes. 100M/day times 365 is 36.5B links/year, times 600 bytes is roughly 20 TB/year of raw rows. That is small enough that the interesting problem is latency and throughput, not capacity.

\`\`\`cswidget
{
  "type": "calc",
  "title": "URL Shortener QPS, Storage & Cache Offload Estimator",
  "predictPrompt": {
    "question": "At 100M new links/day and a 100:1 read-to-write ratio, total reads sit near 116K QPS. If Redis hit rate slips from 99% down to 80%, roughly how many reads/sec spill onto the backing KV store?",
    "options": [
      "About 1,160 QPS",
      "About 11,600 QPS",
      "About 23,100 QPS",
      "About 92,600 QPS"
    ]
  },
  "workedExample": "At the initial settings (100M links/day, 100:1 read-to-write, 99% cache hit rate, 600 B rows), writes average 1.16K QPS, total reads reach 116K QPS, and raw storage grows by 21.9 TB/year. Because Redis absorbs 99% of reads, the KV store only handles 1.16K origin reads/sec, matching the write rate. Now drag cache hit rate from 99% down to 80%: origin KV reads jump twentyfold to 23.1K QPS even though user traffic never changed, proving why cache hit ratio dominates read-tier sizing.",
  "inputs": [
    {
      "kind": "slider",
      "id": "links_per_day_m",
      "label": "New links per day",
      "min": 1,
      "max": 500,
      "scale": "log",
      "initial": 100,
      "unit": "M links/day"
    },
    {
      "kind": "slider",
      "id": "rw_ratio",
      "label": "Read-to-write ratio",
      "min": 10,
      "max": 200,
      "scale": "linear",
      "step": 10,
      "initial": 100,
      "unit": ":1"
    },
    {
      "kind": "slider",
      "id": "cache_hit_pct",
      "label": "Redis cache hit rate",
      "min": 50,
      "max": 99,
      "scale": "linear",
      "step": 1,
      "initial": 99,
      "unit": "%"
    },
    {
      "kind": "select",
      "id": "row_bytes",
      "label": "Average row size",
      "options": [
        { "label": "500 B (compact)", "value": 500 },
        { "label": "600 B (typical)", "value": 600 },
        { "label": "1,000 B (rich metadata)", "value": 1000 }
      ],
      "initial": 1
    }
  ],
  "outputs": [
    {
      "id": "write_qps",
      "label": "Average write throughput",
      "expr": "links_per_day_m * 1000000 / 86400",
      "format": "compact",
      "unit": "QPS"
    },
    {
      "id": "read_qps",
      "label": "Total read throughput",
      "expr": "write_qps * rw_ratio",
      "format": "compact",
      "unit": "QPS"
    },
    {
      "id": "origin_read_qps",
      "label": "KV store reads on cache miss",
      "expr": "read_qps * (1 - cache_hit_pct / 100)",
      "format": "compact",
      "unit": "QPS",
      "sparkline": { "over": "cache_hit_pct" }
    },
    {
      "id": "storage_bytes_yr",
      "label": "Raw storage per year",
      "expr": "links_per_day_m * 1000000 * 365 * row_bytes",
      "format": "bytes"
    }
  ],
  "caption": "Writes stay light and annual storage fits on a handful of nodes; origin KV read load is controlled almost entirely by how close Redis stays to a 99% hit rate."
}
\`\`\`

## Key generation is the heart

Base62 (0-9, a-z, A-Z) gives 62^7 which is about 3.5 trillion combinations for a 7-char key, plenty of headroom. There are three real strategies. First, encode a globally unique counter (or a Snowflake ID: a 64-bit number stitched together from a timestamp, a per-machine id, and a small counter, so every server mints ids alone without asking anyone) into base62. This is collision-free by construction and needs no read-before-write, but a naive single counter is a coordination bottleneck, so use ranged counter allocation (each app server leases a block of 10,000 ids) or a Snowflake generator, which gets a whole lesson two along: [Design a Distributed Unique ID Generator](/learn/system-design/case-studies/sd-l10-unique-id-generator). Second, hash the long URL (MD5/SHA) and take the first 7 chars. This gives idempotency for free (same URL maps to same key) but you must detect collisions with a read and retry with a salt. Third, pre-generate a large pool of unused keys offline and hand them out; this moves collision work out of the request path entirely.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A candidate proposes a relational table with an AUTO_INCREMENT primary key, base62 encoded into the short key. What is the objection the interviewer is waiting for?",
  "options": [
    {
      "label": "Every insert lands on the highest index page, so writes hotspot on one page, and a single sequence does not shard cleanly",
      "correct": true,
      "feedback": "Right. A monotonic sequence concentrates inserts at one end of the index and cannot be split across shards without reintroducing a coordinator, which is why you reach for leased counter ranges or Snowflake."
    },
    {
      "label": "Auto-increment ids can collide when two inserts race",
      "feedback": "The database guarantees uniqueness, so collisions are not the risk. The cost is the write hotspot and the fact that the sequence resists sharding."
    },
    {
      "label": "Base62 of an integer id will not fit in seven characters",
      "feedback": "62 to the 7th is about 3.5 trillion, so a seven character key has enormous headroom. Length is not what fails here."
    },
    {
      "label": "Sequential ids let anyone enumerate every link, which is the main problem",
      "feedback": "Guessable keys are worth raising, and this lesson returns to it. But the structural objection, the one that decides the architecture, is the hotspot and the sharding failure."
    }
  ]
}
\`\`\`

**Interview nuance:** the single strongest sign of seniority here is refusing a relational table with an AUTO_INCREMENT primary key. It creates a write hotspot on the highest index page and does not shard cleanly. Say that out loud.

## The read path is a cache in front of a KV store

Because reads outnumber writes 100:1 and the mapping is immutable once created, this is the ideal caching workload: put Redis (or Memcached) in front of a sharded KV store (DynamoDB, Cassandra, or even sharded Postgres used as a KV table). Shard by the short key so lookups hit exactly one partition. A modest cache holding the hot working set absorbs the vast majority of the 116K reads/sec, and the KV store handles the long tail and all writes.

![URL shortener read and write paths showing the 100-to-1 asymmetry: writes allocate a Base62 key into a KV store while reads serve 302 redirects from a hot Redis cache](/images/learn/system-design/url-shortener-read-write.svg)

## Redirect semantics

A 301 (permanent) is cacheable by browsers and proxies, so the follow-up request may never reach your servers, which is great for load but blinds you to click analytics. A 302 (found/temporary) is not cached the same way, so every click hits you, which is what you want if analytics or per-click logic (expiry, A/B) is the product. Pick 302 when clicks are the business, 301 when raw redirect throughput is.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "URL shortener read path (116K reads/sec)",
  "stages": [
    { "label": "GET /aX9k2Bq", "note": "the short code is the cache key, so no lookup is needed to build it" },
    { "label": "Redis GET", "note": "hits roughly 99% of the time: the working set is tiny and links are read-heavy" },
    { "label": "KV GET on miss", "note": "sharded by the same key, so a miss is one hop, not a scan" },
    { "label": "Fill Redis", "note": "cache-aside, so the second reader for a link never reaches the store" },
    { "label": "302 Location", "note": "temporary redirect, so every click comes back to you and analytics stay intact" }
  ],
  "highlight": ["Redis GET", "302 Location"],
  "caption": "The two highlighted stages carry the design. A ~99% cache hit rate is what makes 116K reads/sec affordable, and choosing 302 over 301 deliberately gives up that caching at the browser so clicks remain measurable."
}
\`\`\`

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar with clean create/redirect APIs, a simple mapping table with a unique short-code index, basic base62 key generation, and a Redis read cache in front of the database. A senior or staff round pushes deeper into leased counter ranges or Snowflake IDs without hotspots, sharding the KV store, custom alias and TTL expiry flows, click-analytics ingestion pipelines, and abuse or spam protection.

**Recap:** estimate first (~1.2K writes/sec, ~116K reads/sec, ~20 TB/yr), generate keys with base62 of a counter/Snowflake to avoid collisions and hotspots, serve reads from Redis in front of a sharded KV store, and choose 301 vs 302 by whether you need click analytics.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Product says per-click analytics is the whole feature, and you sized reads at roughly 116K per second. Which pair of choices does that force?",
  "options": [
    {
      "label": "302 redirects so every click comes back to you, and a Redis cache absorbing the reads ahead of the sharded store",
      "correct": true,
      "feedback": "Right. 302 keeps clicks measurable by giving up browser and proxy caching, and the cache is what makes 116K reads per second affordable on a small fleet. Both halves are forced by the numbers, not chosen for taste."
    },
    {
      "label": "301 redirects so browsers cache the hop, with Redis in front of a sharded KV store",
      "feedback": "301 is the cheaper redirect and the better answer when raw throughput is the goal. But a cached permanent redirect never comes back, so the clicks you were asked to count disappear."
    },
    {
      "label": "302 redirects with a direct KV read on every click, since a cache would hide clicks from analytics",
      "feedback": "Analytics come from logging the redirect you serve, not from skipping the cache. Without the cache, the full 116K reads per second land on the store."
    },
    {
      "label": "301 redirects with no cache, since the browser cache already removes most of the load",
      "feedback": "It removes load only after the first click per browser, and it removes exactly the signal the product asked for. This trades the feature away to save infrastructure you can afford."
    }
  ],
  "reveal": "The shape of this answer is estimate, key generation, read path, redirect semantics. About 1.2K writes and 116K reads per second says the interesting problem is latency and throughput, not capacity. Base62 over a leased counter or a Snowflake id keeps generation collision free and hotspot free. Redis in front of a sharded KV store carries the reads because the mapping is immutable. And 301 versus 302 is a deliberate trade of free browser caching against clicks you can measure."
}
\`\`\`
`.trim()

const rateLimiterTeach = `
## Two things: the algorithm and distributed correctness

A rate limiter is a reusable component, so the interview is really about two things: which algorithm you pick and how you keep the counter correct across many stateless nodes. Get both right and the rest is response headers.

## Four algorithms

Fixed window counts requests per calendar minute: it is trivial (one counter, one TTL) but allows a 2x burst at the boundary, because 100 requests at 0:59 and another 100 at 1:00 both pass. Sliding window log keeps a timestamp per request and counts those within the last 60s: perfectly accurate but O(N) memory per key, which is expensive for hot keys. Sliding window counter approximates the log by weighting the previous window's count by how much of it overlaps the current one; it is the usual production choice because it kills the boundary burst with O(1) memory. Token bucket refills tokens at a fixed rate up to a capacity and spends one per request: it explicitly allows controlled bursts (up to the bucket size) while bounding the long-run rate, which is why AWS and Stripe use it. Leaky bucket smooths output to a constant rate (a queue drained at fixed speed), best when a downstream needs a steady feed rather than burst tolerance.

\`\`\`cswidget
{
  "type": "rate-limiter",
  "title": "Fixed window vs sliding window vs token bucket",
  "predictPrompt": {
    "question": "Steady traffic stays under 10 requests per 10-tick window. Then a burst of 20 extra requests lands on ticks 38 to 42, straddling the tick-40 window boundary. How many requests can fixed window admit in a single 10-tick span?",
    "options": [
      "Exactly 10, the limit is the limit",
      "About 18, nearly double the limit",
      "All 30 requests in the span",
      "None, bursts are always rejected"
    ]
  },
  "workedExample": "At the initial settings the limiter is fixed window with the burst off: 60 requests spread over 80 ticks never exceed 10 in any 10-tick window, so all 60 pass and the worst trailing window holds exactly 10. Toggle the boundary burst and 20 extra requests land on ticks 38 to 42, straddling the tick-40 boundary: fixed window admits 18 in a single trailing 10-tick span, close to the 2x boundary leak, the miniature version of 100 requests at 0:59 and another 100 at 1:00 both passing. Now switch algorithms: sliding window holds every trailing span at exactly 10, the accurate hard cap, while token bucket admits the most requests overall, 72 of 80, spending saved tokens on the burst and then throttling to its refill rate, the controlled burst tolerance that makes it the AWS and Stripe choice.",
  "algorithms": [
    "fixed-window",
    "sliding-window",
    "token-bucket"
  ],
  "limit": 10,
  "windowSize": 10,
  "seed": "per-key",
  "requests": 60,
  "horizon": 80,
  "burstAt": 40,
  "burstSize": 20,
  "caption": "One API key, scaled down: 10 per 10-tick window stands in for 100 req/min. Toggle the burst at the tick-40 boundary, then switch algorithms to compare burst tolerance (token bucket) against the accurate hard cap (sliding window counter)."
}
\`\`\`

**Interview nuance:** when asked to "enforce 100 req/min," clarify whether bursts are acceptable. If yes, token bucket. If you need a hard, accurate cap with cheap memory, sliding window counter. Naming the burst-vs-accuracy tradeoff is what separates a strong answer.

## Placement and distributed correctness

You can limit at the client (cheap, but untrusted), at the API gateway or a sidecar close to the app (low latency, shared policy), or in a dedicated rate-limit service (clean but adds a network hop per request). A sidecar is a small proxy process (Envoy is the common one) that runs beside each app instance and screens every request going in or out, which is the [service mesh pattern from Level 9](/learn/system-design/modern-architecture/sd-l9-service-mesh). For a fleet of stateless servers the shared state must live somewhere both nodes can see, which is where Redis comes in.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Ten stateless app nodes sit behind a load balancer, and each enforces 100 requests per minute using its own in-process counter. What limit does one client actually get?",
  "options": [
    {
      "label": "Up to 1,000 per minute, because the load balancer spreads the client across all ten counters",
      "correct": true,
      "feedback": "Right. Local counters mean a client hitting N nodes gets up to N times the intended limit, which is why the counter has to live somewhere every node can see."
    },
    {
      "label": "100 per minute, because each node independently enforces the policy",
      "feedback": "Each node enforces it against the slice of traffic it sees. The client is not confined to one node, so it collects a fresh 100 request budget on each of them."
    },
    {
      "label": "10 per minute, because the limit is divided across the fleet",
      "feedback": "Nothing divides it: each node was configured with the full 100 and has no idea the other nine exist."
    }
  ]
}
\`\`\`

If each node keeps a local counter, a client hitting N nodes behind a load balancer gets up to N times the intended limit. So the counter is shared, usually in Redis. The naive \`GET\` then \`INCR\` is a race: two nodes read 99, both increment, both allow, and you overshoot. Fix it by making the check-and-increment atomic: either \`INCR\` first and compare the returned value (INCR is atomic and returns the new count), setting a TTL on first creation, or run a small Lua script that reads, decides, and writes in one round trip so no interleaving is possible. Sliding-window and token-bucket variants are almost always implemented as a single Lua script for exactly this reason.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your Redis is unreachable and the limiter cannot read the counter. The endpoint it protects is the login form. Fail open or fail closed?",
  "options": [
    {
      "label": "Fail closed and reject: unlimited login attempts is a worse outcome than a login outage",
      "correct": true,
      "feedback": "Right. The limiter on login exists to stop credential stuffing, so losing it turns a dependency outage into an abuse window. State the choice out loud and tie it to what the limiter protects."
    },
    {
      "label": "Fail open and allow: user experience always wins during a dependency outage",
      "feedback": "Fail open is the right default for a public read API where the limiter only protects capacity. On login it hands an attacker unmetered attempts, which is why the choice is per endpoint, not global."
    },
    {
      "label": "Neither: hold requests until Redis returns, so no traffic is wrongly admitted or rejected",
      "feedback": "Holding is just a slow failure, and the queue becomes its own outage. Every request still has to be admitted or rejected, so you are choosing fail open or fail closed whether you name it or not."
    }
  ]
}
\`\`\`

## Clock skew and the availability call

Clock skew: token buckets computed from wall-clock refill must tolerate small skew, so compute refill on the Redis side (single clock) rather than each app node's clock. And the availability call: if Redis is down, do you fail open (allow all traffic, protecting user experience but exposing the backend to overload) or fail closed (reject, protecting the backend but causing an outage)? Public read APIs often fail open; a login or payment endpoint being protected from abuse fails closed. State the choice.

The response contract: return HTTP 429 Too Many Requests with a \`Retry-After\` header and \`RateLimit-Limit\` / \`RateLimit-Remaining\` / \`RateLimit-Reset\` headers so clients can back off gracefully, and support per-tier quotas (free vs paid API keys).

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Shared atomic rate limiting across stateless nodes",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "node_a", "label": "App Node A", "kind": "service" },
    { "id": "node_b", "label": "App Node B", "kind": "service" },
    { "id": "redis", "label": "Redis (atomic Lua: INCR + EXPIRE 60)", "kind": "cache" },
    { "id": "allow", "label": "Allow to Backend (count <= 100)", "kind": "service" },
    { "id": "reject", "label": "429 + Retry-After (count > 100)", "kind": "external" }
  ],
  "edges": [
    { "from": "node_a", "to": "redis", "kind": "sync", "label": "eval Lua script" },
    { "from": "node_b", "to": "redis", "kind": "sync", "label": "eval Lua script" },
    { "from": "redis", "to": "allow", "kind": "sync", "label": "within budget" },
    { "from": "redis", "to": "reject", "kind": "sync", "label": "over limit" }
  ],
  "caption": "Stateless nodes share one counter in Redis and run the check-and-increment inside a single atomic Lua script so concurrent requests never race past the cap."
}
\`\`\`

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar by clarifying the limit key (user, IP, or API key), choosing one clear algorithm such as token bucket or sliding window, placing enforcement at the API gateway with a shared counter store, and returning HTTP 429 with \`Retry-After\`. A senior or staff round pushes deeper into atomic Lua scripts or race-free updates across fleets, local-cache hybrid sync for ultra-high QPS, Redis-side clock handling, hot-key sharding, and per-endpoint fail-open vs. fail-closed policy.

**Recap:** pick the algorithm by burst tolerance (token bucket) vs accurate hard cap (sliding window counter), keep the shared counter in Redis with an atomic INCR+TTL or Lua script to avoid the read-modify-write race, compute time on the Redis side to dodge clock skew, and consciously choose fail-open vs fail-closed on a Redis outage.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The requirement is an accurate hard cap of 100 requests per minute per API key, enforced across 20 stateless nodes. What do you name?",
  "options": [
    {
      "label": "Sliding window counter in one Lua script against a shared Redis",
      "correct": true,
      "feedback": "Right, and every clause is load bearing. The sliding window counter kills the boundary burst at O(1) memory, so the cap is accurate. The shared Redis removes the per node divergence that handed one client twenty separate budgets. And evaluating the check and the increment inside one script removes the read modify write race between two nodes."
    },
    {
      "label": "Fixed window counters in Redis, since the shared store already removes the race",
      "feedback": "The shared store fixes divergence across nodes but not the boundary leak: a fixed window still admits close to twice the limit across a window edge, so the cap is not accurate."
    },
    {
      "label": "Token bucket in Redis, since it is what AWS and Stripe use",
      "feedback": "Token bucket is the right pick when controlled bursts are acceptable, which is why those APIs chose it. It deliberately admits a burst up to the bucket size, which an accurate hard cap forbids."
    },
    {
      "label": "Sliding window log kept on each node, since the log is exact",
      "feedback": "The log is exact per node, and per node state means every node grants its own 100. It also costs O(N) memory per key, which hurts most on exactly the hot keys you care about."
    }
  ],
  "reveal": "Two halves, always. The algorithm answers burst tolerance versus accuracy: token bucket for controlled bursts, sliding window counter for a cheap accurate cap, fixed window only when the roughly 2x boundary leak is acceptable. Distributed correctness answers where the counter lives: shared in Redis, mutated atomically by INCR with a TTL on first creation or by a Lua script, with refill time computed on the Redis side so no app node's clock matters. Then decide fail open versus fail closed per endpoint and return 429 with Retry-After."
}
\`\`\`
`.trim()

const uniqueIdGeneratorTeach = `
## Coordination-free is the whole point

The job is to hand out 64-bit, globally unique, roughly time-sortable IDs at millions per second without any node talking to any other node on the request path. Coordination-free is the whole point: a central sequence server would be a bottleneck and a single point of failure.

## The Snowflake bit budget

Snowflake's trick is to partition the ID space by bit budget so each node can mint IDs alone. A common 64-bit layout: 1 sign bit (unused, kept 0 so the number is positive), 41 bits of millisecond timestamp (since a custom epoch), 10 bits of machine/worker id, and 12 bits of a per-millisecond sequence counter. Do the arithmetic, because interviewers ask. 41 bits of ms is 2^41 milliseconds which is about 69 years of range from your epoch. 10 bits of worker id is 1,024 nodes. 12 bits of sequence is 4,096 ids per node per millisecond, which is about 4.096M ids per node per second, times 1,024 nodes is over 4 billion/sec of theoretical ceiling. You can rebudget the bits (fewer worker bits, more sequence) to match your fleet.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Why does the timestamp occupy the highest bits of the 64 rather than the lowest?",
  "options": [
    {
      "label": "Because integer comparison then compares time first, so sorting the raw ids sorts roughly by creation order",
      "correct": true,
      "feedback": "Right. Field order is the design decision here: put time in the high bits and a plain numeric sort is a time sort, which is what makes these good clustered primary keys."
    },
    {
      "label": "Because only the high bits have room for a 41 bit field",
      "feedback": "Bit width is a budget you allocate, and the field would fit anywhere in the 64. Position decides sort order, not capacity."
    },
    {
      "label": "Because the timestamp must be readable without decoding the rest of the id",
      "feedback": "You recover any field with a shift and a mask regardless of where it sits. The reason for the high bits is what integer ordering then means."
    }
  ]
}
\`\`\`

The ID is time-sortable because the timestamp occupies the high bits: sort the 64-bit integers and you get roughly chronological order, which is why these make excellent clustered primary keys. Within a single millisecond the sequence counter breaks ties and guarantees uniqueness; if the sequence overflows (more than 4,096 ids in one ms on one node), the generator waits (busy-spins) until the next millisecond.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A teammate says UUIDv4 is simpler: no worker ids, no clock handling, coordination free. You plan to use the id as the clustered primary key. What breaks?",
  "options": [
    {
      "label": "Random ids scatter inserts across the whole B-tree, fragmenting the index instead of appending to one end",
      "correct": true,
      "feedback": "Right, and this is the classic wrong turn. UUIDv4 is coordination free and unpredictable, but as a clustered key its randomness destroys insert locality. UUIDv7 and ULID exist to put a timestamp back in the high bits."
    },
    {
      "label": "Random 128 bit ids collide often enough to need a uniqueness check on insert",
      "feedback": "122 random bits make collisions negligible in practice, which is why UUIDv4 is safe to mint anywhere. The cost is what randomness does to the index, not to uniqueness."
    },
    {
      "label": "UUIDv4 cannot be generated without contacting a central service",
      "feedback": "It can be generated entirely locally, which is exactly its appeal. That is not where it fails."
    }
  ]
}
\`\`\`

**Interview nuance:** compare the alternatives out loud. UUIDv4 is random 128-bit: trivially coordination-free and unpredictable, but not sortable, and as a clustered index key its randomness scatters writes across the B-tree and fragments the index (the classic wrong turn). UUIDv7 and ULID fix that by putting a timestamp in the high bits (like Snowflake, but 128-bit and needing no worker-id assignment). DB auto-increment is perfectly sortable and compact but needs central coordination and does not shard. A ticket server (a dedicated ID service) centralizes allocation and reintroduces the bottleneck Snowflake exists to avoid. Snowflake wins when you want compact, sortable, coordination-free 64-bit keys and can manage worker ids.

## The clock is the weakness

Because the timestamp is in the high bits, if a node's clock jumps backward (NTP correction, VM migration), it could generate an ID with a smaller timestamp than one it already issued, risking a duplicate or breaking monotonicity. The standard defense: track the last-issued timestamp; if the current clock is behind it, refuse to issue IDs (throw, or wait) until the clock catches up, rather than emit a possibly-duplicate ID. Depend on NTP to keep clocks disciplined, but never trust it blindly.

Worker-id assignment is the other operational detail. Each node needs a unique 10-bit id. Assign it via a coordination service (ZooKeeper or etcd) that leases ids, or from a config/orchestrator on startup. Exhaustion (more than 1,024 live nodes) means you rebudget bits or recycle ids from dead nodes.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Field", "Bits", "What it buys", "Runs out at"],
  "rows": [
    ["Sign", "1", "Always 0, so the id stays a positive signed 64-bit integer", "Reserved, never used"],
    ["Timestamp (ms since a custom epoch)", "41", "Rough sortability by creation time, because it occupies the high bits", "≈ 69 years after the epoch you pick"],
    ["Worker id", "10", "Uniqueness across nodes with no coordination per id", "1,024 simultaneously live nodes"],
    ["Sequence", "12", "Uniqueness within one millisecond on one node", "4,096 ids per node per millisecond"]
  ],
  "highlightCols": ["Runs out at"],
  "caption": "64 bits total, and the field ORDER is the design: timestamp sits highest so a plain integer sort is roughly a time sort. Move it lower and you keep uniqueness but lose sortability, which is the whole reason to prefer this over a random UUID."
}
\`\`\`

\`\`\`cswidget
{
  "type": "calc",
  "title": "Snowflake 64-Bit Budget, Fleet Capacity and Epoch Horizon Calculator",
  "predictPrompt": {
    "question": "If you expand worker IDs from 10 bits (1,024 nodes) to 14 bits (16,384 nodes) without shrinking the 41-bit timestamp, what happens to each node's per-second ID ceiling?",
    "options": [
      "It stays 4.1M IDs/sec per node because timestamps drive throughput",
      "It drops by 16x (from 4.1M to 256K IDs/sec per node) because sequence bits shrink by 4",
      "It doubles because more workers share the sequence counter"
    ]
  },
  "workedExample": "In the classic 1 + 41 + 10 + 12 layout, 41 timestamp bits buy 69.68 years from your custom epoch, 10 worker bits support 1.02K nodes, and the remaining 12 sequence bits mint 4.1M IDs/s per node with zero coordination. Drag Worker bits up to 14 and watch per-node ceiling fall 16x to 256K IDs/s.",
  "inputs": [
    {
      "kind": "slider",
      "id": "tsBits",
      "label": "Timestamp bits (ms)",
      "min": 38,
      "max": 43,
      "step": 1,
      "initial": 41,
      "unit": "bits"
    },
    {
      "kind": "slider",
      "id": "workerBits",
      "label": "Worker / datacenter bits",
      "min": 6,
      "max": 14,
      "step": 1,
      "initial": 10,
      "unit": "bits"
    }
  ],
  "outputs": [
    {
      "id": "seqBits",
      "label": "Remaining sequence bits",
      "expr": "63 - tsBits - workerBits",
      "format": "number",
      "unit": "bits"
    },
    {
      "id": "epochYears",
      "label": "Custom epoch horizon",
      "expr": "2 ^ tsBits / 31557600000",
      "format": "number",
      "unit": "years"
    },
    {
      "id": "maxWorkers",
      "label": "Max simultaneous nodes",
      "expr": "2 ^ workerBits",
      "format": "compact",
      "unit": "nodes"
    },
    {
      "id": "idsPerNodeSec",
      "label": "Peak throughput per node",
      "expr": "2 ^ seqBits * 1000",
      "format": "compact",
      "unit": "IDs/s per node",
      "sparkline": { "over": "workerBits" }
    }
  ],
  "caption": "Every bit you spend on fleet size or epoch lifespan comes straight out of the per-millisecond sequence counter."
}
\`\`\`

There is a real tension: sortability leaks information. A time-sortable ID reveals creation time and, worse, sequential-ish IDs let an attacker enumerate or estimate volume ("how many orders did they get today"). If unpredictability matters (public-facing resource ids), do not expose the raw sortable id; use a random UUID externally and keep the Snowflake id internal, or add a non-sequential public slug.

**Recap:** budget the 64 bits (timestamp high for sortability, worker id, sequence), which lets every node mint millions of unique IDs per second with zero coordination; defend the clock by refusing to issue on a backward jump; and remember that sortability trades away unpredictability, so hide raw ids when enumeration is a threat.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each id scheme by what it needs at the moment an id is minted.",
  "buckets": [
    "No coordination when the id is minted",
    "A central allocator in the request path"
  ],
  "items": [
    {
      "label": "Snowflake with a leased worker id",
      "bucket": "No coordination when the id is minted",
      "feedback": "The worker id is leased once at startup from etcd or ZooKeeper. After that the node mints ids alone from its own clock and sequence."
    },
    {
      "label": "UUIDv4",
      "bucket": "No coordination when the id is minted",
      "feedback": "Pure randomness, generated locally. It pays for that with no sortability and a fragmented clustered index."
    },
    {
      "label": "ULID or UUIDv7",
      "bucket": "No coordination when the id is minted",
      "feedback": "Timestamp in the high bits like Snowflake, but 128 bits wide, so it needs no worker id assignment at all."
    },
    {
      "label": "Database AUTO_INCREMENT",
      "bucket": "A central allocator in the request path",
      "feedback": "Perfectly sortable and compact, and every insert has to go through the one sequence, which is what stops it sharding."
    },
    {
      "label": "A dedicated ticket server",
      "bucket": "A central allocator in the request path",
      "feedback": "It centralizes allocation, which reintroduces the bottleneck and the single point of failure that Snowflake exists to remove."
    }
  ],
  "reveal": "The whole scheme is a bit budget traded against three properties. Timestamp high buys rough sortability, worker id buys coordination free minting, sequence buys uniqueness within a millisecond. The clock is the weak point, so track the last issued timestamp and refuse to issue on a backward jump rather than risk a duplicate. And sortability leaks: a time ordered id reveals creation time and invites enumeration, so keep the Snowflake id internal and expose a random public slug when that matters."
}
\`\`\`
`.trim()

const typeaheadTeach = `
## A latency problem in a data-structure costume

Typeahead is a latency problem wearing a data-structure costume. The user types a prefix and expects the top 10 completions to appear within about 100ms, and they fire a request on nearly every keystroke, so the read path has to be brutally fast and the load has to be cut before it ever reaches your servers.

## What is typeahead?

Typeahead, also called autocomplete or type-ahead search, is the feature that offers a ranked list of likely completions while a user is still typing into a search box, refreshing that list on each keystroke so they can pick a suggestion instead of finishing the query themselves. The input is whatever prefix has been typed so far and the output is the top few completions for it, ordered by how likely each one is to be what the user meant rather than alphabetically. It is not search itself: typeahead predicts the query and search answers it, which is why a typeahead index stores popular query strings rather than documents. The bar it has to clear is a ranked list back in roughly 100ms on every keystroke, and that budget is what turns a familiar UI affordance into a system design problem.

## The trie with cached top-k

The core structure is a trie (prefix tree): each node is a character, and a path from the root spells a prefix. The naive trie lookup walks to the prefix node, then does a subtree traversal to find all completions and rank them, which is too slow for a hot prefix with thousands of descendants. The production trick is to cache the top-k completions at every node. When you reach the node for "ne", the 10 best completions ("netflix", "news", "nest", ...) are already stored right there, so serving is O(length of prefix), single-digit milliseconds, no subtree walk. This precomputation is done offline or incrementally, not per request.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Trie walk with cached top-k",
  "frames": [
    {
      "note": "Each trie node is one character; the path from the root spells the prefix. The production trick: every node carries its precomputed top suggestions with scores baked in offline. Typing 'c' walks one hop and the ranked list is already sitting at the node.",
      "rows": [
        {
          "label": "path",
          "cells": [
            {
              "text": "root",
              "state": "dim"
            },
            {
              "text": "c",
              "state": "active"
            }
          ]
        },
        {
          "label": "node 'c' top-k",
          "cells": [
            {
              "text": "car 95"
            },
            {
              "text": "cat 91"
            },
            {
              "text": "code 88"
            }
          ]
        }
      ]
    },
    {
      "note": "Keystroke 'a' extends the walk to the 'ca' node: two hops for a 2-char prefix, O(prefix length). Serving is just a read of that node's cached list, single-digit milliseconds, with zero ranking at request time.",
      "rows": [
        {
          "label": "path",
          "cells": [
            {
              "text": "root",
              "state": "dim"
            },
            {
              "text": "c",
              "state": "dim"
            },
            {
              "text": "a",
              "state": "active"
            }
          ]
        },
        {
          "label": "node 'ca' top-k",
          "cells": [
            {
              "text": "car 95"
            },
            {
              "text": "cat 91"
            },
            {
              "text": "cake 75"
            }
          ]
        }
      ]
    },
    {
      "note": "Keystroke 't' lands on the 'cat' node with its own cached list. Every keystroke is one more hop down the active path; the cost never depends on how many completions live below the node.",
      "rows": [
        {
          "label": "path",
          "cells": [
            {
              "text": "root",
              "state": "dim"
            },
            {
              "text": "c",
              "state": "dim"
            },
            {
              "text": "a",
              "state": "dim"
            },
            {
              "text": "t",
              "state": "active"
            }
          ]
        },
        {
          "label": "node 'cat' top-k",
          "cells": [
            {
              "text": "cat 91"
            },
            {
              "text": "catalog 64"
            },
            {
              "text": "catering 52"
            }
          ]
        }
      ],
      "predict": {
        "question": "Why store top-k at every node instead of computing it per query?",
        "options": [
          "A hot prefix has thousands of descendants; a subtree walk per keystroke blows the 100ms budget",
          "The trie has no child pointers, so it cannot be walked downward",
          "Per-node lists use less memory than the trie itself"
        ]
      }
    },
    {
      "note": "The naive lookup walks the whole subtree under the prefix node and ranks thousands of completions on every keystroke: too slow for a hot prefix. Caching top-k per node moves that heap-selection into the offline build (nightly rebuild plus incremental updates for trending terms), so a query only ever reads a list.",
      "rows": [
        {
          "label": "naive per query",
          "cells": [
            {
              "text": "walk 1000s of nodes",
              "state": "dropped"
            },
            {
              "text": "rank at request time",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "cached top-k",
          "cells": [
            {
              "text": "read k list",
              "state": "active"
            },
            {
              "text": "O(prefix), few ms",
              "state": "active"
            }
          ]
        },
        {
          "label": "offline build",
          "cells": [
            {
              "text": "heap over subtree",
              "state": "new"
            },
            {
              "text": "nightly rebuild",
              "state": "new"
            },
            {
              "text": "trending updates",
              "state": "new"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Typing 'ca' then 'cat': each keystroke is one hop, and the ranking was paid for offline."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A candidate proposes a SQL table of terms with an index on the term column, queried with a prefix pattern on every keystroke. Why is that rejected?",
  "options": [
    {
      "label": "Ranking every match, on every keystroke, at real QPS",
      "correct": true,
      "feedback": "Right. The index makes the prefix match itself cheap, and the index is not what fails. What it cannot make cheap is scoring thousands of matches inside the request, then doing that again for every character every user types. The 100ms budget is spent on ranking work that should have been paid offline."
    },
    {
      "label": "A B-tree index cannot answer a prefix match at all",
      "feedback": "It can. A pattern anchored at the start of the string is exactly a B-tree range scan, which is why the idea is tempting. Feasibility is not the objection, cost under load is."
    },
    {
      "label": "SQL cannot store the frequency and recency scores that ranking needs",
      "feedback": "A score column is trivial. The problem is that ranking has to happen inside the request, on every keystroke, instead of once offline."
    }
  ]
}
\`\`\`

**Interview nuance:** the single most common wrong turn is \`SELECT ... WHERE term LIKE 'prefix%'\` against a SQL table on every keystroke. Even with an index, ranking and the per-keystroke QPS blow the 100ms budget under load. Say why a prefix tree with cached top-k beats it, and mention that a search engine (Elasticsearch's completion suggester, backed by a finite state transducer, a compressed trie-like structure that shares repeated prefixes and suffixes) is the buy-not-build version.

## Ranking and freshness

Completions are scored by some blend of frequency (how often this query is issued), recency (trending terms weighted up via time decay), and personalization (this user's or this cohort's history). The scores are baked into the cached top-k per node, so ranking cost is paid offline. Weighted tries store the aggregate score alongside each terminal so the top-k selection is a simple heap over the subtree during the offline build.

Keeping suggestions fresh means updating from a stream. Query logs flow through Kafka; you either rebuild the trie in batch (hourly/daily) from aggregated counts, which is simple and consistent but stale by up to the batch interval, or apply incremental updates so a newly trending term (a breaking-news query) appears within minutes, at the cost of a more complex mutable structure. Most systems do a nightly full rebuild plus a fast incremental layer for trending terms.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your trie serves a prefix in about 5ms. Does the design still need client debouncing and an edge cache?",
  "options": [
    {
      "label": "Yes: the load is request count, not per request cost, and a small set of short prefixes carries most of it",
      "correct": true,
      "feedback": "Right. Typing one seven letter word can fire seven requests per user, and hot prefixes repeat across everyone, so debouncing and edge caching remove most origin load before the trie is ever consulted."
    },
    {
      "label": "No: at 5ms a lookup the origin can absorb the traffic, and debouncing only adds perceived latency",
      "feedback": "Per request latency is not the constraint. The fleet has to be sized for every keystroke of every user, and the debounce collapses seven requests into one or two without the user noticing."
    },
    {
      "label": "No: caching prefixes would serve stale suggestions, which the product cannot accept",
      "feedback": "Suggestions tolerate short staleness, which is why a short TTL at the edge is safe. That is a trade you make deliberately, and it is what makes the hot prefixes free."
    }
  ]
}
\`\`\`

## The load-shedding layer

Debounce on the client: wait ~150-300ms after the last keystroke before firing, so "netflix" sends one or two requests, not seven. Cache aggressively: the client caches results per prefix (typing then backspacing hits the cache), and because the same short prefixes are wildly popular, serve them from a CDN/edge cache with a short TTL. A huge fraction of traffic is a small set of hot prefixes, so edge caching plus debouncing removes most of the origin load before the trie is even consulted.

Finally, the quality details: fuzzy matching and typo tolerance (edit-distance or an n-gram index so "netlfix" still suggests "netflix"), and a profanity/safety filter so suggestions never surface offensive or unsafe completions.

\`\`\`
key "ne" -> trie walk n->e (O(2)) -> node holds cached top-10:
            [netflix, news, nest, netgear, ...]  -> return, ~few ms
   (before origin: client debounce 200ms + edge cache on hot prefixes)
\`\`\`

**Recap:** serve completions from a trie with top-k cached per node so lookup is O(prefix length) with no subtree walk, rank offline by frequency/recency/personalization, refresh from a Kafka stream (batch rebuild plus incremental for trending), and cut origin load with client debouncing and edge caching, never a per-keystroke SQL LIKE query.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A breaking news query starts trending at 9am. Your trie is rebuilt nightly from aggregated query logs. What do you add so the term surfaces within minutes?",
  "options": [
    {
      "label": "An incremental update layer over the nightly rebuild",
      "correct": true,
      "feedback": "Right. Most systems run both: the nightly full rebuild gives a simple, consistent base, and the incremental path writes a spiking term into the cached top-k of the affected nodes within minutes rather than tomorrow."
    },
    {
      "label": "Rebuild the whole trie hourly instead of nightly",
      "feedback": "It narrows the staleness window at a large and constant cost, and a term that spikes at 9:05 still waits most of an hour. The mutable incremental layer is what buys minutes."
    },
    {
      "label": "Rank at request time instead, so the newest scores are always used",
      "feedback": "That is the subtree walk the cached top-k exists to avoid, and it puts ranking cost back inside the 100ms budget on every keystroke."
    }
  ],
  "reveal": "Typeahead is a latency budget defended in three places. The structure is a trie whose every node already holds its top-k, so a lookup is O(prefix length) with no subtree walk. The ranking (frequency, recency, personalization) is paid offline, refreshed by a nightly rebuild plus an incremental layer for trending terms. And most of the traffic never reaches any of it, because client debouncing and edge caching on hot prefixes shed it first. The answer that fails is a per keystroke SQL prefix query."
}
\`\`\`
`.trim()

const newsFeedTeach = `
## The whole interview hinges on "fan-out"

A home timeline shows a user the recent posts of everyone they follow, newest first, in under 200ms. The entire problem is a read-vs-write cost tradeoff, and the whole interview hinges on the word "fan-out": who pays to spread a new post out to everyone who should see it, the writer or the reader. [Level 3 introduced fan-out](/learn/system-design/scaling-data/sd-l3-denorm-fanout); this lesson decides it under real numbers.

## Fan-out-on-write (push)

When Alice posts, you immediately write that post id into the timeline cache of every follower. Reads become trivial: a follower's timeline is a precomputed list you slice with a cursor. The cost moves to write time. If Alice has 200 followers, one post is 200 small writes. That is fine until Alice is a celebrity with 50M followers, at which point a single tweet is 50M writes, a multi-minute fan-out that hammers the cache and delays delivery.

## Fan-out-on-read (pull)

Store each post once keyed by author. When Bob loads his timeline, fetch the recent posts of everyone Bob follows and merge them at read time. Writes are cheap (one insert). Reads are expensive: if Bob follows 2,000 accounts you issue a scatter-gather across 2,000 authors and merge-sort on every timeline load. That blows the 200ms budget for active users.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Push dies on celebrities, and pull dies on users who follow thousands of accounts. What does the senior answer do?",
  "options": [
    {
      "label": "Push to normal followers, and pull only the handful of celebrity accounts a reader follows, merging them in at read time",
      "correct": true,
      "feedback": "Right. Both costs are bounded: write amplification is capped by the celebrity threshold, and the read time merge stays small because most users follow only a few celebrities."
    },
    {
      "label": "Pull for everyone, and cache the merged timeline so the scatter-gather only happens once",
      "feedback": "The cache helps repeat loads, but every new post invalidates it, so an active user following 2,000 accounts still pays the 2,000 way merge constantly."
    },
    {
      "label": "Push for everyone, but rate limit how often high follower accounts can post",
      "feedback": "That reshapes the product to fit the architecture, and one celebrity post is still 50M writes whenever it is allowed."
    },
    {
      "label": "Push for everyone, but shard the timeline cache further so the writes spread out",
      "feedback": "Sharding spreads where the writes land, it does not reduce how many there are. 50M timeline writes for one post is the same 50M writes on more machines."
    }
  ]
}
\`\`\`

## The hybrid (the senior answer)

Fan-out-on-write for the common case, fan-out-on-read for celebrities. When you post, you push to normal followers' timelines. Accounts above a follower threshold (say 100K) are marked "celebrity" and are NOT pushed. At read time you take a user's precomputed timeline and merge in the recent posts of the handful of celebrities they follow, pulled live and cached briefly. Most users follow only a few celebrities, so the read-time merge is small and bounded. This caps write amplification and keeps reads fast.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Fan-out write cost: push vs pull vs hybrid",
  "predictPrompt": {
    "question": "The platform sees 250 posts/sec and the average author has 200 followers. Roughly what does pure fan-out-on-write cost in timeline writes per second?",
    "options": [
      "About 500",
      "About 5,000",
      "About 50,000",
      "About 500,000"
    ]
  },
  "workedExample": "At the initial settings, 250 posts/sec times 200 average followers is 50,000 timeline writes/sec under pure push, and hybrid matches it because 200 sits far below the 100K celebrity cutoff, while pull costs just 250 writes/sec (one insert per post) by moving all the work to reads. Slide followers past 100K and hybrid drops to zero timeline writes because celebrity posts are pulled at read time, while pure push climbs to 250 million writes/sec at 1M followers. That cliff is why the hybrid is the senior answer.",
  "inputs": [
    {
      "kind": "slider",
      "id": "posts_per_sec",
      "label": "Posts per second",
      "min": 1,
      "max": 10000,
      "scale": "log",
      "initial": 250,
      "unit": "posts/s"
    },
    {
      "kind": "slider",
      "id": "avg_followers",
      "label": "Followers per author",
      "min": 10,
      "max": 1000000,
      "scale": "log",
      "initial": 200,
      "unit": "followers"
    },
    {
      "kind": "slider",
      "id": "celeb_cutoff",
      "label": "Celebrity cutoff",
      "min": 1000,
      "max": 1000000,
      "scale": "log",
      "initial": 100000,
      "unit": "followers"
    }
  ],
  "outputs": [
    {
      "id": "push_write_qps",
      "label": "Push: timeline writes/sec",
      "expr": "posts_per_sec * avg_followers",
      "format": "compact",
      "unit": "writes/s"
    },
    {
      "id": "hybrid_write_qps",
      "label": "Hybrid: timeline writes/sec",
      "expr": "push_write_qps * min(1, floor(celeb_cutoff / avg_followers))",
      "format": "compact",
      "unit": "writes/s",
      "sparkline": {
        "over": "avg_followers"
      }
    },
    {
      "id": "pull_write_qps",
      "label": "Pull: writes/sec (one insert per post)",
      "expr": "posts_per_sec",
      "format": "compact",
      "unit": "writes/s"
    }
  ],
  "caption": "Hybrid pushes only authors at or below the cutoff; above it, readers pull, so the write cost vanishes and the cost moves to the read path."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Hybrid fan-out: push for normal authors, pull for celebrities",
  "reveal": "all",
  "nodes": [
    {
      "id": "alice",
      "label": "Alice posts",
      "kind": "client"
    },
    {
      "id": "posts",
      "label": "Post store (bodies stored once, partitioned by author)",
      "kind": "db"
    },
    {
      "id": "fanout",
      "label": "Fan-out worker (skips authors above the 100K celebrity threshold)",
      "kind": "service"
    },
    {
      "id": "timelines",
      "label": "timeline:Bob (Redis list of post ids, capped to a few hundred)",
      "kind": "cache"
    },
    {
      "id": "celeb",
      "label": "Celebrity pull (recent posts of the celebs Bob follows, briefly cached)",
      "kind": "cache"
    },
    {
      "id": "read",
      "label": "Timeline read: merge, rank, hydrate bodies",
      "kind": "service"
    },
    {
      "id": "bob",
      "label": "Bob's timeline page (cursor, not OFFSET)",
      "kind": "client"
    }
  ],
  "edges": [
    {
      "from": "alice",
      "to": "posts",
      "kind": "sync",
      "label": "write the body once"
    },
    {
      "from": "alice",
      "to": "fanout",
      "kind": "async",
      "label": "post event"
    },
    {
      "from": "fanout",
      "to": "timelines",
      "kind": "async",
      "label": "push post id to each normal follower"
    },
    {
      "from": "posts",
      "to": "celeb",
      "kind": "sync",
      "label": "celebrities are never pushed"
    },
    {
      "from": "timelines",
      "to": "read",
      "kind": "sync",
      "label": "precomputed ids"
    },
    {
      "from": "celeb",
      "to": "read",
      "kind": "sync",
      "label": "merged in at read time"
    },
    {
      "from": "posts",
      "to": "read",
      "kind": "sync",
      "label": "hydrate bodies in one batched lookup"
    },
    {
      "from": "read",
      "to": "bob",
      "kind": "sync"
    }
  ],
  "groups": [
    {
      "id": "write_path",
      "label": "Write path (fan-out on write)",
      "nodes": [
        "alice",
        "fanout",
        "timelines"
      ]
    },
    {
      "id": "read_path",
      "label": "Read path (fan-out on read)",
      "nodes": [
        "celeb",
        "read",
        "bob"
      ]
    }
  ],
  "caption": "Timelines hold post ids, never bodies, which is why a delete is a tombstone on one row rather than a chase through 50M cached copies."
}
\`\`\`

## Storage, ranking, deletes

Posts live once in a partitioned store (Cassandra or a sharded SQL, partitioned by post id or author). Per-user timelines are Redis lists or sorted sets of post ids (not full bodies), capped to a few hundred entries. You hydrate bodies in a second batched lookup. Pagination uses an opaque cursor (last post id or a score), never \`OFFSET\`, which degrades linearly.

Chronological is a sorted set scored by timestamp. ML-ranked timelines change the shape: fan-out now delivers candidates, and a ranking service scores them per request using features (author affinity, recency, engagement). You keep fan-out as candidate generation and add a scoring layer.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Alice deletes a post that already fanned out into 50M follower timelines. What has to happen?",
  "options": [
    {
      "label": "Nothing in the timelines: they hold post ids, so a tombstone on the single post makes hydration skip it",
      "correct": true,
      "feedback": "Right, and this is exactly why timelines store ids and not bodies. The source of truth stays single, so deletes and edits are O(1) instead of a 50M row chase."
    },
    {
      "label": "A background job removes the id from all 50M cached timelines before the post can disappear",
      "feedback": "That is the work the indirection exists to avoid. You may lazily trim dead ids when a timeline is next written, but the delete itself must not depend on it."
    },
    {
      "label": "The post body in every timeline entry is overwritten with a deleted placeholder",
      "feedback": "Timelines never held the body. They hold ids, and bodies are hydrated in a second batched lookup, which is what makes this cheap."
    }
  ]
}
\`\`\`

Because post bodies are stored once and timelines hold only ids, a delete is a tombstone on the post; readers filter tombstoned ids at hydration. You do not chase 50M cached copies. This is exactly why timelines store ids, not bodies: it keeps the source of truth single and makes deletes and edits O(1).

**Interview nuance:** the consistency-vs-freshness tradeoff. Fan-out-on-write means a follower may see a post seconds after it is created (async fan-out lag). That is acceptable for a feed. Do not promise read-after-write on someone else's timeline.

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar with clean follow/post schemas, cursor pagination, explaining push vs. pull fan-out, and using a Redis timeline cache of post IDs hydrated from the post store. A senior or staff round pushes deeper into hybrid celebrity thresholds and read-time merge budgets, tombstone deletes and edits across cached lists, bounded async delivery lag without promising immediate cross-user freshness, ML candidate ranking stages, and hot-partition isolation during viral spikes.

**Recap:** use a hybrid, push posts to normal followers' timelines and pull celebrities at read time, store post ids not bodies so deletes stay cheap, and paginate by cursor.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A user posts, then immediately asks why a friend has not seen it. What is the honest guarantee?",
  "options": [
    {
      "label": "Timelines are eventually consistent: fan-out is async, so a follower may see the post seconds later",
      "correct": true,
      "feedback": "Right. Async fan-out is what makes the write path survivable, and a few seconds of lag on someone else's timeline is an acceptable trade for a feed."
    },
    {
      "label": "Read-after-write applies, because the post is written to follower timelines before the response returns",
      "feedback": "Doing the fan-out inline would put hundreds of timeline writes inside the request, and 50M of them for a celebrity. Never promise read-after-write on someone else's timeline."
    },
    {
      "label": "The friend will see it on their next load, because timelines are computed at read time",
      "feedback": "That describes pure pull. In the hybrid, a normal author's post is pushed asynchronously, so the arrival time depends on the fan-out worker, not on when the friend refreshes."
    }
  ],
  "reveal": "Fan-out is the whole interview. Push makes reads a cursor slice and moves the cost to write time; pull makes writes one insert and moves the cost to a scatter-gather at read time; the hybrid picks per author using a follower threshold. Underneath, posts live once in a partitioned store and timelines hold only ids, capped to a few hundred, hydrated in a batch, paginated by an opaque cursor rather than OFFSET. That indirection is what makes deletes a tombstone and lets a ranking layer sit on top of fan-out as candidate generation."
}
\`\`\`
`.trim()

const instagramTeach = `
## A fan-out timeline bolted onto a media pipeline

Instagram is a fan-out timeline (you already know that half from the news-feed lesson) bolted onto a media pipeline. The new material is how you store and serve photos and videos.

## Split blob from metadata

The single most important decision: photos go in object storage (S3, GCS), and the database stores only metadata plus a pointer (the object key or URL). A post row is \`(post_id, user_id, caption, media_key, created_at, like_count)\`, a few hundred bytes. The 3MB photo never enters the database. Storing image bytes in Postgres or MySQL bloats the row store, wrecks buffer-cache hit rates, makes backups enormous, and cannot be served from a CDN. The metadata DB (users, posts, follows) can be a partitioned relational store or a KV store; the media store is separate and optimized for large immutable blobs.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The client has a 3MB photo. The obvious flow is client uploads to your app server, and the app server writes it to S3. What breaks at scale?",
  "options": [
    {
      "label": "Every byte crosses your app tier, so the fleet has to be sized for media bandwidth rather than for request volume",
      "correct": true,
      "feedback": "Right. The bytes move twice and your app servers become a throughput bottleneck. The fix is a presigned URL: the app tier does auth and hands out a short lived signed URL, and S3 absorbs the bytes."
    },
    {
      "label": "S3 rejects object writes that do not originate from the end user's browser",
      "feedback": "S3 accepts a server side write without complaint, which is why this design gets built. The objection is cost and throughput through your own tier."
    },
    {
      "label": "The photo would have to pass through the metadata database on its way to S3",
      "feedback": "Nothing forces that, and you would never do it. The problem is bandwidth through the app tier, not where metadata lives."
    }
  ]
}
\`\`\`

## Presigned uploads

The naive path streams the photo through your app servers to S3, which doubles bandwidth and makes your app tier a throughput bottleneck. Instead the client asks the app server for a presigned S3 URL, then uploads the bytes directly to S3. Your app servers never touch the image bytes. The app tier does auth and issues a short-lived signed URL; S3 absorbs the upload.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Upload path: the bytes never cross the app tier",
  "nodes": [
    {
      "id": "client",
      "label": "Client (3MB photo)",
      "kind": "client"
    },
    {
      "id": "app",
      "label": "App tier (auth, returns a short lived presigned PUT URL and media_key)",
      "kind": "service"
    },
    {
      "id": "s3",
      "label": "Object store (S3): original bytes plus every variant",
      "kind": "db"
    },
    {
      "id": "meta",
      "label": "Metadata DB (post_id, user_id, caption, media_key, like_count)",
      "kind": "db"
    },
    {
      "id": "queue",
      "label": "S3 event queue",
      "kind": "queue"
    },
    {
      "id": "worker",
      "label": "Transcode worker (1080w, 640w, 320w, square thumb)",
      "kind": "service"
    },
    {
      "id": "feed",
      "label": "Hybrid fan-out (push post ids to normal followers)",
      "kind": "service"
    },
    {
      "id": "cdn",
      "label": "CDN (immutable media, long TTL, versioned key)",
      "kind": "cdn"
    },
    {
      "id": "viewer",
      "label": "Viewer (requests the resolution that fits the screen)",
      "kind": "client"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "app",
      "kind": "sync",
      "label": "I want to upload"
    },
    {
      "from": "client",
      "to": "s3",
      "kind": "sync",
      "label": "PUT bytes directly"
    },
    {
      "from": "app",
      "to": "meta",
      "kind": "sync",
      "label": "post row, a few hundred bytes"
    },
    {
      "from": "s3",
      "to": "queue",
      "kind": "async",
      "label": "object created event"
    },
    {
      "from": "queue",
      "to": "worker",
      "kind": "async"
    },
    {
      "from": "worker",
      "to": "s3",
      "kind": "feedback",
      "label": "write variant keys back"
    },
    {
      "from": "worker",
      "to": "meta",
      "kind": "sync",
      "label": "mark post ready"
    },
    {
      "from": "worker",
      "to": "feed",
      "kind": "async",
      "label": "trigger fan-out"
    },
    {
      "from": "s3",
      "to": "cdn",
      "kind": "sync",
      "label": "origin fetch, then cached at the edge"
    },
    {
      "from": "cdn",
      "to": "viewer",
      "kind": "sync",
      "label": "over 90 percent of reads never touch origin"
    }
  ],
  "stages": [
    {
      "adds": [
        "client",
        "app",
        "s3"
      ],
      "note": "Sizing the app fleet for media bandwidth rather than request volume is the failure to avoid, so the app tier only authenticates and hands back a presigned URL, and the bytes go straight to object storage."
    },
    {
      "adds": [
        "meta"
      ],
      "note": "The feed has to filter and sort posts, which needs a row store, so the database keeps ids, caption and a media key and never the image bytes that would wreck its buffer cache."
    },
    {
      "adds": [
        "queue",
        "worker"
      ],
      "note": "Clients need a resolution that fits their screen and the uploader must not wait for it, so an object created event drives variant generation asynchronously."
    },
    {
      "adds": [
        "feed"
      ],
      "note": "A post is only worth delivering once its variants exist, so the worker marks it ready and that is what triggers fan-out."
    },
    {
      "adds": [
        "cdn",
        "viewer"
      ],
      "note": "Media is immutable and read far more than written, so long TTLs at the edge are what keep read bandwidth off the origin."
    }
  ],
  "caption": "One rule applied everywhere: bytes go in object storage, the database gets a pointer."
}
\`\`\`

## Async variants, CDN, feed reuse, counters

On upload you generate multiple resolutions and a thumbnail (1080w, 640w, 320w, a small square thumb) via a worker triggered by an S3 event through a queue. This is async so the user is not blocked. Clients request the resolution that fits their screen, saving bandwidth.

Media is immutable and read far more than written, the perfect CDN workload. Serve every image and thumbnail through a CDN (CloudFront, Fastly) so 90%+ of reads hit an edge cache near the user and never touch origin. Because media is immutable you set long TTLs and use a versioned key if you ever replace it.

The timeline is the same hybrid fan-out: push post ids to normal followers' timelines, pull for celebrity accounts, store ids not bodies, hydrate metadata in a batch, and resolve media keys to CDN links at render time.

Likes and comment counts on a viral post get millions of increments. A single \`UPDATE ... SET like_count = like_count + 1\` row is a hot-row contention nightmare: every increment waits for the row lock the previous one holds, so at roughly 1ms per locked update that one row tops out near 1,000 likes/sec no matter how many servers you add. Shard the counter across N sub-counters (\`likes:{post}:0\` through \`likes:{post}:99\`, each write picking one at random) and sum them: 100 rows means 100 locks in parallel, so about 100K likes/sec, paid for with 100 reads per display or one cached sum. Or maintain an approximate count in Redis flushed to the database every few seconds, which absorbs any burst and leaves the number a few seconds stale. Exact like counts are not worth serializing every write.

**Interview nuance:** estimate to show you can size it. 100M photos/day at 2MB average is 200TB/day of new media before replication, so ~600TB/day at 3x replication, or roughly 250 to 300TB/day erasure coded (parity shards instead of whole copies), which is the choice you make for cold media. Read bandwidth dwarfs write bandwidth, which is the whole reason a CDN is non-negotiable.

**Recap:** metadata DB plus object storage plus CDN, upload direct to S3 with presigned URLs, generate resolution variants async, reuse hybrid fan-out for the feed, and never store image bytes in the database.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each piece of a post into where it is stored.",
  "buckets": [
    "Metadata database",
    "Object store behind a CDN"
  ],
  "items": [
    {
      "label": "The caption text",
      "bucket": "Metadata database",
      "feedback": "A few hundred bytes that queries filter and sort on, which is exactly what the row store is for."
    },
    {
      "label": "The 3MB original photo",
      "bucket": "Object store behind a CDN",
      "feedback": "Large, immutable, and read far more than written. In the database it bloats the row store, wrecks buffer cache hit rates, and can never be served from an edge."
    },
    {
      "label": "The 320 pixel thumbnail generated after upload",
      "bucket": "Object store behind a CDN",
      "feedback": "Every resolution variant is another immutable blob, produced asynchronously by a worker off an S3 event and served from the edge."
    },
    {
      "label": "The media key that points at the photo",
      "bucket": "Metadata database",
      "feedback": "The pointer is metadata: small, fetched with the post, and the reason the post row stays a few hundred bytes."
    },
    {
      "label": "post id, user id, created at",
      "bucket": "Metadata database",
      "feedback": "The identifiers the feed queries and joins on."
    }
  ],
  "reveal": "Instagram is the news feed you already know bolted onto a media pipeline, and the media half is one rule applied everywhere: bytes go in object storage, the database gets a pointer. That rule is what lets uploads bypass your app tier through a presigned URL, lets variants be generated asynchronously by a worker, lets a CDN serve better than 90 percent of reads from an edge with long TTLs because media is immutable, and lets the feed reuse hybrid fan-out over ids. The one place it does not help is the like counter, where a single hot row needs sharded sub counters or an approximate count in Redis."
}
\`\`\`
`.trim()

const chatMessagingTeach = `
## Real-time delivery at massive concurrency

Chat is a real-time delivery problem at massive concurrency. WhatsApp famously ran millions of connections per server. The interview lives in four areas: the connection layer, ordering, offline delivery, and group fan-out.

## Connection layer

Messaging needs the server to push to the client the instant a message arrives, so you hold persistent connections, WebSocket (or MQTT, a lightweight publish/subscribe protocol built for devices on a battery and a flaky signal, which Facebook Messenger adopted for battery efficiency on mobile; WhatsApp itself ran a customized binary variant of XMPP, an XML-based messaging protocol). A tier of connection servers each hold hundreds of thousands to millions of open sockets. A user is connected to exactly one connection server at a time; a routing layer (a session registry in Redis mapping \`user_id -> connection_server\`) knows where each user is. When Alice sends to Bob, the system looks up Bob's connection server and forwards the message there over an internal pub/sub backplane (Kafka or a Redis pub/sub / a dedicated message bus).

![Real-time chat delivery pipeline: sender writes over a sticky WebSocket to Chat Router Core, which persists first with an idempotency key and routes via Redis presence to live WebSocket push for online recipients or APNs/FCM push plus cursor sync for offline devices](/images/learn/system-design/chat-messaging-fanout.svg)

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Routing a message to whichever server holds the recipient",
  "reveal": "all",
  "nodes": [
    {
      "id": "alice",
      "label": "Alice's device",
      "kind": "client"
    },
    {
      "id": "srv_a",
      "label": "Connection server A (hundreds of thousands of open WebSockets)",
      "kind": "service"
    },
    {
      "id": "registry",
      "label": "Session registry (Redis): user_id to connection server",
      "kind": "cache"
    },
    {
      "id": "backplane",
      "label": "Pub/sub backplane (Kafka, or a dedicated message bus)",
      "kind": "queue"
    },
    {
      "id": "srv_b",
      "label": "Connection server B",
      "kind": "service"
    },
    {
      "id": "bob",
      "label": "Bob's device: connected to exactly one server at a time",
      "kind": "client"
    },
    {
      "id": "inbox",
      "label": "Per-user inbox (Cassandra or HBase, partitioned by conversation or recipient)",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "alice",
      "to": "srv_a",
      "kind": "sync",
      "label": "WebSocket, with a client-generated message id"
    },
    {
      "from": "srv_a",
      "to": "inbox",
      "kind": "sync",
      "label": "persisted before the sent acknowledgement"
    },
    {
      "from": "srv_a",
      "to": "registry",
      "kind": "sync",
      "label": "where is Bob?"
    },
    {
      "from": "registry",
      "to": "backplane",
      "kind": "sync",
      "label": "Bob is on server B"
    },
    {
      "from": "backplane",
      "to": "srv_b",
      "kind": "async",
      "label": "route the message"
    },
    {
      "from": "srv_b",
      "to": "bob",
      "kind": "sync",
      "label": "push, if he is online"
    },
    {
      "from": "inbox",
      "to": "bob",
      "kind": "async",
      "label": "on reconnect: everything since his last acknowledged sequence number"
    }
  ],
  "caption": "The registry is what makes a push possible at all, because a user is on exactly one connection server and the sender is almost never on the same one. When Bob is offline there is nothing to push to, so the inbox is the delivery path."
}
\`\`\`

## Ordering and dedup

Global ordering across all messages is neither needed nor affordable. What users need is per-conversation ordering: messages within one chat appear in a consistent order. Assign each message a per-conversation monotonic sequence number (or a Snowflake-style time-sortable id scoped to the conversation). Clients sort by it. Because networks retry, messages carry a client-generated message id so the server (and other clients) can dedup: if the same message id arrives twice, drop the duplicate. This makes sends idempotent.

## Delivery, offline, groups

Delivery is a state machine per message: sent (server accepted), delivered (recipient's device ACKed receipt), read (recipient opened the chat). Each transition is an ACK flowing back that updates message state and notifies the sender.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Bob's phone is offline when Alice sends. There is no socket to push to. What does the system do?",
  "options": [
    {
      "label": "Persist it in Bob's durable inbox until he reconnects",
      "correct": true,
      "feedback": "Right, this is store and forward: the send succeeds even though delivery cannot. When the device comes back it pulls everything after its last acknowledged sequence number, which is what lets it resume at exactly the right point instead of refetching the conversation."
    },
    {
      "label": "Retry the push every few seconds until Bob's device reappears",
      "feedback": "There is nothing to push to, so each retry is wasted work, and a device offline for hours would lose the message entirely when the retries give up."
    },
    {
      "label": "Return an error to Alice so she can resend once Bob is back",
      "feedback": "That pushes the system's job onto the sender, and Alice has no way to know when Bob returns. The send is accepted; delivery is a later state transition."
    }
  ]
}
\`\`\`

If Bob is offline, you cannot push. Persist the message in Bob's per-user inbox / mailbox (a durable store), and when Bob reconnects, his device pulls everything since its last acknowledged sequence number. The message store is a wide-column database (Cassandra / HBase) partitioned by conversation or by recipient, which suits the append-heavy, time-ordered access pattern. Messages are typically deleted or aged out after delivery to all devices.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Trace chat message delivery: online push, offline store-and-forward, and flaky retries",
  "actors": [
    { "id": "alice", "label": "Alice" },
    { "id": "gwa", "label": "WS Gateway A" },
    { "id": "core", "label": "Chat Store + Redis" },
    { "id": "gwb", "label": "WS Gateway B / Push" },
    { "id": "bob", "label": "Bob" }
  ],
  "toggles": [
    {
      "id": "bobOffline",
      "label": "Bob is offline",
      "description": "Redis presence lookup misses; route to APNs/FCM push and catch-up sync"
    },
    {
      "id": "lostAck",
      "label": "Drop Alice ACK (client retry)",
      "description": "Alice resends the same msg_uuid; store deduplicates idempotently"
    }
  ],
  "steps": [
    {
      "from": "alice",
      "to": "gwa",
      "kind": "request",
      "label": "SEND msg_uuid=u81 (chat_42)"
    },
    {
      "from": "gwa",
      "to": "core",
      "kind": "request",
      "label": "Persist (chat_42, seq=109, u81)",
      "state": { "store": "seq 109 committed", "dedup": "u81 recorded" }
    },
    {
      "from": "core",
      "to": "alice",
      "kind": "response",
      "label": "SENT ACK (seq=109)",
      "when": "!lostAck",
      "state": { "alice_ui": "single check (sent)" }
    },
    {
      "from": "core",
      "to": "alice",
      "kind": "response",
      "status": "lost",
      "label": "SENT ACK dropped on cellular",
      "when": "lostAck"
    },
    {
      "from": "alice",
      "to": "core",
      "kind": "request",
      "label": "RETRY SEND msg_uuid=u81",
      "when": "lostAck",
      "predict": {
        "question": "Alice retries with the same msg_uuid=u81 after her ACK timed out. What should the Chat Store do?",
        "options": [
          "Insert a second row at seq=110 so Bob sees the message twice",
          "Detect u81 in the dedup table and return the existing seq=109 ACK without duplicating",
          "Reject the retry with HTTP 500 and force Alice to retype"
        ]
      },
      "state": { "dedup": "u81 hit -> return seq 109" }
    },
    {
      "from": "core",
      "to": "gwb",
      "kind": "event",
      "label": "Redis presence: Bob on GW B -> publish",
      "when": "!bobOffline"
    },
    {
      "from": "gwb",
      "to": "bob",
      "kind": "event",
      "label": "Live WebSocket push (seq=109)",
      "when": "!bobOffline",
      "state": { "bob_ui": "delivered in 65ms" }
    },
    {
      "from": "bob",
      "to": "alice",
      "kind": "response",
      "label": "DELIVERED ACK (seq=109)",
      "when": "!bobOffline",
      "state": { "alice_ui": "double check (delivered)" }
    },
    {
      "from": "core",
      "to": "gwb",
      "kind": "event",
      "label": "Redis presence: offline -> enqueue APNs/FCM",
      "when": "bobOffline",
      "state": { "inbox": "seq 109 queued durably" }
    },
    {
      "from": "bob",
      "to": "core",
      "kind": "request",
      "label": "Reconnect: GET /sync?since=108",
      "when": "bobOffline"
    },
    {
      "from": "core",
      "to": "bob",
      "kind": "response",
      "label": "Return missed batch [seq=109]",
      "when": "bobOffline",
      "state": { "bob_ui": "synced with zero gaps" }
    }
  ],
  "caption": "Flip the toggles to compare live socket delivery against offline store-and-forward and idempotent retry handling."
}
\`\`\`

A group message is written once and delivered to each member: look up each member's connection server (or inbox if offline) and forward. For small groups this is a simple loop. For very large channels (Telegram-style broadcast channels with millions of members) you need hierarchical distribution: shard the member list, fan out through layers of workers rather than one server pushing millions of copies, similar to the celebrity timeline problem.

Multi-device sync means a message must reach all of a user's devices and read state must converge, so the "recipient" is really a set of device sessions. End-to-end encryption (the Signal protocol) means the server routes ciphertext it cannot read; the server just stores and forwards opaque blobs.

**Interview nuance:** when asked about ordering, say "per-conversation ordering via sequence numbers," never "global ordering." Claiming a global total order across a billion users is the classic red flag.

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar with persistent WebSocket connections, a session lookup mapping online users to servers, a durable messages table for offline catch-up, and basic sent/delivered states for 1:1 and small group chats. A senior or staff round pushes deeper into per-chat ordering without a global bottleneck, client-id deduplication across flaky mobile retries, multi-device read-cursor sync, presence fan-out storms, hierarchical distribution for mega-channels, and end-to-end encryption key management.

**Recap:** hold WebSocket connections on a connection tier with a session registry, order per-conversation with sequence numbers, dedup by client message id, store-and-forward for offline users, and fan out groups (hierarchically for huge channels).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The interviewer asks what ordering guarantee you provide for messages. What do you claim?",
  "options": [
    {
      "label": "Per conversation ordering, from a monotonic sequence number scoped to the conversation, which clients sort on",
      "correct": true,
      "feedback": "Right. That is the only ordering a user can observe, and it is affordable because the sequence is scoped to one chat rather than to the whole system."
    },
    {
      "label": "A global total order across all messages, assigned by a single sequencer service",
      "feedback": "This is the classic red flag. A global sequencer across a billion users is a bottleneck you do not need, because no user can observe order across conversations they are not in."
    },
    {
      "label": "Ordering by the server receive timestamp, which is close enough across the fleet",
      "feedback": "Connection servers have skewed clocks, so two messages in one chat can be ordered differently by different readers. The sequence number exists precisely to remove that ambiguity."
    }
  ],
  "reveal": "Four areas, and the answer names all four. A connection tier holds the persistent sockets, with a session registry mapping each user to their connection server and a pub/sub backplane routing between them. Ordering is per conversation via sequence numbers, and a client generated message id makes retried sends idempotent. Offline users are handled by store and forward into a durable per user inbox in a wide column store, pulled from the last acknowledged sequence on reconnect. Group sends fan out per member, and huge broadcast channels need hierarchical distribution for the same reason a celebrity timeline does."
}
\`\`\`
`.trim()

const notificationSystemTeach = `
## A reusable delivery backbone

A notification system is a reusable delivery backbone: something happens (a like, a shipped order, a fraud alert) and the user must be reached across push, SMS, email, and in-app, respecting their preferences, without ever double-sending. The design is a pipeline, and the interview probes channel abstraction, idempotency, and preferences.

## Channel abstraction with provider adapters

Do not scatter APNs, FCM, Twilio, and SES calls through your code. Define one internal notification, then route it to channel adapters. Each adapter (a Push adapter over APNs and FCM, an SMS adapter over Twilio, an Email adapter over SES) implements a common interface, handles that provider's quirks, retries transient failures with backoff, and can fail over to a backup provider (Twilio to a second SMS vendor). Adding a new channel is a new adapter, not a rewrite.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The delivery backbone, stage by stage",
  "nodes": [
    {
      "id": "event",
      "label": "Event (a like, a shipped order, a fraud alert)",
      "kind": "external"
    },
    {
      "id": "api",
      "label": "Ingestion API (validate and enqueue, return fast)",
      "kind": "service"
    },
    {
      "id": "queue",
      "label": "Durable queue (Kafka or SQS)",
      "kind": "queue"
    },
    {
      "id": "prefs",
      "label": "Preference and eligibility filter (opt-out, quiet hours, channel enabled, digest)",
      "kind": "service"
    },
    {
      "id": "render",
      "label": "Template and render service (localized, per channel)",
      "kind": "service"
    },
    {
      "id": "lanes",
      "label": "Per-channel priority lanes (2FA ahead of a marketing blast)",
      "kind": "queue"
    },
    {
      "id": "dedup",
      "label": "Dedup store (idempotency key: event + user + channel, TTL)",
      "kind": "cache"
    },
    {
      "id": "adapters",
      "label": "Provider adapters (retry with backoff, failover)",
      "kind": "service"
    },
    {
      "id": "provider",
      "label": "APNs, FCM, Twilio, SES",
      "kind": "external"
    },
    {
      "id": "tracking",
      "label": "Tracking (delivery and open callbacks)",
      "kind": "db"
    },
    {
      "id": "dlq",
      "label": "Dead-letter queue (inspect and replay)",
      "kind": "queue"
    }
  ],
  "edges": [
    {
      "from": "event",
      "to": "api",
      "kind": "sync"
    },
    {
      "from": "api",
      "to": "queue",
      "kind": "async",
      "label": "enqueue and return"
    },
    {
      "from": "queue",
      "to": "prefs",
      "kind": "async"
    },
    {
      "from": "prefs",
      "to": "render",
      "kind": "sync",
      "label": "eligible recipients only"
    },
    {
      "from": "render",
      "to": "lanes",
      "kind": "async",
      "label": "enqueue per priority lane"
    },
    {
      "from": "lanes",
      "to": "adapters",
      "kind": "async",
      "label": "consume by priority"
    },
    {
      "from": "adapters",
      "to": "dedup",
      "kind": "sync",
      "label": "check key before dispatch"
    },
    {
      "from": "adapters",
      "to": "provider",
      "kind": "sync",
      "label": "per-provider throttling"
    },
    {
      "from": "provider",
      "to": "tracking",
      "kind": "async",
      "label": "delivery and open callbacks"
    },
    {
      "from": "adapters",
      "to": "dlq",
      "kind": "async",
      "label": "retries exhausted"
    }
  ],
  "stages": [
    {
      "adds": [
        "event",
        "api",
        "queue"
      ],
      "note": "The caller must not wait for delivery, so ingestion validates and enqueues only, and the queue is what absorbs a spiky event source."
    },
    {
      "adds": [
        "prefs"
      ],
      "note": "A user who opted out, disabled a channel or is inside quiet hours must never be reached, so eligibility is decided before any content is produced."
    },
    {
      "adds": [
        "render"
      ],
      "note": "A push is a title and a short body, an email is HTML and an SMS is 160 characters, so one internal notification renders per channel and locale, and product can change copy without touching delivery."
    },
    {
      "adds": [
        "lanes",
        "dedup",
        "adapters"
      ],
      "note": "A 2FA code cannot sit behind a million marketing pushes, which is what lanes buy, and the pipeline is at-least-once, so the idempotency check has to sit in front of dispatch rather than trusting the broker."
    },
    {
      "adds": [
        "provider",
        "tracking",
        "dlq"
      ],
      "note": "Providers are third parties that degrade and confirm asynchronously, so adapters retry and fail over, callbacks feed tracking, and anything that exhausts its retries lands in a dead-letter queue rather than vanishing."
    }
  ],
  "caption": "Adding a channel is a new adapter, not a rewrite, because every provider quirk lives behind one interface."
}
\`\`\`

## Queues, priority lanes, and idempotency

Ingestion just validates and enqueues, returning fast. Workers consume from the queue (Kafka or SQS) and do the heavy work: fan-out, rendering, and dispatch. Use priority lanes: a 2FA code or fraud alert goes on a high-priority queue and must not sit behind a million marketing pushes. Per-user rate limiting prevents bombarding one user, and per-provider throttling respects APNs/Twilio rate limits.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A worker sends a push through APNs, then crashes before it records success. The queue redelivers the message. What stops the user getting two pushes?",
  "options": [
    {
      "label": "An idempotency key built from the event, user and channel, checked against a dedup store before dispatch",
      "correct": true,
      "feedback": "Right. The crash between the send and the record is the window no broker can close, so the dedup check has to happen in your pipeline, before the provider call."
    },
    {
      "label": "The queue's exactly-once delivery guarantee",
      "feedback": "The pipeline is at-least-once by construction. A worker that dies after acting but before acknowledging is exactly the case a broker cannot distinguish from one that died before acting."
    },
    {
      "label": "APNs itself, which collapses repeated notifications to the same device",
      "feedback": "Providers deliver what you hand them. Deduplication has to happen before dispatch, on a key you control and can check cheaply."
    }
  ]
}
\`\`\`

Every request carries an idempotency key (event id + user + channel). Idempotent means safe to repeat: doing it twice leaves the same result as doing it once, which [Level 1 covers in full](/learn/system-design/foundations/sd-l1-idempotency-retries). Before sending, check whether that key was already delivered (a dedup store in Redis with a TTL, or a unique constraint). Delivery pipelines retry constantly (a worker crashes after sending but before recording success, a queue redelivers), and without idempotency a retry sends the same push twice. The dedup check is what makes at-least-once delivery machinery feel exactly-once to the user.

## Templates, preferences, tracking

A template/rendering service turns an event plus data into channel-specific, localized content (a push has a title and short body, an email has HTML, an SMS has 160 characters). Keeping this separate means product can change copy without touching delivery.

A preference/eligibility filter runs before dispatch: has the user opted out of this category, is this channel enabled, is it their quiet hours (defer to morning), should low-priority notifications be batched into a digest? Digest/batching both respects the user and cuts provider cost.

Providers send delivery/open callbacks; record them. A dead-letter queue (DLQ) captures messages that fail after all retries for inspection and replay. Track send rate, delivery rate, and open rate per channel so you can see when APNs is degraded.

**Interview nuance:** the most common follow-up is "a worker retries and the user gets two pushes, why?" The answer names the idempotency key plus a dedup store checked before dispatch, and explains that the pipeline is at-least-once so dedup is mandatory, not optional.

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar with an ingestion API that enqueues asynchronously, a user-preferences check, a template renderer, and separate channel workers calling push, SMS, and email providers with retries. A senior or staff round pushes deeper into idempotency keys and dedup stores for at-least-once pipelines, separate queues for transactional alerts vs. bulk campaigns, per-provider throttling and vendor failover, quiet-hours scheduling or digests, and delivery observability with dead-letter replay.

**Recap:** an event flows through a queue to a preference filter, a renderer, priority per-channel lanes, and provider adapters with retries/failover, and an idempotency key checked against a dedup store is what prevents retries from double-sending.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A 2FA code and a million message marketing blast are enqueued in the same second. What keeps the 2FA code fast?",
  "options": [
    {
      "label": "Priority lanes: high priority notifications ride their own queue, so they never sit behind a bulk send",
      "correct": true,
      "feedback": "Right. Lanes are the only mechanism here that reorders work. Everything else in the pipeline shapes what gets sent, not what gets sent first."
    },
    {
      "label": "The dedup store, which drops the marketing duplicates and frees capacity",
      "feedback": "Dedup removes repeats of the same notification, not a legitimate campaign to a million distinct users. That is real work that still has to drain."
    },
    {
      "label": "Per user rate limiting, which caps how many messages any one user receives",
      "feedback": "Per user limits protect a user from being bombarded. They do nothing about a million other users' messages queued ahead of the 2FA code."
    },
    {
      "label": "The preference filter, which drops marketing for users who opted out",
      "feedback": "Opt-outs shrink the blast, and it is still enormous. Shrinking a queue is not the same as being able to jump it."
    }
  ],
  "reveal": "It is a pipeline, and each stage answers one probe. Ingestion validates and enqueues so the caller returns fast. A preference and eligibility filter applies opt-outs, quiet hours and digesting. A template service renders per channel and localized. Priority lanes keep a 2FA code ahead of a marketing blast. Provider adapters hide APNs, FCM, Twilio and SES behind one interface with retry and failover, so a new channel is a new adapter. And an idempotency key checked against a dedup store before dispatch is what makes an at-least-once pipeline feel exactly-once to the user, with delivery callbacks and a DLQ closing the loop."
}
\`\`\`
`.trim()

const rideSharingTeach = `
## The canonical "moving objects" system

Ride-sharing is the canonical "moving objects" system. The defining property is that hundreds of thousands of drivers each emit a location update every 4 to 5 seconds, and riders ask "who is near me right now" against that constantly-changing set. Both the write rate and the spatial query are the hard parts, and a naive \`SELECT ... WHERE lat BETWEEN ? AND ? AND lng BETWEEN ?\` full scan collapses immediately: a bounding-box scan over millions of rows with no spatial index is O(n) per query, and you have thousands of queries per second.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A bounding-box scan is O(n) per query. What does a spatial index have to do to the coordinates to make proximity cheap?",
  "options": [
    {
      "label": "Map two dimensions onto one sortable key",
      "correct": true,
      "feedback": "Right. Once nearby points share a prefix or land in adjacent cells, proximity is a key or range lookup: the query touches one cell and its neighbor ring instead of scanning rows. The schemes named in the next section, geohash, quadtree, S2 and H3, are four ways of doing exactly this."
    },
    {
      "label": "Compress the coordinates so more rows fit in memory for the scan",
      "feedback": "The scan itself is the problem, not the row width. Halving the bytes per row halves nothing about the O(n) shape of the query."
    },
    {
      "label": "Precompute the distance from every driver to every rider",
      "feedback": "That is quadratic and hopeless against points that move every four seconds. Distance work happens only after the index has narrowed the candidates."
    }
  ]
}
\`\`\`

## The spatial index

The fix maps 2D coordinates to a 1D sortable key so "nearby" becomes a range or key lookup:

- **Geohash**: interleaves lat/lng bits into a base-32 string; a shared prefix means spatial proximity. Simple and stringy, but has edge effects (two close points can straddle a cell boundary and share no prefix), so you always query the cell plus its 8 neighbors.
- **Quadtree**: recursively splits space into 4 quadrants, adapting depth to density. Great for skewed distributions (dense downtown, empty suburbs) but is a tree you must maintain in memory.
- **S2 (Google)** and **H3 (Uber)**: project onto a space-filling curve, one long winding path that visits every cell of the map exactly once, so cells that sit near each other on the ground also sit near each other along the path and a neighborhood becomes one range of numbers (S2 uses a Hilbert curve on a sphere; H3 uses hexagons). Hexagons matter because every neighbor is equidistant, which makes "expand the search ring" uniform. Uber built and open-sourced H3 for exactly this.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Hundreds of thousands of drivers each emit a location every four to five seconds. How do you store those updates?",
  "options": [
    {
      "label": "As an overwrite of the driver's single current position in an in-memory index sharded by geography",
      "correct": true,
      "feedback": "Right. Only the newest location matters to matching, so the write is an overwrite, not an append, and it never has to be durable to be useful."
    },
    {
      "label": "As an append to a durable table, so the trip trail stays complete and auditable",
      "feedback": "A location trail can be logged separately for analytics and disputes. The matching index only ever reads the newest point, so appending durable rows at that rate buys matching nothing and costs enormously."
    },
    {
      "label": "As a transactional update to the driver's row in the relational database",
      "feedback": "That is precisely the write load the in-memory index exists to absorb. Transactions per location ping is throughput you are paying for and cannot use."
    }
  ]
}
\`\`\`

## Writes as overwrites, sharded by geography

For writes, the trick is to **not** treat driver locations as durable database rows. Locations are ephemeral: you only ever care about the latest one. Keep the live index in memory (Redis geospatial commands, or a sharded in-memory service) and treat the write as an overwrite, not an append. Shard the index **by geography** (city or region), because a rider in Chicago never needs a driver in Miami. Regional sharding keeps each shard's write volume and index size bounded and lets you scale cities independently.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Moving objects: overwrite the index, then match against it",
  "reveal": "all",
  "nodes": [
    {
      "id": "driver",
      "label": "Driver app: a location every 4 to 5 seconds",
      "kind": "client"
    },
    {
      "id": "ingest",
      "label": "Location ingest (writes are overwrites, not history)",
      "kind": "service"
    },
    {
      "id": "index",
      "label": "In-memory geo index (Redis with H3 or S2 cells), sharded by city",
      "kind": "cache"
    },
    {
      "id": "rider",
      "label": "Rider request",
      "kind": "client"
    },
    {
      "id": "matcher",
      "label": "Matching engine: query the cell plus its neighbor ring, rank candidates by ETA",
      "kind": "service"
    },
    {
      "id": "offer",
      "label": "Offer under an exclusive lock on the driver, expiring in seconds",
      "kind": "service"
    },
    {
      "id": "trip",
      "label": "Trip state machine (the one strongly consistent part)",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "driver",
      "to": "ingest",
      "kind": "sync"
    },
    {
      "from": "ingest",
      "to": "index",
      "kind": "sync",
      "label": "overwrite the driver's current cell"
    },
    {
      "from": "rider",
      "to": "matcher",
      "kind": "sync"
    },
    {
      "from": "index",
      "to": "matcher",
      "kind": "sync",
      "label": "candidates from the cell and its ring"
    },
    {
      "from": "matcher",
      "to": "offer",
      "kind": "sync"
    },
    {
      "from": "offer",
      "to": "trip",
      "kind": "sync",
      "label": "accepted"
    },
    {
      "from": "offer",
      "to": "index",
      "kind": "feedback",
      "label": "declined or expired: the driver returns to the pool"
    }
  ],
  "caption": "A hot city concentrates load on one shard, and the graceful answer is to lower update frequency and widen the matching radius rather than drop location updates."
}
\`\`\`

## Dispatch, matching, and the trip FSM

The **dispatch/matching engine** does candidate generation (query the rider's H3 cell and its neighbor rings until it has enough drivers), then ranks by ETA (not raw distance, because a driver across a river is far by road), driver acceptance likelihood, and supply-demand balance. **Surge** is a pricing signal computed per cell from the ratio of open requests to available drivers. Once a driver accepts, a **trip state machine** (requested -> accepted -> arrived -> in-progress -> completed) becomes the source of truth, and this part **does** need durable, strongly consistent storage because it maps to money.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Cell resolution vs drivers per cell",
  "predictPrompt": {
    "question": "The matching engine drops to cells one step finer, half as wide and half as tall to tighten candidate ranking. What happens to the driver count in each cell?",
    "options": [
      "It halves",
      "It drops to a quarter",
      "It stays the same"
    ]
  },
  "workedExample": "At 30 bits the interleaved key gives longitude and latitude 15 bits each, so the 40075 km equator splits into 2 to the power 15, 32768 slices, about 1.2 km wide, while the 20038 km pole-to-pole span splits into those same 32768 slices, about 0.6 km tall. An even bit count splits longitude over 360 degrees and latitude over 180 with the same number of bits, so the cell is always wider than it is tall: 2 to 1 in degrees, and 2 x cos(latitude) to 1 on the ground, so the gap narrows as you move away from the equator. Either way one step north is not the same distance as one step east, which is another reason H3's hexagons won. Covering roughly 600 square km of a city like the lesson's Chicago takes 600 / (1.2 x 0.6), about 800 cells. With 200,000 drivers pinging every 4 to 5 seconds in that region, each cell's in-memory driver set holds about 200000 / 800 = 250 candidates, plenty for one cell-plus-neighbor-ring query. Slide bits up and the pool per cell thins fast, forcing candidate generation to expand its search rings before ranking by ETA.",
  "inputs": [
    {
      "kind": "slider",
      "id": "bits",
      "label": "Interleaved bits in the cell key",
      "min": 10,
      "max": 50,
      "scale": "linear",
      "step": 2,
      "initial": 30,
      "unit": "bits"
    },
    {
      "kind": "slider",
      "id": "drivers",
      "label": "Drivers in the city region",
      "min": 10000,
      "max": 1000000,
      "scale": "log",
      "initial": 200000,
      "unit": "drivers"
    }
  ],
  "outputs": [
    {
      "id": "cellWidthKm",
      "label": "Cell width",
      "expr": "40075 / pow(2, bits / 2)",
      "format": "number",
      "unit": "km"
    },
    {
      "id": "cellHeightKm",
      "label": "Cell height",
      "expr": "20038 / pow(2, bits / 2)",
      "format": "number",
      "unit": "km"
    },
    {
      "id": "cellsCovering",
      "label": "Cells covering a 600 sq km city",
      "expr": "600 / (cellWidthKm * cellHeightKm)",
      "format": "number",
      "unit": "cells"
    },
    {
      "id": "driversPerCell",
      "label": "Drivers per cell",
      "expr": "drivers / cellsCovering",
      "format": "number",
      "unit": "drivers",
      "sparkline": {
        "over": "bits"
      }
    }
  ],
  "caption": "Surge reads this exact per-cell ratio: too-fine cells starve each cell of candidates, too-coarse cells hide the downtown hotspot inside one giant cell."
}
\`\`\`

**Interview nuance:** the assignment must be exclusive. If you offer the same driver to two riders you double-book. Use a short lock or conditional write on the driver's state so only one match wins, and expire the offer if the driver does not accept in a few seconds so the driver returns to the pool. And hot cities (New Year's Eve downtown) concentrate load on one shard: degrade gracefully by lowering location-update frequency (QoS) and widening the matching radius under load rather than dropping updates blindly.

**Recap:** index moving drivers with a space-filling spatial index (H3/S2/geohash) sharded by geography, keep locations in memory as overwrites, and rank matches by ETA under an exclusive-assignment lock, with the trip state machine as the one strongly consistent part.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two riders request at the same instant, and the matcher ranks the same driver first for both. What prevents a double booking?",
  "options": [
    {
      "label": "An exclusive assignment on the driver's state, with an expiring offer",
      "correct": true,
      "feedback": "Right. Ranking suggests, assignment decides, and the decision has to produce a single winner: a short lock or a conditional write on the driver's state so only one match commits. The expiry is the other half, returning an unresponsive driver to the pool instead of stranding the rider."
    },
    {
      "label": "Ranking by ETA, which will differ for the two riders and separate them",
      "feedback": "Ranking is a preference, not an exclusion. Both matchers can still put the same driver first, and nothing in the ranking stops the second write from landing."
    },
    {
      "label": "Geographic sharding, which keeps concurrent requests on separate shards",
      "feedback": "Both riders are in the same city, so they are on the same shard. Sharding bounds load; it does not serialize a contended driver."
    },
    {
      "label": "The trip state machine, which rejects a second trip for a driver already on one",
      "feedback": "The FSM is the right place for durable trip state, and it is downstream: by the time two trips are being created, you have already offered the driver twice and told two riders they matched."
    }
  ],
  "reveal": "The defining property is moving points at high write rate. That gives you a spatial index (geohash, quadtree, S2 or H3) that turns proximity into a cell plus neighbor ring lookup, sharded by geography because a Chicago rider never needs a Miami driver, and held in memory as overwrites because only the latest position matters. Matching is candidate generation from the cell rings, then ranking by ETA rather than raw distance, then an exclusive assignment so one driver goes to one rider. The trip state machine is the one piece that needs durable, strongly consistent storage, because it maps to money."
}
\`\`\`
`.trim()

const fileSyncTeach = `
## The whole difficulty is in NOT uploading files

File sync looks like "upload files to the cloud," but the entire difficulty is in **not** uploading files. A 2GB video where a user changes one tag should cost a few kilobytes of network, not 2GB. Two people uploading the same popular PDF should cost one copy of storage. Editing offline on a laptop and a phone must reconcile without silently losing an edit. The core techniques are chunking, dedup, delta sync, and conflict resolution.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Suppose you split every file into fixed 4MB blocks and hash each block. A user inserts one byte near the front of a 2GB file. How many block hashes change?",
  "options": [
    {
      "label": "Effectively all of them, every boundary shifts",
      "correct": true,
      "feedback": "Right, and this is the whole reason content-defined chunking exists. Every byte after the insert moves one position, so each fixed 4MB boundary now cuts different content and rehashes. One byte re-uploads a 2GB file."
    },
    {
      "label": "One, the block containing the inserted byte",
      "feedback": "That holds only when boundaries are anchored to content. With fixed offsets, every byte after the insert moves into a different block."
    },
    {
      "label": "Two, the block with the insert and the one after it",
      "feedback": "The shift does not settle after one block. Every byte in the file moves by one position, so every subsequent boundary cuts new content."
    }
  ]
}
\`\`\`

## Content-defined chunking

Instead of splitting a file into fixed 4MB blocks, CDC uses a rolling hash (Rabin fingerprint) over a sliding window and cuts a chunk boundary wherever the hash matches a pattern, yielding variable-size chunks averaging, say, 4MB. Why variable? Because if you insert one byte near the front of a file, fixed-size blocks all shift and every block hash changes, so the whole file re-uploads. CDC boundaries are anchored to content, so inserting a byte only changes the one chunk containing it; every other chunk keeps its old hash. Each chunk is hashed (SHA-256); the hash is both its content-address and its dedup key.

## Dedup and delta sync

Store each unique chunk hash exactly once in the object store. A file becomes a **manifest**: an ordered list of chunk hashes. If two files (or two users, with global dedup) share chunks, they share storage. **Delta sync** falls straight out: to sync a changed file the client computes the new manifest, sends only the hashes to the server, the server replies which hashes it already has, and the client uploads only the missing chunks.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Chunk dedup and delta sync",
  "frames": [
    {
      "note": "Content-defined chunking cuts the 2GB file at rolling-hash boundaries into about 512 variable chunks (about 4MB each); four are shown. Each chunk is hashed with SHA-256; that hash is both its content address and its dedup key.",
      "rows": [
        {
          "label": "file v1 (2GB)",
          "cells": [
            {
              "text": "c1",
              "state": "active"
            },
            {
              "text": "c2",
              "state": "active"
            },
            {
              "text": "c3",
              "state": "active"
            },
            {
              "text": "c4",
              "state": "active"
            }
          ]
        },
        {
          "label": "SHA-256",
          "cells": [
            {
              "text": "h1"
            },
            {
              "text": "h2"
            },
            {
              "text": "h3"
            },
            {
              "text": "h4"
            }
          ]
        },
        {
          "label": "object store",
          "cells": [
            {
              "text": "h1",
              "state": "new"
            },
            {
              "text": "h2",
              "state": "new"
            },
            {
              "text": "h3",
              "state": "new"
            },
            {
              "text": "h4",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "The file is now a manifest: an ordered list of 4 chunk hashes. The object store keeps each unique chunk exactly once, and the metadata DB maps the file to manifest v1 and its version.",
      "rows": [
        {
          "label": "manifest v1",
          "cells": [
            {
              "text": "h1"
            },
            {
              "text": "h2"
            },
            {
              "text": "h3"
            },
            {
              "text": "h4"
            }
          ]
        },
        {
          "label": "object store",
          "cells": [
            {
              "text": "h1",
              "state": "dim"
            },
            {
              "text": "h2",
              "state": "dim"
            },
            {
              "text": "h3",
              "state": "dim"
            },
            {
              "text": "h4",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "The user edits bytes near the start. CDC boundaries are anchored to content, so only chunk c1 changes and rehashes to h1'. The client computes manifest v2 and sends just the hashes to the server: kilobytes of network so far.",
      "rows": [
        {
          "label": "file v2",
          "cells": [
            {
              "text": "c1'",
              "state": "active"
            },
            {
              "text": "c2",
              "state": "dim"
            },
            {
              "text": "c3",
              "state": "dim"
            },
            {
              "text": "c4",
              "state": "dim"
            }
          ]
        },
        {
          "label": "manifest v2",
          "cells": [
            {
              "text": "h1'",
              "state": "new"
            },
            {
              "text": "h2"
            },
            {
              "text": "h3"
            },
            {
              "text": "h4"
            }
          ]
        }
      ],
      "predict": {
        "question": "The server compares manifest v2 against what it already stores. How much does the client upload?",
        "options": [
          "All 4 chunks, the full 2GB again",
          "Only c1', about 4MB",
          "Nothing, the server computes the delta itself"
        ]
      }
    },
    {
      "note": "The have/need negotiation: the server already has h2, h3, h4 and asks only for h1'. One chunk of about 4MB crosses the network, not 2GB. The server could never compute this delta itself: it does not have the client's new bytes.",
      "rows": [
        {
          "label": "server has",
          "cells": [
            {
              "text": "h2",
              "state": "dim"
            },
            {
              "text": "h3",
              "state": "dim"
            },
            {
              "text": "h4",
              "state": "dim"
            }
          ]
        },
        {
          "label": "server needs",
          "cells": [
            {
              "text": "h1'",
              "state": "active"
            }
          ]
        },
        {
          "label": "upload",
          "cells": [
            {
              "text": "h1' ~4MB",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Chunks land first, then metadata commits file v2 pointing at manifest v2. The store holds 5 unique chunks serving both versions: full history kept, shared chunks stored once, and the sync cost one chunk instead of the whole file.",
      "rows": [
        {
          "label": "object store",
          "cells": [
            {
              "text": "h1",
              "state": "dim"
            },
            {
              "text": "h1'",
              "state": "new"
            },
            {
              "text": "h2",
              "state": "dim"
            },
            {
              "text": "h3",
              "state": "dim"
            },
            {
              "text": "h4",
              "state": "dim"
            }
          ]
        },
        {
          "label": "manifest v1",
          "cells": [
            {
              "text": "h1"
            },
            {
              "text": "h2"
            },
            {
              "text": "h3"
            },
            {
              "text": "h4"
            }
          ]
        },
        {
          "label": "manifest v2",
          "cells": [
            {
              "text": "h1'",
              "state": "active"
            },
            {
              "text": "h2"
            },
            {
              "text": "h3"
            },
            {
              "text": "h4"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Edit near the start of a 2GB file: hashes negotiate, one 4MB chunk uploads, versions share storage."
}
\`\`\`

\`\`\`
file --CDC--> [c1][c2][c3][c4]   each chunk -> SHA-256 -> content address
manifest = [h1, h2, h3, h4]
edit near start -> only c1 changes -> new manifest [h1', h2, h3, h4] -> upload 1 chunk
\`\`\`

## Metadata service and conflict resolution

Separate from blob storage, a metadata DB tracks: the file tree (paths, folders), each file's current manifest (chunk list) and version, per-device sync cursors, and sharing/ACLs. This is the coordination brain and needs strong consistency (a client must never see a manifest pointing at chunks that are not yet uploaded). The usual ordering: upload chunks to the object store first, then commit the metadata that references them.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two people edit the same file, and the second client uploads based on version N when the server is already at N+1. What does the pragmatic product do?",
  "options": [
    {
      "label": "Keep both, as a new version and a conflicted copy",
      "correct": true,
      "feedback": "Right, and Dropbox's answer is deliberately unambitious. One upload commits as the new version, the other lands beside it as a conflicted copy, and full version history means nothing is destroyed. The one unacceptable outcome is a silently lost edit."
    },
    {
      "label": "Merge the two versions automatically with a three way diff",
      "feedback": "Some text merges cleanly, and binary files do not. A wrong automatic merge corrupts data silently, which is worse than handing the user two files."
    },
    {
      "label": "Last write wins on the file timestamp",
      "feedback": "That destroys one person's work with no trace, and clock skew between clients decides whose. It is the failure mode the version vector exists to detect."
    }
  ]
}
\`\`\`

Each file has a version vector or a monotonically increasing version. When a client uploads based on version N but the server is already at N+1 (someone else edited), that is a conflict. Dropbox's pragmatic answer is not to merge binary files: it keeps both, creating a "conflicted copy," so no edit is lost. The safe default is keep-both plus full version history so nothing is destroyed.

## The client sync protocol

A local filesystem watcher detects changes, an upload queue chunks and pushes, a download queue applies remote changes, and a persisted cursor tracks the last-seen server state so an interrupted sync resumes instead of rescanning everything. Offline edits queue locally and reconcile on reconnect against the server version.

**Interview nuance:** the tempting-but-wrong move is to compute deltas on the server. You cannot, because the server does not have the client's new bytes until they are uploaded. The client computes the manifest and asks the server which chunks are missing (a "have/need" negotiation), so the expensive comparison happens before any bulk transfer.

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar by splitting metadata (file tree, versions, permissions) from chunked object storage, hashing chunks for deduplication, uploading chunks before committing metadata, and keeping conflicted copies instead of silently overwriting edits. A senior or staff round pushes deeper into rolling-hash content-defined chunking vs. fixed blocks, client-driven have/need delta negotiation, resumable multi-device sync cursors, atomic cross-device folder moves, and garbage-collecting unreferenced chunks safely.

**Recap:** content-defined chunking plus per-chunk hashing gives dedup and delta sync (upload only changed chunks), a strongly consistent metadata service maps files to chunk manifests and versions, and conflicts are resolved by keeping both copies plus history rather than merging blindly.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A user renames a 2GB video and changes nothing inside it. What crosses the network?",
  "options": [
    {
      "label": "A metadata update only: the chunk hashes are unchanged, so the manifest is identical and no bytes move",
      "correct": true,
      "feedback": "Right. Chunks are addressed by content, and the name lives in the metadata service's file tree, so a rename never touches the object store at all."
    },
    {
      "label": "The whole file, because the file's identity changed",
      "feedback": "Identity in this design is the manifest of chunk hashes, not the path. The path is a metadata row."
    },
    {
      "label": "One chunk, because the file's header carries the name",
      "feedback": "The name is not in the bytes; it is in the metadata service. Not even one chunk rehashes."
    }
  ],
  "reveal": "Everything follows from addressing content instead of files. Content-defined chunking with a rolling hash puts boundaries where the content says, so an insert changes one chunk instead of all of them. Hashing each chunk makes the hash both a content address and a dedup key, so identical chunks are stored once globally and a sync becomes a have/need negotiation over hashes with only the missing chunks uploaded. A strongly consistent metadata service owns the file tree, the manifest per version, and the per device cursors, and it commits only after the chunks it names are stored. Conflicts keep both copies plus history rather than merging blindly."
}
\`\`\`
`.trim()

const videoStreamingTeach = `
## Two problems bolted together

Video is two very different problems bolted together: an **asynchronous ingest/transcoding pipeline** (write path, minutes of latency, compute-heavy) and a **delivery path** (read path, milliseconds, bandwidth-heavy, CDN-dominated). Conflating them is the classic mistake. A single 4K source uploaded once may be watched a billion times, so the economics are entirely about the read path and egress cost.

## Ingest and transcoding

A raw upload lands in object storage (S3). You never serve that file. Instead a job is enqueued (SQS/Kafka) and a fleet of transcoding workers produces an **ABR ladder**: the same content re-encoded at multiple resolutions and bitrates (for example 240p at 400kbps, 480p, 720p, 1080p, 4K), each in modern codecs (H.264 for compatibility, plus H.265/VP9/AV1 for efficiency). Transcoding is embarrassingly parallel: split the video into segments, transcode segments across many workers, then assemble. Each rendition is cut into short **segments** (2 to 10 seconds) and described by a **manifest** (an HLS \`.m3u8\` or DASH \`.mpd\`) that lists the available bitrates and segment URLs.

![Video streaming pipeline: raw 4K mezzanine uploads split into 4-second GOP chunks for a parallel ABR transcode ladder (1080p to 360p), write immutable HLS/DASH segments to object storage, and serve millions of viewers through 95%+ hit-rate edge CDN caches into an adaptive client buffer](/images/learn/system-design/video-streaming-abr-pipeline.svg)

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Two paths bolted together: transcode once, serve a billion times",
  "reveal": "all",
  "nodes": [
    {
      "id": "upload",
      "label": "Creator upload (one 4K source)",
      "kind": "client"
    },
    {
      "id": "raw",
      "label": "S3: the raw upload, never served to a viewer",
      "kind": "db"
    },
    {
      "id": "queue",
      "label": "Transcode queue (SQS or Kafka)",
      "kind": "queue"
    },
    {
      "id": "workers",
      "label": "Worker pool: segment-parallel transcode",
      "kind": "service"
    },
    {
      "id": "segments",
      "label": "ABR ladder as segments: 240p at 400kbps up to 4K, H.264 plus H.265, VP9 or AV1, cut into 2 to 10 second pieces",
      "kind": "db"
    },
    {
      "id": "manifest",
      "label": "Manifest (HLS .m3u8 or DASH .mpd): the bitrates and their segment URLs",
      "kind": "db"
    },
    {
      "id": "cdn",
      "label": "CDN edge PoPs: immutable segments, long TTLs, request coalescing",
      "kind": "cdn"
    },
    {
      "id": "player",
      "label": "Player: measures throughput and buffer, then picks the next segment's bitrate",
      "kind": "client"
    }
  ],
  "edges": [
    {
      "from": "upload",
      "to": "raw",
      "kind": "sync"
    },
    {
      "from": "raw",
      "to": "queue",
      "kind": "async",
      "label": "enqueue, minutes of latency are fine"
    },
    {
      "from": "queue",
      "to": "workers",
      "kind": "async"
    },
    {
      "from": "workers",
      "to": "segments",
      "kind": "sync",
      "label": "split, transcode in parallel, reassemble"
    },
    {
      "from": "segments",
      "to": "manifest",
      "kind": "sync",
      "label": "one list of every rendition"
    },
    {
      "from": "manifest",
      "to": "cdn",
      "kind": "sync"
    },
    {
      "from": "segments",
      "to": "cdn",
      "kind": "sync",
      "label": "cache key is the segment URL"
    },
    {
      "from": "cdn",
      "to": "player",
      "kind": "sync",
      "label": "a million viewers of one segment, one origin fetch"
    }
  ],
  "groups": [
    {
      "id": "write",
      "label": "Write path: once per video, minutes, compute-heavy",
      "nodes": [
        "raw",
        "queue",
        "workers",
        "segments",
        "manifest"
      ]
    },
    {
      "id": "read",
      "label": "Read path: a billion times, milliseconds, bandwidth-heavy",
      "nodes": [
        "cdn",
        "player"
      ]
    }
  ],
  "caption": "Scaling transcoding for a viral watch spike means the two paths have been conflated: the spike is pure cached reads, and the compute already happened once at upload."
}
\`\`\`

## Adaptive bitrate

The player, not the server, drives quality. It downloads the manifest, measures throughput and buffer level, and requests the next 4-second segment at whatever bitrate it can sustain. Bandwidth drops on a train, the player steps down to 480p mid-stream and steps back up later, all by choosing different segment URLs from the same manifest. This is why segmentation and per-bitrate manifests exist: they make quality a client-side, per-segment choice with no server session state.

\`\`\`cswidget
{
  "type": "calc",
  "title": "ABR Bitrate Ladder, Edge CDN Hit Ratio and Origin Egress Estimator",
  "predictPrompt": {
    "question": "100,000 concurrent viewers stream 1080p video at 5 Mbps while your edge CDN holds a 96% cache hit ratio. Roughly how much bandwidth still leaks back to your origin storage?",
    "options": [
      "500 Gbps (origin carries every viewer stream directly)",
      "20 Gbps (4% cache misses out of 500 Gbps edge egress)",
      "Under 1 Gbps (manifests compress video traffic 500x)"
    ]
  },
  "workedExample": "At 100K concurrent viewers streaming 1080p (5.0 Mbps), total edge CDN egress hits 500 Gbps, moving 5.4 PB per day. A 96% edge cache hit ratio absorbs 480 Gbps so origin storage serves just 20 Gbps. Drag CDN hit ratio down to 80% (the effect of uncacheable query strings or long-tail cold catalog) and watch origin load jump 5x to 100 Gbps.",
  "inputs": [
    {
      "kind": "slider",
      "id": "viewersK",
      "label": "Concurrent viewers",
      "min": 10,
      "max": 2000,
      "scale": "log",
      "initial": 100,
      "unit": "K viewers"
    },
    {
      "kind": "select",
      "id": "bitrateMbps",
      "label": "Average ABR rendition",
      "options": [
        { "label": "480p (1.2 Mbps)", "value": 1.2 },
        { "label": "720p (2.8 Mbps)", "value": 2.8 },
        { "label": "1080p (5.0 Mbps)", "value": 5 },
        { "label": "4K HDR (15.0 Mbps)", "value": 15 }
      ],
      "initial": 2
    },
    {
      "kind": "slider",
      "id": "cdnHitPct",
      "label": "Edge CDN cache hit ratio",
      "min": 70,
      "max": 99,
      "step": 1,
      "initial": 96,
      "unit": "%"
    }
  ],
  "outputs": [
    {
      "id": "edgeGbps",
      "label": "Total edge CDN egress",
      "expr": "viewersK * bitrateMbps",
      "format": "number",
      "unit": "Gbps"
    },
    {
      "id": "originGbps",
      "label": "Origin shield egress",
      "expr": "edgeGbps * (1 - cdnHitPct / 100)",
      "format": "number",
      "unit": "Gbps",
      "sparkline": { "over": "cdnHitPct" }
    },
    {
      "id": "dailyBytes",
      "label": "Daily data transferred",
      "expr": "edgeGbps * 1000000000 / 8 * 86400",
      "format": "bytes"
    }
  ],
  "caption": "Video economics are read-path bandwidth economics: every 4% drop in CDN hit ratio doubles the traffic hitting your origin."
}
\`\`\`

### Segment duration is a latency floor

For a file uploaded last week nobody cares how long a segment is. The moment the source is live, segment duration stops being a packaging detail and becomes the dominant term in latency, because a segment is published as a unit: the encoder cannot list a segment's URL in the manifest until its last frame has been encoded, and a player cannot start decoding frame 1 until it can fetch the object. Walk one 4-second segment of a live feed:

\`\`\`
t=0.0s  camera captures the first frame of segment 12
        ... encoder is still filling segment 12, nothing is publishable ...
t=4.0s  last frame encoded, segment12.m4s finalized and written
t=4.1s  rolling manifest rewritten to list segment12.m4s
t=4.4s  player's next manifest poll sees it, issues GET segment12.m4s
t=4.7s  bytes arrive, player decodes frame 1 of segment 12

        frame 1 was captured at t=0.0 and displayed at t=4.7
        glass-to-glass floor ~= one full segment, before CDN hops or player buffer
\`\`\`

That floor is why segment duration is a latency knob at all: 2s segments roughly halve it and roughly double the request and manifest-poll rate. But the floor is still a whole segment, so chasing seconds this way runs out of road fast.

**Low-latency HLS and low-latency DASH break the coupling by publishing a segment before it is finished.** The encoder emits each segment as a sequence of **partial segments**, also called **CMAF chunks**: independently decodable pieces of roughly 200 to 500ms that are announced and served the instant they exist, while the rest of the segment is still being encoded. LL-HLS lists each one in the manifest as its own addressable resource; LL-DASH flushes them down a single response with **chunked transfer encoding**, so the response for segment 12 starts before segment 12 exists. Same segment, delivered in pieces:

\`\`\`
segment 12 (4s) as 200ms CMAF chunks:

t=0.2s  chunk 12.1 encoded -> announced/flushed -> player fetches and decodes it
t=0.4s  chunk 12.2 encoded -> flushed; player is decoding 12.1 as 12.3 is being encoded
t=0.6s  chunk 12.3 ...
        ...
t=4.0s  segment 12 completes and stays addressable as one 4s object, which is what
        late joiners, the DVR window and the normal CDN cache path fetch

        frame 1 captured t=0.0, displayed at ~t=0.2 plus network
        glass-to-glass ~= one chunk, not one segment: seconds, not tens of seconds
\`\`\`

Segment duration still sets cache granularity, manifest size and DVR seek points. It no longer sets latency. The bill arrives on the request path: announcements and fetches now happen per chunk rather than per segment, so request volume goes up by the chunk-per-segment ratio, and an edge holding an open response for media that has not been encoded yet coalesces less cleanly than an edge serving a finished immutable object. That is the trade a low-latency live design is actually making.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A title goes viral: a million people start watching it within a minute. What has to scale?",
  "options": [
    {
      "label": "Nothing on the transcode path: this is a read spike, not compute",
      "correct": true,
      "feedback": "Right. Transcoding ran once at upload, and every one of those viewers is reading the same immutable segments, so the spike lands entirely on the delivery path. Edge caches plus request coalescing absorb it, which is why origin egress barely moves."
    },
    {
      "label": "The transcoding fleet, since a million concurrent viewers need a million streams encoded",
      "feedback": "This is the exact conflation the lesson warns about. Transcoding is a write path job that finished at upload; nothing is encoded per viewer."
    },
    {
      "label": "The origin object store, which must serve a million concurrent segment reads",
      "feedback": "If the origin is serving those reads you have already lost. Edge caching plus request coalescing turn a million requests for one segment into roughly one origin fetch."
    }
  ]
}
\`\`\`

## CDN, origin offload, and tiering

You must not serve segments from origin; a viral video would saturate origin egress and bankrupt you. Segments are cached at CDN edge PoPs close to viewers. Netflix built **Open Connect**, placing its own caches inside ISPs; YouTube uses Google's edge. The cache key is the segment URL, and because segments are immutable you cache them with long TTLs. For a live spike (a premiere), you pre-warm edges and rely on the CDN's request coalescing so a million viewers of the same segment produce one origin fetch.

The vast majority of the catalog is watched rarely. Keep hot content on fast storage and at many edges; tier cold content to cheaper storage (S3 Infrequent Access / Glacier) and fewer edges, re-warming on demand. Metadata and recommendations are a completely separate serving path from delivery.

**Interview nuance:** interviewers love "what happens the instant a video goes viral." The right answer names CDN request coalescing and edge caching absorbing the read fan-out, plus the fact that transcoding already happened once at upload so the spike is pure cached reads, not compute. If you find yourself scaling transcoding for a viral watch spike, you have conflated the write and read paths.

**Recap:** transcode once, asynchronously, into an ABR ladder of segmented renditions with manifests; let the client adapt bitrate per segment; and serve segments from a CDN (Open Connect-style edge caches) with long TTLs so origin egress stays flat even under viral read spikes. Publication granularity is what bounds latency, so a live design pushes below the segment floor by publishing partial segments as they encode.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Bandwidth collapses mid stream on a train. Who decides to drop to 480p, and how?",
  "options": [
    {
      "label": "The player, from its own throughput and buffer measurements",
      "correct": true,
      "feedback": "Right. It measures throughput and buffer level, then simply fetches the next segment from a lower bitrate rendition listed in the same manifest. Quality is a client side choice of which URL to request, which is exactly why it works over plain cached objects with no server session state."
    },
    {
      "label": "The server, which detects the slow client and re-encodes the stream at a lower bitrate on the fly",
      "feedback": "Per viewer encoding is the cost the ABR ladder removes. The renditions already exist, and the server holds no state about this viewer's connection."
    },
    {
      "label": "The CDN edge, which downgrades segments it serves to slow clients",
      "feedback": "The edge serves whatever URL it is asked for, byte for byte. It has no notion of a stream to downgrade."
    }
  ],
  "reveal": "Two systems, deliberately kept apart. The write path is asynchronous and compute heavy: an upload lands in object storage, a queue feeds a worker pool, and segment parallel transcoding produces an ABR ladder of renditions cut into short segments with an HLS or DASH manifest. The read path is millisecond scale and bandwidth dominated: the player picks a bitrate per segment from the manifest, and segments are immutable so they cache at the edge with long TTLs. Origin egress stays flat under a viral spike because coalescing collapses identical requests, and cold catalog tiers to cheaper storage and fewer edges."
}
\`\`\`
`.trim()

const collaborativeEditorTeach = `
## The whole problem is convergence

The whole problem of a collaborative editor is **convergence**: many people edit the same document concurrently, each edit is applied against a slightly different local state, and yet every replica must end up byte-for-byte identical, while preserving what each user intended. Last-write-wins on the whole document is the disqualifying answer: if Alice and Bob both type at the same moment, LWW throws one person's work away. There are two correct families: **Operational Transformation (OT)** and **CRDTs**.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Concurrent edits: clobber vs merge",
  "frames": [
    {
      "note": "Alice and Bob start from identical replicas of the same document. Both are about to insert at the same moment, each against their own local copy.",
      "rows": [
        {
          "label": "Alice's replica",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "f"
            }
          ]
        },
        {
          "label": "Bob's replica",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "f"
            }
          ]
        }
      ]
    },
    {
      "note": "Concurrent ops against the same base: Alice applies ins(5, x) locally, Bob applies ins(3, y) locally. The replicas have diverged, and each op's position only makes sense in its own local state.",
      "rows": [
        {
          "label": "Alice: ins(5, x)",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "x",
              "state": "new"
            },
            {
              "text": "f"
            }
          ]
        },
        {
          "label": "Bob: ins(3, y)",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "y",
              "state": "new"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "f"
            }
          ]
        }
      ]
    },
    {
      "note": "The naive answer: last-write-wins on the whole document. Bob's version arrives last and overwrites, so Alice's x is simply gone. LWW when two people type at the same moment throws one person's work away: the disqualifying answer.",
      "rows": [
        {
          "label": "LWW doc",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "y",
              "state": "active"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "f"
            }
          ]
        },
        {
          "label": "Alice's edit",
          "cells": [
            {
              "text": "ins(5, x)",
              "state": "dropped"
            }
          ]
        }
      ],
      "predict": {
        "question": "OT transforms Alice's ins(5, x) against Bob's concurrent ins(3, y). Where does x land?",
        "options": [
          "Still at position 5",
          "Shifted to position 6",
          "Dropped as a conflict"
        ]
      }
    },
    {
      "note": "The merge that keeps both: Bob inserted before position 5, so OT shifts Alice's op to ins(6, x). A CRDT reaches the same result by giving every character a unique id so concurrent inserts commute. Both replicas converge byte-for-byte, and both intents survive.",
      "rows": [
        {
          "label": "transform",
          "cells": [
            {
              "text": "ins(5, x)",
              "state": "dropped"
            },
            {
              "text": "ins(6, x)",
              "state": "new"
            }
          ]
        },
        {
          "label": "Alice's replica",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "y",
              "state": "active"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "x",
              "state": "active"
            },
            {
              "text": "f"
            }
          ]
        },
        {
          "label": "Bob's replica",
          "cells": [
            {
              "text": "a"
            },
            {
              "text": "b"
            },
            {
              "text": "c"
            },
            {
              "text": "y",
              "state": "active"
            },
            {
              "text": "d"
            },
            {
              "text": "e"
            },
            {
              "text": "x",
              "state": "active"
            },
            {
              "text": "f"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Why convergence needs OT or CRDTs: whole-document LWW drops an edit, the transform keeps both."
}
\`\`\`

## Operational Transformation

Edits are operations like \`insert(pos=5, "x")\` and \`delete(pos=8)\`. When two operations are made concurrently against the same base, applying them in different orders gives different results, so OT **transforms** an incoming operation against operations that were applied before it locally, adjusting indices so intent is preserved. If Alice inserts at position 5 and Bob concurrently inserts at position 3, Bob's op shifts Alice's effective position to 6. OT is what Google Docs uses. It is proven and compact, but the transformation functions are notoriously subtle, and classic OT relies on a **central server** to impose a single canonical order of operations.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Classic OT depends on a central server to impose one canonical order on operations. What does that dependency cost?",
  "options": [
    {
      "label": "Offline and peer to peer editing get hard without a sequencer",
      "correct": true,
      "feedback": "Right. There is nothing to impose the canonical order while a replica is disconnected, and that is the gap CRDTs fill: give every character a unique, totally ordered id and concurrent inserts commute, so replicas merge in any order with no sequencer at all."
    },
    {
      "label": "Nothing real: the server is an optimization, and OT converges without it",
      "feedback": "The canonical order is what each op is transformed against. Remove the single ordering authority and two replicas can transform in different orders and end up different, which is the one thing convergence forbids."
    },
    {
      "label": "Latency, because every keystroke must round trip before the typist sees it",
      "feedback": "Operations apply locally first and are transformed as remote ops arrive. The server orders them; it does not gate the local echo."
    }
  ]
}
\`\`\`

## CRDTs

Instead of transforming operations, CRDTs give every character a globally unique, totally-ordered identifier (often a fractional index: the new character gets a number that falls between its two neighbors' numbers, 0.5 between 0 and 1, so no one has to renumber anything) so that concurrent inserts have a deterministic, commutative merge order with no transformation needed. Sequence CRDTs (RGA, Logoot, YATA as used by Yjs, Automerge) let replicas merge in any order and converge. The advantage is they work **peer-to-peer and offline** without a central sequencer; the cost is metadata overhead (every character carries an id, and deleted characters may linger as tombstones).

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "The question",
    "OT (operational transformation)",
    "CRDT"
  ],
  "rows": [
    [
      "How does one edit reach the others?",
      "The op goes to a server, which orders it, transforms it against the concurrent ops, and broadcasts the transformed op",
      "Every character carries a unique id, so ops commute and any replica can merge them in any order"
    ],
    [
      "What has to be true for the replicas to converge?",
      "One ordering authority, so every editor of a document is routed to the same server",
      "Nothing central: the same set of ops produces the same document wherever it is merged"
    ],
    [
      "What does it cost in memory?",
      "Lean, because a position is just an index",
      "Higher, because of per-character ids and tombstones for deleted characters"
    ],
    [
      "A laptop edits offline for an hour, then reconnects",
      "Transform the whole queued batch against the history it missed",
      "Merge the queued ops, which commute by construction"
    ]
  ],
  "caption": "Both converge. They differ in where the ordering authority sits, which is why the OT design routes all editors of a document to one server and last-write-wins is not an option for either."
}
\`\`\`

The tradeoff: **OT** is server-centric, memory-lean, battle-tested, but the transform logic is fragile and hard to extend to rich data. **CRDTs** are decentralization-friendly and offline-first, conceptually cleaner to reason about for convergence, but carry more per-character metadata and need periodic tombstone garbage collection. For a server-backed product like Docs, OT (or a server-ordered CRDT) is pragmatic; for offline-first or P2P (local-first apps, Figma-like tools), CRDTs shine.

## Transport, persistence, scaling

Edits flow over a persistent **WebSocket** to a per-document collaboration server. Beyond the edits themselves, you broadcast **presence**: each user's cursor position and selection, and who is online. Presence is high-frequency but ephemeral and lossy-tolerant, so you send it on a lighter channel and never persist it.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "How do you persist the document as people type?",
  "options": [
    {
      "label": "Append each operation to an op log and write periodic snapshots, so a joiner loads the latest snapshot plus the tail of ops",
      "correct": true,
      "feedback": "Right. The op log is also where undo, redo, history and reconnect catch-up all come from, and snapshots are what stop a new joiner replaying from creation."
    },
    {
      "label": "Save the whole document blob on every keystroke, which is simplest and always current",
      "feedback": "It rewrites the entire document per character, and it throws away the operation history that reconnect and undo depend on."
    },
    {
      "label": "Save the whole document blob, debounced to once per second, which bounds the write rate",
      "feedback": "Debouncing bounds the cost but keeps both problems: the write is still whole document, and there is still no op history for a returning client to catch up against."
    },
    {
      "label": "Keep it in the collaboration server's memory and write it when the last editor leaves",
      "feedback": "A crash then loses the session, and a client that reconnects mid session has nothing to replay from."
    }
  ]
}
\`\`\`

You do not save the document as a blob on every keystroke. You append operations to an **op log** and periodically write a **snapshot** so a new joiner can load the latest snapshot plus the tail of ops rather than replaying from creation. Undo/redo and history come from the op log. On reconnect after being offline, the client sends its queued local ops and receives the ops it missed (identified by a version/sequence number), then transforms or merges to catch up.

All editors of one document must reach the same collaboration server (or a consistent group) so ordering is coherent, so you **route by document id** to a specific server/shard (sticky, consistent-hashed). Different documents scale out horizontally.

**Interview nuance:** the killer follow-up is offline editing. If a laptop edits offline for an hour and reconnects, you cannot LWW. You must replay/merge the queued ops against everything that happened meanwhile. CRDTs make this natural (merge is commutative); OT requires transforming the whole queued batch against the missed history.

**Recap:** converge concurrent edits with OT (server-ordered, transform indices, memory-lean, Docs-style) or CRDTs (per-character ids, commutative merge, offline/P2P-friendly), broadcast ephemeral presence over WebSocket, persist an op log plus snapshots for replay and reconnect, and route all editors of a document to one server for coherent ordering.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A laptop edits offline for an hour and then reconnects. What has to happen?",
  "options": [
    {
      "label": "Its queued operations merge against the hour it missed",
      "correct": true,
      "feedback": "Right, this is the killer follow-up, and both families answer it at different cost. A CRDT merge is commutative, so the queued ops merge in whatever order they arrive. OT has to transform the whole queued batch against an hour of history it never saw."
    },
    {
      "label": "The server's version wins, since the server is the ordering authority",
      "feedback": "That is last write wins on the document, the disqualifying answer. It throws away an hour of real work."
    },
    {
      "label": "The laptop's version wins, since its operations carry the newest timestamps",
      "feedback": "The same failure pointing the other way. Both sides made real edits, and convergence means preserving both intents, not picking a winner."
    }
  ],
  "reveal": "Convergence is the whole problem: every replica must end byte-for-byte identical while preserving what each person meant, which rules out last write wins on the document. OT transforms an incoming operation against the ops already applied locally, adjusting indices, and leans on a server for a canonical order. CRDTs give every character a unique id so operations commute and any merge order converges, at the cost of per character metadata and tombstone collection. Around either one: WebSocket transport with presence on a lighter, unpersisted channel, an op log plus snapshots for replay and reconnect, and routing by document id so all editors of a document share one ordering."
}
\`\`\`
`.trim()

const yelpNearbyTeach = `
## Why nearby-places is the opposite of Uber matching

Yelp's "nearby places" looks like Uber matching at first glance (both are "find things near me"), and the whole lesson is why it is actually the **opposite** workload. In Uber, the points (drivers) move every few seconds, so writes dominate and you keep the index in memory as overwrites. In Yelp, the points (restaurants, shops, POIs) barely move; a place's location changes essentially never, its hours and rating change rarely. The workload is **read-heavy over a mostly-static dataset**, which flips every design decision toward precomputation, denormalization, and aggressive caching.

Scale assumption: tens of millions of POIs, very high read QPS, queries like "coffee within 2km, open now, sorted by rating and distance." The spatial part is only half the query; the other half is **attribute filtering** (category, open-now, price, minimum rating) and **ranking**.

## The spatial index is a search engine

You still bucket coordinates into cells (geohash, quadtree, or S2), so a radius query hits a cell plus its neighbors. But instead of a bespoke in-memory geo service, the natural home is a **search engine (Elasticsearch/OpenSearch)** with a native \`geo_distance\` filter, because it does spatial filtering, attribute filtering, full-text ("coffee"), and ranking in one query. This is the key architectural difference from Uber: Yelp's index is a search index you can rebuild from source, not a volatile live index.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "A read model you can rebuild, in front of a store that rarely changes",
  "reveal": "all",
  "nodes": [
    {
      "id": "source",
      "label": "Source of truth (Postgres or a document store): places, hours, reviews",
      "kind": "db"
    },
    {
      "id": "pipeline",
      "label": "Update pipeline (place edits and new reviews, a low rate)",
      "kind": "service"
    },
    {
      "id": "es",
      "label": "Elasticsearch read model: geo_distance over cells, attribute filters, text, ranking in one query",
      "kind": "db"
    },
    {
      "id": "query",
      "label": "Query: coffee within 2km, open now",
      "kind": "client"
    },
    {
      "id": "cache",
      "label": "Result cache: popular (cell, filter) pages on generous TTLs",
      "kind": "cache"
    },
    {
      "id": "results",
      "label": "Ranked results: distance, rating, review count, sponsored boost",
      "kind": "client"
    },
    {
      "id": "detail",
      "label": "Place detail in Redis, photos and media on a CDN",
      "kind": "cache"
    }
  ],
  "edges": [
    {
      "from": "source",
      "to": "pipeline",
      "kind": "async",
      "label": "on the rare edit"
    },
    {
      "from": "pipeline",
      "to": "es",
      "kind": "sync",
      "label": "denormalized, and rebuildable from source"
    },
    {
      "from": "query",
      "to": "cache",
      "kind": "sync"
    },
    {
      "from": "cache",
      "to": "es",
      "kind": "sync",
      "label": "on a miss only"
    },
    {
      "from": "es",
      "to": "results",
      "kind": "sync"
    },
    {
      "from": "cache",
      "to": "results",
      "kind": "sync",
      "label": "where the overwhelming majority of reads end"
    },
    {
      "from": "results",
      "to": "detail",
      "kind": "sync",
      "label": "the tapped place"
    }
  ],
  "caption": "Uber's index is volatile because drivers move; this one is a search index you can rebuild, which is what earns the TTLs. The exception is open-now: apply that filter at request time rather than baking it into the cached page."
}
\`\`\`

## Query flow, storage, caching

Query flow: (1) candidate generation by spatial cell/radius; (2) attribute filter: category, open-now (computed from stored hours plus current time), price band, minimum rating; (3) rank by a blend of distance, rating, review count/popularity, and sponsored boost.

Source of truth for places, reviews, and edits lives in a relational or document store. A **denormalized read model** (the ES index) is what queries hit. Place **detail** pages go in a KV cache (Redis). Photos and media sit on a CDN.

Because the underlying data is stable, you cache hard: popular \`(cell, filter)\` result pages and place-detail pages get **generous TTLs** (minutes to hours). A search for "coffee near downtown SF, open now" is asked constantly and its answer barely changes, so it should be served from cache the overwhelming majority of the time. Invalidate on the rare place update rather than expiring everything constantly. Reads scale with replicas (ES read replicas) and CDN edge caching.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Open now is computed from a place's stored hours and the current time. You are caching popular result pages for an hour. What goes wrong?",
  "options": [
    {
      "label": "A closed shop keeps appearing as open until the entry expires",
      "correct": true,
      "feedback": "Right. Every other filter here, category, price band, minimum rating, is a property of the data, so a cached page only goes stale when the data changes. Open now is a property of the clock, so the answer rots on its own with nothing to invalidate it."
    },
    {
      "label": "Nothing, because the hours are stored data and the entry is invalidated whenever a place is edited",
      "feedback": "Invalidation on edit is the right policy for this workload, and it is the wrong tool here: nobody edited the place. The shop closed because the clock moved past its closing time."
    },
    {
      "label": "The ranking drifts during the hour, because new reviews change the ratings it sorted on",
      "feedback": "True and tolerable: an hour old ordering by rating is a slightly stale ordering, not a wrong answer. Claiming a closed shop is open is a wrong answer."
    },
    {
      "label": "The cache key collides, since the current time is not part of the query",
      "feedback": "Nothing collides: every request for that query string is answered from one entry, which is exactly what makes the cache worth having. The problem is that the one entry stops being true."
    }
  ]
}
\`\`\`

That is the one filter that fights the caching policy. Keep open-now evaluation out of the cached artifact (cache the candidate set and apply the hours filter at request time), or give result pages carrying that filter a TTL of minutes rather than hours.

\`\`\`cswidget
{
  "type": "cache-sim",
  "title": "What a small result cache buys, and what open-now costs it",
  "predictPrompt": {
    "question": "Twenty distinct (cell, filter) result pages, one of them asked about half the time, and a cache that holds only eight of them. What hit ratio would you expect?",
    "options": [
      "About 40 percent, matching the 8 of 20 pages it can hold",
      "Well above half, because the popular pages are asked far more often than the rare ones",
      "Near zero until the cache is large enough to hold every page",
      "About 5 percent, since a new query almost always arrives"
    ]
  },
  "workedExample": "The stream is 240 searches over 20 distinct (cell, filter) pages, skewed the way real search traffic is: one page takes about half the requests. A cache holding 8 of those 20 pages serves 153 of the 240 searches, a hit ratio of about 64 percent, and leaves 87 reads for Elasticsearch. Capacity is not what earns that; skew is. Now model the open-now filter by dropping the TTL from 120 ticks to 12, because an answer that depends on the current time cannot be held for hours. The hit ratio falls to about 45 percent, Elasticsearch takes 131 reads instead of 87, and the hot page piles up 5 rebuilds at once because every miss during a rebuild launches another one. Turn coalescing on and that pile-up is capped at 1.",
  "seed": "yelp-nearby",
  "keys": 20,
  "ticks": 240,
  "capacity": 8,
  "ttl": 120,
  "rebuildTicks": 6,
  "caption": "This is why open-now is the filter that fights the caching policy: it is the one attribute whose answer changes without any place being edited, so either it comes out of the cached artifact and is applied at request time, or its pages carry a TTL of minutes."
}
\`\`\`

New reviews, edits, and new places are comparatively low-rate. They update the source of truth, then flow through an indexing pipeline that updates the ES read model and invalidates affected cache entries. You never optimize this path for high throughput because the workload does not have it.

**Interview nuance:** the trap is to over-engineer the write path. If you find yourself building a high-frequency location-write ingestion system or geofencing with constant updates, you have modeled Yelp like Uber and wasted your design budget on throughput the workload never generates. The senior move is to explicitly state "this is read-heavy and mostly static, so I precompute and cache instead of optimizing writes."

**Recap:** nearby-places is read-heavy over a near-static POI set, so serve it from a search engine (geo_distance plus attribute filters plus ranking) fed by a denormalized read model, cache popular result pages and detail pages with generous TTLs invalidated on rare edits, and do not over-build the low-rate write path.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Which component answers coffee within 2km, open now, at least four stars, ranked by rating and distance, in one hop?",
  "options": [
    {
      "label": "The search engine index over a denormalized read model",
      "correct": true,
      "feedback": "Right. The spatial part is only half the query: geo distance, category, open now, price band, minimum rating and the ranking all resolve in a single pass over one index. It is that combination, not the geo filter alone, that makes a search engine the natural home."
    },
    {
      "label": "The relational source of truth, with a spatial index added to the places table",
      "feedback": "It can do the geo part, but multi attribute filtering, text and ranking in a single query is what the search engine is for, and you do not want that load on the system of record."
    },
    {
      "label": "A Redis geo index holding every place, refreshed on each read",
      "feedback": "Redis geo commands do proximity, not category, open now, price band and ranked results. Refreshing on read also throws away the caching this workload lives on."
    }
  ],
  "reveal": "This is Uber inverted, and naming the inversion is the answer. The points barely move, so the index is a search index you can rebuild from the source of truth rather than a volatile live one, fed by a low rate indexing pipeline. Queries are candidate generation by cell or radius, then attribute filtering, then ranking on distance, rating, popularity and sponsorship. Because the data is stable you cache hard, with generous TTLs on popular result pages and detail pages, invalidated on the rare edit. The trap is spending your design budget on a write path this workload does not have."
}
\`\`\`
`.trim()

const distributedCacheTeach = `
## Three things: placement, eviction, hot keys/stampedes

A distributed cache is the workhorse that sits in front of your database and absorbs the read load that would otherwise crush it. The interview tests three things: how you spread keys across nodes, how you evict when memory fills, and how you survive a hot key or a cache stampede.

## Placement: consistent hashing

The naive approach is \`node = hash(key) % N\`. It works until you add or remove a node, at which point almost every key maps somewhere new and your hit rate collapses to near zero while the whole fleet stampedes the database. Consistent hashing fixes this: map both keys and nodes onto a fixed ring (say a 2^32 space), and a key belongs to the first node clockwise from its hash. Adding a node only steals keys from its immediate neighbor, so only about 1/N of keys move. Raw consistent hashing gives lumpy load because node positions are random, so use virtual nodes: give each physical node 100 to 200 points on the ring. Now load evens out and, when a node dies, its keys spread across many survivors instead of dumping onto one neighbor.

\`\`\`cswidget
{
  "type": "hash-ring",
  "title": "The cache fleet remap, live",
  "predictPrompt": {
    "question": "Your 4-node cache fleet loses a node under hash mod N placement. What happens to the hit rate?",
    "options": [
      "Dips by roughly that node's share",
      "Collapses fleet-wide",
      "Nothing changes"
    ]
  },
  "workedExample": "In mod-N mode, remove a node and read the remap: most keys now live somewhere new, so almost every request misses and the fleet stampedes the database. Switch to the ring and repeat: only about 1/N move. Then turn on virtual nodes and remove a node again to spread the dead node's load across many survivors instead of one neighbor.",
  "initialNodes": 4,
  "maxNodes": 7,
  "keys": 48,
  "initialMode": "modulo",
  "vnodeFactor": 16
}
\`\`\`

**Interview nuance:** if you say "hash mod N" and do not immediately catch that adding a node reshuffles the world, that is a red flag. Lead with consistent hashing plus virtual nodes.

## Eviction and caching patterns

You cannot hold everything, so pick a policy. LRU (least recently used) is the default and fits most workloads because recency predicts reuse. LFU (least frequently used) beats LRU when a small set of keys is popular over a long window and you do not want a scan to evict them. TTL-based expiry is orthogonal and almost always on too. Redis actually samples a handful of keys and evicts the best candidate rather than maintaining a perfect LRU list, trading exactness for O(1) writes.

Cache-aside (the app reads cache, on miss reads the DB and populates the cache) is the common default and keeps the cache out of the write path. Write-through writes cache and DB together for freshness at the cost of write latency. Write-back writes cache first and flushes to the DB asynchronously for speed, at the risk of data loss on crash.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A very popular key's TTL lapses, and ten thousand concurrent requests miss on it in the same instant. What fixes this specific failure?",
  "options": [
    {
      "label": "Request coalescing so one in flight fetch serves all the waiters, plus jittered TTLs so keys do not expire together",
      "correct": true,
      "feedback": "Right. This is a stampede, and the fix is to collapse the concurrent misses into one database read and to stop keys from expiring in lockstep. Serving stale while revalidating does the same job."
    },
    {
      "label": "Raise the TTL so the key expires far less often",
      "feedback": "That makes the event rarer without making it survivable, and the stampede is just as large when it finally happens."
    },
    {
      "label": "Add more cache nodes so the missing requests spread across the fleet",
      "feedback": "The key lives on one node either way, and the misses all fall through to the same database. More cache capacity does not help a key that is not there."
    },
    {
      "label": "Switch eviction from LRU to LFU so a popular key is never evicted",
      "feedback": "LFU does protect a popular key against eviction pressure, which is a different failure. This key was not evicted, its TTL expired, and every policy allows that."
    }
  ]
}
\`\`\`

## Stampedes and hot keys

A cache stampede happens when a hot key expires and thousands of concurrent requests all miss and hit the DB at once. Fix it with request coalescing (a single in-flight fetch per key, others wait for its result), a short randomized TTL jitter so keys do not all expire together, or serving stale-while-revalidate. A hot key is a single key so popular it saturates one node's CPU or network. Consistent hashing alone does not help because it is one key on one node, so replicate the hot entry across several nodes and randomize which replica a client reads, or add a small local in-process cache in front of the distributed tier.

Replication gives availability: each shard has a primary and one or more replicas, with async replication for speed (and a small window of lost writes on failover) or sync for safety. On primary failure a sentinel (a small watchdog process whose only job is to notice a dead primary) or the cluster's own gossip promotes a replica. Gossip here means nodes periodically telling a few random peers what they believe about who is alive, so news of a failure spreads through the cluster without anyone appointing a central coordinator.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "One GET, and what happens when it misses",
  "reveal": "all",
  "nodes": [
    {
      "id": "client",
      "label": "Client: GET k",
      "kind": "client"
    },
    {
      "id": "ring",
      "label": "Consistent hash ring (100 to 200 virtual nodes per physical node)",
      "kind": "service"
    },
    {
      "id": "n3",
      "label": "Node N3: the first node clockwise from hash(k)",
      "kind": "cache"
    },
    {
      "id": "n5",
      "label": "Node N5: hot-key replica",
      "kind": "cache"
    },
    {
      "id": "n7",
      "label": "Node N7: hot-key replica",
      "kind": "cache"
    },
    {
      "id": "coalesce",
      "label": "Request coalescing: one in-flight fetch per key, the rest wait for it",
      "kind": "service"
    },
    {
      "id": "db",
      "label": "Database",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "ring",
      "kind": "sync",
      "label": "hash(k), never hash mod N"
    },
    {
      "from": "ring",
      "to": "n3",
      "kind": "sync",
      "label": "the owner"
    },
    {
      "from": "ring",
      "to": "n5",
      "kind": "sync",
      "label": "hot key: the client picks a replica at random"
    },
    {
      "from": "ring",
      "to": "n7",
      "kind": "sync"
    },
    {
      "from": "n3",
      "to": "coalesce",
      "kind": "sync",
      "label": "miss"
    },
    {
      "from": "coalesce",
      "to": "db",
      "kind": "sync",
      "label": "one read, however many waiters"
    },
    {
      "from": "db",
      "to": "n3",
      "kind": "feedback",
      "label": "SET k with a jittered TTL"
    }
  ],
  "caption": "Consistent hashing spreads keys; it does nothing for a single hot key, because that is one key on one node. Replication answers the hot key, coalescing plus TTL jitter answers the stampede."
}
\`\`\`

**Recap:** place keys with consistent hashing plus virtual nodes (never hash mod N), evict with LRU or LFU plus TTL, choose cache-aside by default, and defend hot keys with replication and stampedes with coalescing plus TTL jitter.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each failure by whether consistent hashing with virtual nodes is the fix.",
  "buckets": [
    "Consistent hashing plus virtual nodes fixes it",
    "Needs a different mechanism"
  ],
  "items": [
    {
      "label": "One physical node owning twice its share of the key space",
      "bucket": "Consistent hashing plus virtual nodes fixes it",
      "feedback": "This is what virtual nodes are for. Raw ring positions are random and come out lumpy; 100 to 200 points per physical node average that away."
    },
    {
      "label": "A dead node's whole key range landing on the next node clockwise",
      "bucket": "Consistent hashing plus virtual nodes fixes it",
      "feedback": "That is what happens with one point per node. With virtual nodes the dead node's points are scattered around the ring, so its load spreads over many survivors instead of one."
    },
    {
      "label": "One key so popular it saturates a single node's CPU and network",
      "bucket": "Needs a different mechanism",
      "feedback": "One key hashes to one point on the ring no matter how good the placement is. Replicate that entry across several nodes and read a random one, or add a small in process cache in front."
    },
    {
      "label": "Ten thousand requests missing at once when a hot key's TTL lapses",
      "bucket": "Needs a different mechanism",
      "feedback": "Placement is irrelevant to a stampede. Coalesce the in flight fetch, jitter the TTLs, or serve stale while revalidating."
    },
    {
      "label": "A scan of cold keys evicting the small set that everything reads",
      "bucket": "Needs a different mechanism",
      "feedback": "This is an eviction policy question. LRU treats the scan as recent and throws the popular set out; LFU keeps what is read often, which is exactly the case it beats LRU on."
    },
    {
      "label": "A node dying while the keys it held still have to be served",
      "bucket": "Needs a different mechanism",
      "feedback": "The ring decides where those keys go next, and it holds no data. Serving them without a trip to the database needs a replica per shard, promoted by a sentinel or by cluster gossip."
    }
  ],
  "reveal": "Three questions, three answers. Placement is consistent hashing with virtual nodes, never hash mod N, because mod N reshuffles the world on any membership change and stampedes the database. Eviction is LRU by default, LFU when a small popular set must survive a scan, with TTL almost always on as well, and Redis samples rather than maintaining exact recency so writes stay O(1). Survival is per failure: replicate a hot key and read a random replica, coalesce plus jitter against a stampede, and keep primary and replicas per shard so a failover is a promotion rather than an outage."
}
\`\`\`
`.trim()

const keyValueStoreTeach = `
## The Dynamo lineage: scale by trading away single-machine transactions

A distributed key-value store is the Dynamo-lineage system (DynamoDB, Cassandra, Riak) that gives you horizontal scale and no single point of failure by trading away single-machine transactions. The interview tests four internals: partitioning, replication and quorums, conflict resolution, and the write path (LSM).

## Partitioning and quorums

Partitioning uses consistent hashing again. Keys map onto a ring, each node owns a range, and a replication factor N means each key is stored on the N nodes clockwise from its position (the preference list). Virtual nodes even out the load.

Replication and quorums are the heart. With N replicas, a write is acknowledged after W replicas confirm and a read waits for R replicas to respond. The tunable rule is: if R + W > N, a read quorum and a write quorum must overlap in at least one node, so a read is guaranteed to see the latest acknowledged write. Common settings: N=3, W=2, R=2 gives strong-ish reads with tolerance for one node down. W=1 is fast writes but risky; R=1 is fast reads that may be stale.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You set N=3, W=2, R=2, so any read quorum overlaps any write quorum. Have you made the store linearizable?",
  "options": [
    {
      "label": "No: overlap buys freshness, not a single order over all operations",
      "correct": true,
      "feedback": "Right, and saying it this precisely is the seniority signal. Overlap guarantees a value at least as new as the last acknowledged write, and says nothing about concurrent writes, read-repair timing or sloppy quorums, so anomalies remain. Quorum overlap is a freshness property, not a global order."
    },
    {
      "label": "Yes: an overlapping node is guaranteed to hold the latest write, which is what linearizability means",
      "feedback": "Linearizability is a total order over every operation, not a guarantee about one node's copy. Two concurrent writes have no acknowledged winner for the overlap to reveal."
    },
    {
      "label": "Yes, provided the replicas keep their clocks synchronized with NTP",
      "feedback": "Timestamps are how last write wins picks a winner, and clock skew is one of its failure modes. No amount of clock discipline turns quorum overlap into consensus."
    },
    {
      "label": "No, but raising R and W to 3 would, since then every replica participates in both",
      "feedback": "Reading and writing all replicas maximizes freshness and destroys availability, and it still does not order two concurrent writes. For a true global order you need Paxos or Raft."
    }
  ]
}
\`\`\`

**Interview nuance:** the classic trap is claiming R + W > N gives linearizability. It does not. It guarantees you read a value at least as new as the last acknowledged write on the overlapping node, but concurrent writes, read-repair timing, and sloppy quorums (hinted handoff writing to fallback nodes) mean you can still see anomalies. Say "quorum overlap gives read-your-writes-ish freshness, not linearizability; for true linearizability you need consensus like Paxos or Raft."

## Conflicts and reconciliation

Conflicts happen because two clients can write the same key on different replicas during a partition. Resolution options: last-write-wins (LWW) by timestamp is simple but silently drops one write and is vulnerable to clock skew. Vector clocks track causality so you can detect true concurrency and either merge or hand both versions (siblings) to the application. Cassandra uses LWW; Dynamo used vector clocks. Replicas that drift are reconciled two ways: read-repair (on a read, if replicas disagree, push the newest to the stale ones) and anti-entropy using Merkle trees (nodes exchange hash trees of their ranges and only sync the differing subtrees, avoiding a full scan).

\`\`\`cswidget
{
  "type": "partition-sim",
  "title": "Concurrent writes to one key: LWW vs vector clocks",
  "predictPrompt": {
    "question": "During the partition, side A accepts city = Detroit while side B accepts city = Ann Arbor for the same key. When the link heals, what does last-write-wins by timestamp do with these two writes?",
    "options": [
      "It keeps both values as siblings and hands them to the application",
      "It keeps whichever write carries the later timestamp and silently drops the other",
      "It rejects both writes and asks the clients to retry",
      "It blocks reads on that key until an operator resolves the conflict"
    ]
  },
  "workedExample": "Cut the link and both replicas keep accepting writes, the availability choice a Dynamo-style store makes: one client sets the city to Detroit on side A while another sets it to Ann Arbor on side B, and neither replica knows about the other write. Heal the partition and compare the strategies. Last-write-wins by timestamp keeps whichever write happens to carry the later timestamp and silently drops the other, and clock skew between replicas can make the dropped write the one the user actually intended. A vector clock instead tracks causality: neither write descends from the other, so this is true concurrency, and the store hands both versions back as siblings for the application to merge or choose. That is the exact tradeoff in the prose above: Cassandra accepts the simple silent resolution, Dynamo surfaces siblings so no write is lost without the application deciding.",
  "kind": "register",
  "writes": [
    {
      "side": "A",
      "value": "Detroit",
      "label": "Client 1 sets city = Detroit on side A"
    },
    {
      "side": "B",
      "value": "Ann Arbor",
      "label": "Client 2 sets city = Ann Arbor on side B"
    }
  ],
  "strategies": [
    "lww",
    "version-vector"
  ],
  "caption": "Quorum overlap cannot save you here: these writes are concurrent, so the store must either drop one (LWW) or surface both (siblings). Read-repair then pushes the resolved value to stale replicas."
}
\`\`\`

## The LSM write path

A write appends to a commit log for durability, then updates an in-memory sorted structure (memtable). When the memtable fills, it flushes to an immutable sorted file on disk (SSTable). Every write is therefore sequential and fast, and nothing is ever updated in place.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An LSM write only appends to a commit log and updates an in-memory memtable. Where does the cost reappear?",
  "options": [
    {
      "label": "On reads, which now have several places to look for one key",
      "correct": true,
      "feedback": "Right. Sequential writes are bought by scattering a key's history across the memtable and a pile of immutable SSTables, so a read may have to consider all of them. Two mechanisms keep that bounded: a bloom filter per SSTable, which skips files that cannot hold the key, and background compaction, which merges files and drops tombstones."
    },
    {
      "label": "Nowhere: the memtable answers reads, because it holds the working set",
      "feedback": "The memtable is bounded and flushes when it fills, so most data lives in immutable SSTables that a read has to consider."
    },
    {
      "label": "On writes: the commit log has to be read back before each append",
      "feedback": "The commit log is append only and is read only during crash recovery. Keeping writes sequential is the entire point of the structure."
    }
  ]
}
\`\`\`

Reads may check several SSTables, so a bloom filter per SSTable skips ones that cannot contain the key. Background compaction merges SSTables, drops tombstones (deletes), and keeps read amplification bounded.

Membership uses gossip: nodes periodically exchange state so the cluster learns of joins and failures without a central coordinator. Hinted handoff keeps writes available during a brief node outage: a neighbor accepts the write with a hint and replays it when the owner returns.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "A write down the preference list, and where it lands on disk",
  "reveal": "all",
  "nodes": [
    {
      "id": "client",
      "label": "Client: write k=v",
      "kind": "client"
    },
    {
      "id": "coord",
      "label": "Coordinator (any node): forwards to the preference list, acks after W replicas confirm",
      "kind": "service"
    },
    {
      "id": "n1",
      "label": "Replica N1",
      "kind": "db"
    },
    {
      "id": "n2",
      "label": "Replica N2",
      "kind": "db"
    },
    {
      "id": "n3",
      "label": "Replica N3",
      "kind": "db"
    },
    {
      "id": "log",
      "label": "Commit log (append-only, for durability)",
      "kind": "db"
    },
    {
      "id": "memtable",
      "label": "Memtable (in memory, sorted)",
      "kind": "cache"
    },
    {
      "id": "sstable",
      "label": "SSTable: immutable, sorted, one bloom filter per file",
      "kind": "db"
    },
    {
      "id": "read",
      "label": "Read: waits for R replicas, and R + W > N forces the quorums to overlap",
      "kind": "service"
    },
    {
      "id": "repair",
      "label": "Read repair, plus Merkle-tree anti-entropy between nodes",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "coord",
      "kind": "sync"
    },
    {
      "from": "coord",
      "to": "n1",
      "kind": "sync",
      "label": "N replicas clockwise on the ring"
    },
    {
      "from": "coord",
      "to": "n2",
      "kind": "sync"
    },
    {
      "from": "coord",
      "to": "n3",
      "kind": "sync"
    },
    {
      "from": "n1",
      "to": "log",
      "kind": "sync",
      "label": "every write is a sequential append"
    },
    {
      "from": "log",
      "to": "memtable",
      "kind": "sync"
    },
    {
      "from": "memtable",
      "to": "sstable",
      "kind": "async",
      "label": "flush when it fills; nothing is updated in place"
    },
    {
      "from": "n1",
      "to": "read",
      "kind": "sync",
      "label": "R responses, not all N"
    },
    {
      "from": "n2",
      "to": "read",
      "kind": "sync"
    },
    {
      "from": "n3",
      "to": "read",
      "kind": "sync"
    },
    {
      "from": "read",
      "to": "repair",
      "kind": "async",
      "label": "replicas disagree: push the newest to the stale ones"
    }
  ],
  "caption": "Quorum overlap buys freshness, not linearizability: concurrent writes, read-repair timing and sloppy quorums still allow anomalies, and true linearizability needs consensus."
}
\`\`\`

**Recap:** partition with consistent hashing and replication factor N, tune consistency with R + W > N (which is freshness, not linearizability), resolve conflicts with vector clocks or LWW plus read-repair and Merkle anti-entropy, and store writes in an LSM (commit log, memtable, SSTable, compaction).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Pick the sentence you would actually say about tuning N, R and W.",
  "options": [
    {
      "label": "Quorum overlap buys freshness; a global order needs consensus",
      "correct": true,
      "feedback": "Right. It concedes exactly what quorums cannot do, freshness relative to the last acknowledged write rather than a total order over operations, and it names what would buy the order: consensus such as Paxos or Raft. That pairing is what the interviewer is listening for."
    },
    {
      "label": "R plus W greater than N gives linearizability without paying for consensus",
      "feedback": "This is the classic trap. Overlap is not a total order, and stating it as one invites the follow-up that ends the round."
    },
    {
      "label": "W equal to 1 with R equal to N is safest, since every read consults every replica",
      "feedback": "Reading all replicas surfaces the newest value they hold, but W equal to 1 means one acknowledged replica can die before replicating, so the write you were relying on may exist nowhere."
    }
  ],
  "reveal": "Four internals, and the answer touches all four. Partitioning is consistent hashing with virtual nodes, with a replication factor N defining each key's preference list. Consistency is tunable through R and W, which buy freshness, not linearizability. Conflicts are inevitable because both sides of a partition accept writes, so you either take last write wins and silently drop one, or track causality with vector clocks and hand back siblings, then reconcile drift with read-repair and Merkle tree anti-entropy. Writes go through an LSM: commit log, memtable, SSTable flush, bloom filters and compaction, with gossip membership and hinted handoff keeping the cluster available."
}
\`\`\`

**Sources:** [Dynamo, SOSP 2007](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf) · [DynamoDB internals, USENIX ATC 22](https://www.usenix.org/conference/atc22/presentation/elhemali) · [DynamoDB partition key design](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html)
`.trim()

const objectStoreS3Teach = `
## A durability-engineering problem

An object store (S3, GCS, Azure Blob) holds arbitrary blobs keyed by name, in flat buckets, at exabyte scale, with the headline promise of 11 nines of durability. The interview tests how you achieve that durability cheaply (erasure coding), how the metadata layer scales, and the consistency and read semantics (multipart, range GET). It is a durability-engineering problem more than a throughput one.

## Erasure coding

Durability drives cost. Full replication (store 3 copies) gives durability and simple reads but costs 3x storage. Erasure coding gives the same or better durability for far less overhead. Split an object into k data shards, compute m parity shards (Reed-Solomon), and store all k + m shards on different disks, racks, or AZs. Any k of the k + m shards reconstruct the object, so you tolerate m simultaneous failures. A common scheme is 10 + 4: 40% overhead to survive any 4 losses, versus 200% overhead for 3-way replication with weaker tolerance. The tradeoff: erasure coding adds CPU (encode on write, reconstruct on degraded read) and read amplification when a shard is missing, so hot small objects sometimes still use replication and large cold objects use erasure coding.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Erasure coding overhead vs 3x replication",
  "predictPrompt": {
    "question": "Keep 4 parity shards but widen the stripe from 10 to 20 data shards. What happens to the storage overhead multiplier?",
    "options": [
      "It doubles to 2.8x",
      "It stays at 1.4x",
      "It falls to 1.2x",
      "It rises to 1.8x"
    ]
  },
  "workedExample": "At the initial 10 data + 4 parity shards you store 14 shards for every 10 shards of data, a 1.4x multiplier, while surviving any 4 simultaneous shard losses; 3-way replication costs 3.0x and dies after just 2 lost copies. Widen the stripe to 20 data shards and overhead falls to 1.2x with the same 4-loss tolerance, because the fixed parity is amortized over more data. Then ask what the wider stripe costs at reconstruction time: rebuilding one lost shard now reads 20 survivors instead of 10.",
  "inputs": [
    {
      "kind": "slider",
      "id": "data_shards",
      "label": "Data shards (k)",
      "min": 4,
      "max": 20,
      "scale": "linear",
      "step": 1,
      "initial": 10,
      "unit": "shards"
    },
    {
      "kind": "slider",
      "id": "parity_shards",
      "label": "Parity shards (m)",
      "min": 1,
      "max": 6,
      "scale": "linear",
      "step": 1,
      "initial": 4,
      "unit": "shards"
    }
  ],
  "outputs": [
    {
      "id": "overhead_multiplier",
      "label": "Storage overhead multiplier",
      "expr": "(data_shards + parity_shards) / data_shards",
      "format": "number",
      "unit": "x",
      "sparkline": {
        "over": "data_shards"
      }
    },
    {
      "id": "losses_survived",
      "label": "Simultaneous shard losses survived",
      "expr": "parity_shards",
      "format": "number",
      "unit": "shards"
    }
  ],
  "caption": "For comparison, 3-way replication is a 3.0x multiplier and survives only 2 lost copies."
}
\`\`\`

**Interview nuance:** if you say "just keep 3 copies everywhere," name erasure coding immediately as the cost-saver and quantify it (roughly 1.4x vs 3x). Not knowing erasure coding is the tell that separates junior from senior on this problem.

## The metadata service

The blob data is easy (write shards to storage nodes), but you need a massive index mapping bucket + key to the shard locations and object metadata (size, etag, version, ACL). At trillions of objects this index cannot be one database. Partition it: shard the key space (often by a hash of bucket + key, or by key-range for prefix listing), store it in a horizontally scalable KV store or a sharded and replicated database, and cache hot metadata. Listing a bucket with billions of keys efficiently requires a sorted, range-partitioned index so prefix scans do not touch every shard.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "S3 promises strong read-after-write consistency, yet an object's bytes are spread over k plus m shards on many disks. Where does the guarantee come from?",
  "options": [
    {
      "label": "From the metadata index, which is the point of truth",
      "correct": true,
      "feedback": "Right. Readers find an object only through the index, so the write is not acknowledged until the index entry naming the new shards is durable and visible. Making the index commit the acknowledgement point is what makes a new version appear atomically."
    },
    {
      "label": "From writing all k plus m shards synchronously before acknowledging",
      "feedback": "The shards are durable before the ack, but durability is not visibility. Until the index points at them, no reader can find them."
    },
    {
      "label": "From a read quorum across the shard holders on every GET",
      "feedback": "A GET reads only the shards it needs for the requested bytes. What orders the new version ahead of the old one is the metadata commit, not a vote."
    }
  ]
}
\`\`\`

## Consistency and large objects

S3 now offers strong read-after-write consistency for new objects and overwrites, achieved by making the metadata commit the point of truth (the write is not acknowledged until the index update is durable and visible). Versioning keeps old versions instead of overwriting, so a PUT to an existing key writes a new version and the index points at the latest.

Multipart upload lets a client split a large object into parts, upload them in parallel (and retry individual failed parts), and then issue a complete call that assembles them, which is how you upload terabytes reliably. Range GET lets a reader fetch bytes [start, end], essential for video seeking and resumable downloads; the store reads only the shards covering that range.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Every object is checksummed and stored as k data plus m parity shards across racks. Is durability now settled?",
  "options": [
    {
      "label": "No: durability is a maintenance process, not a write property",
      "correct": true,
      "feedback": "Right. Disks fail and bits rot over years, so the surviving shard count only ever falls unless something pushes it back up. A scrubber has to keep detecting bad or missing shards and reconstructing them from the survivors, or the object eventually drifts past m and is gone."
    },
    {
      "label": "Yes: the code tolerates m simultaneous losses, so the object survives",
      "feedback": "It tolerates m losses at any one moment. Nothing stops a fourth and fifth disk from failing over the following months if the first three were never rebuilt."
    },
    {
      "label": "Yes, because spreading shards across racks and availability zones decorrelates the failures",
      "feedback": "Spreading makes simultaneous loss unlikely, which is necessary and not sufficient. Without reconstruction the surviving shard count only ever falls."
    }
  ]
}
\`\`\`

Background health: every shard is checksummed on write and periodically scrubbed. A scrubber detects bit rot or a failed disk, reconstructs the lost shards from the survivors, and rebalances data when nodes are added or removed, which is how durability is maintained over years, not just at write time. Lifecycle policies tier cold objects to cheaper storage (S3 to Glacier).

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Erasure coding on the way in, a range read on the way out",
  "reveal": "all",
  "nodes": [
    {
      "id": "put",
      "label": "PUT object",
      "kind": "client"
    },
    {
      "id": "api",
      "label": "Storage API (stateless front door)",
      "kind": "service"
    },
    {
      "id": "coder",
      "label": "Erasure coder: k data shards plus m parity (Reed-Solomon), 10 + 4 costs 40 percent overhead",
      "kind": "service"
    },
    {
      "id": "placement",
      "label": "Placement across different disks, racks and availability zones",
      "kind": "service"
    },
    {
      "id": "shards",
      "label": "Shard stores: any k of the k + m shards reconstruct the object",
      "kind": "db"
    },
    {
      "id": "meta",
      "label": "Metadata store: bucket plus key to shard map, range-partitioned so a prefix listing does not touch every shard",
      "kind": "db"
    },
    {
      "id": "get",
      "label": "GET with a byte range",
      "kind": "client"
    },
    {
      "id": "reader",
      "label": "Range read: only the shards covering the range, reconstructing if one is missing",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "put",
      "to": "api",
      "kind": "sync"
    },
    {
      "from": "api",
      "to": "coder",
      "kind": "sync"
    },
    {
      "from": "coder",
      "to": "placement",
      "kind": "sync",
      "label": "k + m shards"
    },
    {
      "from": "placement",
      "to": "shards",
      "kind": "sync"
    },
    {
      "from": "placement",
      "to": "meta",
      "kind": "sync",
      "label": "commit the shard map last"
    },
    {
      "from": "get",
      "to": "reader",
      "kind": "sync"
    },
    {
      "from": "meta",
      "to": "reader",
      "kind": "sync",
      "label": "where the shards are"
    },
    {
      "from": "shards",
      "to": "reader",
      "kind": "sync",
      "label": "read amplification when a shard is gone"
    }
  ],
  "caption": "Three-way replication costs 200 percent overhead and tolerates fewer losses than 10 + 4 does at 40 percent. The price of erasure coding is CPU on write and a degraded read when a shard is missing."
}
\`\`\`

**Recap:** hit 11 nines with erasure coding (k + m Reed-Solomon, roughly 1.4x overhead) instead of 3x replication, scale the metadata index by partitioning bucket+key across a KV store, give strong read-after-write via a durable metadata commit, support multipart upload and range GET, and maintain durability with checksums, scrubbing, and reconstruction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Erasure coding is the default for the bulk of an exabyte catalog. Where does plain three-copy replication still win?",
  "options": [
    {
      "label": "On hot small objects, where a read is one copy and no reconstruction",
      "correct": true,
      "feedback": "Right. Erasure coding is paid for in CPU on write and in read amplification whenever a shard is missing, since a degraded read has to fetch k survivors and reconstruct. A replicated read takes any single whole copy, so the objects you serve constantly and cheaply are the ones that keep it."
    },
    {
      "label": "Nowhere: once the code is implemented, erasure coding is strictly cheaper",
      "feedback": "Cheaper in storage, yes, roughly 1.4x against 3x. It is not free: you pay encode CPU on every write and reconstruction work on every degraded read, which is a bad trade for a small object served constantly."
    },
    {
      "label": "On the coldest archive tier, where nobody notices a slow degraded read",
      "feedback": "Backwards. Cold bulk data is where the storage multiplier dominates and latency does not, which is exactly the case erasure coding was made for."
    },
    {
      "label": "On objects that must survive more than m simultaneous shard losses",
      "feedback": "Raise m and the code survives more losses at a little more overhead. Three copies tolerate only two losses, so replication is the weaker option on that axis, not the stronger one."
    }
  ],
  "reveal": "This is a durability engineering problem, and cost is the axis. Erasure coding stores k data plus m parity shards so any k reconstruct the object, giving more tolerance than 3x replication at roughly 1.4x overhead, paid for in encode CPU and degraded read amplification. The metadata index is the other half of the system: bucket plus key partitioned across a scalable store, sorted and range partitioned so prefix listing does not touch every shard, and committed durably before the ack, which is where strong read-after-write comes from. Multipart upload and range GET make huge objects practical, and checksums plus scrubbing plus reconstruction keep the eleven nines true over years."
}
\`\`\`

**Sources:** [S3 strong read-after-write consistency](https://aws.amazon.com/blogs/aws/amazon-s3-update-strong-read-after-write-consistency/) · [S3 storage classes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/storage-class-intro.html) · [Amazon S3 user guide](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html)
`.trim()

const messageQueueTeach = `
## The backbone of async systems

A distributed log (Kafka, Pulsar, Kinesis) is the backbone of async systems: producers append events, consumers read them at their own pace, and the log decouples the two. The interview tests the log abstraction, delivery semantics (the famous exactly-once question), and how consumers scale.

## The append-only log

The core data structure is an append-only commit log. A topic is split into partitions, and each partition is an ordered, immutable sequence of messages identified by a monotonically increasing offset. Ordering is guaranteed only within a partition, not across the topic, which is the key constraint: if you need messages for a given user in order, you must route them all to the same partition (partition by user id). This is what lets Kafka scale, because different partitions live on different brokers and are read and written in parallel.

Durability comes from replication. Each partition has a leader and followers; the leader takes writes and followers replicate. The in-sync replicas (ISR) are those caught up to the leader. A producer's \`acks\` setting controls durability: \`acks=1\` acks after the leader writes (fast, can lose data if the leader dies before replication), \`acks=all\` acks only after all ISR replicas have the message (durable, higher latency). On leader failure a follower in the ISR is elected leader. Data is retained by time or size, or compacted (keep only the latest value per key) for changelog topics.

## Delivery semantics

At-most-once means a message may be lost but never redelivered (fire and forget, no retries). At-least-once means every message is delivered but may be duplicated (retry on failure, ack after processing), which is the pragmatic default.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A candidate says: we will use exactly-once delivery, so a consumer never sees a duplicate. What is the correct framing?",
  "options": [
    {
      "label": "At-least-once delivery plus idempotent consumers",
      "correct": true,
      "feedback": "Right. Delivery over a network cannot be exactly once, so the guarantee moves into processing: the consumer dedupes on a message id or an idempotency key, and reprocessing a duplicate has no effect. That pairing is what people mean when they say exactly-once processing."
    },
    {
      "label": "At-most-once delivery, which is the only setting that truly prevents duplicates",
      "feedback": "It does prevent duplicates, by losing messages instead. That is a different guarantee and almost never the one a business wants."
    },
    {
      "label": "Kafka does offer exactly-once delivery, so the claim stands",
      "feedback": "Kafka's exactly-once is idempotent producers, which drop duplicate appends by producer id and sequence number, plus transactions tying the consume-process-produce cycle to an atomic offset commit. The delivery underneath is still at-least-once."
    }
  ]
}
\`\`\`

Exactly-once is the hard one, and the crucial nuance is that exactly-once delivery over a network is impossible; what systems provide is exactly-once processing.

**Interview nuance:** if you claim "exactly-once delivery," expect a challenge. The correct framing: we get at-least-once delivery from the broker plus idempotent consumers, meaning processing the same message twice leaves the same result as processing it once (dedupe on a message id or use an idempotency key, which [Level 1 works through in full](/learn/system-design/foundations/sd-l1-idempotency-retries)), so that reprocessing a duplicate has no effect. Kafka's "exactly-once" is at-least-once delivery combined with idempotent producers (a producer id plus sequence number so the broker drops duplicate appends) and transactional writes that tie the consume-process-produce cycle to an atomic offset commit.

## Consumer scaling

Consumer groups: each partition is assigned to exactly one consumer in a group, so parallelism is capped at the partition count. Consumers track their position with committed offsets. When a consumer joins or dies, the group rebalances partition assignments. Two subtleties: commit the offset after processing (at-least-once) not before (which would be at-most-once and lose messages on crash), and backpressure is natural because a slow consumer just lags (its offset falls behind) rather than dropping data. A poison message that keeps failing goes to a dead-letter topic after N retries so it does not block the partition.

## Batching is the latency-throughput dial

Producers batch messages to trade latency for throughput. A producer can send each message the instant your code hands it over, or it can wait a few milliseconds to collect more and send them as one request. Waiting costs every message in the batch that much delay, and it buys throughput, because the fixed per-request cost (a network round trip, a request header, a disk flush on the broker) is now split across the whole batch instead of paid once per message.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Messages per batch", "Added producer latency", "Broker throughput", "What the change bought"],
  "rows": [
    ["1 (batching off)", "0 ms", "~20K msgs/sec", "Baseline: every message pays its own round trip and header"],
    ["10", "~1 ms", "~150K msgs/sec", "One round trip carries ten messages, so the fixed cost is split ten ways"],
    ["100", "~5 ms", "~600K msgs/sec", "Roughly 30x the throughput for 5 ms of delay: the usual sweet spot"],
    ["1,000", "~50 ms", "~900K msgs/sec", "Ten times the wait for about 1.5x more throughput: the curve has flattened"]
  ],
  "highlightCols": ["Added producer latency", "Broker throughput"],
  "caption": "Illustrative figures for one broker and small messages; the shape is the point. Throughput climbs fast at first and then flattens, while the latency you pay keeps growing linearly, which is why batching is tuned to a latency budget rather than turned up to the maximum. A payments event stream might cap the wait at 1 ms; a log pipeline nobody reads in real time happily waits 100 ms."
}
\`\`\`

\`\`\`
producer --partition by key--> topic P0 [m0 m1 m2 ...]  (leader + ISR followers)
                               topic P1 [n0 n1 n2 ...]
consumer group G: P0 -> C1, P1 -> C2   (one partition per consumer)
   process msg -> commit offset  (at-least-once) ; dedupe by id -> exactly-once processing
\`\`\`

\`\`\`cswidget
{
  "type": "steps",
  "title": "Consumer group G as consumers and partitions come and go",
  "frames": [
    {
      "note": "Two partitions, two consumers. Each partition is assigned to exactly one consumer in the group, so both have work, and every message routed to P0 is processed in offset order.",
      "rows": [
        {
          "label": "P0",
          "cells": [
            {
              "text": "m0"
            },
            {
              "text": "m1"
            },
            {
              "text": "m2"
            }
          ]
        },
        {
          "label": "P1",
          "cells": [
            {
              "text": "n0"
            },
            {
              "text": "n1"
            },
            {
              "text": "n2"
            }
          ]
        },
        {
          "label": "group G",
          "cells": [
            {
              "text": "C1 reads P0"
            },
            {
              "text": "C2 reads P1"
            }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "A third consumer joins group G and the topic still has two partitions. What does C3 do?",
        "options": [
          "Takes a share of both partitions, so throughput rises by half",
          "Sits idle, because a partition goes to exactly one consumer in a group",
          "Takes over P1, and C2 becomes its standby",
          "Splits P0 by key, so C1 and C3 both read it"
        ]
      },
      "note": "C3 sits idle. Parallelism inside a consumer group is capped by the partition count, so a consumer beyond that count is spare capacity for the next rebalance, not extra throughput.",
      "rows": [
        {
          "label": "P0",
          "cells": [
            {
              "text": "m0",
              "state": "dim"
            },
            {
              "text": "m1",
              "state": "dim"
            },
            {
              "text": "m2",
              "state": "dim"
            }
          ]
        },
        {
          "label": "P1",
          "cells": [
            {
              "text": "n0",
              "state": "dim"
            },
            {
              "text": "n1",
              "state": "dim"
            },
            {
              "text": "n2",
              "state": "dim"
            }
          ]
        },
        {
          "label": "group G",
          "cells": [
            {
              "text": "C1 reads P0"
            },
            {
              "text": "C2 reads P1"
            },
            {
              "text": "C3 idle",
              "state": "dropped"
            }
          ]
        }
      ]
    },
    {
      "note": "Adding a partition is what adds parallelism, and the group rebalances to pick it up. The cost lands on ordering: a key that used to hash to P0 can now hash to P2, and there is no ordering between partitions.",
      "rows": [
        {
          "label": "P0",
          "cells": [
            {
              "text": "m0"
            },
            {
              "text": "m1"
            },
            {
              "text": "m2"
            }
          ]
        },
        {
          "label": "P1",
          "cells": [
            {
              "text": "n0"
            },
            {
              "text": "n1"
            },
            {
              "text": "n2"
            }
          ]
        },
        {
          "label": "P2",
          "cells": [
            {
              "text": "p0",
              "state": "new"
            }
          ]
        },
        {
          "label": "group G",
          "cells": [
            {
              "text": "C1 reads P0"
            },
            {
              "text": "C2 reads P1"
            },
            {
              "text": "C3 reads P2",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Within a partition the offset is committed after processing, never before. A crash between the two redelivers m1, which is at-least-once delivery and exactly why the consumer dedupes on a message id. Committing first would be at-most-once and would lose it.",
      "rows": [
        {
          "label": "P0",
          "cells": [
            {
              "text": "m0 processed"
            },
            {
              "text": "m1 in flight",
              "state": "active"
            },
            {
              "text": "m2 waiting",
              "state": "dim"
            }
          ]
        },
        {
          "label": "committed offset",
          "cells": [
            {
              "text": "0",
              "state": "active"
            }
          ]
        },
        {
          "label": "on crash",
          "cells": [
            {
              "text": "m1 is redelivered",
              "state": "new"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Partition count is doing two jobs at once: it is the only way to order a key's events, and the only way to add consumer parallelism."
}
\`\`\`

**Recap:** model it as a partitioned append-only log with per-partition ordering, get durability from ISR replication and acks=all, offer at-least-once delivery plus idempotent consumers for exactly-once processing (never claim exactly-once delivery), and scale reads with consumer groups where parallelism equals partition count.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You need every event for a given user processed in order, and you need to double consumer throughput. What is the constraint?",
  "options": [
    {
      "label": "One partition per user for order, more partitions for parallelism",
      "correct": true,
      "feedback": "Right, and the tension is that partition count is both things at once. Routing a user's events to one partition is the only way to order them, because ordering is per partition. Adding partitions is the only way to add parallelism, because each partition goes to exactly one consumer in the group."
    },
    {
      "label": "Add consumers to the group, since parallelism grows with consumer count",
      "feedback": "Consumers beyond the partition count sit idle. Each partition is assigned to exactly one consumer in a group, so partitions are the ceiling."
    },
    {
      "label": "Enable topic wide ordering, then scale consumers freely",
      "feedback": "There is no ordering across partitions, and a single partition topic would give you total order at the cost of all parallelism."
    },
    {
      "label": "Commit offsets before processing so slow consumers cannot hold up the partition",
      "feedback": "That converts the guarantee to at-most-once and loses messages on a crash. A slow consumer is meant to lag, which is how backpressure works here."
    }
  ],
  "reveal": "The abstraction is a partitioned append-only log: ordered offsets within a partition, no ordering across them, which is why the partition key is a design decision. Durability comes from leader and follower replication with an in-sync replica set, tuned by the producer's acks setting. Delivery semantics are at-most-once, at-least-once or exactly-once processing, and the honest answer is at-least-once plus idempotent consumers. Consumers scale in groups, with parallelism capped by partition count, offsets committed after processing, natural backpressure through lag, and a dead-letter topic so a poison message does not block its partition forever."
}
\`\`\`
`.trim()

const jobSchedulerTeach = `
## Fire each job exactly once despite crashes

A distributed job scheduler fires jobs at their scheduled time (one-off or recurring) across a fleet of workers, and its defining challenge is firing each job exactly once even when workers crash mid-run. This is one of the hardest correctness problems in system design because "exactly once" collides with the reality that any worker can die or pause at any instant. The honest target is effectively-once through idempotency, not literal once-delivery: you cannot promise the job body runs a single time, so you make running it twice land the same result as running it once ([Level 1 taught this](/learn/system-design/foundations/sd-l1-idempotency-retries)).

## Storage and the "due now" query

Jobs have a next-run timestamp, and the scheduler must efficiently find all jobs due in the current window without scanning everything. Index by run time: a database index on \`next_run_at\`, or time-bucketed storage where each bucket is a minute or second and workers poll the current bucket. A poller wakes every second, queries \`WHERE next_run_at <= now AND status = 'pending'\`, and dispatches those jobs. At large scale you shard jobs across many buckets or partitions so no single poller is a bottleneck.

### The poll interval is the precision floor, so stop polling harder

A poller's firing precision can never be better than its own interval. Whatever a job's timestamp says, it fires when the next poll happens to notice it:

\`\`\`
job due 19:00:00.000, poller ticks every 1s
  19:00:00.000  due
  19:00:00.640  poller wakes, runs the due-window query, dispatches
                fired 640ms late, and that lateness is uniform over the tick

want 100ms precision? tick 10x faster:
  10 queries/sec/shard instead of 1, against the same index, forever,
  and the tail of a slow query now eats a whole tick
\`\`\`

Polling harder buys precision with query load you pay every second of every day, most of it returning nothing. The way out is to split the two jobs the poller was doing at once: **finding** what is due, and **firing** it. Query on a coarse schedule, fire from memory.

Each scheduler shard keeps a **timer wheel**: an array of slots, one per tick, each holding the jobs due in that tick, with a cursor that advances one slot per tick and fires whatever it lands on. A loader query runs once per window and drops each row into the slot for its firing time.

\`\`\`
loading (once a minute, one query per shard):
  SELECT * FROM jobs
   WHERE next_run_at >= '19:00:00' AND next_run_at < '19:01:00'
     AND status = 'pending' AND shard_id = :me
  place each row in slot = second-of-minute(next_run_at)     <- O(1) per job

the wheel, 60 slots of 1s (cursor advances once per second):

  slot   00      01      02      03     ...    59
       [ j17 ] [     ] [ j4  ] [ j88 ]       [ j9  ]
       [ j92 ]         [ j8  ]
          ^
       19:00:00: cursor fires j17 and j92 straight from memory, no query

firing cost per tick = the jobs in THAT slot, not the millions still pending
\`\`\`

Precision is now the slot width, which is free to shrink: 100ms slots means 600 slots and 100ms firing precision while the loader still runs one query a minute. That is the trade the poller could not make.

The wheel is a cache of the job store, never the record of it. A job is durably written before it is ever loaded into a wheel, so a shard that dies loses its wheel and no jobs:

\`\`\`
19:00:20  shard 7 dies mid-minute, its in-memory wheel is gone
19:00:23  its buckets are reassigned to shard 3
19:00:23  shard 3 rebuilds the wheel from the durable store:
            WHERE next_run_at < '19:01:00' AND status = 'pending' AND shard_id = 7
          note the open lower bound: rows already past due (19:00:20 to 19:00:23)
          come back too and fire immediately, late rather than never
\`\`\`

Firing from memory does not replace any of the correctness machinery below it. The shard fires by dispatching, and the dispatch still goes through the lease acquisition in the next section, which is what keeps a brief double-ownership of a bucket during failover from becoming a double-run.

## Leasing with a visibility timeout

When a worker picks up a job it does not just mark it running; it acquires a lease: it atomically sets \`status = running, locked_by = worker, lease_expires_at = now + T\` in a single conditional update (compare-and-set on status). Only one worker wins the CAS, so only one runs the job. If that worker crashes, its lease expires and the job becomes eligible again, so another worker retries it. Crucially the job is retried, not duplicated, because a live worker holds the lease and a dead one's lease simply expires. This is the same visibility-timeout pattern SQS uses.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A worker wins the lease with a 60 second visibility timeout, then hits a 90 second GC pause. Its lease expires, a second worker takes the job and runs it. What happens when the first worker wakes up?",
  "options": [
    {
      "label": "It carries on believing it holds the lease and runs too, a double run the lease alone cannot prevent",
      "correct": true,
      "feedback": "Right. This is the paused worker problem, and the fix is a fencing token: every lease grant carries a monotonically increasing token, and downstream writes carrying a lower token are rejected."
    },
    {
      "label": "It notices the expired lease and aborts, because it re-checks the lease as it runs",
      "feedback": "A paused process runs no code, so it makes no checks. It resumes exactly where it stopped, holding a lease it no longer owns."
    },
    {
      "label": "Nothing: the compare-and-set already guaranteed a single holder",
      "feedback": "The compare-and-set guaranteed a single winner at acquisition time. Expiry later gives the job to someone else, and the original worker was never told it lost."
    }
  ]
}
\`\`\`

**Interview nuance:** the subtle failure is a paused worker. Suppose a worker acquires the lease, then suffers a long GC pause or network partition past its lease expiry. Its lease expires, a second worker picks up the job and runs it, and then the first worker wakes up and also runs it: a double-run. A lease alone does not prevent this. The fix is a fencing token: each lease grant carries a monotonically increasing token, and any external system the job writes to (or the completion update) rejects a token lower than the highest it has seen. So the resumed old worker's write is fenced off. Bring up fencing unprompted here; it is the senior signal.

## Exactly-once framing, clocks, misfires

You cannot guarantee a side effect runs exactly once across crashes, so combine at-least-once execution (retries via lease expiry) with idempotency. Give each job run an idempotency key so that if the job's action is retried, the downstream system dedupes it. Now a double-run produces a single effect.

For a cron job, on completion compute the next run and reschedule. Clock skew across machines means you should not rely on any single worker's clock for correctness; use the database's time or a logical ordering, and tolerate a small firing jitter. If the scheduler was down and missed a window, decide policy explicitly: catch up and run the missed occurrences, or skip to the next future one (misfire policy). Shard jobs by id or by time bucket so many pollers and workers run in parallel, add priority queues, and separate the scheduling tier from the execution tier.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Firing once despite crashes, one defence at a time",
  "nodes": [
    {
      "id": "jobs",
      "label": "Job store (indexed on next_run_at, or time bucketed)",
      "kind": "db"
    },
    {
      "id": "poller",
      "label": "Loader plus timer wheel (window query, then fires from memory on its tick)",
      "kind": "service"
    },
    {
      "id": "lease",
      "label": "Lease CAS (status pending to running, lease_expires = now + T, token n++)",
      "kind": "service"
    },
    {
      "id": "worker_a",
      "label": "Worker A (wins the CAS, then pauses past its lease)",
      "kind": "service"
    },
    {
      "id": "worker_b",
      "label": "Worker B (takes the expired lease, token n+1)",
      "kind": "service"
    },
    {
      "id": "resource",
      "label": "Downstream write (rejects any token below max_seen: fencing)",
      "kind": "service"
    },
    {
      "id": "dedup",
      "label": "Idempotency key store (dedupes the side effect)",
      "kind": "cache"
    },
    {
      "id": "effect",
      "label": "The side effect that must happen once (the charge)",
      "kind": "external"
    }
  ],
  "edges": [
    {
      "from": "jobs",
      "to": "poller",
      "kind": "sync",
      "label": "due window query, not a scan"
    },
    {
      "from": "poller",
      "to": "lease",
      "kind": "sync",
      "label": "dispatch"
    },
    {
      "from": "lease",
      "to": "worker_a",
      "kind": "sync",
      "label": "only one CAS wins"
    },
    {
      "from": "lease",
      "to": "worker_b",
      "kind": "sync",
      "label": "granted again once the lease expires"
    },
    {
      "from": "worker_a",
      "to": "resource",
      "kind": "sync",
      "label": "stale token n, fenced off"
    },
    {
      "from": "worker_b",
      "to": "resource",
      "kind": "sync",
      "label": "token n+1, accepted"
    },
    {
      "from": "resource",
      "to": "dedup",
      "kind": "sync",
      "label": "idempotency key checked"
    },
    {
      "from": "dedup",
      "to": "effect",
      "kind": "sync",
      "label": "applied once"
    },
    {
      "from": "worker_b",
      "to": "jobs",
      "kind": "feedback",
      "label": "completion: compute the next run"
    }
  ],
  "stages": [
    {
      "adds": [
        "jobs",
        "poller"
      ],
      "note": "Finding what is due cannot mean scanning every job, so jobs are indexed by run time and one coarse query loads the next window into an in-memory timer wheel, which fires on its own tick and is rebuilt from the store on failover."
    },
    {
      "adds": [
        "lease",
        "worker_a"
      ],
      "note": "Two workers reading the same due row would both run it, so a worker acquires the job with a single conditional update and only one compare-and-set wins."
    },
    {
      "adds": [
        "worker_b"
      ],
      "note": "A crashed holder must not strand the job forever, so its lease simply expires and another worker picks it up, which is a retry rather than a duplicate."
    },
    {
      "adds": [
        "resource"
      ],
      "note": "A worker that merely paused runs no code and makes no checks, so it wakes still believing it holds the lease; only a fencing token at the destination stops its write."
    },
    {
      "adds": [
        "dedup",
        "effect"
      ],
      "note": "No lease bounds a pause, so the honest target is at-least-once execution plus an idempotency key on the run, which is what makes the charge apply once."
    }
  ],
  "caption": "Each layer closes the hole the one before it leaves open, and the completion arc is what reschedules a recurring job."
}
\`\`\`

**Recap:** index jobs by run time and load the due window on a coarse query, fire from an in-memory timer wheel so precision is a tick rather than a poll interval and rebuild that wheel from the durable store on failover, make a single worker win via a compare-and-set lease with a visibility timeout so crashes retry rather than duplicate, add fencing tokens to defeat the paused-worker double-run, achieve effectively-once with idempotency keys, and handle clock skew and missed windows with an explicit misfire policy.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your scheduler fires a job whose action charges a customer. What gets you to effectively-once?",
  "options": [
    {
      "label": "At-least-once execution plus an idempotency key on the job run",
      "correct": true,
      "feedback": "Right. You cannot make a side effect run exactly once across crashes, so you make the retry safe instead: lease expiry gives at-least-once execution, and the idempotency key means the downstream charge applies once however many times the job runs. That is the honest target."
    },
    {
      "label": "A lease short enough that a crashed worker's job is retried before its action can complete",
      "feedback": "No TTL bounds a pause or a partition, so tuning the lease narrows the window without closing it. The downstream dedup is what actually closes it."
    },
    {
      "label": "Mark the job completed before running the action, so a retry can never re-run it",
      "feedback": "Then a crash between the mark and the action loses the job silently, which trades a visible duplicate for an invisible miss."
    }
  ],
  "reveal": "Firing each job once despite crashes is the defining challenge, and the answer is layered. Index jobs by next run time or time bucket so the due window is a cheap query, not a scan. Make a single worker win with a compare-and-set lease carrying a visibility timeout, so a crash means retry rather than duplicate. Add fencing tokens so a paused worker that wakes up cannot write behind the worker that replaced it. Reach effectively-once with idempotency keys on the job run. And handle time explicitly: derive it from the database rather than a worker's clock, and choose a misfire policy for windows the scheduler slept through."
}
\`\`\`
`.trim()

const distributedLockTeach = `
## Why a distributed lock is hard to get right

**The short answer.** A distributed lock cannot get its safety from elapsed time, which is Martin Kleppmann's critique of Redlock (Redis's own multi-node locking algorithm): a plain TTL lock, one that just carries a time to live and lets it run out, is unsafe at any expiry, because a paused holder can outlive it. What actually closes the hole is a fencing token: a monotonically increasing number the protected resource checks on every write, rejecting anything lower than the one it has already accepted.

A distributed lock lets processes on different machines agree that only one of them is inside a critical section at a time. The naive build is a single command: set a key if it does not already exist, with an expiry so that a dead holder cannot deadlock everyone else. It is unsafe, and not in a way any amount of tuning removes. The expiry is where it breaks: it is a bet that a holder which has gone quiet is dead, and a holder can go quiet without dying (a long garbage collection, a scheduler preemption, a network partition). None of those has a bound to tune the TTL against, so expiry cannot survive an unbounded pause, and that is a correctness hole rather than a knob.

The fix is a fencing token. Every grant carries a monotonically increasing number, every write to the protected resource carries the number its holder was granted, and the resource remembers the highest number it has accepted and rejects anything lower. The paused holder's late write arrives with a stale token and is refused. Consensus makes the lock state correct, fencing makes the critical section correct, and a design needs both.

That is the substance of **Martin Kleppmann's critique** of the Redlock algorithm: safety cannot be derived from timing assumptions. A lock that treats elapsed clock time as evidence that it is still held breaks the moment a clock jumps or a process pauses for longer than the validity window, with no node having failed at all. Redis's author published a rebuttal, and the disagreement is largely about which system model is fair to assume, but the practical rule survives it. If losing the lock costs only efficiency, say a background job that runs twice, an expiry-based lock is a reasonable tool. If it costs correctness, say a double payment or a corrupted file, you need linearizable lock state plus a fencing token at the resource, because fencing is the only defence that assumes nothing about time. Linearizable is the strong end of [Level 5's consistency spectrum](/learn/system-design/distributed-core/sd-l5-consistency-spectrum): every read sees the latest committed write, so the several copies of the lock state behave as if there were only one.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Lock design", "Safe when the holder pauses?", "Safe when the lock store fails over?", "What it costs", "Reach for it when"],
  "rows": [
    ["Single-node key with a TTL", "No: the expiry fires while the holder is only paused, so two clients are inside at once", "No: replication is async, so a failover can lose the key and grant it twice", "One round trip, about 1 ms", "Losing the lock costs efficiency only: a nightly report that runs twice, a cache warmed twice"],
    ["Consensus-backed lease (etcd, ZooKeeper)", "Still no: the lease expires on a long pause just as a TTL does", "Yes: a majority has to agree, so losing a minority of nodes loses nothing", "A majority round trip, roughly 5 to 20 ms per acquire", "The lock state itself has to survive node failure without ever being granted twice"],
    ["Consensus lease plus a fencing token", "Yes: the woken holder's write carries a stale number and the resource refuses it", "Yes", "The lease cost plus one number the protected resource stores and compares", "Losing the lock costs correctness: a double payment, a corrupted file"]
  ],
  "highlightCols": ["Safe when the holder pauses?"],
  "caption": "The first row is not a broken lock, it is a cheap one, and the pause column is what decides whether cheap is allowed. Notice that consensus alone does not fix the pause: it makes the lock STATE correct, while only the fencing token makes the critical SECTION correct, which is why the strong answer names both."
}
\`\`\`

A coordination service (ZooKeeper, etcd, Consul) gives a cluster the primitives it cannot build safely on its own: mutual exclusion (a distributed lock), leader election, and shared configuration that stays correct across process pauses and network partitions. The interview tests whether you understand why a naive lock is unsafe and how leases, fencing tokens, watches, and consensus combine into a correct one.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The lock is SET key if not exists with a 30 second expiry on one Redis node. Name the flaw that no amount of TTL tuning removes.",
  "options": [
    {
      "label": "The holder can pause past the TTL, the lock expires, a second client acquires it, and now two clients are inside the critical section",
      "correct": true,
      "feedback": "Right. You cannot bound a garbage collection pause, a scheduler preemption or a partition, so any TTL is a guess about something unbounded."
    },
    {
      "label": "A different client can delete the key, since SET if not exists does not restrict who may release",
      "feedback": "Real, and fixed by comparing a random token on release. It is hygiene rather than the fundamental hole, because expiry under a pause breaks mutual exclusion even when releases are perfect."
    },
    {
      "label": "A 30 second TTL deadlocks everyone else for half a minute after a holder crashes",
      "feedback": "That is a liveness annoyance you tune. The correctness hole runs the other way: a TTL that expires while the holder is merely paused rather than dead."
    },
    {
      "label": "A single Redis node cannot serve enough lock acquisitions per second",
      "feedback": "Throughput is not the concern here, and it is why the naive lock looks attractive. Its problems are failover losing the key and expiry under a pause."
    }
  ]
}
\`\`\`

## Why a single Redis SETNX with TTL is unsafe

It looks like a lock: SET key if not exists, with an expiry so a dead holder does not deadlock forever. It is unsafe for two reasons. First, a single Redis node is a single point of failure, and Redis replication is asynchronous, so a failover can lose the lock key and grant the lock twice. Second, and more fundamental, the TTL creates a correctness hole: the holder can pause (a long GC, a scheduler preemption, a network partition) past the TTL, the lock expires, a second client acquires it, and then the first client wakes up still believing it holds the lock. Now two clients act in the critical section at once. No amount of tuning the TTL fixes this, because you cannot bound a pause.

**Interview nuance:** the two-part answer that impresses: (1) put the lock state in a consensus-backed store so it is linearizable and survives node failure, and (2) hand out a fencing token so a stale holder's writes are rejected. Miss the fencing token and you have not actually made the lock safe.

## Consensus, leases, fencing, watches

Build on a store whose state is replicated by a consensus protocol (Raft in etcd and Consul, Zab in ZooKeeper). A write commits only when a majority ([quorum](/learn/system-design/distributed-core/sd-l5-quorums-tunable)) of nodes agree, so the lock state is linearizable and survives minority failures. Under a partition only the majority side can make progress. This is the CP corner of [CAP](/learn/system-design/distributed-core/sd-l5-cap-correct): when the network splits, a system either keeps answering or refuses rather than risk being wrong, and a lock refuses, so during a partition the minority side becomes unavailable rather than returning possibly-wrong state.

A client holds a lock via a session with a TTL that it must renew by heartbeat. If the client dies or partitions away, it stops heartbeating, the session lease expires, and the lock is released automatically. ZooKeeper models this as an ephemeral znode (a znode is one entry in ZooKeeper's small tree of coordination data, and ephemeral means it vanishes the moment the session behind it ends); etcd as a lease attached to the key.

Fencing tokens are what make leasing safe. Each lock grant includes a monotonically increasing token (etcd's key revision, ZooKeeper's zxid). Every write the lock holder makes to the protected resource carries its token, and the resource remembers the highest token it has accepted and rejects any lower one. So when a paused old holder wakes up and tries to write with an old token, the resource fences it off.

Instead of polling "is the lock free yet," clients register a watch on the lock or leader key and receive a callback when it changes, giving fast failover. Leader election: candidates each create an ordered ephemeral key (a sequence number); the candidate with the lowest number is the leader; each other candidate watches only its immediate predecessor, so when the leader dies exactly one candidate is notified and takes over, avoiding a herd.

Level 5 works the same mechanism from the other side, where the thing being held is a partition rather than a critical section: see [leader election, leases, and fencing tokens](/learn/system-design/distributed-core/sd-l5-leader-election-fencing) for how a demoted leader gets fenced off and why split-brain is the failure it exists to prevent.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "A lock that survives a pause and a partition",
  "nodes": [
    {
      "id": "client_a",
      "label": "Client A (holds the lock, then pauses past its lease)",
      "kind": "client"
    },
    {
      "id": "client_b",
      "label": "Client B (waits by watching its predecessor, never polling)",
      "kind": "client"
    },
    {
      "id": "lock",
      "label": "Lock key under /lock: ordered ephemeral sequence, session lease renewed by heartbeat",
      "kind": "service"
    },
    {
      "id": "consensus",
      "label": "Consensus store (Raft in etcd and Consul, Zab in ZooKeeper): a write commits only on a majority, so a minority partition is unavailable rather than wrong",
      "kind": "db"
    },
    {
      "id": "resource",
      "label": "Protected resource: accept a write only if token >= max_seen_token",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "client_a",
      "to": "lock",
      "kind": "sync",
      "label": "create an ephemeral sequence key; the lowest number holds the lock"
    },
    {
      "from": "client_b",
      "to": "lock",
      "kind": "sync",
      "label": "watch only the predecessor, so a failover wakes one node"
    },
    {
      "from": "lock",
      "to": "consensus",
      "kind": "sync",
      "label": "lock state, linearizable"
    },
    {
      "from": "lock",
      "to": "resource",
      "kind": "sync",
      "label": "every grant carries a monotonic token (etcd key revision, ZooKeeper zxid)"
    },
    {
      "from": "client_a",
      "to": "resource",
      "kind": "sync",
      "label": "wakes up and writes with a stale token: fenced off"
    },
    {
      "from": "client_b",
      "to": "resource",
      "kind": "sync",
      "label": "writes with the higher token: accepted"
    }
  ],
  "stages": [
    {
      "adds": [
        "client_a",
        "lock"
      ],
      "note": "A dead holder must not deadlock the cluster, so the lock is held through a session lease the client renews by heartbeat and that releases itself when the heartbeats stop."
    },
    {
      "adds": [
        "consensus"
      ],
      "note": "A single node loses the lock key on failover and can grant it twice, so the state sits behind a consensus protocol where a write commits only on a majority."
    },
    {
      "adds": [
        "resource"
      ],
      "note": "You cannot bound a garbage collection pause, so consensus fixes the lock and fencing has to fix the resource: it remembers the highest token accepted and rejects anything lower."
    },
    {
      "adds": [
        "client_b"
      ],
      "note": "Polling asks the same question forever and a shared watch wakes a herd, so each waiter watches only its immediate predecessor and exactly one is notified when the holder goes."
    }
  ],
  "caption": "The two-part answer: consensus makes the lock state correct, fencing makes the critical section correct."
}
\`\`\`

**Recap:** a Redis SETNX-with-TTL lock is unsafe because a single node can fail over and a paused holder can outlive its TTL; build on a consensus-backed store (etcd, ZooKeeper) for linearizable lock state, auto-release via session leases and heartbeats, defeat the stale-holder double-run with monotonic fencing tokens, notify clients with watches instead of polling, and elect leaders with ordered ephemeral keys where each watches its predecessor.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You move lock state into etcd, and a session lease auto releases it. Is the critical section safe now?",
  "options": [
    {
      "label": "Not yet: the resource still has to reject a stale token",
      "correct": true,
      "feedback": "Right. Consensus fixes the lock, fencing fixes the resource. A paused holder can still wake and write, so the protected resource must remember the highest token it has accepted and reject anything lower. That two-part answer is what separates a correct design from a plausible one."
    },
    {
      "label": "Yes: consensus makes the lock state linearizable, so only one client holds it at a time",
      "feedback": "Only one client holds it, which is true and necessary. A stale holder that has not learned it lost the lock still issues writes, and nothing in the lock service sees them."
    },
    {
      "label": "Yes: the heartbeat means a paused client's lease expires, so it can no longer write",
      "feedback": "Expiry releases the lock; it does not reach into the paused process and stop it. Its next write is still on its way unless the resource fences it."
    }
  ],
  "reveal": "A coordination service exists because a cluster cannot build these primitives safely on its own. Put lock state behind a consensus protocol (Raft in etcd and Consul, Zab in ZooKeeper) so it is linearizable and a minority partition becomes unavailable rather than wrong. Auto release through session leases and heartbeats so a dead client does not deadlock the cluster. Hand out a monotonic fencing token with every grant and have the protected resource reject stale ones, because that is the only defence against a paused holder. Use watches instead of polling, and elect leaders with ordered ephemeral keys where each candidate watches only its predecessor, so a failover wakes one node rather than a herd."
}
\`\`\`

**Sources:** [Kleppmann on distributed locking](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) · [Redis distributed locks](https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/) · [The Chubby lock service](https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/)
`.trim()

const codeSandboxTeach = `
## The isolation boundary is the core decision

A code execution sandbox (an online judge like LeetCode, a CI runner, or this platform's own code runner) runs untrusted user code safely at scale. The defining decision is the isolation boundary: how strong a wall you put between hostile code and your host and other users. Assume the code is actively hostile: fork bombs (a loop that starts new processes until the machine has no room for anything else), network exfiltration (sneaking stolen data out over the network), and kernel-escape attempts (breaking out of the box into the operating system underneath). At contest scale someone will try all three.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A candidate says: run each submission in a Docker container, that is isolated. Why does that fail the security bar for hostile code?",
  "options": [
    {
      "label": "The container shares the host kernel, so one kernel vulnerability is a full escape onto the host and everyone else's work",
      "correct": true,
      "feedback": "Right. Containers are a packaging and resource boundary, not a security boundary against code that is actively trying to escape."
    },
    {
      "label": "Containers cannot bound CPU and memory, so a runaway submission takes the host down",
      "feedback": "cgroups do bound CPU, memory and process count, and you should use them. The security objection is the shared kernel, which no resource limit touches."
    },
    {
      "label": "Container startup is too slow for an online judge",
      "feedback": "Containers start fast, which is exactly what makes them tempting. The problem is the strength of the wall, not the time to build it."
    }
  ]
}
\`\`\`

## The isolation spectrum

From weakest and cheapest to strongest and heaviest: a plain OS process with rlimits is trivially escapable and unacceptable for hostile code. A container (Docker) is convenient and starts fast but shares the host kernel, so a kernel vulnerability is a full escape; a container alone is not a security boundary for hostile code. A hardened container is a reasonable middle ground: keep the container, then bolt on extra operating-system rules that block the risky moves. A syscall whitelist (seccomp) lets the code ask the kernel for only a short list of things, so an exotic kernel call it wants to attack is refused before it runs. A mandatory access-control profile (AppArmor or SELinux) fixes which files and devices it may touch at all. Running as a non-root user on a read-only filesystem with its admin powers dropped (Linux calls those powers capabilities: mounting disks, changing the clock, opening raw network sockets) removes the tools an escape would need. Together these shrink the attack surface dramatically without paying for a virtual machine. gVisor puts a user-space kernel between the code and the host kernel, intercepting syscalls so a kernel bug is much harder to reach, at some performance cost. A microVM (Firecracker) or Kata Containers gives each submission its own tiny virtual machine with its own guest kernel and hardware-virtualization isolation, which is near-VM strength but boots in roughly 125 ms, making it the strong default for untrusted code.

\`\`\`csdiagram
{
  "type": "ladder",
  "title": "The isolation spectrum: weakest and cheapest to strongest and heaviest",
  "scale": "linear",
  "bands": [
    {
      "label": "Plain OS process (rlimits)",
      "value": 1,
      "display": "trivially escapable",
      "note": "Starts instantly and costs nothing, but the wall is paper: trivially escapable and unacceptable for hostile code."
    },
    {
      "label": "Container (Docker)",
      "value": 2,
      "display": "shares the host kernel",
      "note": "Convenient and fast to start, but one kernel vulnerability is a full escape. A container alone is not a security boundary for hostile code."
    },
    {
      "label": "Hardened container (seccomp, AppArmor/SELinux)",
      "value": 3,
      "display": "shrunken attack surface",
      "note": "Syscall whitelist, non-root user, read-only filesystem, dropped capabilities: a reasonable middle ground that shrinks the attack surface dramatically at little extra startup cost."
    },
    {
      "label": "gVisor (user-space kernel)",
      "value": 4,
      "display": "kernel bugs hard to reach",
      "note": "A user-space kernel intercepts syscalls so a host kernel bug is much harder to reach, at some performance cost."
    },
    {
      "label": "microVM (Firecracker) / Kata",
      "value": 5,
      "display": "own guest kernel, boots ~125 ms, snapshots",
      "note": "Hardware-virtualization isolation with its own guest kernel: near-VM strength that still boots in roughly 125 ms, the strong default for untrusted code. It can also be snapshotted: pause the guest, persist its memory and disk state, resume it in a few hundred ms."
    }
  ],
  "caption": "Each rung up buys isolation and pays startup and performance cost. Name the spectrum and commit: Firecracker microVMs as the strong default, a hardened seccomp container as the fallback."
}
\`\`\`

**Interview nuance:** the senior move is to name the spectrum and commit: "I would use Firecracker microVMs for true kernel isolation with fast startup, falling back to a hardened seccomp container if microVMs are not available." Saying "run it in a Docker container" and stopping there fails the security bar, because a container shares the host kernel.

### A microVM can be paused, not only booted

The ~125 ms boot is the half of Firecracker that gets quoted. The other half matters as soon as a sandbox is something a user comes back to. A microVM's entire state is a memory file plus its disk image, so the VMM can **snapshot** it: pause the guest, write its memory and device state out, and destroy the running VM. **Restoring** maps that memory file back and resumes the guest exactly where it stopped, in a few hundred milliseconds, with the process tree, the loaded interpreter, the warm page cache and whatever was installed still in place. Open TCP connections do not survive the pause, so whatever fronts the VM re-establishes them on wake.

That is a different economic object from a booted VM. A running VM holds host RAM and a scheduled vCPU whether or not anyone is using it; a snapshot holds bytes on disk:

\`\`\`
one 2 vCPU / 4 GB workspace, used ~2 hours a day:

  kept booted        4 GB host RAM and a vCPU slot reserved all 24h
                     ~$0.05/hour of compute x 24h  = ~$1.20/day
                                                     ~92% of it burned idle

  snapshotted        pause after 60s idle, persist a ~4 GB memory file plus the
                     disk delta, release the host slot to another workspace
                     storage: ~4 GB at ~$0.10/GB-month  = ~$0.01/day
                     compute: billed for the 2 active hours = ~$0.10/day
                                                     ~$0.11/day, roughly 10x cheaper

  waking it          map the memory file and resume: a few hundred ms,
                     versus tens of seconds to boot and reinstall from scratch
\`\`\`

A warm pool and a snapshot look similar and solve opposite problems, which is worth keeping straight. A warm pool holds **generic, empty, pre-booted** sandboxes so the next arriving job does not pay the boot; any VM in the pool will do, because a one-shot judge run brings nothing with it. A snapshot restores **one specific VM's state**, which is the only thing that helps when the user's packages, files and running server are what make the environment theirs. Neither substitutes for the other: a pooled VM does not have your state, and there is nothing to snapshot before a workspace has run once.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You run each submission in a Firecracker microVM with a CPU cap, a memory cap and a wall clock timeout. A submission forks in an infinite loop. What happens?",
  "options": [
    {
      "label": "It exhausts the process table, unless a pids limit caps it",
      "correct": true,
      "feedback": "Right. A fork bomb is cheap in memory and expensive in process slots, so it saturates the process table long before either of the caps you set fires. That is why the pids limit belongs alongside the CPU and memory caps rather than being assumed to fall out of them."
    },
    {
      "label": "The memory cap stops it, since every process consumes memory",
      "feedback": "Processes are cheap enough that the process table goes first. The memory cap fires too late to be the defence you rely on."
    },
    {
      "label": "The wall clock timeout stops it, since the sandbox is destroyed when time runs out",
      "feedback": "The timeout does end the run, but it lets the bomb saturate the sandbox and burn a worker slot for the whole window. The pids cap makes the failure immediate and cheap."
    }
  ]
}
\`\`\`

## Resource limits and architecture

Use cgroups to cap CPU shares and memory (with a hard OOM kill), a wall-clock and CPU-time timeout to kill infinite loops, a pids limit to defeat fork bombs (a fork bomb without a pids cap exhausts the process table), disk quotas to stop a submission from filling the disk, and no network by default (or a strict egress allowlist) to prevent data exfiltration and abuse. Every submission runs in a fresh, throwaway sandbox that is destroyed after the run, so no state leaks between users.

A stateless API accepts submissions and immediately enqueues them onto a durable queue (SQS, Kafka), returning a job id. A pool of sandboxed workers pulls jobs, executes each in a fresh sandbox, and reports results. The queue decouples submission rate from execution capacity, so a contest spike buffers instead of overwhelming the fleet, and workers autoscale on queue depth. Because microVM cold start still costs latency, keep a warm pool of pre-booted sandboxes ready to accept a job, then destroy each after use.

Users want to see output as it runs, so stream stdout, stderr, and per-test progress back over SSE or WebSocket, store the final verdict durably, and cap output size so a submission that prints forever cannot exhaust memory or the client. Per-user rate limits and concurrency quotas so one user cannot monopolize the pool, and treat the sandbox host itself as potentially compromised by running the whole fleet in an isolated network segment with no access to production.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "A submission's path through the sandbox fleet",
  "reveal": "all",
  "nodes": [
    {
      "id": "client",
      "label": "Client (POST /submit)",
      "kind": "client"
    },
    {
      "id": "api",
      "label": "API (stateless): auth, per-user rate limit and concurrency quota",
      "kind": "service"
    },
    {
      "id": "queue",
      "label": "Durable queue (SQS or Kafka): returns a job id",
      "kind": "queue"
    },
    {
      "id": "pool",
      "label": "Warm pool of pre-booted microVMs (hides the 125 ms cold start)",
      "kind": "service"
    },
    {
      "id": "worker",
      "label": "Worker pool (autoscales on queue depth)",
      "kind": "service"
    },
    {
      "id": "vm",
      "label": "Fresh Firecracker microVM: cgroups for CPU and memory, wall clock and CPU timeout, pids limit, disk quota, no network",
      "kind": "service"
    },
    {
      "id": "stream",
      "label": "SSE stream: stdout, stderr, per-test progress (output size capped)",
      "kind": "service"
    },
    {
      "id": "verdict",
      "label": "Verdict store (durable), then the VM is destroyed",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "api",
      "kind": "sync"
    },
    {
      "from": "api",
      "to": "queue",
      "kind": "async",
      "label": "enqueue and return a job id"
    },
    {
      "from": "queue",
      "to": "worker",
      "kind": "async",
      "label": "a contest spike buffers here"
    },
    {
      "from": "pool",
      "to": "worker",
      "kind": "sync",
      "label": "hand over a pre-booted sandbox"
    },
    {
      "from": "worker",
      "to": "vm",
      "kind": "sync",
      "label": "one submission per fresh VM"
    },
    {
      "from": "vm",
      "to": "stream",
      "kind": "async",
      "label": "while it runs"
    },
    {
      "from": "vm",
      "to": "verdict",
      "kind": "sync",
      "label": "final result"
    },
    {
      "from": "stream",
      "to": "client",
      "kind": "feedback",
      "label": "progress back to the browser"
    }
  ],
  "groups": [
    {
      "id": "sandbox_segment",
      "label": "Isolated network segment: no access to production",
      "nodes": [
        "pool",
        "worker",
        "vm"
      ]
    }
  ],
  "caption": "The queue decouples submission rate from execution capacity, and every submission gets its own throwaway guest kernel so no state leaks between users."
}
\`\`\`

**Recap:** pick the isolation boundary deliberately (microVM/Firecracker as the strong default, hardened seccomp container as the middle ground, never a bare container for hostile code), bound every resource with cgroups plus timeouts plus a pids limit plus no network, run each submission in a fresh throwaway sandbox behind a queue and autoscaling worker pool with a warm pool for latency, and stream results while enforcing per-user fairness. A warm pool hides the boot for a stateless run; snapshot and restore is the separate lever for a sandbox whose state someone comes back to.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A contest starts and submissions arrive at twenty times the normal rate. What absorbs it?",
  "options": [
    {
      "label": "A durable queue in front of an autoscaling worker pool",
      "correct": true,
      "feedback": "Right. The queue decouples submission rate from execution capacity, so the spike becomes a backlog rather than an overload, and the pool scales on queue depth. A warm pool of pre-booted sandboxes hides the microVM cold start while it drains."
    },
    {
      "label": "Reusing each sandbox for several submissions so the boot cost is amortized",
      "feedback": "Sharing a sandbox leaks state between users and destroys the isolation the whole design exists for. Every submission gets a fresh throwaway sandbox."
    },
    {
      "label": "Rejecting submissions above current fleet capacity so nothing queues",
      "feedback": "Per user rate limits and concurrency quotas are fair and necessary, but dropping legitimate contest traffic is a product failure when a queue can buffer it."
    },
    {
      "label": "Raising the per submission CPU and memory caps so each run finishes sooner",
      "feedback": "Bigger limits do not make a queued job start earlier, and loosening the bounds on hostile code is exactly the wrong direction under load."
    }
  ],
  "reveal": "The core decision is the isolation boundary, and you name the spectrum and commit: plain process, container, hardened container with seccomp and dropped capabilities, gVisor, microVM. Firecracker is the strong default because it gives a guest kernel and hardware virtualization while still booting in roughly 125 ms. Then bound everything: cgroups for CPU and memory, wall clock and CPU timeouts, a pids limit against fork bombs, disk quotas, and no network by default. Architecturally it is a stateless API in front of a durable queue and an autoscaling pool of workers that each build a fresh sandbox, with a warm pool for latency, streamed output with a size cap, and per user quotas for fairness."
}
\`\`\`
`.trim()

const webhookDeliveryTeach = `
## The receivers are outside your control

A webhook delivery system notifies customer-controlled endpoints when events happen (Stripe firing \`payment.succeeded\` to your server). The hard part is that the receivers are outside your control: they are slow, flaky, sometimes down for hours, and occasionally malicious. The interview tests your delivery guarantee, retry and backoff strategy, payload signing, idempotency and ordering, dead-letter handling, and per-tenant fairness.

## At-least-once plus consumer idempotency

Offer at-least-once. Persist every event first, enqueue a delivery task, and mark it delivered only when the endpoint returns a 2xx. If you crash after sending but before recording success, you redeliver, so duplicates are possible. This is the honest, standard guarantee; exactly-once delivery to an arbitrary external endpoint is not achievable, so you push idempotency to the consumer. Include a stable, unique event id in every payload (and an idempotency header) and document that delivery is at-least-once, so consumers dedupe on the id. Stripe, GitHub, and Shopify all do exactly this.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your checkout service calls the customer's webhook URL directly at the end of the request. One customer's endpoint starts hanging for 30 seconds. What happens?",
  "options": [
    {
      "label": "Your checkout requests pile up behind the hung endpoint, so their outage becomes your outage",
      "correct": true,
      "feedback": "Right. Every in-path call holds one of your handlers for its full timeout, so a receiver you do not control gets to consume your capacity."
    },
    {
      "label": "Only that customer's webhooks are delayed, since the calls are independent of each other",
      "feedback": "They are independent of each other and not of your fleet: they share the same worker and connection pool as the checkout traffic they are attached to."
    },
    {
      "label": "Nothing serious, as long as you set a short per attempt timeout on the call",
      "feedback": "A timeout bounds the damage per call and keeps the work in your request path. At volume, even two seconds multiplied by a flood of events stalls the producer."
    }
  ]
}
\`\`\`

**Interview nuance:** the single most important architectural point: never deliver inline and synchronously from the event producer. If your checkout service calls the customer's webhook URL directly in the request path, a slow or hung customer endpoint backs up your producer and can stall the whole pipeline. Always persist the event and hand delivery to a separate, queue-driven delivery service.

## Retries, signing, ordering

On a failure (non-2xx, timeout, connection error) retry with exponential backoff plus jitter over a long window: seconds, then minutes, then hours, up to a day or more, with a capped attempt count. Backoff lets a down endpoint recover without a thundering herd, and jitter prevents all retries for a mass event from firing in lockstep. Use a per-attempt timeout (a few seconds) so a hung endpoint does not tie up a worker.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Attempt", "Wait before it", "Elapsed since the event"],
  "rows": [
    ["1", "none, delivered immediately", "0"],
    ["2", "10 sec", "10 sec"],
    ["3", "40 sec", "50 sec"],
    ["4", "2 min 40 sec", "3.5 min"],
    ["5", "10 min 40 sec", "14 min"],
    ["6", "43 min", "57 min"],
    ["7", "2 hr 50 min", "3 hr 47 min"],
    ["8", "6 hr (the cap)", "9 hr 47 min"],
    ["9", "6 hr", "15 hr 47 min"],
    ["10", "6 hr", "21 hr 47 min, then dead-letter"]
  ],
  "highlightCols": ["Elapsed since the event"],
  "caption": "One concrete schedule: start at 10 seconds, multiply by 4 each time, cap the wait at 6 hours, stop after 10 attempts. That is what seconds, then minutes, then hours, up to a day actually means as a schedule, and the two halves earn their keep separately. Early attempts are seconds apart because most failures are a blip. The cap exists because uncapped doubling would put attempt 10 a week out, long after the customer fixed their endpoint and stopped waiting. Real jitter shifts each wait by a random 20 percent or so, which is invisible here but is what stops a million events for one endpoint retrying in lockstep."
}
\`\`\`

Sign each payload so the consumer can verify it really came from you and was not tampered with. Compute an HMAC-SHA256 over the raw body plus a timestamp using a per-customer secret, and send it in a header. The consumer recomputes and compares. Include the timestamp and reject old ones to prevent replay attacks, and support secret rotation with an overlap window.

Default to no strict global order because it is simpler and lets you deliver in parallel. When a tenant genuinely needs per-resource order, key delivery by resource id and deliver sequentially per key, holding back the next event for a key until the prior one is acknowledged. This costs throughput for that key, so make it opt-in.

## Dead-letter and fairness

After the max attempts, move the event to a dead-letter store, alert, and expose a manual replay or redrive API. Fairness is critical because endpoints vary wildly: isolate delivery per tenant with per-tenant queues (or a fair scheduler), per-tenant concurrency limits and rate limits, per-endpoint timeouts, and circuit breakers that stop hammering an endpoint that has been failing, so one slow or dead customer cannot consume all workers and starve everyone else.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Delivering to an endpoint you do not control",
  "nodes": [
    {
      "id": "event",
      "label": "Event (payment.succeeded)",
      "kind": "external"
    },
    {
      "id": "store",
      "label": "Event store: persisted first, with a stable event id",
      "kind": "db"
    },
    {
      "id": "queue",
      "label": "Per-tenant delivery queue",
      "kind": "queue"
    },
    {
      "id": "worker",
      "label": "Delivery worker (per-attempt timeout of a few seconds)",
      "kind": "service"
    },
    {
      "id": "breaker",
      "label": "Circuit breaker and per-tenant concurrency limit",
      "kind": "service"
    },
    {
      "id": "endpoint",
      "label": "Customer endpoint (slow, flaky, sometimes down for hours)",
      "kind": "external"
    },
    {
      "id": "retry",
      "label": "Backoff and jitter retry (seconds, then minutes, then hours, capped attempts)",
      "kind": "queue"
    },
    {
      "id": "dlq",
      "label": "Dead-letter store: alert and manual redrive",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "event",
      "to": "store",
      "kind": "sync",
      "label": "persist before anything else"
    },
    {
      "from": "store",
      "to": "queue",
      "kind": "async",
      "label": "enqueue a delivery task"
    },
    {
      "from": "queue",
      "to": "worker",
      "kind": "async"
    },
    {
      "from": "worker",
      "to": "breaker",
      "kind": "sync"
    },
    {
      "from": "breaker",
      "to": "endpoint",
      "kind": "sync",
      "label": "POST, HMAC-SHA256 over the raw body plus a timestamp"
    },
    {
      "from": "endpoint",
      "to": "store",
      "kind": "feedback",
      "label": "2xx: mark delivered"
    },
    {
      "from": "endpoint",
      "to": "retry",
      "kind": "async",
      "label": "non-2xx, timeout or connection error"
    },
    {
      "from": "retry",
      "to": "worker",
      "kind": "feedback",
      "label": "re-attempt after backoff plus jitter"
    },
    {
      "from": "retry",
      "to": "dlq",
      "kind": "async",
      "label": "attempts exhausted"
    }
  ],
  "stages": [
    {
      "adds": [
        "event",
        "store",
        "queue"
      ],
      "note": "One customer endpoint hanging for 30 seconds must not become your outage, so the producer persists the event and hands delivery to a separate queue-driven service instead of calling inline."
    },
    {
      "adds": [
        "worker",
        "endpoint"
      ],
      "note": "The receiver is outside your control, so every attempt carries a short per-attempt timeout, and the payload is signed with HMAC-SHA256 over the raw body plus a timestamp so the consumer can verify it and reject replays."
    },
    {
      "adds": [
        "retry"
      ],
      "note": "A down endpoint has to be able to come back without every pending event arriving at once, so failures retry with exponential backoff plus jitter over hours rather than in lockstep."
    },
    {
      "adds": [
        "dlq"
      ],
      "note": "An event that exhausts its attempts must stay visible rather than disappear, so it lands in a dead-letter store with an alert and a redrive path."
    },
    {
      "adds": [
        "breaker"
      ],
      "note": "Workers are shared and endpoints vary wildly, so per-tenant concurrency limits and a breaker that stops hammering a failing endpoint are what keep one bad customer from starving everyone else."
    }
  ],
  "caption": "Delivery is at-least-once by construction: the mark-delivered arc only closes on a 2xx, so a crash before it is recorded means the consumer sees the event id twice."
}
\`\`\`

**Recap:** guarantee at-least-once (persist, enqueue, ack on 2xx) with a stable event id so consumers dedupe, deliver from a separate queue-driven service (never inline), retry with exponential backoff plus jitter over a long window, sign payloads with HMAC-SHA256 plus timestamp and rotate secrets, make ordering opt-in per resource key, and protect everyone with dead-letters plus per-tenant isolation and circuit breakers.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A customer reports they processed the same payment.succeeded event twice. What is the correct response?",
  "options": [
    {
      "label": "Delivery is at-least-once by design, every payload carries a stable event id, and consumers are documented to dedupe on it",
      "correct": true,
      "feedback": "Right. Exactly-once delivery to an arbitrary external endpoint is not achievable, so the guarantee is stated honestly and idempotency is pushed to the consumer."
    },
    {
      "label": "It is a bug in the delivery service, which should mark delivered before sending so redelivery cannot happen",
      "feedback": "Marking before the endpoint acknowledges turns duplicates into lost events, which is far worse, and it still cannot be atomic with an external HTTP call."
    },
    {
      "label": "Enable strict ordering for that tenant, which also removes the duplicates",
      "feedback": "Ordering is about sequence, not count. Holding events per resource key still redelivers an event whose acknowledgement was lost."
    }
  ],
  "reveal": "Everything here follows from the receivers being outside your control. The guarantee is at-least-once: persist the event, enqueue a delivery task, and mark delivered only on a 2xx, with a stable event id so consumers dedupe. Delivery lives in a separate queue-driven service, never inline in the producer. Failures retry with exponential backoff plus jitter over hours, with a per attempt timeout. Payloads are signed with HMAC-SHA256 over the raw body plus a timestamp, with replay rejection and rotatable secrets. Ordering is opt-in per resource key because it costs throughput. And dead-letters, per-tenant queues and concurrency limits, and circuit breakers keep one bad endpoint from starving everyone else."
}
\`\`\`
`.trim()

const paymentLedgerTeach = `
## "Roughly correct" is a failing answer

Payments is the interview where "roughly correct" is a failing answer. The whole problem is money that must never be double-charged, never lost, and always auditable, and every design choice flows from that. Volume is modest by web standards (a large processor might do 5K to 50K payments/sec at peak), so this is a correctness problem, not a throughput problem.

## Idempotency, because retries are guaranteed

Networks time out, clients resubmit, and your own workers retry after crashes. Every mutating request carries a client-generated idempotency key (a UUID the client mints per logical intent). The payment service stores that key with the request result in a dedup table before doing work, keyed uniquely so a second request with the same key returns the first result instead of charging again. This turns at-least-once delivery into effectively-once behavior. Without it, one dropped ACK becomes a double charge.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Where does an account balance live?",
  "options": [
    {
      "label": "Nowhere as an authoritative field: it is derived by summing that account's immutable journal entries",
      "correct": true,
      "feedback": "Right. A cached or materialized balance is a fine optimization on top, but the entries have to stay the source of truth or reconciliation and audit have nothing to stand on."
    },
    {
      "label": "In a balance column updated in the same transaction as the entry, so reads stay cheap",
      "feedback": "Doing it inside the transaction keeps them agreeing today. Treating the column as truth is what removes the audit trail, because a bug that skews it leaves nothing to recompute against."
    },
    {
      "label": "In the payment provider, which is authoritative for the customer's money",
      "feedback": "The provider knows what it settled, not your internal wallet positions, and you still have to reconcile your ledger against its settlement report."
    }
  ]
}
\`\`\`

## Double-entry, immutable ledger

The ledger is the source of truth, and it must be double-entry and immutable. Instead of storing a mutable \`balance\` column you update in place, you append immutable journal entries: every movement of money is two entries that sum to zero (debit one account, credit another). A charge of $50 becomes a debit to the customer's funding account and a credit to the merchant's payable account. A balance is then a derived sum of entries, never an overwritten field. This gives you a complete audit trail, makes reconciliation with the bank statement mechanical, and makes bugs detectable (entries that do not sum to zero are corruption you can alarm on).

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "entry",
    "account",
    "side",
    "amount"
  ],
  "rows": [
    [
      "jrnl-1",
      "customer funding account",
      "debit",
      "-50.00"
    ],
    [
      "jrnl-2",
      "merchant payable account",
      "credit",
      "+50.00"
    ],
    [
      "",
      "sum of entries",
      "",
      "0.00"
    ]
  ],
  "highlightCols": [
    "amount"
  ],
  "caption": "The 50 dollar charge as two immutable journal entries that sum to zero. A balance is a derived SUM over an account's entries, never an overwritten column."
}
\`\`\`

**Interview nuance:** the fastest way to fail this round is proposing \`UPDATE accounts SET balance = balance - 50\`. Say explicitly that you use an append-only double-entry ledger and derive balances, because mutable balances make audit and reconciliation impossible and hide bugs.

## Coordinating across systems with a saga

A charge spans several systems (your wallet/ledger, an external provider like Stripe or Adyen, and the orders service), and you cannot hold a distributed [ACID transaction](/learn/system-design/data-storage/sd-l2-relational-acid) across an external API. A transaction is one all-or-nothing unit of work: every step lands or none does. A single database can promise that about its own rows, and nobody can promise it about someone else's API. Use a [saga](/learn/system-design/distributed-core/sd-l5-sagas) instead: a run of ordinary local transactions, each paired with a compensating action that undoes it if a later step fails. The orchestrator: (1) reserves funds in the ledger as a pending entry, (2) calls the provider with an idempotency key, (3) on success posts the settled ledger entries and marks the order paid, (4) on failure posts a compensating reversal. State lives in a durable workflow so a crash resumes rather than orphans money.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The charge as a saga over an append-only ledger",
  "nodes": [
    {
      "id": "client",
      "label": "Client (mints one idempotency key per logical intent)",
      "kind": "client"
    },
    {
      "id": "api",
      "label": "Payment API",
      "kind": "service"
    },
    {
      "id": "dedup",
      "label": "Dedup table (idempotency key, unique, written before the work)",
      "kind": "db"
    },
    {
      "id": "saga",
      "label": "Saga orchestrator in a durable workflow (a crash resumes rather than orphans money)",
      "kind": "service"
    },
    {
      "id": "pending",
      "label": "Ledger: pending entry",
      "kind": "db"
    },
    {
      "id": "provider",
      "label": "Provider (Stripe, Adyen), called with an idempotency key",
      "kind": "external"
    },
    {
      "id": "settle",
      "label": "Ledger: settled double-entry pair, summing to zero",
      "kind": "db"
    },
    {
      "id": "order",
      "label": "Order marked paid",
      "kind": "service"
    },
    {
      "id": "reversal",
      "label": "Compensating reversal entry (appended, never a delete)",
      "kind": "db"
    },
    {
      "id": "webhook",
      "label": "Provider webhook (at-least-once, deduped on the provider event id)",
      "kind": "external"
    },
    {
      "id": "recon",
      "label": "Daily reconciliation against the settlement report",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "api",
      "kind": "sync",
      "label": "idempotency key"
    },
    {
      "from": "api",
      "to": "dedup",
      "kind": "sync",
      "label": "stored before any work"
    },
    {
      "from": "dedup",
      "to": "saga",
      "kind": "sync",
      "label": "a repeat key returns the first result instead of charging again"
    },
    {
      "from": "saga",
      "to": "pending",
      "kind": "sync",
      "label": "reserve funds"
    },
    {
      "from": "pending",
      "to": "provider",
      "kind": "sync",
      "label": "charge"
    },
    {
      "from": "provider",
      "to": "settle",
      "kind": "sync",
      "label": "on success"
    },
    {
      "from": "settle",
      "to": "order",
      "kind": "sync"
    },
    {
      "from": "provider",
      "to": "reversal",
      "kind": "async",
      "label": "on failure"
    },
    {
      "from": "reversal",
      "to": "pending",
      "kind": "feedback",
      "label": "reverses the pending entry"
    },
    {
      "from": "provider",
      "to": "webhook",
      "kind": "async",
      "label": "confirmation arrives later"
    },
    {
      "from": "webhook",
      "to": "saga",
      "kind": "feedback",
      "label": "handler is idempotent too"
    },
    {
      "from": "settle",
      "to": "recon",
      "kind": "sync",
      "label": "sum the entries, compare to the report"
    }
  ],
  "stages": [
    {
      "adds": [
        "client",
        "api",
        "dedup"
      ],
      "note": "One dropped acknowledgement otherwise becomes a double charge, so every mutating request carries a client-generated idempotency key and the dedup row is written before the work is done."
    },
    {
      "adds": [
        "saga",
        "pending"
      ],
      "note": "You cannot hold a distributed transaction across an external provider, so the charge becomes a sequence of local transactions and the first one only reserves funds as a pending entry."
    },
    {
      "adds": [
        "provider",
        "settle",
        "order"
      ],
      "note": "The provider call is the step that can time out, so it carries its own idempotency key, and only on success do the settled pair and the paid order follow."
    },
    {
      "adds": [
        "reversal"
      ],
      "note": "An audit trail cannot survive an overwrite, so a failure is corrected by appending a compensating reversal rather than by editing what was already recorded."
    },
    {
      "adds": [
        "webhook"
      ],
      "note": "Providers confirm asynchronously and their webhooks are at-least-once as well, so that handler dedupes on the provider event id before it touches the saga."
    },
    {
      "adds": [
        "recon"
      ],
      "note": "Entries that disagree with the money that actually moved are an incident, so the day's entries are summed and compared with the provider settlement report."
    }
  ],
  "caption": "Balances are never a column here: every account balance is a derived sum over these immutable entries, which is what makes reconciliation mechanical."
}
\`\`\`

Providers confirm asynchronously via webhooks, which are themselves at-least-once, so webhook handlers must be idempotent too (dedup on the provider's event id). Reconcile daily by summing ledger entries and comparing to the provider's settlement report; any drift is an incident. Layer PCI scope reduction and fraud hooks on top. PCI is the card industry's security standard, and the cheapest way to satisfy it is to keep card data out of your systems entirely: never store raw PANs (the primary account numbers, the long digits on the front of the card), and let the provider hand you back a token that stands in for the card everywhere you would have kept the number.

**Recap:** idempotency keys on every mutating call turn retries safe, an append-only double-entry ledger with derived balances gives auditability and reconciliation, and a saga with compensations plus idempotent webhook handling coordinates the provider, wallet, and orders without a distributed transaction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A charge touches your ledger, an external provider, and the orders service. How do you keep them consistent?",
  "options": [
    {
      "label": "A saga of local transactions, with compensating reversals",
      "correct": true,
      "feedback": "Right, and name the steps: a pending ledger entry, the provider call carrying an idempotency key, then the settled entries and the order marked paid, with a compensating reversal if any step fails. The part people skip is holding it in a durable workflow, so a crash mid saga resumes rather than orphaning money."
    },
    {
      "label": "A distributed two phase commit across the ledger, the provider and the orders service",
      "feedback": "You cannot enlist an external payment provider in your transaction manager, and holding a prepare open across a third party call is exactly the coupling a saga avoids."
    },
    {
      "label": "Fire the three writes asynchronously and let the nightly reconciliation fix any drift",
      "feedback": "Reconciliation detects drift, it does not create consistency. Money in an unknown state overnight is an incident, not a design."
    }
  ],
  "reveal": "Correctness, not throughput, is the whole problem. Idempotency keys on every mutating call turn guaranteed retries into safe retries, because a dropped acknowledgement otherwise becomes a double charge. The ledger is append-only and double-entry: each movement is two entries summing to zero, balances are derived sums, and entries that fail to sum to zero are corruption you can alarm on. Coordination across the provider, the wallet and orders is a saga with compensating reversals in a durable workflow, provider webhooks are at-least-once so their handlers dedupe on the provider's event id, and daily reconciliation against the settlement report is what proves the whole thing."
}
\`\`\`
`.trim()

const ecommerceFlashSaleTeach = `
## Correctness and concurrency collide

A flash sale is the interview where correctness and concurrency collide. You have a finite inventory (10,000 concert seats), millions of buyers arriving in the same second, and one absolute rule: never oversell. Everything else (fairness, UX, latency) is negotiable, but selling seat 4A twice is a lawsuit.

## The read-modify-write race

If two requests both read \`available = 1\`, both decide "yes, buy," and both write \`available = 0\`, you have sold one item twice. Naive application-level checks always lose under concurrency. You need the decrement to be atomic. Three real options: (1) an atomic conditional update in the database, \`UPDATE inventory SET available = available - 1 WHERE item_id = ? AND available > 0\`, and check that exactly one row changed; (2) an atomic operation in Redis (DECR with a Lua script that rejects going below zero), serving as a fast front-line counter backed by durable storage; (3) a per-item serialized queue where a single consumer processes purchase requests for a hot item in order, converting contention into a sequential log.

**Interview nuance:** interviewers deliberately probe the race. State plainly that you never do "read available, then write" in app code; the check and decrement must be a single atomic operation, and you verify the affected-row count to confirm you actually won the decrement.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Flash sale: two buyers, one seat",
  "actors": [
    {
      "id": "buyer1",
      "label": "Buyer 1"
    },
    {
      "id": "buyer2",
      "label": "Buyer 2"
    },
    {
      "id": "service",
      "label": "Service"
    },
    {
      "id": "db",
      "label": "Database"
    }
  ],
  "toggles": [
    {
      "id": "atomic",
      "label": "Atomic decrement",
      "description": "check and decrement in one conditional UPDATE where available > 0; verify exactly one row changed"
    }
  ],
  "steps": [
    {
      "from": "buyer1",
      "to": "service",
      "label": "buy 1 ticket",
      "kind": "request",
      "state": {
        "available": "1",
        "sold": "0"
      }
    },
    {
      "from": "buyer2",
      "to": "service",
      "label": "buy 1 ticket",
      "kind": "request"
    },
    {
      "from": "service",
      "to": "db",
      "label": "read available (B1)",
      "kind": "request",
      "when": "!atomic"
    },
    {
      "from": "db",
      "to": "service",
      "label": "available = 1",
      "kind": "response",
      "when": "!atomic"
    },
    {
      "from": "service",
      "to": "db",
      "label": "read available (B2)",
      "kind": "request",
      "when": "!atomic"
    },
    {
      "from": "db",
      "to": "service",
      "label": "available = 1 again",
      "kind": "response",
      "when": "!atomic"
    },
    {
      "from": "service",
      "to": "db",
      "label": "B1 write: decrement",
      "kind": "request",
      "when": "!atomic",
      "state": {
        "available": "0",
        "sold": "1"
      }
    },
    {
      "from": "service",
      "to": "db",
      "label": "B2 write: decrement",
      "kind": "request",
      "status": "error",
      "when": "!atomic",
      "state": {
        "available": "-1",
        "sold": "2"
      },
      "predict": {
        "question": "Buyer 2's write is about to commit. What does the database end up with?",
        "options": [
          "available -1, sold 2: oversell",
          "the write fails, 0 rows changed",
          "the database blocks buyer 2"
        ]
      }
    },
    {
      "from": "service",
      "to": "buyer1",
      "label": "confirmed",
      "kind": "response",
      "when": "!atomic"
    },
    {
      "from": "service",
      "to": "buyer2",
      "label": "confirmed: oversold!",
      "kind": "response",
      "status": "error",
      "when": "!atomic"
    },
    {
      "from": "service",
      "to": "db",
      "label": "B1: decrement if > 0",
      "kind": "request",
      "when": "atomic",
      "state": {
        "available": "0",
        "sold": "1"
      }
    },
    {
      "from": "db",
      "to": "service",
      "label": "1 row changed",
      "kind": "response",
      "when": "atomic"
    },
    {
      "from": "service",
      "to": "db",
      "label": "B2: decrement if > 0",
      "kind": "request",
      "when": "atomic",
      "predict": {
        "question": "Buyer 2's write is about to commit. What does the database end up with?",
        "options": [
          "available -1, sold 2: oversell",
          "the write fails, 0 rows changed",
          "the database blocks buyer 2"
        ]
      }
    },
    {
      "from": "db",
      "to": "service",
      "label": "0 rows changed",
      "kind": "response",
      "status": "error",
      "when": "atomic",
      "state": {
        "available": "0",
        "sold": "1"
      }
    },
    {
      "from": "service",
      "to": "buyer1",
      "label": "confirmed",
      "kind": "response",
      "when": "atomic"
    },
    {
      "from": "service",
      "to": "buyer2",
      "label": "sold out, no oversell",
      "kind": "response",
      "when": "atomic"
    }
  ],
  "caption": "With the toggle off, both buyers read available = 1 and both writes land: sold = 2, available = -1. Flip 'Atomic decrement' and the check and decrement become one operation, so buyer 2 changes 0 rows and fails cleanly."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You decrement inventory when a buyer adds the last seat to their cart. The buyer then wanders off and never checks out. What has to exist?",
  "options": [
    {
      "label": "A hold with a TTL, plus a sweeper or a lazy check that atomically increments the seat back when it expires",
      "correct": true,
      "feedback": "Right. The hold makes the seat unavailable during the cart window without permanently destroying it, and the automatic release is what stops abandoned carts from leaking inventory."
    },
    {
      "label": "Nothing: the seat is committed, and an abandoned cart is the buyer's problem",
      "feedback": "Then every abandoned cart burns real inventory, and a sold out event ends with empty seats. The decrement has to be reversible on a timer."
    },
    {
      "label": "Move the decrement to the payment step instead, so nothing is ever held",
      "feedback": "Then two buyers can both reach payment for the last seat, and one of them gets a charge and no seat. The hold exists precisely to prevent that."
    }
  ]
}
\`\`\`

## Reservation holds

Real commerce does not charge instantly, so you need reservation holds. When a buyer adds a seat to their cart, you decrement inventory and create a hold with a TTL (say 10 minutes). The seat is unavailable to others during the hold. If the buyer completes checkout, the hold converts to a sale; if the TTL expires, a background sweeper (or a lazy check on next read) releases the seat back to inventory via an atomic increment. This prevents both oversell and permanent leakage from abandoned carts. Optimistic locking (version numbers, retry on conflict) works when contention is low; pessimistic locking or serialized queues are better for genuinely hot items where most optimistic attempts would fail and retry-storm. Put a number on "low" and "hot": when k buyers read the same row version in the same instant, exactly one commits and the other k-1 have to re-read and try again, so the first-try success rate is about 1 in k. At 5 simultaneous buyers per item that is 1 in 5 succeeding and a bit of wasted work; at 50 it is 1 in 50, with 49 attempts bouncing off and coming straight back, which is the retry storm. The crossover sits somewhere around a dozen concurrent buyers on one item: below it optimistic locking is free (no lock held, no queue to run), above it a pessimistic lock or one serialized queue per item does less total work, because each buyer waits once instead of failing repeatedly.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Five million people arrive in the same second. Your decrement is a single atomic operation, so oversell is impossible. Is the design done?",
  "options": [
    {
      "label": "No: a waiting room has to bound what reaches the counter",
      "correct": true,
      "feedback": "Right. Correctness and capacity are separate problems. Every one of those requests still has to reach the single counter, so the waiting room admits users in controlled batches at a rate the backend can absorb, and the inventory store sees bounded QPS no matter how many people showed up."
    },
    {
      "label": "Yes: correctness holds, and the excess requests simply fail fast on a sold out check",
      "feedback": "Failing fast still costs a full round trip through your stack per request, and five million of them in one second melt the tier long before the correctness argument matters."
    },
    {
      "label": "No: add read replicas of the inventory row so the check is cheaper",
      "feedback": "Replicas serve reads. The decrement is a write against one row, and all five million arrivals want that same write, so read scaling never touches the contended path."
    }
  ]
}
\`\`\`

## The waiting room

You cannot let 5 million people hit checkout simultaneously; you would melt the inventory store no matter how atomic it is. Put a virtual waiting room in front: arriving users get a queue token, are shown a "you are number 480,000 in line" page, and are admitted in controlled batches at a rate the backend can absorb (say 5,000 checkouts/sec). This sheds and paces load and provides fairness (FIFO or a randomized lottery to defeat bots). Only admitted users can even attempt a reservation, so the inventory store sees bounded QPS regardless of how many people showed up.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Pace the crowd, then let one atomic counter do the rest",
  "reveal": "all",
  "nodes": [
    {
      "id": "arrivals",
      "label": "5M arrivals",
      "kind": "client"
    },
    {
      "id": "room",
      "label": "Waiting room: a queue token, FIFO or a lottery to defeat bots, admitting about 5,000 per second",
      "kind": "queue"
    },
    {
      "id": "reservation",
      "label": "Reservation: one atomic conditional decrement, never read-then-write",
      "kind": "service"
    },
    {
      "id": "inventory",
      "label": "Inventory counter (a sold-out item is bounded by this single counter)",
      "kind": "db"
    },
    {
      "id": "sweeper",
      "label": "Hold with a TTL, released by a sweeper or a lazy check on the next read",
      "kind": "service"
    },
    {
      "id": "checkout",
      "label": "Checkout saga",
      "kind": "service"
    },
    {
      "id": "payment",
      "label": "Payment",
      "kind": "external"
    },
    {
      "id": "sale",
      "label": "Hold converted to a sale",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "arrivals",
      "to": "room",
      "kind": "sync"
    },
    {
      "from": "room",
      "to": "reservation",
      "kind": "sync",
      "label": "only admitted users may attempt one"
    },
    {
      "from": "reservation",
      "to": "inventory",
      "kind": "sync",
      "label": "decrement"
    },
    {
      "from": "reservation",
      "to": "sweeper",
      "kind": "async",
      "label": "the cart window, say 10 minutes"
    },
    {
      "from": "reservation",
      "to": "checkout",
      "kind": "sync"
    },
    {
      "from": "checkout",
      "to": "payment",
      "kind": "sync"
    },
    {
      "from": "payment",
      "to": "sale",
      "kind": "sync"
    },
    {
      "from": "sweeper",
      "to": "inventory",
      "kind": "feedback",
      "label": "TTL expiry: atomic increment releases the seat"
    }
  ],
  "caption": "The waiting room is what keeps the inventory store at bounded QPS however many people showed up, because you cannot shard a single seat."
}
\`\`\`

Hot-item sharding has a limit: you cannot shard a single seat, so the truly contended item is serialized. Accept that a sold-out item's throughput is bounded by one atomic counter, and design the waiting room so most users never reach it.

**Recap:** prevent oversell with a single atomic conditional decrement (never read-then-write), use reservation holds with TTL and automatic release for the cart window, and put a fair, rate-limiting waiting room in front to shed and pace the spike so the inventory store sees bounded load.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Why can you not scale the hot item the way you scale everything else, by sharding its counter?",
  "options": [
    {
      "label": "A single seat cannot be split, so it is serialized by nature",
      "correct": true,
      "feedback": "Right. A sold out item's throughput is capped by one atomic counter no matter how many machines you own, so the only lever left is how many requests ever reach it. That is what makes the waiting room a requirement rather than a nicety."
    },
    {
      "label": "You can: split 10,000 seats into ten counters of 1,000 and decrement a random one",
      "feedback": "That works while stock is plentiful and fails at the end. A request landing on an empty shard sees sold out while seats remain elsewhere, so you either mislead buyers or rebalance under exactly the contention you were avoiding."
    },
    {
      "label": "Because a decrement spread across shards is no longer atomic",
      "feedback": "Each shard's decrement is still atomic on its own. What you lose is a single truthful view of remaining stock."
    }
  ],
  "reveal": "One absolute rule, never oversell, and three mechanisms serving it. The decrement is a single atomic conditional operation, a conditional UPDATE whose affected row count you check, a Lua guarded Redis DECR, or a per item serialized queue, and never a read followed by a write in application code. Reservation holds with a TTL cover the cart window and release automatically so abandoned carts do not leak inventory. And a waiting room in front sheds and paces the spike, admitting users FIFO or by lottery at a rate the backend can absorb, because the truly contended item is serialized and the only lever left is how many requests reach it."
}
\`\`\`
`.trim()

const webCrawlerTeach = `
## The canonical large-scale batch pipeline

A web crawler is the canonical large-scale batch pipeline: discover, fetch, dedup, store, and repeat, across billions of pages, without getting banned. The interview tests whether you can build a distributed producer-consumer loop that is polite, deduplicated, and incrementally fresh.

## The frontier

The heart is the frontier: the queue of URLs to fetch.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Suppose the frontier were a single priority queue and fetchers always pulled the highest priority URL available. What goes wrong first?",
  "options": [
    {
      "label": "A high value host's URLs cluster at the top, so you hammer one site at thousands of requests per second and get blocked",
      "correct": true,
      "feedback": "Right, and politeness is the first thing interviewers probe. It is why the frontier is two layers: front queues for priority, back queues holding one host each with a per-host delay."
    },
    {
      "label": "Low priority URLs are never fetched, so the crawl misses most of the web",
      "feedback": "Starvation is a real scheduling concern, handled with priority bands and aging. The failure that ends the crawl is getting banned by the hosts you care about most."
    },
    {
      "label": "The queue grows without bound, because link extraction adds URLs faster than fetchers remove them",
      "feedback": "The frontier does grow enormous and needs durable storage. Size is a capacity problem you plan for; politeness is a correctness problem that stops the crawler working at all."
    }
  ]
}
\`\`\`

So the frontier is not a single FIFO. It must do two jobs at once: prioritize (crawl important, fresh, high-PageRank pages first) and enforce politeness (never hammer one host). The classic design (Mercator style) uses two layers of queues: front queues for priority (a URL is assigned to a priority band) and back queues for politeness (each back queue holds URLs for exactly one host, and a per-host timer enforces a minimum delay, respecting \`Crawl-delay\` and robots.txt). A heap of "next-fetch-time per host" tells the fetchers which host is due. This is what keeps you from sending 10,000 requests/sec to one small site and getting your IP blocked.

**Interview nuance:** politeness is the single most common thing juniors omit and the first thing interviewers probe. Say explicitly: fetch robots.txt per host (and cache it), enforce a per-host rate limit / min delay, identify with a real User-Agent, and back off on 429/503. A crawler without politeness gets banned and is useless.

### Two inbound edges into the frontier

Link extraction is one way URLs enter the frontier, and it is the slow one. A URL only enters after some page that links to it has been fetched, so the time from publication to discovery is bounded by how often you happen to recrawl the referring page. Your fetchers are not the term that matters:

\`\`\`
09:00:00  publisher posts /2026/quake; the homepage now links to it
          (you last fetched that homepage at 08:47, on its change-rate schedule)
09:02:00  homepage recrawled
09:02:04  link extractor emits /2026/quake, dedup says new, frontier accepts it
09:02:06  host is due, fetcher pulls the article

          discovery latency 2m 04s     fetch latency 2s
\`\`\`

So publishers declare their own new URLs, and a crawler that wants a sub-minute SLA reads those declarations as a **second inbound edge into the frontier** that never waits on a referring page.

**Sitemaps.** \`robots.txt\` points at a sitemap: a list of the site's URLs, each with a \`lastmod\` timestamp. Poll it and diff it against your seen-set:

\`\`\`
GET https://news.example.com/robots.txt
  Sitemap: https://news.example.com/sitemap-news.xml

GET https://news.example.com/sitemap-news.xml          <- polled every 30s
  <url><loc>.../2026/quake</loc><lastmod>2026-08-14T09:00:11Z</lastmod></url>
  <url><loc>.../2026/budget</loc><lastmod>2026-08-13T18:02:00Z</lastmod></url>

  /2026/quake   unseen loc                          -> inject into the frontier
  /2026/budget  known, lastmod > our last fetch     -> inject as a recrawl
  everything else: lastmod unchanged                -> skip, no fetch

09:00:30  /2026/quake is in the frontier, 19s after publication
\`\`\`

One small polled document discovered it, and no referring page was fetched at all. The poll interval, not the recrawl schedule of some other page, is now the discovery-latency term, and you set it per source.

**WebSub (formerly PubSubHubbub)** removes the poll. The publisher's feed names a hub; you subscribe once, and the hub calls you on publish:

\`\`\`
once, at subscribe time:
  POST https://hub.example.com/
    hub.mode=subscribe
    hub.topic=https://news.example.com/feed.atom
    hub.callback=https://crawler.example.com/websub

on every publish, the hub POSTs you (you are polling nothing):
  POST https://crawler.example.com/websub
    <entry><link href=".../2026/quake"/><updated>2026-08-14T09:00:11Z</updated></entry>

09:00:12  /2026/quake is in the frontier, ~1s after publication
\`\`\`

RSS and Atom feeds sit between the two: polled like a sitemap, but small and ordered newest-first, so a tight loop over an active source is cheap. All three routes drop a URL into the same frontier and out through the same per-host back queue, so politeness is unchanged: you are buying discovery speed from the publisher's own announcement, not from fetching anyone harder. That is what makes discovery latency and fetch latency separate tunable terms rather than one number.

## Dedup at two levels

URL dedup: before adding a URL to the frontier, check whether you have seen it, using a normalized URL (canonicalize scheme/host/case, strip tracking params, resolve relative links). At billions of URLs a hash set in memory is too big, so use a bloom filter (or scalable variant) for a fast "definitely new / probably seen" check backed by a durable seen-set store; a bloom filter's false positives cost you a few dropped new URLs, which is acceptable. Price both sides at 10 billion URLs: an exact hash set is roughly 400 GB of RAM once you count the hashes and the table overhead, while a bloom filter tuned to a 1 percent false-positive rate needs about 10 bits per URL, so about 12 GB. The 33x saving is paid for by roughly 1 new URL in 100 being wrongly called "seen" and never crawled, and at web scale that is noise: anything worth having is linked from many pages, so the same URL usually arrives again from a different one. Content dedup: many URLs return identical or near-identical content (mirrors, session-id URLs, print pages). Hash the content (or compare shingles, which means chopping the page into overlapping runs of a few words and measuring how many runs two pages share, with MinHash or simhash making that comparison cheap) so you do not index the same page a million times. This also helps with crawler traps (infinite calendars, faceted-search URL explosions) which you additionally bound with max-depth and per-host URL caps.

## Fetching and freshness

Fetching is distributed and I/O-bound. Run many fetcher workers pulling due URLs from the frontier, with async I/O for high concurrency per box, DNS caching (DNS lookups are a real bottleneck at scale, cache aggressively), and connection reuse. Fetched pages go to a raw store (S3/HDFS) as the crawl corpus, a link-extraction stage parses out new URLs and feeds them back to the frontier (the loop), and the corpus feeds a downstream indexing pipeline that builds the inverted index.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The crawl loop",
  "nodes": [
    {
      "id": "frontier",
      "label": "Frontier (front: priority, back: per-host politeness)",
      "kind": "queue"
    },
    {
      "id": "discovery",
      "label": "Publisher-declared discovery (sitemap lastmod polls, RSS/Atom, WebSub push)",
      "kind": "service"
    },
    {
      "id": "fetchers",
      "label": "Fetchers (async I/O, DNS cache, robots check)",
      "kind": "service"
    },
    {
      "id": "raw_store",
      "label": "Raw store (S3)",
      "kind": "db"
    },
    {
      "id": "link_extractor",
      "label": "Link extractor",
      "kind": "service"
    },
    {
      "id": "url_dedup",
      "label": "URL dedup (bloom filter)",
      "kind": "service"
    },
    {
      "id": "content_dedup",
      "label": "Content dedup (simhash)",
      "kind": "service"
    },
    {
      "id": "indexer",
      "label": "Indexer (inverted index)",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "discovery",
      "to": "frontier",
      "kind": "async",
      "label": "URLs the publisher announced, no referring page needed"
    },
    {
      "from": "frontier",
      "to": "fetchers",
      "kind": "async",
      "label": "due URLs (per-host timer)"
    },
    {
      "from": "fetchers",
      "to": "raw_store",
      "kind": "sync",
      "label": "fetched pages"
    },
    {
      "from": "raw_store",
      "to": "link_extractor",
      "kind": "async"
    },
    {
      "from": "link_extractor",
      "to": "url_dedup",
      "kind": "sync",
      "label": "normalized URLs"
    },
    {
      "from": "url_dedup",
      "to": "frontier",
      "kind": "async",
      "label": "new URLs re-enter the loop"
    },
    {
      "from": "raw_store",
      "to": "content_dedup",
      "kind": "async"
    },
    {
      "from": "content_dedup",
      "to": "indexer",
      "kind": "async",
      "label": "deduped corpus"
    }
  ],
  "stages": [
    {
      "adds": [
        "frontier",
        "discovery",
        "fetchers"
      ],
      "note": "The heart is the frontier: front queues assign priority, each back queue holds one host, and a next-fetch-time heap enforces the per-host delay so you never hammer one small site. Distributed fetchers pull only the hosts that are due. Note the two inbound edges: publisher-declared discovery (sitemap lastmod, feeds, WebSub push) enters here directly, while link extraction closes the loop from the other side."
    },
    {
      "adds": [
        "raw_store"
      ],
      "note": "Fetched pages land in a raw store (S3/HDFS): the durable crawl corpus that feeds everything downstream."
    },
    {
      "adds": [
        "link_extractor",
        "url_dedup"
      ],
      "note": "Link extraction closes the loop: new URLs are canonicalized and checked against a bloom filter (definitely new vs probably seen) backed by a durable seen-set, so billions of URLs stay affordable."
    },
    {
      "adds": [
        "content_dedup",
        "indexer"
      ],
      "note": "Content dedup (simhash/MinHash) stops mirrors, session-id URLs, and crawler traps from being indexed a million times; the deduped corpus feeds the indexing pipeline that builds the inverted index."
    }
  ],
  "caption": "A distributed producer-consumer loop: polite, deduplicated, and incrementally fresh."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You have crawled a billion pages once. How do you keep the corpus fresh?",
  "options": [
    {
      "label": "Adaptive recrawl by estimated change rate, with conditional GETs",
      "correct": true,
      "feedback": "Right. News changes hourly and an archive page never does, so the recrawl budget follows the change rate rather than the calendar. An If-Modified-Since or ETag request then makes the check almost free: an unchanged page costs a 304 instead of a full fetch."
    },
    {
      "label": "Recrawl everything on a fixed cycle, so no page is ever staler than the cycle length",
      "feedback": "A uniform cycle spends the same budget on a news homepage as on a decade old archive, so either the news is stale or most of the crawl is wasted."
    },
    {
      "label": "Rely on link extraction to rediscover changed pages, since a changed page usually gets relinked",
      "feedback": "Discovery finds new URLs, not new content at a URL you already have. A page can change without anyone linking to it again."
    }
  ]
}
\`\`\`

Freshness needs incremental recrawl, not one-shot. Estimate change rates per page (news changes hourly, an archive never does) and schedule recrawls adaptively, using HTTP conditional GETs (If-Modified-Since / ETag) so unchanged pages cost a cheap 304 instead of a full refetch.

**Recap:** a two-layer frontier balances priority and per-host politeness, bloom-filter URL dedup plus simhash content dedup avoid redundant work and traps, distributed async fetchers with DNS caching do the I/O, and adaptive incremental recrawl with conditional GETs keeps the corpus fresh. Discovery is its own term with its own inbound edge: sitemap \`lastmod\` polls, feeds, and WebSub pushes put a URL in the frontier without waiting for a referring page to be recrawled.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Which dedup does the bloom filter do, and what does its error rate cost you?",
  "options": [
    {
      "label": "URL dedup before the frontier: a false positive drops a genuinely new URL, an acceptable loss at billions of URLs",
      "correct": true,
      "feedback": "Right. The filter answers definitely new or probably seen, backed by a durable seen-set, and its one sided error costs you the occasional missed page rather than duplicated work."
    },
    {
      "label": "Content dedup after fetch: a false positive drops a genuinely new page, an acceptable loss",
      "feedback": "Near duplicate content is caught with simhash or MinHash shingling over the fetched bytes. The bloom filter sits earlier, on normalized URLs, to keep the seen set affordable."
    },
    {
      "label": "URL dedup, and a false positive causes the same URL to be crawled twice",
      "feedback": "The error runs the other way. A bloom filter never reports new for something it has seen, so it can only claim seen for something new, which means a missed URL, not a duplicate fetch."
    }
  ],
  "reveal": "A crawler is a producer-consumer loop with four disciplines. The frontier does priority and politeness at once, front queues banding by importance and back queues holding one host each behind a next-fetch-time heap, with robots.txt cached per host and backoff on 429 and 503. Dedup happens twice: bloom filtered normalized URLs before the frontier, and content hashing or simhash after the fetch, which also blunts mirrors and crawler traps alongside depth and per-host caps. Fetching is distributed and I/O bound, so async workers with aggressive DNS caching and connection reuse. And freshness is adaptive recrawl with conditional GETs, not a single pass."
}
\`\`\`
`.trim()

const metricsMonitoringTeach = `
## Write throughput and cardinality control

A metrics platform ingests a firehose of numbers over time (millions of data points per second from thousands of hosts), stores them cheaply, serves fast dashboard queries, and fires alerts. The interview is really about two things: write throughput into a time-series database, and controlling cardinality so cost does not explode.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A team adds a user_id label to http_requests_total so they can slice by customer. You have ten million users. What does that cost?",
  "options": [
    {
      "label": "Every series it already had, multiplied by ten million",
      "correct": true,
      "feedback": "Right, and the multiplication is the part that surprises people. A series is a unique combination of label values, so the new label does not add ten million series, it multiplies the series you already had by ten million. A metric already split by 200 services, 5 regions and 8 status codes is 8,000 series; add the user id and it is 80 billion. Unbounded fields like user id, request id or email are what actually take these systems down."
    },
    {
      "label": "Nothing at storage time: labels are just strings attached to the same series, so only queries get more complex",
      "feedback": "The label values are what define the series. A new value is a new series to index and store, not extra text hanging off an existing one."
    },
    {
      "label": "Slower writes but similar storage, since time series data compresses extremely well",
      "feedback": "Compression works within a series, where timestamps are regular and adjacent values are similar. Cardinality multiplies the number of series, and compression has nothing to work with across them."
    }
  ]
}
\`\`\`

## The cardinality trap

A metric is a name plus a set of labels plus a timestamped value: \`http_requests_total{service="checkout", region="us-east", status="200"} = 4823 @ t\`. The unique combination of label values is a time series. Here is the trap that dominates this problem: cardinality is the product of all label value counts, so a new label MULTIPLIES rather than adds. The metric above, split by 200 services, 5 regions and 8 status codes, is 8,000 series. Add a \`user_id\` label with 10M values and it is not 10M series, it is 8,000 times 10M, which is 80 billion, and your storage and query cost explode. Controlling cardinality (never put unbounded-cardinality fields like user id, request id, or email in labels) is the single most important design discipline.

**Interview nuance:** when asked "what breaks first," say high-cardinality labels. Interviewers want to hear that you would reject \`user_id\`/\`trace_id\` as labels, cap label sets, and detect cardinality spikes, because unbounded cardinality is what actually takes these systems down.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Cardinality is a product, not a sum",
  "predictPrompt": {
    "question": "One metric carries 200 services, 5 regions and 8 status codes. A team adds a user_id label with 10 million values. Roughly how many time series does that one metric become?",
    "options": [
      "About 8,000",
      "About 10 million",
      "About 200 million",
      "About 80 billion"
    ]
  },
  "workedExample": "At the initial settings the metric is 200 services times 5 regions times 8 status codes, which is 8,000 series, about 46 million samples a day at a 15 second scrape, and roughly 60 MB a day once compressed to about 1.3 bytes per sample. Leave user_id at 1, which means the label is absent. Slide it to 10 million and the same single metric becomes 80 billion series, because a series is a unique combination of label values and cardinality multiplies rather than adds. None of that growth is text hanging off an existing series: each one carries its own index entry and its own sample stream, and compression only works within a series, where timestamps are regular and adjacent values are similar, so it has nothing to exploit across 80 billion of them.",
  "inputs": [
    {
      "kind": "slider",
      "id": "services",
      "label": "service label values",
      "min": 1,
      "max": 2000,
      "step": 1,
      "initial": 200,
      "unit": "services"
    },
    {
      "kind": "slider",
      "id": "regions",
      "label": "region label values",
      "min": 1,
      "max": 40,
      "step": 1,
      "initial": 5,
      "unit": "regions"
    },
    {
      "kind": "slider",
      "id": "statuses",
      "label": "status label values",
      "min": 1,
      "max": 40,
      "step": 1,
      "initial": 8,
      "unit": "codes"
    },
    {
      "kind": "slider",
      "id": "user_ids",
      "label": "user_id label values (1 means the label is not there)",
      "min": 1,
      "max": 10000000,
      "scale": "log",
      "initial": 1,
      "unit": "users"
    }
  ],
  "outputs": [
    {
      "id": "series",
      "label": "Time series from this one metric",
      "expr": "services * regions * statuses * user_ids",
      "format": "compact",
      "unit": "series",
      "sparkline": {
        "over": "user_ids"
      }
    },
    {
      "id": "samples_per_day",
      "label": "Samples per day at a 15 second scrape",
      "expr": "series * 5760",
      "format": "compact",
      "unit": "samples/day"
    },
    {
      "id": "bytes_per_day",
      "label": "Compressed storage per day at 1.3 bytes per sample",
      "expr": "samples_per_day * 1.3",
      "format": "bytes",
      "unit": "per day"
    }
  ],
  "caption": "This is why user_id, request_id, trace_id and email are rejected as labels. The metric name did not change and the sample rate did not change; the label value count did, and it multiplies."
}
\`\`\`

## Ingestion and storage

Agents on each host batch and push samples (or the platform scrapes \`/metrics\` endpoints on an interval, the Prometheus pull model). A high-throughput front door (a stateless ingestion tier writing to Kafka) buffers the firehose and decouples spiky producers from storage. Batching and compression are essential: time-series data compresses beautifully because timestamps are regular and adjacent values are similar (delta-of-delta timestamp encoding plus XOR float compression, the Gorilla/Facebook technique, gets ~1.3 bytes per sample versus 16 raw).

Storage is a purpose-built TSDB (Prometheus TSDB, Cortex/Mimir, InfluxDB, TimescaleDB) organized for the dominant query pattern: "give me one series over a time range." Data is partitioned by time into blocks (recent blocks in memory/SSD for fast writes and hot reads, older blocks flushed to object storage) and indexed by label so a query can find matching series quickly.

## Retention, rollups, alerting

You do not keep raw 1-second resolution for a year. Downsample: keep raw for a short window (e.g., 15 days), then pre-aggregate into 5-minute and 1-hour rollups (min/max/avg/count) for longer retention. A dashboard showing last quarter reads cheap hourly rollups, not billions of raw points. Retention tiers plus rollups are the cost-control lever alongside cardinality.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Firehose in, dashboards and pages out",
  "reveal": "all",
  "nodes": [
    {
      "id": "hosts",
      "label": "Thousands of hosts",
      "kind": "client"
    },
    {
      "id": "agents",
      "label": "Agents: batch and compress (or the platform scrapes /metrics)",
      "kind": "service"
    },
    {
      "id": "kafka",
      "label": "Kafka: buffers the firehose so spiky producers cannot stall storage",
      "kind": "queue"
    },
    {
      "id": "ingester",
      "label": "Ingester (TSDB write path, cardinality limits on label values)",
      "kind": "service"
    },
    {
      "id": "hot",
      "label": "Recent blocks, hot: memory or SSD, delta-of-delta timestamps plus XOR floats, about 1.3 bytes per sample",
      "kind": "db"
    },
    {
      "id": "rollups",
      "label": "5m and 1h rollups (min, max, avg, count), cold in object storage",
      "kind": "db"
    },
    {
      "id": "query",
      "label": "Query engine (label index, then a range scan over one series)",
      "kind": "service"
    },
    {
      "id": "dash",
      "label": "Dashboards",
      "kind": "client"
    },
    {
      "id": "rules",
      "label": "Rule evaluator (every 15s)",
      "kind": "service"
    },
    {
      "id": "alerts",
      "label": "Alert manager: dedup, group, silence, route",
      "kind": "service"
    },
    {
      "id": "notify",
      "label": "PagerDuty, Slack, email",
      "kind": "external"
    }
  ],
  "edges": [
    {
      "from": "hosts",
      "to": "agents",
      "kind": "sync"
    },
    {
      "from": "agents",
      "to": "kafka",
      "kind": "async",
      "label": "batched and compressed"
    },
    {
      "from": "kafka",
      "to": "ingester",
      "kind": "async"
    },
    {
      "from": "ingester",
      "to": "hot",
      "kind": "sync",
      "label": "partitioned by time"
    },
    {
      "from": "hot",
      "to": "rollups",
      "kind": "async",
      "label": "downsample once the raw retention window passes"
    },
    {
      "from": "hot",
      "to": "query",
      "kind": "sync",
      "label": "recent, full resolution"
    },
    {
      "from": "rollups",
      "to": "query",
      "kind": "sync",
      "label": "a quarter-long chart reads these"
    },
    {
      "from": "query",
      "to": "dash",
      "kind": "sync"
    },
    {
      "from": "query",
      "to": "rules",
      "kind": "sync",
      "label": "the same query path, on a schedule"
    },
    {
      "from": "rules",
      "to": "alerts",
      "kind": "sync",
      "label": "firing conditions"
    },
    {
      "from": "alerts",
      "to": "notify",
      "kind": "sync",
      "label": "one incident, not 500 pages"
    }
  ],
  "groups": [
    {
      "id": "ingest",
      "label": "Ingest path",
      "nodes": [
        "agents",
        "kafka",
        "ingester"
      ]
    },
    {
      "id": "storage",
      "label": "Storage tiers: hot raw, cold rollups",
      "nodes": [
        "hot",
        "rollups"
      ]
    },
    {
      "id": "read",
      "label": "Read paths: dashboards and alerting",
      "nodes": [
        "query",
        "dash",
        "rules",
        "alerts"
      ]
    }
  ],
  "caption": "Cost is controlled at two levers, and both are visible here: cardinality limits at the ingester, and retention tiers between the hot and cold stores."
}
\`\`\`

Alerting is periodic rule evaluation. A rule engine runs queries on a schedule (e.g., every 15s), \`avg(rate(errors[5m])) > 0.05\`, and on a firing condition creates an alert. Crucially, an alert manager deduplicates and groups (one incident, not 500 pages from 500 hosts), applies silences/inhibitions, and routes to PagerDuty/Slack/email.

**Recap:** buffer the ingestion firehose through Kafka into a compressed TSDB partitioned by time, control cost with cardinality limits plus retention tiers and downsampled rollups, serve dashboards from a label-indexed query engine, and evaluate alert rules on a schedule with a dedup/group/route alert manager.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A dashboard charts error rate across the last quarter. Which data does it read?",
  "options": [
    {
      "label": "Downsampled rollups, because the raw data has aged out",
      "correct": true,
      "feedback": "Right. Raw resolution is kept for a short window only, then pre-aggregated into 5 minute and hourly rollups that carry min, max, avg and count, so a spike still shows. A quarter long chart could not render per second detail anyway. Retention tiers plus rollups are the cost lever alongside cardinality control."
    },
    {
      "label": "Raw samples, because rollups would smooth away the spikes that matter",
      "feedback": "The rollup keeps the max per bucket, so a spike survives as the max. Reading billions of raw points for a quarter long chart is the cost you avoid."
    },
    {
      "label": "Raw samples from object storage, since older blocks are flushed there and stay queryable",
      "feedback": "Older blocks do move to object storage, but retention ages the raw data out. What remains for long windows is the rollup."
    }
  ],
  "reveal": "Two forces shape this system: write throughput and cost control. Agents batch and push, or the platform scrapes, into a stateless ingestion tier that buffers through Kafka so spiky producers cannot stall storage. The TSDB is partitioned by time, hot blocks in memory or SSD and older ones in object storage, compressed hard with delta-of-delta timestamps and XOR encoded floats, and indexed by label. Cost is controlled at two levers: cardinality limits, because unbounded label values are what break the system, and retention tiers with downsampled rollups. Alerting is scheduled rule evaluation feeding an alert manager that deduplicates, groups, silences and routes, so one incident is one page."
}
\`\`\`
`.trim()

const adClickAggregatorTeach = `
## Fast and eventually exact

An ad click aggregator ingests a high-volume stream of click events and produces per-campaign counts that advertisers see in near real time and that also feed billing, so the numbers must be both fast and eventually exact. This is the canonical streaming-aggregation interview, and it lives or dies on two ideas: idempotent counting and reconciling real-time with batch truth.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A click consumer restarts and Kafka redelivers the last batch. Your aggregator does a plain increment per event. What did the advertiser get billed for?",
  "options": [
    {
      "label": "Clicks that happened once and were counted twice",
      "correct": true,
      "feedback": "Right, and because clicks are money that is fraud by bug. At-least-once delivery plus a blind increment double counts on every replay. The fix is dedup on a click id, or a processor whose state update and offset commit are atomic."
    },
    {
      "label": "Nothing extra: the offsets were committed, so redelivered events are skipped",
      "feedback": "Offsets are committed after processing, so a crash between the increment and the commit is exactly the window that replays. That window is where the double count lives."
    },
    {
      "label": "Fewer clicks than happened, since events in flight during the restart are dropped",
      "feedback": "The log is retained and redelivered from the last committed offset, so the failure mode here is duplication, not loss."
    }
  ]
}
\`\`\`

## Idempotent counting

The naive design fails immediately. If you just do \`counter++\` per event on an at-least-once stream (Kafka redelivers on consumer restart), you double-count, and since clicks are money, that is fraud-by-bug. You need exactly-once or idempotent counting. Each click carries a unique id; dedup on it. At high volume you cannot keep every id forever, so use a bloom filter or a windowed dedup store (recent ids in Redis with TTL) to reject replays cheaply, accepting a tiny false-positive rate. Alternatively, lean on the stream processor's exactly-once semantics (Flink checkpointing, Kafka transactions) so an aggregate update and the source offset commit are atomic, meaning a replay after crash does not double-apply.

**Interview nuance:** state the delivery-semantics problem out loud: Kafka gives at-least-once by default, so naive increments double-count. Name your fix (Flink exactly-once via checkpointed state + transactional sink, or explicit dedup on click id), because "just increment a counter" is the failing answer.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Ingestion lags by ten minutes during a spike. If you window clicks by the time your consumer saw them, what happens to the per minute campaign counts?",
  "options": [
    {
      "label": "Clicks are attributed to the wrong minute, so the shape is wrong",
      "correct": true,
      "feedback": "Right. The daily total can still come out right while the shape of the campaign's traffic is nonsense, which is the harder error to notice. That is why you window on event time, when the click happened, rather than processing time, when you saw it."
    },
    {
      "label": "Nothing: the counts are identical, just delivered ten minutes later",
      "feedback": "A uniform delay would only shift the chart. Ingestion lag is not uniform, so a backlog draining fast piles many minutes of clicks into one window."
    },
    {
      "label": "The clicks are dropped, because their window has already closed",
      "feedback": "Windowing on processing time never closes a window early, since every event looks current on arrival. The damage is misattribution, not loss."
    }
  ]
}
\`\`\`

## Event time and watermarks

Clicks arrive late and out of order (a mobile device offline for an hour uploads its clicks later). You aggregate over windows (per-minute, per-hour tumbling windows per campaign), and you need watermarks to decide when a window is "done." A watermark is the stream's assertion that "no events older than T will still arrive," so the window can close and emit. You also configure allowed lateness: hold windows open a bit past the watermark to admit stragglers, and emit late updates for clicks arriving after close. Event time (when the click happened) not processing time (when you saw it) is what you window on, or your counts are wrong whenever ingestion lags.

\`\`\`cswidget
{
  "type": "watermark-sim",
  "title": "Late Clicks vs the Watermark",
  "predictPrompt": {
    "question": "A mobile device was offline and uploads a batch of old clicks after the watermark has passed their window's end. With some allowed lateness configured, what happens to those clicks?",
    "options": [
      "They are silently discarded, so the campaign count stays wrong forever",
      "Clicks inside the allowed lateness land in the closed window and emit a late correction; only clicks beyond it are at risk",
      "They are counted into whatever window is currently open, misattributing the revenue to the wrong minute"
    ]
  },
  "workedExample": "The stream carries ad clicks stamped with the moment each click happened, and a seeded slice arrives well behind its event time, like the offline phone from the lesson uploading its clicks an hour later. Windows tumble at a fixed width per campaign and each closes once the watermark, trailing the newest event time seen by a small delay, passes its end. At the starting allowed-lateness setting, some stragglers still reach their closed window and fire a late update that corrects the count. Drag the lateness slider to zero and those same clicks miss entirely, silently undercounting revenue; raise it and the corrections return, at the cost of holding windows open longer before the number is final.",
  "seed": "ad-clicks-offline-upload",
  "count": 60,
  "horizon": 120,
  "skew": 12,
  "windowSize": 10,
  "watermarkDelay": 5,
  "allowedLateness": 8,
  "maxLateness": 30,
  "modes": [
    "event-time"
  ],
  "caption": "Windows close on the watermark; allowed lateness decides whether a late click becomes a count correction or a missing dollar."
}
\`\`\`

## Lambda / Kappa

Real-time systems are approximate and can have gaps, so the industry pattern is Lambda or Kappa. Lambda runs two paths: a fast streaming path (Flink) that gives immediate, slightly-approximate counts for the advertiser dashboard, and a slow batch path (Spark over the raw event log in S3, run hourly/daily) that recomputes the exact, deduplicated, fraud-filtered numbers that billing uses. The batch layer is the source of truth and corrects any streaming drift. Kappa simplifies to one streaming engine with replay: the same Flink job can reprocess from the Kafka/log retention to recompute, avoiding two codebases.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Lambda: a fast approximate path and an exact one",
  "reveal": "all",
  "nodes": [
    {
      "id": "clicks",
      "label": "Click events (at-least-once, out of order, some fraudulent)",
      "kind": "client"
    },
    {
      "id": "kafka",
      "label": "Kafka: the raw log, retained so it can be replayed",
      "kind": "queue"
    },
    {
      "id": "flink",
      "label": "Flink: event-time windows, watermarks, allowed lateness, dedup on click id",
      "kind": "service"
    },
    {
      "id": "counters",
      "label": "Sharded counters (pre-aggregated in the stream, summed on read)",
      "kind": "db"
    },
    {
      "id": "dash",
      "label": "Advertiser dashboard (near real time, slightly approximate)",
      "kind": "client"
    },
    {
      "id": "s3",
      "label": "S3: the raw events, kept whole",
      "kind": "db"
    },
    {
      "id": "spark",
      "label": "Spark batch, hourly: exact, deduplicated, fraud filtered",
      "kind": "service"
    },
    {
      "id": "billing",
      "label": "Billing: the number that is charged",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "clicks",
      "to": "kafka",
      "kind": "sync"
    },
    {
      "from": "kafka",
      "to": "flink",
      "kind": "async"
    },
    {
      "from": "flink",
      "to": "counters",
      "kind": "sync"
    },
    {
      "from": "counters",
      "to": "dash",
      "kind": "sync"
    },
    {
      "from": "kafka",
      "to": "s3",
      "kind": "async",
      "label": "the same events, archived"
    },
    {
      "from": "s3",
      "to": "spark",
      "kind": "async"
    },
    {
      "from": "spark",
      "to": "billing",
      "kind": "sync"
    },
    {
      "from": "spark",
      "to": "counters",
      "kind": "feedback",
      "label": "batch corrects streaming drift"
    }
  ],
  "groups": [
    {
      "id": "speed",
      "label": "Speed layer: fast, approximate",
      "nodes": [
        "flink",
        "counters",
        "dash"
      ]
    },
    {
      "id": "batch",
      "label": "Batch layer: slow, exact, the source of truth",
      "nodes": [
        "s3",
        "spark",
        "billing"
      ]
    }
  ],
  "caption": "Both layers read the same retained log, which is what makes Kappa possible: one replayable streaming job instead of two codebases."
}
\`\`\`

Hot campaigns create counter hotspots; a viral ad might take millions of increments/sec on one key. Shard the counter into N sub-counters updated independently and summed on read, and pre-aggregate within the stream processor before writing. Fraud/bot filtering (dedup, rate anomalies, click-farm patterns) runs in-stream for fast defense and again in batch for the authoritative purge.

**Recap:** dedup clicks idempotently (bloom/windowed store or Flink exactly-once) so at-least-once delivery does not double-count, window on event time with watermarks and allowed lateness for out-of-order clicks, use Lambda/Kappa so a fast approximate stream is reconciled by an exact batch (or replayable) source of truth, and shard hot-campaign counters.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The advertiser dashboard shows 41,102 clicks for a campaign and the billing run shows 40,987. Which is right, and why do both exist?",
  "options": [
    {
      "label": "Billing, because the batch path recomputes over the raw log",
      "correct": true,
      "feedback": "Right. The batch or replayed path recomputes exact, deduplicated, fraud filtered numbers from the retained raw log, while the streaming path trades a little accuracy for immediacy. The fast path is allowed to be approximate precisely because a slower authoritative path reconciles it, which is the whole point of Lambda and Kappa."
    },
    {
      "label": "The dashboard: it is closest to the live stream, and the batch job is a stale snapshot",
      "feedback": "The batch path reads the retained raw log, so it is not stale, it is late and complete. The streaming path is the approximate one."
    },
    {
      "label": "Neither: the two should agree exactly, so a gap means the pipeline has a bug",
      "feedback": "A small gap is the expected outcome of the architecture, not a defect. The batch layer exists to correct streaming drift."
    }
  ],
  "reveal": "Fast and eventually exact, and the design earns both words separately. Exactness comes from idempotent counting, dedup on a click id through a bloom filter or a windowed store, or a processor with checkpointed state and a transactional sink so a replay cannot double apply. Correct attribution comes from windowing on event time with watermarks deciding when a window closes and allowed lateness admitting stragglers as corrections. Trust comes from Lambda or Kappa, a fast approximate stream for the dashboard reconciled by an exact, fraud filtered batch or replay that billing uses. And a viral campaign's counter is sharded into sub counters summed on read, with pre-aggregation inside the stream processor."
}
\`\`\`
`.trim()

const leaderboardTopkTeach = `
## A trap wearing a trivial costume

A leaderboard looks trivial ("sort players by score") and is a trap, because the naive SQL answer collapses under load. The interview tests whether you know the right data structure (a sorted set), how to scale it, how to handle hot counters, and where approximation is a legitimate win.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Ten million players, constant score updates, and every client wants the top ten plus their own rank. With an index on score the top ten is a cheap ten row walk. Which half still does not scale?",
  "options": [
    {
      "label": "The rank query: counting every higher score has no ten row shortcut",
      "correct": true,
      "feedback": "Right. The top ten is bounded work, walk ten rows down the index and stop. Rank is not: counting every score above yours touches a slice of the table that grows with the player base, and it has to be recomputed on every request while scores keep moving."
    },
    {
      "label": "Both halves, since a table under constant writes cannot use an index",
      "feedback": "Writes keep an index current at a cost, they do not disable it. The top ten really is cheap here; the rank count is the half whose cost grows."
    },
    {
      "label": "The results would be stale, because the index cannot keep up with the write rate",
      "feedback": "The index stays current. The problem is what each read costs, not whether it is fresh."
    },
    {
      "label": "SQL cannot express a player's rank without a window function, which does not scale here",
      "feedback": "SQL can express rank several ways, and expressiveness is not the issue. Per request cost is."
    }
  ]
}
\`\`\`

## The sorted set

The wrong instinct is \`SELECT ... ORDER BY score DESC LIMIT 10\` plus, for a player's rank, \`SELECT COUNT(*) WHERE score > my_score\`. Be precise about which half hurts. With an index on score the top ten is cheap: the database walks ten entries down the index and stops. The rank query has no such shortcut, because counting every score above yours touches a slice of the table that grows with the player base, on every request, while ten million scores keep moving under it. The right primitive is a Redis sorted set (ZSET). A ZSET keeps members ordered by score in a skip list, a sorted linked list with express lanes: extra layers above the list let a search jump far ahead and then drop down a level when it overshoots, which is where the log n comes from instead of walking every member. That gives O(log n) inserts/updates (ZADD), O(log n + k) top-K reads (ZREVRANGE 0 k), and O(log n) rank lookup (ZREVRANK). That single structure answers both "top 10" and "my rank" without scanning everyone.

**Interview nuance:** the interviewer wants you to reject the SQL-sort-per-request answer and name the sorted set with its complexities. Saying "Redis ZSET, ZREVRANGE for top-K, ZREVRANK for my rank, both O(log n)" is the seniority signal.

## Sharding the ZSET

A single ZSET has limits at tens of millions of members and high write rate, so shard it. Segment by natural boundaries (region, league, time window like daily/weekly boards) so each ZSET stays a manageable size, and maintain a smaller global top-N ZSET merged from the top of each shard for the global board (only the top entries of each shard can be globally top-N, so you merge cheaply). All-time boards are snapshotted periodically. "My rank" within a segment is exact; global exact rank across shards is expensive, so global rank is often approximate or bucketed ("top 1%").

## Hot counters and approximation

A single hot key (global likes, total views, a mega-popular player's score) taking millions of increments/sec becomes a write hotspot and lock contention point. The fix is a sharded/distributed counter: split the logical counter into N sub-counters (\`counter:0..N-1\`), increment a random shard per write so writes fan out, and sum the N shards on read. That trade is worth pricing rather than asserting, because both sides move with N: the write side divides by N and the read side multiplies by it.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Splitting a hot counter: how many sub-counters, and what the read pays",
  "predictPrompt": {
    "question": "One counter is taking 500,000 increments a second, and a single Redis key handles roughly 100,000 a second before it becomes the bottleneck. Roughly how many sub-counters does the write side need?",
    "options": [
      "2 is plenty, the load is spread either way",
      "Around 5, which is exactly the ratio",
      "A few dozen, so each key sits well under its ceiling",
      "Thousands, one per writer"
    ]
  },
  "workedExample": "The initial settings are the un-sharded case: one key absorbing all 500,000 increments a second against a ceiling near 100,000, so the hottest key is 5x over budget and every extra writer just deepens the queue behind it. The readout says 5 sub-counters would only reach the ceiling, not clear it. Drag the shard count to 50 and the hottest key drops to 10,000 writes a second, comfortably under, while a read now fetches 50 keys and adds them up, about 2 ms of extra read cost. Push the shard count to 500 and the write side becomes trivial while the read passes 20 ms, which is the point where splitting further costs more than it buys. Then switch the ceiling to a locked database row (about 1,000 a second) and watch how many more shards the same traffic suddenly needs.",
  "inputs": [
    {
      "kind": "slider",
      "id": "writes_per_sec",
      "label": "Increments per second on the one logical counter",
      "min": 1000,
      "max": 10000000,
      "scale": "log",
      "initial": 500000,
      "unit": "writes/sec"
    },
    {
      "kind": "slider",
      "id": "shards",
      "label": "Sub-counters (N)",
      "min": 1,
      "max": 500,
      "scale": "linear",
      "step": 1,
      "initial": 1
    },
    {
      "kind": "select",
      "id": "ceiling",
      "label": "What one key or row can take",
      "options": [
        { "label": "A database row behind a lock, about 1,000/sec", "value": 1000 },
        { "label": "A Redis key on one core, about 100,000/sec", "value": 100000 }
      ],
      "initial": 1
    }
  ],
  "outputs": [
    {
      "id": "writes_per_shard",
      "label": "Increments per second on the hottest key",
      "expr": "writes_per_sec / shards",
      "format": "compact",
      "unit": "writes/sec",
      "sparkline": { "over": "shards" }
    },
    {
      "id": "shards_needed",
      "label": "Sub-counters just to reach the ceiling",
      "expr": "ceil(writes_per_sec / ceiling)",
      "format": "compact"
    },
    {
      "id": "read_cost_ms",
      "label": "Added read cost, one pipelined fetch per shard at about 0.04 ms",
      "expr": "shards * 0.04",
      "format": "number",
      "unit": "ms"
    }
  ],
  "caption": "The write side divides and the read side multiplies, which is the whole trade in one sentence. Sharding is not free and it is not linear either: the first ten sub-counters remove almost all of the contention, and the next four hundred mostly buy read latency. Pick N from the ceiling number, then stop."
}
\`\`\`

Where exactness is not required, approximate structures are a big memory win. HyperLogLog counts unique items (unique players seen, unique visitors) with ~0.8 percent error in ~12 KB regardless of cardinality, versus gigabytes for an exact set. Count-Min Sketch estimates per-item frequencies and heavy hitters (approximate top-K of a stream) in fixed memory with bounded overcount. Use these when "about 4.2M unique" or "roughly the top trending items" is good enough.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "What the board is asked for",
    "Structure and call",
    "Cost per request"
  ],
  "rows": [
    [
      "rank, the naive way",
      "SELECT COUNT(*) WHERE score > my_score",
      "grows with the player base, on every request"
    ],
    [
      "score update",
      "DB holds the truth, then ZADD into the segment ZSET",
      "O(log n)"
    ],
    [
      "top K",
      "ZREVRANGE segment 0 k",
      "O(log n + k)"
    ],
    [
      "my rank",
      "ZREVRANK segment player",
      "O(log n)"
    ],
    [
      "global board",
      "merge the top N of each shard ZSET",
      "one small merge, and exact global rank stays expensive"
    ],
    [
      "a single hot counter",
      "INCR counter:rand(0..N-1), read SUMs the N sub-counters",
      "writes fan out N ways, reads cost N"
    ],
    [
      "unique players seen",
      "HyperLogLog",
      "about 12 KB at any cardinality, roughly 0.8 percent error"
    ],
    [
      "trending top K",
      "Count-Min Sketch",
      "fixed memory, bounded overcount"
    ]
  ],
  "highlightCols": [
    "Cost per request"
  ],
  "caption": "The top ten was never the expensive half: with an index it is a ten row walk. Rank is the half with no shortcut, and the sorted set is what gives both in O(log n). Redis is a rebuildable index here, not the system of record."
}
\`\`\`

Durability matters: Redis is the fast serving/index layer, not the system of record. Persist authoritative scores in a database and treat the ZSET as a rebuildable index (write-behind, or rebuild from an event stream), so a Redis loss is a rebuild, not data loss.

**Recap:** use a Redis sorted set for O(log n) updates and top-K/rank reads instead of SQL sort-per-request, shard the ZSET by segment with a merged global top-N, break hot counters into summed sub-counters for write parallelism, reach for HyperLogLog and Count-Min Sketch when approximate is good enough, and keep authoritative scores in a database with Redis as a rebuildable index.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your Redis instance holding the leaderboard is lost. How bad is that?",
  "options": [
    {
      "label": "A rebuild rather than a data loss, because authoritative scores live in a database and the sorted set is a derived index",
      "correct": true,
      "feedback": "Right. Redis is the fast serving and index layer, not the system of record, so the recovery path is a rebuild from the database or an event stream."
    },
    {
      "label": "A data loss: ranks exist only in the sorted set, so scores have to be re-entered",
      "feedback": "Ranks are derived from scores, and scores belong in the system of record. Treating Redis as the only copy is what turns a cache incident into a data incident."
    },
    {
      "label": "Neither: Redis persistence guarantees the sorted set survives a lost instance",
      "feedback": "Persistence helps a restart, not a lost instance or a corrupted dataset, which is why the rebuildable index framing matters."
    }
  ],
  "reveal": "The trivial looking problem hides four decisions. The primitive is a sorted set, giving O(log n) score updates, O(log n + k) top-K reads and O(log n) rank lookups, instead of a sort or scan per request. Scale comes from sharding the set by region, league or time window with a smaller merged global top-N, accepting that exact global rank is expensive and often bucketed. A single hot counter is split into sub counters incremented at random and summed on read. Approximation is a legitimate win where exactness is not needed, HyperLogLog for unique counts and Count-Min Sketch for heavy hitters. And the database stays the source of truth with Redis as a rebuildable index."
}
\`\`\`
`.trim()

const stockExchangeTeach = `
## The order-matching engine

A matching engine is the component of an exchange that holds one instrument's order book and pairs each incoming buy order against the resting sell orders, and each incoming sell against the resting buys, under a published fairness rule. Everything else on the venue exists to feed it or to publish what it decided: gateways and pre-trade risk checks in front, market data and clearing behind. So the design question is not which services to draw, it is what this one component has to guarantee and what that rules out.

An order-matching engine is the interview where the usual web instincts (throw it in a database, shard it, scale horizontally) are all wrong, and knowing why is the whole point. The requirements are microsecond latency, perfect determinism (an audit must be able to replay every fill exactly), and strict fairness. Those force a single-writer, in-memory, event-sourced design.

## Price-time priority: how a fill is decided

The matching rule is price-time priority over a limit order book: for buys, highest price first; for sells, lowest price first; and at the same price, the earliest order wins (time priority). A limit order rests in the book until matched; a market order takes the best available price immediately; a cancel removes a resting order. The book is two sorted structures (bids descending, asks ascending) grouped by price level, each level a FIFO queue of orders. Matching pops the best price levels and fills in time order.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Order book: rest, sweep, new spread",
  "frames": [
    {
      "note": "A limit order book for one symbol: asks sorted ascending, bids descending, a FIFO queue within each price level. Best bid 100.90, best ask 101.10, spread 0.20. At 101.10 two resting sells queue in arrival order: o5 (120 sh) ahead of o6 (80 sh).",
      "rows": [
        {
          "label": "ask 101.20",
          "cells": [
            {
              "text": "o7 300sh"
            }
          ]
        },
        {
          "label": "ask 101.10",
          "cells": [
            {
              "text": "o5 120sh"
            },
            {
              "text": "o6 80sh"
            }
          ]
        },
        {
          "label": "spread",
          "cells": [
            {
              "text": "0.20",
              "state": "dim"
            }
          ]
        },
        {
          "label": "bid 100.90",
          "cells": [
            {
              "text": "o3 150sh"
            }
          ]
        },
        {
          "label": "bid 100.80",
          "cells": [
            {
              "text": "o4 250sh"
            }
          ]
        }
      ]
    },
    {
      "note": "A limit buy o8 arrives at 100.95 for 100 sh. It does not cross the best ask at 101.10, so it rests in the book as the new best bid. The spread narrows to 0.15.",
      "rows": [
        {
          "label": "ask 101.20",
          "cells": [
            {
              "text": "o7 300sh",
              "state": "dim"
            }
          ]
        },
        {
          "label": "ask 101.10",
          "cells": [
            {
              "text": "o5 120sh",
              "state": "dim"
            },
            {
              "text": "o6 80sh",
              "state": "dim"
            }
          ]
        },
        {
          "label": "spread",
          "cells": [
            {
              "text": "0.15",
              "state": "new"
            }
          ]
        },
        {
          "label": "bid 100.95",
          "cells": [
            {
              "text": "o8 100sh",
              "state": "new"
            }
          ]
        },
        {
          "label": "bid 100.90",
          "cells": [
            {
              "text": "o3 150sh",
              "state": "dim"
            }
          ]
        },
        {
          "label": "bid 100.80",
          "cells": [
            {
              "text": "o4 250sh",
              "state": "dim"
            }
          ]
        }
      ],
      "predict": {
        "question": "A market buy for 250 sh arrives. At what prices does it fill?",
        "options": [
          "All 250 at 101.10",
          "200 at 101.10, then 50 at 101.20",
          "At the best bid, 100.95"
        ]
      }
    },
    {
      "note": "Price-time priority: the market buy takes the best ask level first. o5 fills before o6 because it arrived earlier at the same price; 120 + 80 = 200 sh empties the 101.10 level. The remaining 50 sh sweep up to 101.20 and partially fill o7.",
      "rows": [
        {
          "label": "ask 101.20",
          "cells": [
            {
              "text": "o7 -50sh",
              "state": "active"
            },
            {
              "text": "250sh left",
              "state": "new"
            }
          ]
        },
        {
          "label": "ask 101.10",
          "cells": [
            {
              "text": "o5 120sh",
              "state": "dropped"
            },
            {
              "text": "o6 80sh",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "mkt buy 250sh",
          "cells": [
            {
              "text": "200 @ 101.10",
              "state": "active"
            },
            {
              "text": "50 @ 101.20",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "After the sweep the 101.10 level is gone: best ask is now 101.20 with 250 sh of o7 left, best bid is still o8 at 100.95, and the spread widened from 0.15 to 0.25. The market order consumed liquidity, and the book shows it.",
      "rows": [
        {
          "label": "ask 101.20",
          "cells": [
            {
              "text": "o7 250sh",
              "state": "active"
            }
          ]
        },
        {
          "label": "spread",
          "cells": [
            {
              "text": "0.25",
              "state": "new"
            }
          ]
        },
        {
          "label": "bid 100.95",
          "cells": [
            {
              "text": "o8 100sh"
            }
          ]
        },
        {
          "label": "bid 100.90",
          "cells": [
            {
              "text": "o3 150sh",
              "state": "dim"
            }
          ]
        },
        {
          "label": "bid 100.80",
          "cells": [
            {
              "text": "o4 250sh",
              "state": "dim"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Price-time priority in action: a resting limit, a two-level market sweep, and the spread it leaves behind."
}
\`\`\`

## The order book: which data structure, and why

The book is what the rest of the design is built around, so settle it before drawing any architecture. Its shape is already fixed by the matching rule: two sides, bids ordered by price descending and asks ascending, and inside a single price level a FIFO queue of orders in arrival order.

What varies is how the price levels are stored, and the deciding factor is that the hot path is narrow. An incoming order reads the best price level, fills against the front of that level's queue, and either empties the level or leaves a partial fill. A cancel removes one order from the middle of a queue. A new resting order appends to a level or creates one. Reading the best bid or the best ask happens on every single message; the ranged sorted query that a general-purpose index is built for happens never.

| Order-book structure | Read the best bid or ask | Rest a new order | Fits when |
| --- | --- | --- | --- |
| Array of price levels indexed by tick | O(1) through a best-level cursor | O(1) append to that level's queue | Prices are dense and bounded, as on a listed equity |
| Balanced tree, skip list, or treap keyed by price | O(1) through a cached edge pointer | O(log n) to create a new price level | Prices are sparse or unbounded, as on a crypto pair |
| One sorted list of orders, with no price levels | O(1) at the head | O(n) to find the insertion point | Never at production volume: every message re-walks the list |

The array of price levels is the usual answer for a listed equity. Prices move in ticks across a narrow band, so a level is an index lookup and the best level is a cursor you nudge as levels empty and fill, which is where the O(1) best-bid read comes from. A skip list or a treap earns its place when the price range is wide or unbounded and a dense array would be mostly empty, and a cached edge pointer keeps the best-price read O(1) there too.

Either workable option also needs a hash map from order id to the order's node in its queue. Cancels are the most common message on many venues, and a cancel that scans a price level to find its order turns the cheapest operation into the most expensive one.

**Interview nuance:** naming the structure is worth less than naming the operations that chose it. Say which reads and writes sit on the hot path (best price on every message, append to a level, cancel by id, delete an emptied level) and the structure follows from them.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The matching engine is single threaded per instrument. Why is that better here than a thread pool taking a lock per order?",
  "options": [
    {
      "label": "The bottleneck is determinism and tail latency, not throughput",
      "correct": true,
      "feedback": "Right. A lock costs microseconds this domain does not have, and worse, thread scheduling would decide tie breaks, which makes the output different on every run. A lock free single writer over a sequenced input stream gives reproducible fills and a tight tail, which a sharded transactional database cannot."
    },
    {
      "label": "Because one thread gets more CPU cache to itself than several threads combined",
      "feedback": "Cache friendly sequential access is a real part of why the ring buffer is fast, and it is a consequence rather than the reason. The reason is that concurrency makes the result nondeterministic, which the audit forbids."
    },
    {
      "label": "Because matching is I/O bound, so additional threads would only wait",
      "feedback": "There is no I/O on the hot path at all: the book lives entirely in memory, which is itself another reason a disk backed database is the wrong tool."
    }
  ]
}
\`\`\`

## Single-writer sequencing

The counterintuitive core: use a single-writer, single-threaded matching engine, not a database with locks. Why is single-threaded faster and more correct here? Because a lock per order in a general database adds milliseconds and nondeterminism (thread scheduling decides tie-breaks), and this domain needs microseconds and reproducibility. A sequencer assigns a total order to all inbound events (every order, cancel, and modify gets a monotonic sequence number), and a single thread processes them one at a time from an in-memory ring buffer (the LMAX Disruptor pattern), with no locks, cache-friendly memory access, and no cross-thread nondeterminism. Horizontal scale comes from sharding by instrument: each symbol (AAPL, TSLA) gets its own single-writer engine, and there is no cross-symbol coordination on the hot path.

**Interview nuance:** the signal here is explaining that single-threaded beats multi-threaded for this workload. Say: the bottleneck is not CPU throughput, it is determinism and tail latency, and a lock-free single writer over sequenced input gives both, which a sharded transactional database cannot.

The order book lives entirely in memory (arrays or intrusive structures per price level for O(1) best-price access), with no per-order database round-trip on the hot path, because a disk read would blow the microsecond budget.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Each fill needs a timestamp, and two orders arriving together need a tie break. Where do both come from?",
  "options": [
    {
      "label": "From the sequence number the sequencer assigned",
      "correct": true,
      "feedback": "Right. Determinism means the same ordered input always yields identical output, so every decision has to be a function of the sequenced stream. Read a wall clock or randomize a tie and the replay produces different fills, which is exactly what the audit forbids."
    },
    {
      "label": "From the machine clock, kept tightly synchronized so all engines agree",
      "feedback": "Even perfectly synchronized clocks read differently during a replay than during the original run, and a replay that produces different fills fails the audit requirement."
    },
    {
      "label": "From arrival order at the network card, which is the fairest measure available",
      "feedback": "Arrival order is what the sequencer captures and makes durable. Using it without the assigned, journaled number leaves you nothing to replay against."
    }
  ]
}
\`\`\`

## Deterministic replay from the journal

Determinism is a hard requirement, not a nice-to-have, because regulators and replay demand that the same ordered input always yields identical output. That means: no wall-clock decisions in matching logic (derive time and ids from the sequence number), no random tie-breaking, and no multi-threaded races. Given the exact same sequenced input, a replay must reproduce every fill identically.

Recovery uses event sourcing. Before the engine acts on an accepted event, append it to a durable, replicated journal (the sequenced event log). On a crash, spin up a fresh engine and replay the journal to reconstruct the exact book state; periodic snapshots bound replay time so you replay from the last snapshot forward rather than from the beginning of the day. Because matching is deterministic, replay is guaranteed to rebuild the identical book.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "One deterministic path from order to fill",
  "reveal": "all",
  "nodes": [
    {
      "id": "orders",
      "label": "Orders in (limit, market, cancel)",
      "kind": "client"
    },
    {
      "id": "risk",
      "label": "Pre-trade risk checks",
      "kind": "service"
    },
    {
      "id": "seq",
      "label": "Sequencer: assigns the sequence number, appends to the journal",
      "kind": "service"
    },
    {
      "id": "journal",
      "label": "Journal (replicated): the input every replay starts from",
      "kind": "db"
    },
    {
      "id": "engine",
      "label": "Single-threaded matching engine per instrument, order book in memory, price-time priority",
      "kind": "service"
    },
    {
      "id": "standby",
      "label": "Hot-standby replica: replays the journal for deterministic takeover",
      "kind": "service"
    },
    {
      "id": "fills",
      "label": "Fills and book deltas",
      "kind": "queue"
    },
    {
      "id": "bus",
      "label": "Market-data bus (multicast or streaming)",
      "kind": "queue"
    },
    {
      "id": "subs",
      "label": "Subscribers (traders, feeds, audit)",
      "kind": "client"
    }
  ],
  "edges": [
    {
      "from": "orders",
      "to": "risk",
      "kind": "sync"
    },
    {
      "from": "risk",
      "to": "seq",
      "kind": "sync",
      "label": "accepted orders only"
    },
    {
      "from": "seq",
      "to": "journal",
      "kind": "sync",
      "label": "append before matching"
    },
    {
      "from": "journal",
      "to": "engine",
      "kind": "sync",
      "label": "one ordered input stream"
    },
    {
      "from": "journal",
      "to": "standby",
      "kind": "async",
      "label": "same stream, same result"
    },
    {
      "from": "engine",
      "to": "fills",
      "kind": "sync"
    },
    {
      "from": "fills",
      "to": "bus",
      "kind": "sync"
    },
    {
      "from": "bus",
      "to": "subs",
      "kind": "sync"
    }
  ],
  "caption": "Sharding the matching engine per instrument is the only sharding allowed: within an instrument a single thread over one ordered journal is what makes an audit able to replay every fill exactly."
}
\`\`\`

Market-data fan-out must not slow matching: publish trades and book deltas onto a separate high-throughput multicast or streaming bus so slow subscribers cannot backpressure the matcher. Availability comes from hot-standby replicas that consume the same sequenced log and can take over deterministically, plus pre-trade risk checks in front of the matcher (credit/position limits) so bad orders never reach the book. A takeover also has to **fence** the demoted primary, meaning the election epoch is a number that only ever goes up, it rides every journal append, and the journal refuses any append carrying a lower one, which is what stops a primary that merely paused rather than died from writing when it wakes up still believing it leads (worked through in [leader election, leases, and fencing tokens](/learn/system-design/distributed-core/sd-l5-leader-election-fencing)).

## Failure modes and what each one costs

| Failure | What breaks | What the design does about it |
| --- | --- | --- |
| The matching engine process dies mid session | The in-memory book is gone | Replay the journal into a fresh engine from the last snapshot: because matching is deterministic, the rebuilt book is identical rather than approximate |
| The engine matches before the journal append is durable | A fill exists that no replay can reproduce | Append the sequenced event to the replicated journal first, then match, so the journal is always the input of record |
| A market-data subscriber falls behind | Backpressure reaches the matcher and the tail-latency budget is gone | Publish fills and book deltas on a separate bus, so a slow subscriber only slows itself |
| Matching reads a wall clock or breaks a tie at random | A replay produces different fills from the original run | Derive time, ids, and tie-breaks from the sequence number alone |
| An order breaches a client's credit or position limits | A trade the client cannot settle reaches the book | Pre-trade risk checks sit in front of the sequencer, so the order is rejected before it is ever sequenced |

**Recap:** match by price-time priority in an in-memory order book, process a single-writer sequenced event stream single-threaded (Disruptor style) for lock-free determinism and microsecond latency, shard by instrument for scale, keep matching fully deterministic (no wall-clock, no randomness), recover by replaying a replicated event journal from snapshots, and fan out market data on a separate bus with hot standbys for availability.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The primary matching engine dies mid session. How does the exchange come back with the identical book?",
  "options": [
    {
      "label": "Replay the replicated journal from the last snapshot",
      "correct": true,
      "feedback": "Right. Because matching is deterministic, replaying the sequenced journal into a fresh engine reproduces every fill exactly rather than approximately, which is what event sourcing buys here. The snapshot exists only to bound how much of the day you have to replay."
    },
    {
      "label": "Restore the most recent snapshot and accept that fills after it are lost",
      "feedback": "Those fills are trades that really happened. The journal tail after the snapshot is exactly what makes recovery exact."
    },
    {
      "label": "Fail over to a hot standby that has been mirroring the primary's memory pages",
      "feedback": "A hot standby is the right answer for availability, and it stays in step by consuming the same sequenced log and matching deterministically, not by copying memory."
    }
  ],
  "reveal": "Every usual web instinct is wrong here, and the reasons are specific. Matching is price-time priority over an in-memory limit order book, two sorted sides of FIFO price levels. Events are totally ordered by a sequencer and processed by a single writer thread over a ring buffer, because the requirement is microsecond tail latency and reproducibility rather than raw throughput, and scale comes from sharding by instrument instead of by threads. Matching must be deterministic, so no wall clock and no random tie breaks. Recovery is event sourcing: journal before acting, replay from a snapshot to rebuild the exact book. And market data leaves on a separate bus so slow subscribers cannot backpressure the matcher."
}
\`\`\`
`.trim()

const pastebinTeach = `
## Why Pastebin is the classic intern starter

Pastebin looks like a URL shortener at first glance: a user submits text, gets back a short link, and anyone with that link reads the text later. The single twist that changes the architecture is payload size. A short URL points to a 500-byte string, whereas a paste can hold up to 10 MB of logs or source code.

Start with quick sizing. At 1M new pastes per day, writes average about 12 req/sec. At a 10:1 read-to-write ratio, reads sit around 120 req/sec on average, with sharp spikes whenever a link hits a forum front page. If an average paste is 10 KB, raw content grows by 10 GB/day, or roughly 3.6 TB/year before expiration. Throughput is modest, so the real interview signal is separating blobs from metadata and handling expiry and abuse cleanly.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Pastebin Storage & Write Throughput Estimator",
  "predictPrompt": {
    "question": "At 1M new pastes per day averaging 10 KB each, average write throughput is about 11.6 writes/sec. Roughly how much raw blob storage accumulates over 5 years without expiration?",
    "options": [
      "About 180 GB",
      "About 1.8 TB",
      "About 18.3 TB",
      "About 183 TB"
    ]
  },
  "workedExample": "At the initial settings (1M pastes/day, 10 KB average paste size, 5-year retention), average write throughput is 1,000,000 / 86,400 = ~11.6 wps, trivially light for one metadata database. Yet daily raw content is 10 GB (in 1,000-byte KB decimal units), and over 5 years without expiration that compounds to 18.25 TB of blobs. Slide average paste size up to 100 KB or push daily volume to 10M pastes/day: write QPS stays manageable while retained storage surges past 180 TB, showing why megabyte payloads belong in object storage with TTL lifecycle rules rather than relational table pages.",
  "inputs": [
    {
      "kind": "slider",
      "id": "pastes_per_day",
      "label": "New pastes per day",
      "min": 10000,
      "max": 50000000,
      "scale": "log",
      "initial": 1000000,
      "unit": "pastes/day"
    },
    {
      "kind": "slider",
      "id": "avg_kb",
      "label": "Average paste size",
      "min": 2,
      "max": 100,
      "scale": "linear",
      "step": 2,
      "initial": 10,
      "unit": "KB"
    },
    {
      "kind": "slider",
      "id": "retention_years",
      "label": "Retention window",
      "min": 1,
      "max": 10,
      "scale": "linear",
      "step": 1,
      "initial": 5,
      "unit": "years"
    }
  ],
  "outputs": [
    {
      "id": "writes_per_sec",
      "label": "Average write throughput",
      "expr": "pastes_per_day / 86400",
      "format": "compact",
      "unit": "wps"
    },
    {
      "id": "daily_bytes",
      "label": "Daily raw paste storage",
      "expr": "pastes_per_day * avg_kb * 1000",
      "format": "bytes"
    },
    {
      "id": "total_storage",
      "label": "Total retained blob storage",
      "expr": "daily_bytes * 365 * retention_years",
      "format": "bytes",
      "sparkline": {
        "over": "pastes_per_day"
      }
    }
  ],
  "caption": "Write QPS stays modest even at millions of daily pastes, while retained blob storage compounds linearly with paste size and retention years, forcing the metadata-versus-object-storage split."
}
\`\`\`

## Split metadata from blob storage

Storing multi-megabyte bodies directly inside relational table pages evicts hot index entries from memory, stretches autovacuum pauses, and saturates database storage bandwidth. Keep the database small and predictable by storing only lightweight metadata rows: \`paste_key\`, \`object_key\`, \`size_bytes\`, \`created_at\`, \`expires_at\`, \`visibility\`, and \`owner_id\`.

Write the raw UTF-8 paste payload to object storage (Amazon S3 or GCS), keyed by \`paste_key\`. On reads, serve small hot pastes (say under 1 MB) from a cache-aside Redis cluster and put a CDN in front of public object-storage blobs so viral traffic never melts origin servers.

![Presigned URL upload pattern: the app server authorizes the client and stores only the metadata pointer while raw file bytes flow directly from client to object storage](/images/learn/system-design/presigned-url-blob-upload.svg)

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "pastebin-blob-split",
  "prompt": "A candidate proposes storing 10 MB paste bodies inside a TEXT column alongside paste metadata in Postgres. What breaks first under steady traffic?",
  "options": [
    {
      "label": "Writing a 10 MB TOAST value takes a table-wide write lock",
      "feedback": "Postgres MVCC inserts TOAST chunks without taking an exclusive table lock on unrelated rows. The bottleneck is buffer-pool eviction, autovacuum lag, and expensive disk IOPS."
    },
    {
      "label": "Large text rows bloat buffer pools, slow vacuums, and burn disk IOPS",
      "correct": true,
      "feedback": "Right. Mixing megabyte payloads into transactional rows crowds out hot indexes in RAM, slows backups and vacuums, and turns cheap object reads into expensive database IOPS."
    },
    {
      "label": "Object stores automatically compress raw text faster than SQL can",
      "feedback": "Compression happens in the application or CDN layer regardless of store. Moving bodies to S3 is about separating cheap blob storage from transactional metadata."
    },
    {
      "label": "B-tree index lookups fall back to full scans once rows exceed an 8 KB heap page",
      "feedback": "Postgres stores large values out-of-line in TOAST behind an 18-byte pointer, so B-tree lookups stay O(log N). What fails under load is buffer-pool churn, replication and backup bloat, and disk IOPS."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Pastebin metadata and blob split",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "client", "label": "Client", "kind": "client" },
    { "id": "gw", "label": "API Gateway + Rate Limit", "kind": "lb" },
    { "id": "api", "label": "Paste Service", "kind": "service" },
    { "id": "redis", "label": "Redis Cache (hot < 1MB)", "kind": "cache" },
    { "id": "meta", "label": "Metadata DB", "kind": "db" },
    { "id": "s3", "label": "Object Storage (S3)", "kind": "db" },
    { "id": "cdn", "label": "CDN Edge", "kind": "cdn" }
  ],
  "edges": [
    { "from": "client", "to": "gw", "kind": "sync", "label": "POST / GET" },
    { "from": "client", "to": "cdn", "kind": "sync", "label": "viral public reads" },
    { "from": "gw", "to": "api", "kind": "sync" },
    { "from": "api", "to": "redis", "kind": "sync", "label": "cache-aside" },
    { "from": "api", "to": "meta", "kind": "sync", "label": "TTL + key lookup" },
    { "from": "api", "to": "s3", "kind": "sync", "label": "put / get body" },
    { "from": "cdn", "to": "s3", "kind": "sync", "label": "origin fetch on miss" }
  ],
  "caption": "Transactional metadata lives in a small indexed database while megabyte payloads live in object storage, fronted by Redis for hot small reads and a CDN for viral public links."
}
\`\`\`

## Key generation and TTL expiration

An 8-character base62 key (\`62^8\`, over 218 trillion values) stops attackers from enumerating unlisted pastes while keeping URLs short. Three strategies work in practice: leasing pre-generated random key blocks from a Key Generation Service (zero collision checks on the hot path), generating 48-bit cryptographically random tokens with a conditional \`INSERT\` retry on rare collision, or hashing content (which deduplicates identical pastes, though it can leak whether a secret snippet already exists). Avoid exposing raw sequential counters on unlisted links because anyone can scrape \`id + 1\`.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "pastebin-ttl-expiry",
  "prompt": "A user creates a paste with a 10-minute expiration TTL. Your design only runs a nightly cleanup job to delete expired rows. What goes wrong?",
  "options": [
    {
      "label": "S3 eventual consistency keeps deleted blobs live after sweeps",
      "feedback": "Modern S3 offers strong read-after-delete consistency, so deletions take effect immediately once issued. The real bug happens before the sweep: skipping read-path TTL filtering leaves a 10-minute paste exposed until the nightly job runs."
    },
    {
      "label": "A daily background job deletes active pastes early because server clocks drift by hours",
      "feedback": "NTP keeps server clocks within milliseconds, not hours. The real bug goes in the opposite direction: expired data lingers far past its deadline."
    },
    {
      "label": "Expired pastes remain readable until the sweeper catches up to them",
      "correct": true,
      "feedback": "Right. A nightly job leaves a 10-minute paste exposed for up to 24 hours. Pair lazy read-time checks that return 410 Gone immediately with an async reaper to reclaim storage."
    },
    {
      "label": "Database indexes break whenever a background worker runs bulk deletes",
      "feedback": "Batched deletes with throttling are safe for indexes. The user-visible bug is serving content after its promised expiry timestamp."
    }
  ]
}
\`\`\`

Enforce expiration in two layers. First, perform **lazy expiration** on every read: check \`expires_at < now()\` in the Paste Service and immediately return \`410 Gone\` (or \`404\`) while evicting any cached entry, ensuring expired data is never served even one second late. Second, run **asynchronous storage reclamation** via a background sweeper over an index on \`expires_at\` plus object-storage lifecycle policies so dead blobs do not accumulate forever.

## Abuse defense and viral read spikes

Anonymous write endpoints attract spam bots, malware payloads, and credential dumps within hours of launch. Enforce a strict payload size cap (such as 10 MB) at the API gateway before buffering the whole body, apply per-IP and per-account token-bucket rate limits, and require sign-in or challenge gates during bursty anonymous writes. Serve raw paste downloads with \`Content-Type: text/plain; charset=utf-8\` and \`X-Content-Type-Options: nosniff\` so stored HTML or JavaScript snippets cannot trigger stored XSS in a reader's browser. Because pastes are immutable once created (or versioned on edit), viral reads are cheap: set immutable cache headers on public blobs, keep hot small pastes in Redis, and let the CDN absorb read spikes without scaling the metadata database.

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar with clean create and read APIs, a relational metadata table paired with S3 blob storage, non-sequential base62 keys, and lazy TTL checks on read. A senior or staff round pushes deeper into presigned direct-to-S3 uploads, async expiry sweepers with object lifecycle policies, Redis plus CDN caching for viral spikes, safe raw download headers, and anti-spam rate limiting.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "pastebin-safeguard-layers",
  "prompt": "Sort each Pastebin control by whether it mainly solves storage and read scaling or security, privacy, and expiry.",
  "buckets": [
    "Storage and read performance",
    "Security, privacy, and expiry"
  ],
  "items": [
    {
      "label": "Storing multi-megabyte bodies in S3 instead of Postgres",
      "bucket": "Storage and read performance",
      "feedback": "Keeps relational buffer pools and backups lean while shifting blobs to cheap object storage."
    },
    {
      "label": "Serving raw downloads with text/plain and nosniff headers",
      "bucket": "Security, privacy, and expiry",
      "feedback": "Stops browsers from sniffing HTML or scripts inside user pastes and triggering stored XSS."
    },
    {
      "label": "Fronting public object blobs with Redis and a CDN",
      "bucket": "Storage and read performance",
      "feedback": "Absorbs viral read spikes for immutable pastes without scaling the metadata database."
    },
    {
      "label": "Checking expires_at < now() lazily on every read",
      "bucket": "Security, privacy, and expiry",
      "feedback": "Guarantees expired pastes return 410 Gone immediately rather than waiting on a nightly reaper."
    },
    {
      "label": "Gateway 10 MB upload cap and per-IP write rate limits",
      "bucket": "Security, privacy, and expiry",
      "feedback": "Blocks anonymous spam bursts and oversized uploads before they exhaust server memory or storage."
    }
  ],
  "reveal": "A production Pastebin splits its architecture cleanly: lightweight metadata in SQL plus blobs in S3, Redis, and a CDN carry read and storage scale, while non-sequential base62 keys, lazy TTL checks, gateway rate limits, and nosniff text/plain headers close abuse and XSS gaps."
}
\`\`\`

**Sources:** [Amazon S3 object lifecycle](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html) · [Cloudflare CDN caching](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/) · [OWASP API rate limiting](https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/)
`.trim()

const pollingVotingAppTeach = `
## Two separate jobs: dedup and counting

A live poll or upvote widget feels simple enough for a weekend project until 500,000 viewers vote inside ten seconds during a livestream. The classic intern mistake is collapsing two different workloads into one SQL statement: verifying that a user has not voted yet and incrementing the option's total in the same transaction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "polling-row-lock-bottleneck",
  "prompt": "Every vote runs UPDATE poll_options SET votes = votes + 1 WHERE option_id = 'B'. Why does the database stall during a 100K vote/sec livestream spike?",
  "options": [
    {
      "label": "Async read replicas throttle writes whenever tallies lag",
      "feedback": "Asynchronous read replicas may serve slightly stale vote totals during a spike, but they do not throttle the primary. The primary stalls because every UPDATE queues behind one exclusive row lock on option B."
    },
    {
      "label": "Every single voter reads stale data because primary databases use eventual consistency",
      "feedback": "A single primary SQL database provides strong consistency, not eventual consistency. Contention on the hot row lock is what collapses latency."
    },
    {
      "label": "Concurrent writes serialize on one row lock and starve the pool",
      "correct": true,
      "feedback": "Right. Every transaction must acquire an exclusive lock on the same option row, turning parallel traffic into a single-file queue that exhausts database connections."
    },
    {
      "label": "The poll_options table is not sharded by user_id across database nodes",
      "feedback": "Sharding by user_id distributes per-user ballot inserts in a votes ledger, not a shared counter row. Every vote still targets option_id = 'B', so updates serialize on one row lock until you split the counter itself."
    }
  ]
}
\`\`\`

Separating **vote deduplication** (high cardinality, one row per user) from **tally aggregation** (low cardinality, four rows per poll) removes the hotspot cleanly.

## One vote per user at write time

Record each cast ballot in a ledger table \`votes(poll_id, user_id, option_id, created_at)\` with a **composite unique constraint** on \`(poll_id, user_id)\` (sharded by \`poll_id\` or \`(poll_id, user_id)\` at extreme scale). Because each voter writes a distinct key, inserts spread across index pages instead of hammering one shared row.

If a user double-clicks Submit, the unique constraint rejects the duplicate with a clean conflict error, making the endpoint naturally idempotent. If the product allows changing a vote before the poll closes, run an \`INSERT ... ON CONFLICT (poll_id, user_id) DO UPDATE\` and emit both \`old_option\` and \`new_option\` so downstream counters adjust by \`-1\` and \`+1\`. For anonymous polls, layer signed browser tokens, IP rate limits, and bot challenges, and explicitly state to the interviewer that strict one-person-one-vote requires authenticated accounts.

## Absorbing viral write spikes

Once the unique ballot is accepted, never increment a single shared SQL row synchronously. Pick between two proven counter strategies based on freshness and infrastructure:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Strategy", "Write Contention", "Tally Freshness", "Best Fit"],
  "rows": [
    ["Direct SQL UPDATE", "Severe (1 hot row lock)", "Immediate exact", "Small internal polls (< 500 votes/sec)"],
    ["Sharded Redis counters", "Low (split K ways)", "Sub-second on read sum", "Viral polls with instant display"],
    ["Kafka + 1s batch flush", "Minimal (1 SQL update/sec)", "1 to 2 second lag", "Huge spikes needing durable SQL rollups"]
  ],
  "highlightCols": ["Write Contention", "Best Fit"],
  "caption": "Choosing the right counter strategy depends on peak write rate: both sharded counters and buffered stream aggregation remove single-row lock contention."
}
\`\`\`

With **sharded counters**, split each option into \`K\` keys in Redis (\`poll:42:optB:0\` through \`K-1\`). Each accepted vote runs atomic \`INCR\` on a random shard, multiplying write parallelism by \`K\`. A background aggregator sums the \`K\` shards every second into a single cached snapshot. With **buffered stream aggregation**, append each newly accepted vote event to Kafka (or Redis Streams); consumers fold increments in memory for 1-2 seconds and issue one batched \`UPDATE poll_options SET votes = votes + delta\` per option, turning 100K individual writes into a single row update per second.

## Pushing live tallies without polling floods

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "polling-broadcast-amplification",
  "prompt": "During a livestream with 500,000 viewers, 50,000 votes arrive in one second. A candidate proposes pushing a live frame to every viewer on each individual vote. What happens?",
  "options": [
    {
      "label": "HTTP/2 drops connections once a poll runs past one minute",
      "feedback": "Long-lived SSE and WebSocket streams stay open for hours over HTTP/2 with keepalives. The failure here is outbound message fan-out, not connection age."
    },
    {
      "label": "Outbound fan-out explodes to billions of frames per second and floods viewers",
      "correct": true,
      "feedback": "Right. Pushing 50,000 events to 500,000 viewers generates 25 billion messages per second, saturating egress bandwidth and freezing client UIs. Debounce and broadcast one combined tally snapshot per second instead."
    },
    {
      "label": "The relational votes table deadlocks because push gateways take shared read locks on every viewer socket",
      "feedback": "Push gateways fan out messages from Redis Pub/Sub and never lock rows in the votes table. The bottleneck is the quadratic fan-out of 50,000 votes multiplied by 500,000 viewers."
    },
    {
      "label": "Viewers see exact tallies immediately with negligible server egress",
      "feedback": "Multiplying 50,000 votes/sec by 500,000 viewers produces 25 billion frames/sec, which overwhelms egress NICs and browser rendering loops within milliseconds."
    }
  ]
}
\`\`\`

When 500,000 viewers watch results update live, naive client polling every second creates 500K read QPS on top of the write spike. Because tally updates flow strictly one-way from server to viewer, **Server-Sent Events (SSE)** over HTTP/2 is lighter and simpler through proxies than full-duplex WebSockets.

Never broadcast on every individual vote. Instead, have the tally aggregator publish one debounced JSON snapshot per poll once per second onto Redis Pub/Sub. Edge fan-out servers hold open SSE connections and push that single 200-byte frame to all subscribed viewers, keeping origin load constant regardless of how fast votes arrive.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Live Poll Fan-Out & Sharded Counter Estimator",
  "predictPrompt": {
    "question": "500,000 viewers watch a livestream poll receiving 50,000 votes/sec. Switching from naive per-vote push to a 1-second debounced SSE snapshot drops outbound frames from 25 billion/sec to roughly what?",
    "options": [
      "About 50,000 frames/sec",
      "About 500,000 frames/sec",
      "About 50 million frames/sec",
      "About 2.5 billion frames/sec"
    ]
  },
  "workedExample": "At the initial settings (500,000 viewers, 50,000 votes/sec, 16 counter shards, 1-second SSE broadcast), splitting writes across 16 Redis keys cuts hot-key load from 50K to 3.13K writes/sec per shard. Meanwhile, naive per-vote broadcasting would emit 25B frames/sec, whereas a 1-second debounced snapshot sends 500K frames/sec (100 MB/sec at 200 bytes per JSON tally). Drag incoming votes up to 200K/sec and notice debounced SSE frames and egress stay completely flat while per-shard writes scale up, then widen the broadcast interval to 2s or 5s to cut egress proportionally.",
  "inputs": [
    {
      "kind": "slider",
      "id": "viewers",
      "label": "Concurrent livestream viewers",
      "min": 10000,
      "max": 2000000,
      "scale": "log",
      "initial": 500000,
      "unit": "viewers"
    },
    {
      "kind": "slider",
      "id": "votes_sec",
      "label": "Incoming vote spike",
      "min": 100,
      "max": 200000,
      "scale": "log",
      "initial": 50000,
      "unit": "votes/sec"
    },
    {
      "kind": "slider",
      "id": "shards",
      "label": "Redis counter shards (K)",
      "min": 1,
      "max": 128,
      "scale": "linear",
      "step": 1,
      "initial": 16,
      "unit": "shards"
    },
    {
      "kind": "select",
      "id": "interval_s",
      "label": "SSE tally broadcast interval",
      "options": [
        { "label": "Every 1 s", "value": 1 },
        { "label": "Every 2 s", "value": 2 },
        { "label": "Every 5 s", "value": 5 }
      ],
      "initial": 0
    }
  ],
  "outputs": [
    {
      "id": "writes_per_shard",
      "label": "Peak writes per counter shard",
      "expr": "ceil(votes_sec / shards)",
      "format": "compact",
      "unit": "writes/s"
    },
    {
      "id": "naive_frames",
      "label": "Naive per-vote fan-out",
      "expr": "viewers * votes_sec",
      "format": "compact",
      "unit": "frames/s"
    },
    {
      "id": "debounced_frames",
      "label": "Debounced SSE frames",
      "expr": "viewers / interval_s",
      "format": "compact",
      "unit": "frames/s",
      "sparkline": { "over": "viewers" }
    },
    {
      "id": "egress_bytes_s",
      "label": "SSE egress bandwidth (200 B/frame)",
      "expr": "debounced_frames * 200",
      "format": "bytes",
      "unit": "per second"
    }
  ],
  "caption": "Debouncing breaks the quadratic product of viewers times votes/sec: outbound frames scale only with viewers divided by broadcast interval, while sharding divides hot-key write pressure by K."
}
\`\`\`

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar by separating a unique per-user votes table from tally counting, avoiding a single hot SQL counter row, and pushing debounced results over SSE instead of naive client polling. A senior or staff round pushes deeper into sharded Redis counters or Kafka batch rollups, idempotent vote-change deltas via upsert, Redis Pub/Sub fan-out tiers for hundreds of thousands of viewers, and anonymous abuse mitigation.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "polling-component-roles",
  "prompt": "Sort each mechanism by whether it belongs on the vote write-dedup path or the live tally fan-out path.",
  "buckets": [
    "Write durability and dedup",
    "Live tally and fan-out"
  ],
  "items": [
    {
      "label": "Composite UNIQUE(poll_id, user_id) constraint",
      "bucket": "Write durability and dedup",
      "feedback": "Enforces one vote per user at write time without locking a single shared counter row."
    },
    {
      "label": "1-second debounced SSE snapshot broadcast",
      "bucket": "Live tally and fan-out",
      "feedback": "Pushes updates to viewers once per second instead of broadcasting every individual ballot."
    },
    {
      "label": "Sharded Redis INCR sub-counters summed periodically",
      "bucket": "Live tally and fan-out",
      "feedback": "Absorbs hot option increments across K keys and feeds the cached live totals."
    },
    {
      "label": "Idempotent ON CONFLICT vote-change upsert",
      "bucket": "Write durability and dedup",
      "feedback": "Atomically swaps a user's stored choice and captures the previous option for delta adjustment."
    },
    {
      "label": "Redis Pub/Sub channel fanning snapshots to edge nodes",
      "bucket": "Live tally and fan-out",
      "feedback": "Delivers each one-second poll summary to every SSE gateway holding viewer connections."
    }
  ],
  "reveal": "A scalable polling architecture splits write correctness from counter fan-out. Unique constraints on (poll_id, user_id) enforce one vote per user across distributed keys, sharded counters or 1-second Kafka batches kill the single-row lock bottleneck, and debounced SSE snapshots keep read traffic flat during viral spikes."
}
\`\`\`

**Sources:** [Google Cloud distributed counters](https://cloud.google.com/firestore/docs/solutions/counters) · [PostgreSQL unique constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-UNIQUE-CONSTRAINTS) · [Redis Pub/Sub overview](https://redis.io/docs/latest/develop/interact/pubsub/)
`.trim()

const bookingReservationsTeach = `
## Why booking is a concurrency puzzle

Concert seats, hotel rooms, and restaurant time slots all share one strict invariant: **never double-book the same inventory**, even when hundreds of users click Reserve in the exact same millisecond. Unlike a social timeline where brief staleness is harmless, selling seat 12A twice forces manual cancellations and refunds.

The first instinct many candidates reach for is wrapping the entire checkout flow (select seat, call Stripe, mark booked) inside one database transaction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "booking-no-long-tx",
  "prompt": "Why does holding an open SQL transaction while the buyer enters credit card details and waits for the payment gateway fail in production?",
  "options": [
    {
      "label": "Open transactions deadlock read replicas during browsing",
      "feedback": "Read replicas serve MVCC snapshots without taking write locks, so browsing does not deadlock against primary transactions. The real failure hits the primary: minutes of checkout think time pin locks and exhaust the connection pool."
    },
    {
      "label": "Human checkout time pins locks and drains the connection pool",
      "correct": true,
      "feedback": "Right. A buyer takes minutes to type card details. Holding a database connection and row lock across human think time exhausts the pool and stalls every other request."
    },
    {
      "label": "Network jitter triggers duplicate Stripe charges inside open transactions",
      "feedback": "Duplicate charges come from retrying payment calls without an idempotency key, regardless of transaction duration. Holding a SQL transaction open across human checkout fails much earlier by pinning locks and draining the DB connection pool."
    },
    {
      "label": "Relational databases prohibit HTTP requests whenever any row lock is held in memory",
      "feedback": "The database has no idea your application is making an HTTP call; it simply holds the lock and connection idle until every slot in the pool is occupied."
    }
  ]
}
\`\`\`

## The two-phase 10-minute temporary hold

Solve long checkout latency by splitting reservation into two short transactions connected by an explicit state machine: \`AVAILABLE -> HELD -> CONFIRMED\`.

![Two-phase reservation state machine: an atomic lock grants one buyer a 10-minute HELD state on Seat 12A while rejecting concurrent buyers, transitioning to CONFIRMED on payment or back to AVAILABLE on expiry](/images/learn/system-design/booking-two-phase-hold.svg)

1. **Acquire hold (few milliseconds):** atomically transition the slot from \`AVAILABLE\` to \`HELD\`, stamping a unique \`hold_token\` and \`hold_expires_at = now() + 10 minutes\`. Commit immediately and release the DB connection.
2. **Checkout (minutes, zero DB lock held):** the user completes payment while the UI displays a countdown timer.
3. **Confirm (few milliseconds):** once payment authorizes, transition \`HELD -> CONFIRMED\` only if \`hold_token\` matches and the hold is still active.

If a buyer abandons checkout, a periodic sweeper resets expired rows to \`AVAILABLE\`. Better yet, treat any row with \`status = 'HELD' AND hold_expires_at < now()\` as claimable immediately during hold acquisition so inventory never waits on sweeper lag.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Two-phase reservation lifecycle",
  "stages": [
    { "label": "Browse seats", "note": "cached read map, slight staleness acceptable" },
    { "label": "Atomic Hold", "note": "short write sets HELD + hold_token + 10m TTL" },
    { "label": "Payment Checkout", "note": "no DB lock held while buyer enters card" },
    { "label": "Conditional Confirm", "note": "verifies hold_token and active TTL, marks CONFIRMED" },
    { "label": "Expiry Reap", "note": "unpaid holds return to AVAILABLE automatically" }
  ],
  "highlight": ["Atomic Hold", "Conditional Confirm"],
  "caption": "Only the two highlighted transitions touch database concurrency guards, keeping every transaction to a few milliseconds while buyers take minutes to pay."
}
\`\`\`

## Three ways to stop double-booking

When two buyers race for the same slot during the hold step, pick the concurrency guard that matches your contention profile:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Mechanism", "Best Contention Profile", "Tradeoff", "Final Safety Net"],
  "rows": [
    ["Pessimistic lock (FOR UPDATE)", "High (front-row concert seats)", "Zero wasted retries; blocks concurrent readers of that row", "Database row lock"],
    ["Optimistic CAS (version column)", "Low to medium (hotel dates)", "Lock-free reads; retry storms on hot seats", "Conditional UPDATE rows_affected = 1"],
    ["Redis hold (SET NX EX) + DB guard", "Extreme burst traffic", "Fast in-memory TTL holds; Redis alone is unsafe on failover", "DB UNIQUE constraint on confirmed slot"]
  ],
  "highlightCols": ["Best Contention Profile", "Final Safety Net"],
  "caption": "Pessimistic locks shine on hot contested seats, optimistic CAS shines on broad low-contention calendars, and Redis holds always pair with a durable DB uniqueness constraint."
}
\`\`\`

For general restaurant tables or unassigned rooms, \`SELECT ... FOR UPDATE SKIP LOCKED\` lets concurrent transactions grab different open rows without waiting on each other. For huge flash-sale spikes, placing a temporary hold in Redis (\`SET seat:12A token NX EX 600\`) protects the primary database from overload during checkout spikes, while the database enforces a partial unique index on confirmed bookings so no race can ever finalize twice. Meanwhile, keep interactive seat-map browsing fast by serving read-only availability from a short-TTL cache (1-2 seconds stale is fine for browsing), and enforce strict consistency only when a buyer actually clicks Reserve.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "booking-redis-failover",
  "prompt": "A ticketing app relies solely on Redis SET seat:12A user_id NX EX 600 for exclusivity and omits a database unique constraint on confirmed bookings. What can happen during a Redis primary failover?",
  "options": [
    {
      "label": "Redis keys expire before their configured TTL elapses",
      "feedback": "TTL expiration runs normally on a healthy node. The danger during failover is an un-replicated write disappearing when a replica promotes."
    },
    {
      "label": "Client browsers bypass Redis whenever they refresh the ticket checkout page mid-payment",
      "feedback": "Browsers talk to the API tier, not Redis directly, so refreshing the page does not bypass server-side locking logic."
    },
    {
      "label": "Async replica promotion can drop a fresh hold key and admit a second buyer",
      "correct": true,
      "feedback": "Right. Redis replicates asynchronously by default, so a primary crash can promote a replica missing the hold key. Always back Redis holds with a durable DB unique constraint."
    },
    {
      "label": "Redis SET NX blocks all reads across the entire cluster during checkout",
      "feedback": "SET NX is an O(1) single-key command and does not block cluster reads. The hazard is durability loss on failover, not read blocking."
    }
  ]
}
\`\`\`

## Payment races and idempotent confirmation

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "booking-late-payment-race",
  "prompt": "Buyer A submits card details at minute 9:59, the payment gateway captures funds at 10:02, and Buyer B has already claimed the expired seat. How must the confirm step respond?",
  "options": [
    {
      "label": "Grant the seat to Buyer A and silently cancel Buyer B",
      "feedback": "Buyer B holds a valid reservation after Buyer A's timer lapsed. Evicting a valid holder breaks the hold contract and still risks double-booking if Buyer B already confirmed."
    },
    {
      "label": "Fail the conditional confirm check, void or refund Buyer A, and keep Buyer B",
      "correct": true,
      "feedback": "Right. Checking hold_token and active TTL inside the conditional UPDATE returns zero rows, so you immediately void or refund the late charge instead of double-selling the seat."
    },
    {
      "label": "Keep both confirmed rows and let venue staff resolve the conflict",
      "feedback": "Allowing two confirmed owners violates the strict no-double-booking invariant and forces manual customer support damage control."
    },
    {
      "label": "Extend Buyer A's expired timer retroactively inside the payment webhook before updating the seat rows",
      "feedback": "Once Buyer B has claimed the seat with a fresh hold_token, extending Buyer A's expired timer would overwrite Buyer B's active hold and double-sell the inventory."
    }
  ]
}
\`\`\`

The classic edge case strikes at minute 9:59: Buyer A submits payment right before expiry, the payment provider captures the card at 10:02, and Buyer B has already claimed the expired seat. Prevent split-brain between money and seats with two safeguards. First, attach the \`reservation_id\` as an **idempotency key** to the payment API so retries never double-charge. Second, issue the confirmation update conditionally on \`WHERE id = ? AND hold_token = ? AND status = 'HELD' AND hold_expires_at > now()\`; if zero rows update after payment authorization (or if you authorize-then-capture only after confirming), immediately void or refund the charge and notify Buyer A cleanly.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Two-Phase 10-Minute Hold & Late Payment Race",
  "actors": [
    { "id": "buyer_a", "label": "Buyer A" },
    { "id": "buyer_b", "label": "Buyer B" },
    { "id": "api", "label": "Booking API" },
    { "id": "db", "label": "Inventory DB" },
    { "id": "stripe", "label": "Stripe" }
  ],
  "toggles": [
    {
      "id": "late_payment",
      "label": "Late payment (10:02)",
      "description": "Buyer A's card captures at 10:02 after the 10-minute hold expires and Buyer B already confirms Seat 12A."
    },
    {
      "id": "skip_guard",
      "label": "Omit hold_token check",
      "description": "Use with Late payment on: confirm UPDATE skips WHERE hold_token = tok_A AND hold_expires_at > now()."
    }
  ],
  "steps": [
    {
      "from": "buyer_a",
      "to": "api",
      "label": "Reserve Seat 12A (00:00)",
      "kind": "request",
      "state": { "seat_12A": "AVAILABLE" }
    },
    {
      "from": "api",
      "to": "db",
      "label": "Atomic hold (tok_A, 10m)",
      "kind": "request",
      "state": { "seat_12A": "HELD(A)" }
    },
    {
      "from": "buyer_b",
      "to": "api",
      "label": "Reserve Seat 12A (00:01)",
      "kind": "request"
    },
    {
      "from": "db",
      "to": "api",
      "label": "0 rows matched (409 Taken)",
      "kind": "response",
      "status": "error"
    },
    {
      "from": "buyer_a",
      "to": "stripe",
      "label": "Pay card on time (04:30)",
      "kind": "request",
      "when": "!late_payment"
    },
    {
      "from": "stripe",
      "to": "api",
      "label": "Charge captured (04:32)",
      "kind": "response",
      "when": "!late_payment"
    },
    {
      "from": "api",
      "to": "db",
      "label": "Confirm WHERE tok_A",
      "kind": "request",
      "when": "!late_payment",
      "state": { "seat_12A": "CONFIRMED(A)" }
    },
    {
      "from": "api",
      "to": "buyer_a",
      "label": "200 OK: Ticket issued",
      "kind": "response",
      "when": "!late_payment"
    },
    {
      "from": "db",
      "label": "10:00 hold expires",
      "kind": "timer",
      "status": "late",
      "when": "late_payment",
      "state": { "seat_12A": "AVAILABLE" }
    },
    {
      "from": "buyer_b",
      "to": "api",
      "label": "Retry Reserve 12A (10:01)",
      "kind": "request",
      "when": "late_payment"
    },
    {
      "from": "api",
      "to": "db",
      "label": "Atomic hold (tok_B, 10m)",
      "kind": "request",
      "when": "late_payment",
      "state": { "seat_12A": "HELD(B)" }
    },
    {
      "from": "buyer_b",
      "to": "stripe",
      "label": "Buyer B pays (10:01)",
      "kind": "request",
      "when": "late_payment"
    },
    {
      "from": "api",
      "to": "db",
      "label": "Confirm WHERE tok_B",
      "kind": "request",
      "when": "late_payment",
      "state": { "seat_12A": "CONFIRMED(B)" }
    },
    {
      "from": "stripe",
      "to": "api",
      "label": "Buyer A late capture (10:02)",
      "kind": "response",
      "status": "late",
      "when": "late_payment",
      "predict": {
        "question": "It is 10:02: Buyer A's card just captured, but Buyer B already confirmed Seat 12A under tok_B. How must the confirm step respond?",
        "options": [
          "Reject via hold_token guard and refund Buyer A",
          "Overwrite Seat 12A to Buyer A",
          "Confirm both buyers on Seat 12A"
        ]
      }
    },
    {
      "from": "api",
      "to": "db",
      "label": "Guarded UPDATE (tok_A & HELD)",
      "kind": "request",
      "when": "late_payment"
    },
    {
      "from": "db",
      "to": "api",
      "label": "0 rows (tok_B owns 12A)",
      "kind": "response",
      "status": "error",
      "when": "late_payment",
      "state": { "seat_12A": "CONFIRMED(B)" }
    },
    {
      "from": "api",
      "to": "stripe",
      "label": "Void or refund Buyer A",
      "kind": "request",
      "when": "late_payment"
    },
    {
      "from": "api",
      "to": "db",
      "label": "No guard: blind UPDATE 12A",
      "kind": "request",
      "status": "error",
      "when": "skip_guard"
    },
    {
      "from": "db",
      "label": "Overwrites B: DOUBLE_BOOKED!",
      "kind": "note",
      "status": "error",
      "when": "skip_guard",
      "state": { "seat_12A": "DOUBLE_BOOKED!" }
    }
  ],
  "caption": "Step through the on-time hold first, then toggle Late payment (10:02) to see how checking hold_token and active TTL protects Buyer B and triggers a clean refund instead of a double-booking."
}
\`\`\`

> **Intern vs. Senior bar:** In a 30-minute intern or new-grad round, you clear the bar with a two-phase hold state machine (AVAILABLE, HELD with TTL, CONFIRMED), a short atomic DB lock or conditional update instead of holding transactions across payment, and an explicit cleanup path for expired holds. A senior or staff round pushes deeper into FOR UPDATE vs. optimistic CAS vs. SKIP LOCKED contention tradeoffs, Redis hold acceleration backed by a durable DB unique constraint, payment idempotency keys, and late-capture refund races.

**Sources:** [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) · [Redis SET NX expiration pattern](https://redis.io/docs/latest/commands/set/) · [Stripe idempotent requests](https://docs.stripe.com/api/idempotent-requests)
`.trim()

const liveVideoWebrtcTeach = `
## Why live calls break VOD and TCP

On-demand video platforms like YouTube buffer 5 to 15 seconds of HLS segments over TCP so playback never stutters. Live video conferencing (Zoom, Google Meet) flips that priority: humans start talking over one another once mouth-to-ear latency crosses ~250ms, so the engineering target sits **under 150ms**.

Running real-time media over TCP fails immediately because one lost packet stalls every newer frame behind **head-of-line blocking** until retransmission completes. WebRTC instead runs media over **UDP** wrapped in **SRTP** (Secure Real-time Transport Protocol), paired with RTCP feedback. If one video packet vanishes on bad Wi-Fi, the receiver repairs it via Forward Error Correction (FEC), asks for a fast NACK retry if time allows, or drops the frame and requests a keyframe rather than freezing the conversation.

## Signaling and NAT traversal (ICE, STUN, TURN)

WebRTC defines media transport, not how participants find each other. A **signaling service** (typically WebSockets over TLS) manages rooms, authentication, and exchanging **SDP** (Session Description Protocol) offers/answers listing codecs and media tracks, plus network candidates.

Because most laptops sit behind home NAT routers and corporate firewalls, **ICE** (Interactive Connectivity Establishment) probes three candidate classes to open a UDP path:
- **Host candidates:** local LAN IP addresses (works when callers share an office network).
- **STUN (Server-Reflexive) candidates:** a lightweight echo server tells the client its public NAT IP and mapped port so both sides can punch a direct UDP hole.
- **TURN (Relayed) candidates:** a media relay server with a public IP that forwards encrypted media packets when direct hole-punching fails.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "webrtc-turn-fallback",
  "prompt": "STUN servers cost almost nothing to run and establish ~80% of peer paths. Why do production conferencing platforms still provision large regional TURN fleets?",
  "options": [
    {
      "label": "STUN servers refuse to answer mobile browsers on Wi-Fi",
      "feedback": "STUN works on any UDP-capable network including mobile Wi-Fi. It fails only when the NAT mapping changes per destination or UDP is blocked."
    },
    {
      "label": "Symmetric NATs and strict firewalls block direct UDP hole-punching",
      "correct": true,
      "feedback": "Right. Symmetric NATs assign a new port per remote destination and corporate firewalls often block non-443 UDP, making a TURN relay (even over TLS/443) the only working fallback."
    },
    {
      "label": "TURN compresses video frames far better than peer UDP links do",
      "feedback": "TURN is a blind packet relay and never decodes or compresses media. Its job is reachability when direct paths cannot open."
    },
    {
      "label": "WebRTC requires every single audio and video frame to pass through a TURN relay by spec",
      "feedback": "ICE always prefers direct host or STUN paths first and only selects a TURN candidate when connectivity checks on direct candidates fail."
    }
  ]
}
\`\`\`

## Mesh vs MCU vs SFU topologies

Once a call grows past three participants, the media topology determines both client uplink limits and server compute bills:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Topology", "Client Uplink", "Server CPU", "Added Latency", "Sweet Spot"],
  "rows": [
    ["P2P Mesh", "O(N) streams per caller", "Zero", "Lowest (direct hop)", "2 to 4 callers"],
    ["MCU (Mixer)", "1 stream", "Very high (decode + re-encode)", "Higher (+30 to 80ms)", "Legacy SIP / tiny low-power clients"],
    ["SFU (Router)", "1 stream (or 2-3 simulcast)", "Very low (packet forwarding)", "Minimal (< 10ms)", "Modern 5 to 100+ person rooms"]
  ],
  "highlightCols": ["Server CPU", "Sweet Spot"],
  "caption": "SFUs dominate Zoom, Meet, and Teams because forwarding encrypted RTP packets costs a fraction of MCU transcoding while capping each client's upload."
}
\`\`\`

In a **P2P Mesh**, every participant encrypts and uploads a separate copy to \`N - 1\` peers, saturating home uplink around 4 to 6 callers. An **MCU (Multipoint Control Unit)** decodes every stream, composites one tiled grid, and re-encodes it, burning massive server CPU and adding frame latency. An **SFU (Selective Forwarding Unit)** receives one upload per sender and inspects unencrypted RTP headers to forward packets selectively without touching video pixels, keeping server CPU tiny and letting each client arrange its own layout.

## Simulcast, SVC, and regional SFU cascading

In a 30-person SFU room, one participant on congested hotel Wi-Fi must not force everyone else down to blurry video. With **Simulcast**, each publisher encodes 2 to 3 resolution layers (for example 180p, 360p, and 720p) concurrently; with **SVC** (Scalable Video Coding in VP9 or AV1), base and enhancement layers pack into one bitstream. Guided by receiver congestion reports (TWCC), the SFU forwards 720p only for the active speaker, 180p thumbnails for gallery tiles, and drops upper layers instantly for congested receivers while keeping audio prioritized.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "webrtc-sfu-simulcast",
  "prompt": "In a 25-person SFU room, Alice is on gigabit fiber and Bob is on weak 3G. How does the SFU serve 720p to Alice and 180p to Bob without decoding video on the server?",
  "options": [
    {
      "label": "The SFU transcodes every incoming stream down to 180p",
      "feedback": "Transcoding is what an MCU does, and doing it on the server destroys the CPU and latency advantages of an SFU."
    },
    {
      "label": "WebRTC switches the slow mobile viewer onto TCP HLS chunks with a ten-second buffer",
      "feedback": "A 10-second HLS buffer turns an interactive call into a one-way broadcast and breaks two-way conversation."
    },
    {
      "label": "The SFU forwards a lower spatial layer from the sender's simulcast",
      "correct": true,
      "feedback": "Right. Publishers upload multiple quality layers (simulcast or SVC), so the SFU switches each subscriber down or up at keyframe boundaries using packet headers alone."
    },
    {
      "label": "Each viewer opens a separate direct peer link to every active speaker",
      "feedback": "Opening direct peer links falls back to a mesh topology, which saturates the speaker's uplink as participant count grows."
    }
  ]
}
\`\`\`

For global calls, never route 20 London attendees individually across the Atlantic to a California SFU. Use **regional SFU cascading**: connect callers to their nearest regional SFU (low first-hop RTT for jitter recovery), and bridge only active tracks once over a private inter-region backbone between SFUs.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Global WebRTC architecture with regional SFU cascading",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "us_clients", "label": "US Callers", "kind": "client" },
    { "id": "eu_clients", "label": "EU Callers", "kind": "client" },
    { "id": "sig", "label": "Signaling + Room State", "kind": "service" },
    { "id": "turn", "label": "Regional STUN / TURN", "kind": "lb" },
    { "id": "sfu_us", "label": "SFU Cluster (US)", "kind": "service" },
    { "id": "sfu_eu", "label": "SFU Cluster (EU)", "kind": "service" }
  ],
  "edges": [
    { "from": "us_clients", "to": "sig", "kind": "sync", "label": "SDP / ICE" },
    { "from": "eu_clients", "to": "sig", "kind": "sync", "label": "SDP / ICE" },
    { "from": "us_clients", "to": "sfu_us", "kind": "async", "label": "SRTP simulcast" },
    { "from": "eu_clients", "to": "turn", "kind": "async", "label": "firewall fallback" },
    { "from": "turn", "to": "sfu_eu", "kind": "async", "label": "relayed SRTP" },
    { "from": "sfu_us", "to": "sfu_eu", "kind": "replication", "label": "cascaded active tracks" }
  ],
  "caption": "Clients connect to their nearest SFU (via TURN only when firewalls block direct UDP), and SFUs cascade active speaker tracks once across the backbone."
}
\`\`\`

**Sources:** [RFC 8445, ICE NAT traversal](https://www.rfc-editor.org/rfc/rfc8445.html) · [RFC 8825, WebRTC overview](https://www.rfc-editor.org/rfc/rfc8825.html) · [WebRTC for the Curious](https://webrtcforthecurious.com/) · [LiveKit SFU architecture](https://docs.livekit.io/home/get-started/intro-to-livekit/)
`.trim()

const localFirstSyncEngineTeach = `
## Why local-first feels instantaneous

Classic web apps treat the browser as a thin terminal: every click fires an HTTP request, shows a spinner for 120ms, and waits for the server to confirm before updating the screen. A **local-first sync engine** (Linear, Figma, Replicache) inverts that loop. The UI reads from and writes to an embedded local store (**IndexedDB** in browsers, **SQLite** on desktop and mobile) synchronously, delivering sub-16ms frame updates and full offline editing. Networking moves out of UI components into a background sync engine.

![Local-first CRDT sync engine: Device A and offline Device B both commit at 0ms to local SQLite/IndexedDB stores and persistent outbox queues, then exchange ordered deltas through a sync relay using commutative CRDT merges so every device converges identically](/images/learn/system-design/local-first-crdt-sync.svg)

## Optimistic mutations and the persistent outbox

When a user drags an issue to "In Progress," the engine writes two records atomically in the local database: an **optimistic mutation** applied to the local projection so the board updates immediately, and an immutable **mutation intent** appended to a persistent FIFO **outbox queue**.

Every queued mutation carries a client-generated UUID and the entity's expected base version. A background sync worker streams pending outbox entries to the server over WebSocket or HTTP. If a mutation is rejected by server-side authorization or validation, the engine drops it from the outbox, restores the authoritative server state, replays any remaining valid queued edits, and alerts the user without losing unrelated offline work.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "sync-outbox-idempotency",
  "prompt": "Why does a local-first client attach a client-generated UUID to each mutation in its outbox before sending it over the network?",
  "options": [
    {
      "label": "IndexedDB cannot store rows without a random string",
      "feedback": "IndexedDB supports auto-increment integer keys natively. The UUID serves network retry correctness across client and server."
    },
    {
      "label": "Retries after a dropped socket deduplicate safely on the server",
      "correct": true,
      "feedback": "Right. If the network drops after the server commits a mutation but before the ACK reaches the client, retrying with the same mutation ID lets the server skip double-applying it."
    },
    {
      "label": "Client UUIDs replace database indexes across the entire backend",
      "feedback": "Backend tables still maintain workspace, entity, and sequence indexes. The mutation UUID specifically guards idempotent ingestion."
    },
    {
      "label": "WebSockets reject any JSON mutation frame that lacks a version 4 identifier header",
      "feedback": "WebSockets carry arbitrary payloads without enforcing UUID headers. Idempotency is an application-layer sync contract."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Local-first client store and monotonic delta sync",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "ui", "label": "UI Components (< 16ms)", "kind": "client" },
    { "id": "localdb", "label": "Local Store (SQLite / IDB)", "kind": "cache" },
    { "id": "outbox", "label": "Persistent Outbox Queue", "kind": "queue" },
    { "id": "sync_api", "label": "Sync API + Validator", "kind": "service" },
    { "id": "auth_db", "label": "Authoritative DB + Delta Log", "kind": "db" },
    { "id": "push", "label": "WebSocket Poke Fan-Out", "kind": "lb" }
  ],
  "edges": [
    { "from": "ui", "to": "localdb", "kind": "sync", "label": "sync read + optimistic write" },
    { "from": "localdb", "to": "outbox", "kind": "sync", "label": "tx enqueue" },
    { "from": "outbox", "to": "sync_api", "kind": "async", "label": "push mutations (UUID)" },
    { "from": "sync_api", "to": "auth_db", "kind": "sync", "label": "commit + assign sync_id" },
    { "from": "auth_db", "to": "push", "kind": "async", "label": "new sync_id poke" },
    { "from": "push", "to": "localdb", "kind": "feedback", "label": "pull deltas since cursor" }
  ],
  "caption": "UI reads and writes stay purely local; the background loop pushes idempotent outbox mutations and pulls server deltas ordered by monotonic sync_id."
}
\`\`\`

## Delta sync protocol and rebasing offline edits

Downloading the full workspace on every reconnect wastes bandwidth and battery. Instead, the server stamps every committed change in a workspace with a **monotonic sequence number** (\`sync_id\`) inside an append-only delta log (assigned inside the database transaction so no gaps skip committed records). Each client saves its \`last_sync_id\` locally and fetches \`GET /sync?since=last_sync_id\` whenever a lightweight WebSocket poke announces newer commits.

Conflict resolution uses **client-side rebasing** modeled like Git: keep two logical layers (confirmed server state at \`last_sync_id\` plus the unacknowledged local outbox). When incoming deltas arrive, advance the confirmed state first, remove any mutations the server already acknowledged by UUID, and deterministically re-apply remaining unconfirmed mutations on top. Simple scalar fields (issue status, priority) resolve with field-level last-write-wins using server commit order or Hybrid Logical Clocks so concurrent edits to *different* fields never clobber each other, while collaborative text descriptions embed a CRDT (such as Yjs).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "sync-rebase-mechanism",
  "prompt": "A laptop comes back online after a flight with 5 queued mutations in its outbox while the server advanced by 200 deltas. What should the sync engine do?",
  "options": [
    {
      "label": "Discard the five offline edits and overwrite the local DB",
      "feedback": "Dropping offline edits destroys user work and breaks the core promise of local-first software."
    },
    {
      "label": "Lock the whole workspace on the server until the reconnecting laptop finishes pushing",
      "feedback": "Global workspace locks stall every online teammate and are unnecessary when changes rebase cleanly."
    },
    {
      "label": "Apply the 200 missed deltas first, then replay queued local edits",
      "correct": true,
      "feedback": "Right. Rebasing the unacked outbox onto the latest confirmed state converges the local view immediately while preserving every offline mutation for upload."
    },
    {
      "label": "Push the five edits first and ignore every delta created offline",
      "feedback": "Skipping missed deltas leaves the client permanently diverged from teammates and overwrites fresh fields blindly."
    }
  ]
}
\`\`\`

## Partial sync and cold-start bootstrapping

An enterprise workspace with 500K historical issues cannot be downloaded on first login without blowing browser IndexedDB limits and multi-second load budgets. Production engines implement **partial sync** (scoped shapes): cold start downloads a compact prebuilt **bootstrap snapshot** covering only the active working set (teams, users, open sprint issues) plus the tiny delta tail since that snapshot's \`sync_id\`.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Sync Scope", "Cold-Start Cost", "Offline Depth", "Storage Footprint"],
  "rows": [
    ["Classic REST fetch", "Fastest (1 page)", "None without cache", "Minimal"],
    ["Full-workspace sync", "High on large orgs", "Entire history", "Grows linearly with org age"],
    ["Partial scoped sync", "Fast (active snapshot + tail)", "Active projects + on-demand scopes", "Bounded by LRU scope budget"]
  ],
  "highlightCols": ["Cold-Start Cost", "Storage Footprint"],
  "caption": "Partial sync keeps initial bootstrap fast and bounded while preserving instant local reads for the issues a user actively works on."
}
\`\`\`

Archived tickets and cold projects load lazily by subscribing to an extra scope on demand and evicting unused scopes under an LRU budget. If a device stays offline longer than the server's delta-log retention window (for example 30 days), the server returns a \`RESYNC_REQUIRED\` response telling the client to pull a fresh snapshot while keeping its unpushed outbox intact.

**Sources:** [Ink & Switch, Local-First Software](https://www.inkandswitch.com/local-first/) · [Linear sync engine scaling](https://linear.app/now/scaling-the-linear-sync-engine) · [Replicache sync protocol](https://doc.replicache.dev/concepts/how-it-works) · [MDN IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
`.trim()

const e2eeMessengerTeach = `
## Untrusted relay and asynchronous X3DH setup

In an end-to-end encrypted messenger (Signal, WhatsApp), the messaging server is treated as an **untrusted relay**: it routes packets and stores offline queues (WhatsApp ran a customized binary XMPP transport, while modern relays use WebSockets or persistent TLS sockets), yet even a root compromise of the server must reveal zero plaintext.

The hard systems twist is **asynchronous key agreement**: Alice wants to send Bob a secret message while Bob's phone is powered off. **X3DH (Extended Triple Diffie-Hellman)** solves this with a **pre-key bundle server**. Whenever Bob registers or comes online, his phone publishes three public keys: a long-term Identity Key (\`IK_B\`), a periodically rotated Signed Pre-Key (\`SPK_B\`), and a batch of single-use One-Time Pre-Keys (\`OPK_B\`). To start a chat, Alice fetches Bob's bundle, runs four local Diffie-Hellman exchanges combining her identity and ephemeral keys with Bob's keys, derives the initial root key, and sends her encrypted first message right away. The server pops and deletes that \`OPK_B\` atomically so no second conversation reuses it.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "e2ee-x3dh-opk",
  "prompt": "Bob's phone stays offline for a week and his pool of One-Time Pre-Keys on the key server runs empty. Alice starts a new chat with him. What happens?",
  "options": [
    {
      "label": "The message blocks until Bob reconnects and uploads keys",
      "feedback": "Blocking offline messaging would break asynchronous chat. X3DH explicitly degrades gracefully when one-time keys run out."
    },
    {
      "label": "Alice completes X3DH using Bob's signed pre-key without an OPK",
      "correct": true,
      "feedback": "Right. Alice runs a 3-DH handshake using IK_B and SPK_B alone. The message still sends encrypted, trading only per-session initial forward secrecy until Bob replies and ratchets."
    },
    {
      "label": "The relay decrypts the message and re-encrypts it for Bob later",
      "feedback": "The relay never possesses session keys or plaintext; doing so would destroy end-to-end encryption."
    },
    {
      "label": "Both devices fall back to unencrypted TLS transport until Bob rotates his identity key",
      "feedback": "E2EE clients never silently downgrade to server-readable TLS; the signed pre-key keeps the handshake fully end-to-end encrypted."
    }
  ]
}
\`\`\`

## Double Ratchet: forward secrecy and self-healing

Encrypting every message under one static shared key means a single stolen phone exposes years of history and every future chat. The **Double Ratchet** protocol chains two ratchets together so keys constantly evolve and old keys are erased immediately after use:

![End-to-end encrypted messaging with Double Ratchet keys through an untrusted relay](/images/learn/system-design/e2ee-double-ratchet.jpg)

1. **Symmetric KDF ratchet (forward secrecy):** each outgoing message hashes the current chain key through an HKDF step to produce a fresh one-time **Message Key (\`MK\`)** and the next chain key, then deletes the old chain key. Even if an attacker steals device memory tomorrow, past messages remain undecryptable.
2. **Diffie-Hellman ratchet (post-compromise security):** every time the conversation changes turns, the sender attaches a fresh ephemeral DH public key in the header. Mixing the new DH shared secret into the root key heals the session after one unobserved round-trip, locking out an attacker who captured an earlier state snapshot.

To survive out-of-order mobile delivery, message headers carry a counter \`N\` so the receiver can derive and briefly cache skipped message keys (bounded by a strict max-skip cap to prevent CPU/memory DoS).

## Encrypted media blobs and metadata protection

Sending 50 MB videos through the chat queue saturates relay memory. Media instead uses **envelope encryption**: the sender generates a random 256-bit key, encrypts the file locally with AEAD (or AES-CBC + HMAC), uploads the opaque ciphertext blob to S3/CDN, and sends \`{blob_url, media_key, ciphertext_sha256}\` inside the Double Ratchet text message.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "e2ee-media-hash",
  "prompt": "Why does an E2EE chat message carry the SHA-256 digest of the encrypted media blob alongside its URL and random symmetric key?",
  "options": [
    {
      "label": "Object storage requires a SHA-256 hash to serve files",
      "feedback": "CDNs and S3 serve any object by key path without requiring the client to check a cryptographic digest."
    },
    {
      "label": "The recipient uses the SHA-256 digest as the AES key instead of storing a random secret",
      "feedback": "Deriving the key from ciphertext would let the storage server compute the key itself. The media key is a separate random 256-bit secret."
    },
    {
      "label": "The recipient catches ciphertext swapped by a hostile CDN or store",
      "correct": true,
      "feedback": "Right. Because the hash travels inside the authenticated E2EE message, the receiver verifies exact blob integrity before decrypting, blocking swapped or truncated files."
    },
    {
      "label": "The hash lets the CDN deduplicate identical encrypted user videos",
      "feedback": "Every upload uses a fresh random key, so two uploads of the same photo produce completely different ciphertexts and hashes by design."
    }
  ]
}
\`\`\`

Even when content is hidden, **metadata** (who messaged whom and when) leaks the social graph. **Sealed Sender** places a server-signed sender certificate inside the encrypted envelope and presents a short-lived delivery token for Bob's mailbox, so the relay checks delivery permission and routes the ciphertext without knowing Alice sent it.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Server Visibility", "TLS-Only Chat", "E2EE (X3DH + Ratchet)", "E2EE + Sealed Sender"],
  "rows": [
    ["Message text", "Readable by server", "Opaque ciphertext", "Opaque ciphertext"],
    ["Media attachments", "Readable by server", "Opaque encrypted blob", "Opaque encrypted blob"],
    ["Sender identity", "Visible on every send", "Visible in routing header", "Encrypted inside envelope"],
    ["Recipient + timing", "Visible", "Visible", "Visible (needed for delivery)"]
  ],
  "highlightCols": ["E2EE + Sealed Sender"],
  "caption": "Sealed Sender shrinks the metadata footprint by hiding sender identity from the relay while retaining delivery tokens to prevent spam."
}
\`\`\`

## Multi-device fan-out and key verification

Linked desktops and tablets hold their own identity key pairs. Under client-side fan-out (Signal's Sesame), Alice maintains an independent Double Ratchet session with each of Bob's devices and her own linked devices, encrypting one small envelope per device. For large groups, pairwise fan-out becomes expensive, so messengers use **Sender Keys** (encrypt once under a sender's symmetric group chain key, distribute that key pairwise, and rotate whenever a member leaves) or **MLS** (TreeKEM) for \`O(log N)\` group key updates.

Finally, because an untrusted key server could try substituting Bob's identity key to mount a man-in-the-middle attack, clients let users verify **Safety Numbers** (a fingerprint of both identity keys scanned via QR code out-of-band) and back key directories with auditable **Key Transparency** logs.

**Sources:** [Signal X3DH specification](https://signal.org/docs/specifications/x3dh/) · [Signal Double Ratchet specification](https://signal.org/docs/specifications/doubleratchet/) · [Signal Sealed Sender blog](https://signal.org/blog/sealed-sender/) · [WhatsApp Security Whitepaper](https://www.whatsapp.com/security/WhatsApp-Security-Whitepaper.pdf)
`.trim()

const zkPasswordManagerTeach = `
## The zero-knowledge security boundary

A zero-knowledge password manager (1Password, Bitwarden) syncs a user's vaults across laptops and phones while upholding one strict guarantee: **even if attackers steal the entire cloud database and compromise the API servers, they still cannot decrypt a single stored credential**.

Every encryption and decryption step executes strictly inside the client application. The cloud backend stores only opaque ciphertexts, public keys, KDF parameters, and an authentication verifier. Designing a vault that holds up under scrutiny means getting three pieces right: an offline-resistant key hierarchy, per-item AEAD with context binding, and a login protocol that never transmits the master password.

## Key hierarchy and two-secret key derivation

Never encrypt vault entries directly with the user's master password. Doing so forces re-encrypting every record whenever the password changes and makes shared team vaults impossible. Instead, layer keys cleanly:

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Zero-knowledge vault key hierarchy",
  "stages": [
    { "label": "Master Password + Secret Key", "note": "human secret plus 128-bit device-only Secret Key (2SKD)" },
    { "label": "Argon2id KDF", "note": "memory-hard derivation yields Master Unlock Key (MUK)" },
    { "label": "Account Key (256-bit)", "note": "random key wrapped by MUK; rotate password by re-wrapping once" },
    { "label": "Vault Keys (per vault)", "note": "random 256-bit keys wrapped with member public keys for sharing" },
    { "label": "Per-Item AEAD", "note": "AES-256-GCM or XChaCha20-Poly1305 encrypts each login item" }
  ],
  "highlight": ["Argon2id KDF", "Per-Item AEAD"],
  "caption": "Indirection separates human password rotation and team sharing from item encryption, while 2SKD + Argon2id defends the outermost wrapping layer."
}
\`\`\`

First, stretch the master password client-side with a memory-hard KDF (**Argon2id**, or high-iteration PBKDF2-HMAC-SHA256) plus a unique per-user salt to derive the **Master Unlock Key (MUK)**. Because human passwords often have low entropy, 1Password introduces **2SKD (Two-Secret Key Derivation)**: combine the password with a locally generated 128-bit **Secret Key** that never leaves the user's devices. Next, generate a random 256-bit **Account Key** wrapped by the MUK so changing the master password only re-wraps one 32-byte key. Finally, each personal or shared **Vault** gets its own random 256-bit **Vault Key**, wrapped under each authorized member's public key (RSA-OAEP or X25519) so teams can share credentials without sharing master passwords.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "zk-vault-2skd-defense",
  "prompt": "What specific attack does a client-only 128-bit Secret Key (2SKD) stop that memory-hard Argon2id alone cannot fully eliminate?",
  "options": [
    {
      "label": "Keyloggers capturing characters on an infected laptop",
      "feedback": "A compromised endpoint can inspect unlocked memory directly regardless of how the unlock key was derived."
    },
    {
      "label": "Offline GPU cracking of stolen vault ciphertexts with weak passwords",
      "correct": true,
      "feedback": "Right. Argon2id slows guesses down, but an attacker with a breached database can still brute-force common human passwords unless the missing 128-bit Secret Key blocks offline guessing outright."
    },
    {
      "label": "Expired TLS certificates on the company authentication API",
      "feedback": "TLS certificates authenticate the transport layer; 2SKD protects encrypted vault data at rest even after a full database dump."
    },
    {
      "label": "Malicious browser extensions reading already unlocked passwords straight from page DOM",
      "feedback": "Once autofilled into a web page DOM, any extension with host permissions can read the field; 2SKD defends server-side ciphertext breaches."
    }
  ]
}
\`\`\`

## Per-item AEAD with AAD binding

Encrypting the entire vault as one monolithic blob makes syncing painful: editing one login re-uploads megabytes and causes whole-vault merge conflicts across devices. Encrypt **each item individually** using **AEAD** (AES-256-GCM or XChaCha20-Poly1305) with a fresh random nonce per edit.

The subtle vulnerability interviewers probe is **ciphertext transplantation**. Suppose a malicious server cannot decrypt your bank login, so it copies that encrypted blob into a shared marketing vault or overwrites an item with an older version. Stop this by passing structural context (\`vault_id\`, \`item_id\`, \`version\`) as **Associated Authenticated Data (AAD)** into the AEAD cipher. AAD is not encrypted, yet it is cryptographically bound into the authentication tag.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "zk-vault-aad-swap",
  "prompt": "A vault encrypts each login with AES-256-GCM and a fresh nonce, but omits vault_id and item_id from the AEAD associated data. What attack becomes possible?",
  "options": [
    {
      "label": "The server recovers the plaintext bank password instantly",
      "feedback": "Without the Vault Key, AES-GCM confidentiality still holds. The missing protection is structural binding between ciphertext and record identity."
    },
    {
      "label": "Argon2id slows down client decryption by an order of magnitude on older mobile phones",
      "feedback": "AAD adds negligible GHASH work during AES-GCM encryption and does not touch Argon2id key derivation at all."
    },
    {
      "label": "A hostile server can move valid ciphertext between items undetected",
      "correct": true,
      "feedback": "Right. Without AAD binding vault_id and item_id into the tag, a compromised server can swap or replay ciphertexts across records under the same key without failing decryption."
    },
    {
      "label": "AES-GCM stops generating authentication tags for encrypted records",
      "feedback": "AES-GCM still emits a valid tag over the ciphertext alone; it simply fails to authenticate which record that ciphertext belongs to."
    }
  ]
}
\`\`\`

## Zero-knowledge login and recovery

Sending the raw master password to \`POST /login\` breaks zero-knowledge even over TLS because a compromised server can log it in RAM. Better designs either derive a separate domain-separated authentication hash client-side or, stronger, run an augmented PAKE protocol such as **SRP-6a** (1Password) or **OPAQUE** (RFC 9807). Both let the client prove password knowledge and establish a mutually authenticated session key without ever sending the password or a replayable password-equivalent hash.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Login Protocol", "Server Sees Raw Password", "Replayable Auth Hash", "Mutual Server Auth"],
  "rows": [
    ["Plain password over TLS", "Yes (in app RAM)", "N/A", "TLS cert only"],
    ["Client-derived auth hash", "No", "Yes if TLS terminates early", "TLS cert only"],
    ["SRP-6a / OPAQUE (aPAKE)", "No", "No (challenge-response proof)", "Yes (both sides prove key)"]
  ],
  "highlightCols": ["SRP-6a / OPAQUE (aPAKE)"],
  "caption": "Augmented PAKE protocols prevent a compromised server or TLS terminator from capturing either the master password or a reusable login verifier."
}
\`\`\`

Because the server truly cannot reset a forgotten master password, recovery is an explicit product feature: issue an offline **Emergency Kit** PDF holding the Secret Key and a printed recovery code at signup, and in enterprise tiers wrap a secondary copy of each employee's vault key under an **organization recovery key** controlled by quorum admins.

**Sources:** [1Password Security Design whitepaper](https://1password.com/files/1Password-White-Paper.pdf) · [Bitwarden Security Whitepaper](https://bitwarden.com/help/bitwarden-security-white-paper/) · [RFC 9106, Argon2 memory-hard KDF](https://www.rfc-editor.org/rfc/rfc9106.html) · [NIST SP 800-38D, AES-GCM](https://csrc.nist.gov/pubs/sp/800/38/d/final)
`.trim()

const verifiableAuditLogTeach = `
## Why an append-only database is not tamper-evident

Certificate Authorities (Certificate Transparency, RFC 6962), software supply chains (Sigstore Rekor), and financial compliance ledgers share a harsh threat model: **what if the log operator itself is compromised** and silently edits or deletes a past record? Revoking SQL \`DELETE\` privileges does not stop a rogue DBA or stolen root key.

A linear hash chain (\`H_i = Hash(H_{i-1} || entry_i)\`) detects tampering, yet verifying a single entry forces an auditor to download and hash all \`O(N)\` preceding records. A **verifiable transparency log** replaces the chain with an **append-only Merkle tree**, shrinking both membership verification and append-only audits to **\`O(log N)\`** hashes.

## Append-only Merkle trees and O(log N) proofs

Every accepted log entry is hashed as a leaf, and adjacent hashes combine pairwise upward to a single **root hash**. Crucially, production trees apply **domain separation** (RFC 6962 prefixes leaf hashes with \`0x00\` and internal parent hashes with \`0x01\`) to prevent second-preimage attacks where an attacker submits two concatenated child hashes disguised as a leaf. Periodically, the log signs the root hash, tree size, and timestamp into a **Signed Tree Head (STH)**.

![Append-only Merkle transparency tree with log(N) inclusion proof to a signed root](/images/learn/system-design/merkle-transparency-tree.jpg)

Two logarithmic proofs power public auditing:
- **Inclusion proof (audit path):** to prove entry \`k\` is in a tree of size \`N\`, the server sends only the ~\`log2(N)\` sibling hashes along the path to the root (at most 30 hashes for one billion entries). The verifier recomputes the root locally and checks it against the STH.
- **Consistency proof:** to prove a newer STH (size \`M\`) strictly extends an older STH (size \`N < M\`) with zero altered or dropped leaves, the server returns \`O(log M)\` subtree hashes that reconstruct both the old root and the new root simultaneously.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "audit-log-consistency-vs-inclusion",
  "prompt": "A compromised log operator secretly modifies historical leaf #42, rebuilds the Merkle tree, and signs a fresh STH with its real private key. What catches the rewrite in O(log N) work?",
  "options": [
    {
      "label": "An inclusion proof for leaf 42 against the new root",
      "feedback": "The rewritten tree is internally self-consistent, so an inclusion proof for the altered leaf against the new STH passes."
    },
    {
      "label": "A consistency proof linking the old pinned root to the new root",
      "correct": true,
      "feedback": "Right. Because leaf #42 changed, no valid consistency proof can connect the monitor's previously pinned STH to the rewritten root, exposing the tamper mathematically."
    },
    {
      "label": "Re-checking the log operator's digital signature on the new head",
      "feedback": "The compromised operator used its genuine signing key, so the signature over the forged STH verifies cleanly."
    },
    {
      "label": "Downloading only the newest leaf hash and comparing its timestamp to the previous head",
      "feedback": "Checking the latest leaf says nothing about whether older historical entries at index 42 were silently altered."
    }
  ]
}
\`\`\`

## Split-view attacks and witness cosigning

Merkle proofs catch retroactive edits against a single root, yet they cannot stop a **split-view (equivocation) attack** by themselves. A malicious operator can maintain two completely valid, append-only trees simultaneously: Tree A served to public monitors, and Tree B containing a fraudulent certificate served only to one victim. Both trees pass every inclusion and consistency check on their own.

Stop split-view attacks with **gossip and witness cosigning**. Independent external **witnesses** receive each new STH, verify a consistency proof against the last STH they observed, and attach their own cryptographic cosignature to form a **checkpoint**. Clients reject any STH lacking a threshold quorum of independent witness signatures (such as 3 of 5 organizations). Trying to serve two divergent trees either fails to gather quorum or leaves two signed conflicting checkpoints as undeniable cryptographic evidence of equivocation.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "audit-log-attack-defenses",
  "prompt": "Classify each mechanism by whether it is a core Merkle cryptographic proof or an operational split-view and scale control.",
  "buckets": [
    "Merkle cryptographic proof",
    "Split-view and scale engineering"
  ],
  "items": [
    {
      "label": "O(log N) sibling hash inclusion path",
      "bucket": "Merkle cryptographic proof",
      "feedback": "Proves a specific entry is committed under a given signed root hash."
    },
    {
      "label": "Quorum witness cosigning of checkpoints",
      "bucket": "Split-view and scale engineering",
      "feedback": "Prevents a malicious operator from serving conflicting valid trees to different clients."
    },
    {
      "label": "Consistency proof between tree sizes N and M",
      "bucket": "Merkle cryptographic proof",
      "feedback": "Mathematically proves the newer tree is an append-only extension of the older root."
    },
    {
      "label": "256-leaf static tree tiles served behind a CDN",
      "bucket": "Split-view and scale engineering",
      "feedback": "Turns proof queries into immutable HTTP GETs so millions of monitors do not overload the origin."
    },
    {
      "label": "0x00 leaf and 0x01 interior hash prefixes",
      "bucket": "Merkle cryptographic proof",
      "feedback": "Blocks second-preimage attacks that confuse internal hash nodes with real leaves."
    }
  ],
  "reveal": "Tamper-evident logs pair cryptography with distributed systems engineering: domain-separated Merkle trees give O(log N) inclusion and consistency proofs, quorum witnesses prevent split-view equivocation, and batched sequencing into static CDN tiles scales auditing to billions of entries."
}
\`\`\`

## Batch sequencing throughput and static tiles

Computing and signing a new root synchronously on every single write limits throughput to a few hundred ops/sec. Systems like **Google Trillian** and **Sunlight / C2SP tlog-tiles** decouple ingestion from tree sequencing. Submissions land in a durable queue (optionally returning a signed promise with a Maximum Merge Delay, or waiting for a tight ~1-second batch). A **single-leader sequencer** (fenced via leader lease) pulls batches of thousands of entries, assigns contiguous leaf indices, hashes the updated frontier in memory, and emits one STH per batch.

Persisting completed tree levels as immutable **fixed-size tiles** (commonly 256 leaves per tile, \`2^8\`) turns every inclusion and consistency query into cacheable static HTTP \`GET\` requests behind a CDN, allowing global monitors to audit billions of entries with minimal database load.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "High-throughput verifiable transparency log",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "submit", "label": "Submitters", "kind": "client" },
    { "id": "ingest", "label": "Ingest API", "kind": "service" },
    { "id": "q", "label": "Durable Queue", "kind": "queue" },
    { "id": "seq", "label": "Leader Sequencer (Batch)", "kind": "service" },
    { "id": "tiles", "label": "Static Tiles (S3 + CDN)", "kind": "cdn" },
    { "id": "witness", "label": "Witness Quorum (Cosign)", "kind": "external" },
    { "id": "monitors", "label": "Auditors & Clients", "kind": "client" }
  ],
  "edges": [
    { "from": "submit", "to": "ingest", "kind": "sync" },
    { "from": "ingest", "to": "q", "kind": "async", "label": "enqueue leaf" },
    { "from": "q", "to": "seq", "kind": "async", "label": "batch pull" },
    { "from": "seq", "to": "tiles", "kind": "sync", "label": "write immutable tiles" },
    { "from": "seq", "to": "witness", "kind": "sync", "label": "consistency proof + STH" },
    { "from": "witness", "to": "monitors", "kind": "async", "label": "cosigned checkpoint" },
    { "from": "tiles", "to": "monitors", "kind": "sync", "label": "CDN tile reads" }
  ],
  "caption": "Decoupled batch sequencing achieves thousands of leaves per second, while immutable tiles behind a CDN and witness cosigning scale verification safely."
}
\`\`\`

**Sources:** [RFC 6962, Certificate Transparency](https://www.rfc-editor.org/rfc/rfc6962.html) · [Google Trillian verifiable data structures](https://github.com/google/trillian/blob/master/docs/papers/VerifiableDataStructures.pdf) · [C2SP tlog-tiles static log spec](https://c2sp.org/tlog-tiles) · [Sigstore Rekor architecture](https://docs.sigstore.dev/logging/overview/)
`.trim()

const enterpriseAiCopilotFdeTeach = `
## Customer VPC boundary and unified ontology

Forward-deployed enterprise AI engagements (Palantir AIP, OpenAI FDE deployments) fail immediately if raw operational records leave the customer's compliance perimeter. Production architectures separate a thin vendor control plane from a **BYOC (Bring Your Own Cloud)** data plane running inside the customer's VPC over AWS PrivateLink or Azure Private Link, encrypted with customer-managed KMS keys and backed by private **zero-data-retention (ZDR)** inference endpoints that never log or train on prompts.

The second trap is dumping raw enterprise silos into one flat vector database. SAP purchase orders, SharePoint SOP PDFs, and Slack incident threads carry mismatched vendor IDs, conflicting revisions, and zero shared foreign keys. Incremental CDC and document connectors instead normalize source feeds into a typed **domain ontology** (canonical \`Supplier\`, \`PurchaseOrder\`, and \`Shipment\` objects with explicit links and freshness timestamps), resolving cross-system identifiers so retrieval and downstream actions speak one unambiguous data contract.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-vpc-ontology-boundary",
  "prompt": "A manufacturing client asks why you cannot simply sync their SAP ERP tables, SharePoint PDFs, and Slack threads into one flat vector store. What fails first in production?",
  "options": [
    {
      "label": "Vector indexes reject JSON rows from SAP ERP",
      "feedback": "Any JSON row can be serialized to text and embedded; ingestion syntax is not what breaks operational workflows."
    },
    {
      "label": "Stale PDFs and conflicting IDs produce ungrounded ERP decisions",
      "correct": true,
      "feedback": "Right. Without entity resolution and typed ontology objects linking live ERP rows to canonical supplier and PO IDs, semantic search mixes outdated documents with conflicting records."
    },
    {
      "label": "Embedding models cannot tokenize tabular strings from Slack or SharePoint",
      "feedback": "Modern embedding models tokenize tables and threads without error; the failure is semantic drift and broken record identity, not tokenization."
    },
    {
      "label": "Flat vector stores double network bandwidth across AWS PrivateLink VPC endpoints on every query",
      "feedback": "PrivateLink overhead does not depend on whether documents are normalized into an ontology or stored flat."
    }
  ]
}
\`\`\`

## Pre-retrieval ACLs and hybrid search

Enterprise copilot queries span exact identifiers (\`PO-88412\`, \`SKU-19B\`), nuanced policy language ("expedited freight escalation"), and live numeric inventory. **Hybrid retrieval** runs BM25 lexical search alongside dense vector search, enriches hits with structured ontology graph neighbors, and passes candidates through a cross-encoder reranker so exact part codes and contextual memos both surface reliably.

Security hinges on **pre-retrieval ACL enforcement**. Connectors ingest source permissions (Okta/Entra ID group memberships, SharePoint site ACLs, ERP cost-center tags) onto every chunk and ontology object. On every query, the gateway resolves the caller's live IdP group set and injects mandatory security filters into the index before top-K selection. Never fetch chunks globally and rely on an LLM system prompt to hide restricted documents after retrieval.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "fde-acl-security-trimming",
  "prompt": "An engineer proposes retrieving top-20 chunks globally, then instructing the LLM in its system prompt to omit confidential records the caller cannot access. Why does this fail security review?",
  "options": [
    {
      "label": "System prompts cannot list user group IDs",
      "feedback": "You can easily serialize group IDs into a prompt string; the flaw is trusting a probabilistic model as a security boundary."
    },
    {
      "label": "Post-filtering breaks BM25 keyword scoring because dense vector stores discard lexical metadata on insert",
      "feedback": "Hybrid engines retain lexical terms and metadata cleanly; post-retrieval LLM filtering fails on confidentiality, not BM25 scoring."
    },
    {
      "label": "Prompt injection or indirect summaries can leak restricted text",
      "correct": true,
      "feedback": "Right. Once an unauthorized chunk enters the model context window, adversarial input or subtle summarization can exfiltrate it. ACL trimming must run deterministically before prompt assembly."
    },
    {
      "label": "Zero-data-retention model endpoints reject prompts that include access control rules",
      "feedback": "ZDR endpoints govern vendor retention and training policies, not whether a prompt contains authorization text."
    }
  ]
}
\`\`\`

## Confidence-gated writebacks and human approvals

Enterprise value compounds when the copilot moves beyond chat to real ERP mutations such as releasing a blocked purchase order or rerouting freight. Never grant an agent raw SQL or unrestricted API credentials. Model every mutation as a typed **Ontology Action** with strict JSON schema validation, a dry-run diff preview, and a client-minted idempotency key so retries against slow ERP APIs never duplicate financial changes.

A deterministic **policy gate** evaluates financial blast radius, live caller RBAC (never stale cached groups), and calibrated model confidence. Low-risk metadata tags above confidence threshold can auto-execute; high-value mutations (for example, orders above $5,000) or lower-confidence proposals pause in a **human-in-the-loop (HITL)** approval queue where a manager reviews cited evidence and signs off before ERP dispatch.

![Enterprise ontology and safe writeback loop: messy legacy feeds pass through schema-drift quarantine into a unified ACL-enforced ontology, while AI-proposed mutations require confidence checks and human approval before audited writeback](/images/learn/system-design/fde-ontology-writeback.svg)

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Customer-VPC enterprise AI workflow with pre-retrieval ACLs and HITL writeback",
  "layout": "tb",
  "reveal": "all",
  "groups": [
    {
      "id": "vpc",
      "label": "Customer VPC (BYOC Data Plane)",
      "nodes": ["cdc", "index", "orch", "gate", "audit"]
    }
  ],
  "nodes": [
    { "id": "sources", "label": "ERP, SharePoint & Slack", "kind": "external" },
    { "id": "user", "label": "Ops Analyst & Approver", "kind": "client" },
    { "id": "cdc", "label": "CDC & Domain Ontology", "kind": "service" },
    { "id": "index", "label": "ACL Hybrid Search Index", "kind": "db" },
    { "id": "orch", "label": "VPC Copilot Orchestrator", "kind": "service" },
    { "id": "zdr", "label": "Private ZDR Model Endpoint", "kind": "external" },
    { "id": "gate", "label": "Policy & HITL Approval Gate", "kind": "service" },
    { "id": "audit", "label": "WORM Audit & Shadow Evals", "kind": "db" }
  ],
  "edges": [
    { "from": "sources", "to": "cdc", "kind": "async", "label": "CDC + doc sync" },
    { "from": "cdc", "to": "index", "kind": "sync", "label": "chunks + ACL tags" },
    { "from": "index", "to": "orch", "kind": "sync", "label": "trimmed top-K" },
    { "from": "user", "to": "orch", "kind": "sync", "label": "live IdP groups" },
    { "from": "orch", "to": "zdr", "kind": "sync", "label": "PrivateLink prompt" },
    { "from": "orch", "to": "gate", "kind": "sync", "label": "typed action diff" },
    { "from": "gate", "to": "audit", "kind": "async", "label": "signed lineage" },
    { "from": "zdr", "to": "audit", "kind": "async", "label": "shadow eval trace" },
    { "from": "gate", "to": "sources", "kind": "feedback", "label": "idempotent ERP writeback" }
  ],
  "caption": "All customer records, ACL indexes, policy gates, and WORM audit trails remain inside the customer VPC, with ERP writebacks gated behind deterministic rules and manager approval."
}
\`\`\`

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Customer-VPC Copilot: Pre-Retrieval ACL & Confidence-Gated HITL Action",
  "actors": [
    { "id": "analyst", "label": "Ops Analyst" },
    { "id": "vpc_rag", "label": "VPC Copilot" },
    { "id": "ontology", "label": "Ontology & ACL" },
    { "id": "policy_gate", "label": "Policy Gate" },
    { "id": "sme_queue", "label": "SME Queue" },
    { "id": "erp", "label": "SAP ERP" }
  ],
  "toggles": [
    {
      "id": "low_confidence",
      "label": "Low confidence (< 0.85)",
      "description": "Calibrated confidence drops to 0.72, routing the ERP mutation into the SME human approval queue."
    },
    {
      "id": "post_filter_bug",
      "label": "Skip pre-retrieval ACL",
      "description": "Run global top-K search before IdP group trimming, leaking restricted CFO records into prompt context."
    }
  ],
  "steps": [
    {
      "from": "analyst",
      "to": "vpc_rag",
      "label": "Release PO-88412 (live IdP)",
      "kind": "request",
      "state": { "acl": "ops_plant_3", "po_88412": "BLOCKED" }
    },
    {
      "from": "vpc_rag",
      "to": "ontology",
      "label": "Hybrid search + ACL filter",
      "kind": "request",
      "when": "!post_filter_bug"
    },
    {
      "from": "ontology",
      "to": "vpc_rag",
      "label": "Authorized PO + SOP chunks",
      "kind": "response",
      "when": "!post_filter_bug",
      "state": { "context": "ACL-trimmed (safe)", "po_88412": "BLOCKED" }
    },
    {
      "from": "vpc_rag",
      "to": "ontology",
      "label": "Global top-K (no ACL filter)",
      "kind": "request",
      "status": "error",
      "when": "post_filter_bug"
    },
    {
      "from": "ontology",
      "to": "vpc_rag",
      "label": "Leaks CFO margin memo!",
      "kind": "response",
      "status": "error",
      "when": "post_filter_bug",
      "state": { "context": "LEAKED restricted doc!", "po_88412": "BLOCKED" }
    },
    {
      "from": "vpc_rag",
      "to": "policy_gate",
      "label": "Propose ReleasePO ($2,400)",
      "kind": "request",
      "predict": {
        "question": "The copilot proposes a typed ReleasePO action with an idempotency key. If calibrated confidence falls below 0.85, what must the deterministic policy gate do?",
        "options": [
          "Route the diff and citations to the SME approval queue",
          "Execute against SAP ERP now and audit asynchronously",
          "Re-prompt the model until confidence passes 0.85"
        ]
      }
    },
    {
      "from": "policy_gate",
      "label": "Score 0.94 + RBAC ok (auto)",
      "kind": "note",
      "status": "ok",
      "when": "!low_confidence",
      "state": { "gate": "AUTO_APPROVED", "po_88412": "PENDING_WRITE" }
    },
    {
      "from": "policy_gate",
      "to": "erp",
      "label": "Idempotent writeback (PO-88412)",
      "kind": "request",
      "when": "!low_confidence"
    },
    {
      "from": "erp",
      "to": "vpc_rag",
      "label": "200 OK + WORM audit receipt",
      "kind": "response",
      "when": "!low_confidence",
      "state": { "gate": "AUTO_APPROVED", "po_88412": "RELEASED (audited)" }
    },
    {
      "from": "policy_gate",
      "to": "sme_queue",
      "label": "Score 0.72 < 0.85: hold for SME",
      "kind": "request",
      "status": "late",
      "when": "low_confidence",
      "state": { "gate": "AWAITING_SME", "po_88412": "BLOCKED" }
    },
    {
      "from": "sme_queue",
      "to": "policy_gate",
      "label": "Manager signs cited diff",
      "kind": "response",
      "status": "ok",
      "when": "low_confidence",
      "state": { "gate": "SME_SIGNED", "po_88412": "PENDING_WRITE" }
    },
    {
      "from": "policy_gate",
      "to": "erp",
      "label": "Idempotent writeback (signed)",
      "kind": "request",
      "when": "low_confidence"
    },
    {
      "from": "erp",
      "to": "vpc_rag",
      "label": "200 OK + WORM audit receipt",
      "kind": "response",
      "when": "low_confidence",
      "state": { "gate": "SME_SIGNED", "po_88412": "RELEASED (audited)" }
    }
  ],
  "caption": "Both toggles operate independently on the two enterprise safety planes: flip Skip pre-retrieval ACL to see unauthorized documents leak into model context, and flip Low confidence to see the policy gate pause the ERP writeback for SME sign-off."
}
\`\`\`

## SME shadow evals and audit lineage

Forward-deployed engineers rarely flip a new AI workflow straight to production writes. First run **SME shadow evals**: mirror real operational tickets through the copilot silently while human subject-matter experts work normally, comparing proposed actions, groundedness, and citation recall against SME-labeled golden datasets. Any prompt, retrieval, or model upgrade must beat the regression bar offline and in shadow mode before promotion.

Finally, regulated customers demand complete decision provenance. Write an append-only **audit lineage** record to WORM storage for every query and action, capturing actor ID, live group snapshot, prompt and model versions, SHA-256 hashes of retrieved chunks, diff payload, approver signature, and ERP transaction receipt so auditors can reconstruct any recommendation years later.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "fde-workflow-controls",
  "prompt": "Classify each safeguard by whether it protects data boundaries and access permissions or governs safe writeback execution and release quality.",
  "buckets": [
    "Data boundary and ACL control",
    "Writeback safety and evaluation"
  ],
  "items": [
    {
      "label": "BYOC VPC deployment with PrivateLink ZDR model endpoints",
      "bucket": "Data boundary and ACL control",
      "feedback": "Keeps raw customer records, indexes, and prompts inside the enterprise residency boundary."
    },
    {
      "label": "Pre-retrieval IdP group filtering on hybrid chunks and ontology rows",
      "bucket": "Data boundary and ACL control",
      "feedback": "Prevents unauthorized documents from ever entering the LLM context window."
    },
    {
      "label": "HITL manager approval queue for ERP actions above $5,000 or low confidence",
      "bucket": "Writeback safety and evaluation",
      "feedback": "Contains financial blast radius by requiring human sign-off on high-impact or uncertain mutations."
    },
    {
      "label": "SME shadow eval replay scoring groundedness and action agreement",
      "bucket": "Writeback safety and evaluation",
      "feedback": "Validates prompt and model upgrades against real expert decisions before production rollout."
    }
  ],
  "reveal": "Enterprise FDE AI succeeds when strict residency and pre-retrieval ACLs guard the read path while typed ontology actions, HITL policy gates, shadow evals, and WORM lineage guard the write path."
}
\`\`\`

**Sources:** [Palantir Foundry Ontology overview](https://www.palantir.com/docs/foundry/ontology/overview/) · [AWS PrivateLink VPC endpoints](https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html) · [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework) · [OpenAI enterprise privacy and ZDR](https://openai.com/enterprise-privacy/)
`.trim()

const aiCodingAgentPlatformTeach = `
## Durable execution over stateless job queues

Cloud AI coding agents (Devin, OpenAI Codex, Cursor Background Agents) run multi-turn software engineering loops: plan a fix, search a repository, edit files, execute tests, read stack traces, and open a pull request. A single task can span 30 to 80 turns and run from 15 minutes to two hours while waiting on slow test suites or human steering input.

Stateless job queues break down at this horizon because a container restart, deploy, or upstream LLM \`429\` wipes in-memory state and forces expensive restarts. Production platforms model every task as a **durable workflow** (Temporal-style append-only event history). Each LLM turn, shell command result, workspace snapshot pointer, and human interrupt commits durably before the next step runs. When an orchestrator pod dies, a healthy worker deterministically replays recorded events without re-paying completed LLM calls or repeating side-effecting tool steps.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "agent-durable-event-log",
  "prompt": "A coding agent is on turn 28 of a 40-minute refactor when its orchestrator pod restarts during a deploy. How does a Temporal-style durable workflow recover?",
  "options": [
    {
      "label": "It aborts the task and prompts the user to retry",
      "feedback": "Aborting mid-refactor wastes tens of minutes of compute and forces the user to restart long autonomous runs on every deploy."
    },
    {
      "label": "It replays stored event history to resume directly at turn 29",
      "correct": true,
      "feedback": "Right. Durable execution logs every completed LLM response and tool outcome, letting a replacement worker reconstruct state and continue at turn 29 without re-billing earlier turns."
    },
    {
      "label": "It re-invokes the LLM from turn 1 using cached Firecracker memory pages",
      "feedback": "Re-invoking the LLM from turn 1 would double token spend and risk diverging edits; durable replay reads recorded outputs instead."
    },
    {
      "label": "It discards modified files inside the workspace and clones the repository branch from scratch",
      "feedback": "Durable workflows preserve workspace snapshots alongside event history so previous file edits survive orchestrator restarts."
    }
  ]
}
\`\`\`

## Warm Firecracker microVMs and repo snapshots

Autonomous coding agents execute untrusted repositories, arbitrary build toolchains, and third-party \`npm\` or \`pip\` install scripts. Plain Docker containers share the host Linux kernel, leaving a single kernel exploit able to compromise sibling tenants. Platforms instead isolate each run inside a **Firecracker microVM** with a dedicated guest kernel, strict cgroup CPU/RAM/pids quotas to stop fork bombs, and default-deny network egress.

Cloning a 4 GB monorepo and running \`pnpm install\` cold takes minutes. To reach sub-two-second startup, a background builder periodically snapshots popular base commits and lockfile dependency caches as read-only block images. On task launch, the scheduler leases a pre-booted microVM from a **warm pool** and attaches a per-task **Copy-on-Write (CoW)** filesystem overlay, paired with a commit-keyed code index (tree-sitter AST symbols, trigram search, and embeddings layered with local workspace diffs).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "agent-microvm-snapshot-boot",
  "prompt": "A 4 GB TypeScript monorepo normally takes four minutes to clone and run npm install. How does a coding agent platform start a fresh isolated sandbox in under two seconds?",
  "options": [
    {
      "label": "Share one long-lived Docker container across tasks",
      "feedback": "Sharing a container breaks tenant isolation and leaks modified files, environment state, and secrets between tasks."
    },
    {
      "label": "Mount a CoW overlay from a prebuilt repo snapshot in a warm microVM",
      "correct": true,
      "feedback": "Right. Pre-booted Firecracker microVMs paired with Copy-on-Write overlays over pre-installed base commit snapshots keep strong kernel isolation while booting in under two seconds."
    },
    {
      "label": "Stream source files lazily over HTTP while running untrusted builds on the host",
      "feedback": "Executing untrusted repository builds directly on the host destroys isolation and exposes every other tenant on the machine."
    },
    {
      "label": "Skip dependency installation entirely and ask the LLM to mock every third-party import during tests",
      "feedback": "Mocking dependencies prevents real compilation and integration tests, defeating the purpose of running a verifiable coding sandbox."
    }
  ]
}
\`\`\`

![Sandboxed coding agent architecture: warm snapshot pools restore Firecracker microVMs with copy-on-write repo overlays in under 200ms, while a secret-injecting egress proxy enforces allowlists without exposing credentials inside the VM](/images/learn/system-design/ai-firecracker-sandbox-pool.svg)

## Prefix-cache routing and credential-isolated proxies

Multi-turn agents resend a growing 40K-to-150K token conversation history on every turn. Keeping the system prompt, tool definitions, and base repository summary byte-identical at the start of the prompt lets inference engines reuse **KV prefix caches**, cutting prompt token cost and time-to-first-token by up to 90 percent. A **prefix-cache affinity router** consistently hashes \`session_id\` to the same inference replica (with bounded-load spillover) so consecutive turns hit warm GPU memory instead of recomputing prefill.

Never mount GitHub personal access tokens, cloud keys, or private registry credentials inside the microVM filesystem, where a prompt-injected test script could read and exfiltrate them. Route all Git push, PR creation, and private package fetches through a host-side **credential-isolated proxy** that validates the task's allowed branch prefix (such as \`agent/*\`) and injects short-lived scoped tokens strictly outside the sandbox.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Multi-Turn Coding Agent Prefix-Cache Savings",
  "predictPrompt": {
    "question": "A 50-turn coding agent resends a 60K-token immutable prefix plus 1,500 new diff and tool tokens each turn ($3/M uncached, $0.30/M cached read). If sticky routing keeps prefix hits at 90%, roughly how much of the $14.74 prompt bill is saved?",
    "options": [
      "About 10 percent ($1.50)",
      "About 50 percent ($7.29)",
      "About 85 percent ($12.50)",
      "About 95 percent ($14.00)"
    ]
  },
  "workedExample": "At the initial settings (50 turns, 60K immutable prefix, 1,500 new tokens per turn, 90% prefix cache hit rate at $3/M uncached and $0.30/M cached read), total prompt tokens reach 4.91M (3.0M from resending the base prefix plus 1.91M from growing turn diffs). Without prefix caching, that run costs $14.74; with 90% hit rate on the shared prefix (a 90% read discount), the bill drops to $7.45, saving $7.29 (49.5%). Now drag prefix cache hit rate down to 20% to model round-robin routing across five replicas: the bill jumps back to $13.12 (only 11% saved). Then raise new tokens per turn to 4,000 to see how growing conversation deltas eventually outgrow the static prefix and force context compaction.",
  "inputs": [
    {
      "kind": "slider",
      "id": "turns",
      "label": "Agent turns in run",
      "min": 5,
      "max": 100,
      "scale": "linear",
      "step": 5,
      "initial": 50,
      "unit": "turns"
    },
    {
      "kind": "slider",
      "id": "prefix_tok",
      "label": "Shared immutable prefix",
      "min": 10000,
      "max": 150000,
      "scale": "linear",
      "step": 5000,
      "initial": 60000,
      "unit": "tokens"
    },
    {
      "kind": "slider",
      "id": "delta_tok",
      "label": "New tool/diff tokens per turn",
      "min": 500,
      "max": 4000,
      "scale": "linear",
      "step": 250,
      "initial": 1500,
      "unit": "tokens/turn"
    },
    {
      "kind": "slider",
      "id": "prefix_hit_pct",
      "label": "Prefix cache hit rate",
      "min": 0,
      "max": 95,
      "scale": "linear",
      "step": 5,
      "initial": 90,
      "unit": "%"
    }
  ],
  "outputs": [
    {
      "id": "total_prompt_tok",
      "label": "Total prompt tokens across run",
      "expr": "turns * prefix_tok + delta_tok * turns * (turns + 1) / 2",
      "format": "compact",
      "unit": "tokens"
    },
    {
      "id": "uncached_usd",
      "label": "Uncached prompt cost ($3/M)",
      "expr": "total_prompt_tok / 1000000 * 3",
      "format": "number",
      "unit": "USD"
    },
    {
      "id": "cached_usd",
      "label": "Cached prompt cost (90% prefix discount)",
      "expr": "(total_prompt_tok - turns * prefix_tok * (prefix_hit_pct / 100) * 0.9) / 1000000 * 3",
      "format": "number",
      "unit": "USD",
      "sparkline": { "over": "prefix_hit_pct" }
    },
    {
      "id": "savings_frac",
      "label": "Prompt spend saved",
      "expr": "(uncached_usd - cached_usd) / uncached_usd",
      "format": "percent"
    }
  ],
  "caption": "Sticky session routing keeps the shared immutable prefix hot in GPU KV memory across turns, cutting multi-turn coding bills nearly in half before context compaction even starts."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Cloud AI coding agent platform architecture",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "dev", "label": "Developer & IDE", "kind": "client" },
    { "id": "snap", "label": "CoW Repo Snapshots & Index", "kind": "db" },
    { "id": "wf", "label": "Durable Workflow Engine", "kind": "service" },
    { "id": "router", "label": "Prefix-Cache LLM Router", "kind": "lb" },
    { "id": "vm", "label": "Warm Firecracker MicroVM", "kind": "zone" },
    { "id": "llm", "label": "Inference Pool (KV Cache)", "kind": "external" },
    { "id": "proxy", "label": "Credential-Isolated Proxy", "kind": "service" },
    { "id": "stream", "label": "SSE Diff & Terminal Stream", "kind": "queue" }
  ],
  "edges": [
    { "from": "dev", "to": "wf", "kind": "sync", "label": "task + steering" },
    { "from": "wf", "to": "router", "kind": "sync", "label": "sticky session" },
    { "from": "router", "to": "llm", "kind": "sync", "label": "hot KV prefix" },
    { "from": "wf", "to": "vm", "kind": "async", "label": "tool step" },
    { "from": "snap", "to": "vm", "kind": "sync", "label": "CoW mount" },
    { "from": "vm", "to": "proxy", "kind": "sync", "label": "scoped git & CI" },
    { "from": "vm", "to": "stream", "kind": "async", "label": "logs + diffs" },
    { "from": "stream", "to": "dev", "kind": "feedback", "label": "live cursor replay" }
  ],
  "caption": "Durable workflows drive warm Firecracker microVMs and sticky KV-cache LLM routing, while host-side proxies hold Git credentials and ordered SSE streams power live human steering."
}
\`\`\`

## Streaming logs and runaway-loop kill-switches

Developers only trust autonomous coding runs when they can inspect terminal output, file diffs, and reasoning steps live and steer mid-run. Sandboxes publish ordered events to a durable stream exposed over **SSE or WebSocket** with cursor replay (\`afterSeq\`) so page reloads never drop logs. When a task pauses waiting for review, snapshotting VM memory and disk to object storage drives idle compute cost near zero.

Finally, coding agents fail expensively when stuck repeating one broken edit-and-test cycle. A deterministic **supervisor** tracks cumulative dollar spend, wall-clock duration, max tool steps, and repeated failing command signatures, automatically tripping a **kill-switch** that halts the loop and surfaces a clean diff summary for human intervention.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "agent-platform-controls",
  "prompt": "Classify each platform mechanism by whether it primarily protects secret and sandbox boundaries or controls multi-turn reliability and cost.",
  "buckets": [
    "Security and isolation boundary",
    "Reliability and cost control"
  ],
  "items": [
    {
      "label": "Host-side Git proxy injecting short-lived scoped tokens outside the VM",
      "bucket": "Security and isolation boundary",
      "feedback": "Prevents untrusted code or prompt-injected scripts inside the sandbox from reading or exfiltrating raw Git tokens."
    },
    {
      "label": "Sticky consistent-hash routing preserving immutable prompt prefixes",
      "bucket": "Reliability and cost control",
      "feedback": "Maintains high KV-cache hit rates across 50-turn runs to avoid 5x to 10x prefill cost spikes."
    },
    {
      "label": "Dedicated Firecracker guest kernel with default-deny network egress",
      "bucket": "Security and isolation boundary",
      "feedback": "Stops hostile build scripts from escaping a shared kernel or contacting internal metadata services."
    },
    {
      "label": "Hard dollar caps and repeated-error detection halting stuck tool loops",
      "bucket": "Reliability and cost control",
      "feedback": "Bounds worst-case token spend and compute waste when an agent cannot resolve a failing test."
    }
  ],
  "reveal": "Cloud coding agent platforms combine durable execution, sub-two-second CoW Firecracker sandboxes, sticky KV-cache routing, zero-secret egress proxies, and deterministic loop kill-switches."
}
\`\`\`

**Sources:** [Firecracker microVM design](https://firecracker-microvm.github.io/) · [Temporal durable execution architecture](https://docs.temporal.io/evaluate/understanding-temporal) · [Anthropic prompt caching guide](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching) · [vLLM Automatic Prefix Caching](https://docs.vllm.ai/en/latest/features/automatic_prefix_caching.html)
`.trim()

export const systemDesignLevel10: DesignLevel = {
  id: 10,
  slug: "case-studies",
  title: "Level 10: Applied Case Studies",
  tagline:
    "The full-length 'design X' interviews: foundational building blocks, social and feed, geo and media, storage and infra, commerce and analytics, cryptographic systems, and FDE enterprise AI.",
  estimatedHours: 18,
  modules: [
    {
      id: "sd-l10-m1",
      title: "Foundational Building Blocks",
      description:
        "Run the seven foundational 'design X' interviews (URL shortener, distributed rate limiter, Snowflake ID generator, typeahead, Pastebin, live polling, and booking reservations), moving cleanly from back-of-envelope estimation to data modeling, concurrency, and read/write scaling.",
      lessons: [
        {
          id: "sd-l10-url-shortener",
          title: "Design a URL Shortener (TinyURL)",
          summary:
            "Why a URL shortener refuses an AUTO_INCREMENT primary key, and how base62 keys plus a cache carry 116K reads per second.",
          estimatedMinutes: 35,
          difficulty: "easy",
          skills: ["url-shortener", "kv-store", "caching"],
          teach: {
            markdown: urlShortenerTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l10-url-shortener-apply",
            prompt:
              "Design a service that returns a 7-character short URL for any long URL and redirects on lookup, at 100M new links/day and 100:1 read:write.",
            thinkAbout: [
              "How do you generate a short, collision-free key?",
              "Why is a cache in front of a KV store the right read path?",
              "301 vs 302 redirect: how does it interact with analytics and caching?",
            ],
            modelAnswerOutline: [
              "Assumptions: 100M links/day, 100:1 reads, keys never change once created, custom aliases and optional expiry are in scope, correctness on collisions is required. Estimation: ~1,160 writes/sec, ~116K reads/sec, ~600 bytes/row, ~20 TB/year. This is a latency and throughput problem, not a storage one.",
              "**API:** `POST /urls {longUrl, customAlias?, ttl?}` returns `{shortUrl}`; `GET /{key}` returns a 301 or 302 redirect. Creation is idempotent per longUrl unless a custom alias is requested. **Data model:** a single logical table `links(short_key PK, long_url, created_at, expires_at, owner_id)` in a KV store (DynamoDB or Cassandra) sharded by `short_key`. No relational joins are needed, so a relational DB and its auto-increment PK are the wrong tool.",
              "**Key generation:** allocate a globally unique 64-bit id from a Snowflake generator (or ranged counter blocks leased per server) and base62-encode it to 7 chars. This is collision-free by construction with no read-before-write, and it avoids the single-counter bottleneck. If we instead hash the URL for idempotency, we detect the rare collision with a conditional put and retry with a salt.",
              "**Read path:** Redis in front of the KV store. Because mappings are immutable and reads dominate 100:1, cache hit rate is very high; the hot working set fits comfortably in memory. On a miss, read the shard, backfill the cache, and redirect. This lets a small fleet serve 116K reads/sec.",
              "**Redirect choice:** use 302 if click analytics or expiry enforcement is the product (every click reaches us), or 301 if we only care about redirect throughput and want browsers and CDNs to cache the hop. Extras: idempotency (same longUrl returns the same key via a URL-hash lookup), custom aliases as reserved keys with a uniqueness check, TTL/expiry via `expires_at` plus a lazy check on read and a background sweeper.",
              "Tradeoffs: base62-of-counter buys collision-freedom and sortability at the cost of guessable, enumerable keys; if enumeration is a concern, add random bits or use a hash. Common wrong turn: a relational DB with an AUTO_INCREMENT primary key, which creates an index write hotspot and shards poorly at this write rate.",
            ],
            rubric: [
              {
                name: "Key generation and sizing",
                weak: "Relies on an AUTO_INCREMENT primary key or skips back-of-envelope QPS and storage math.",
                adequate:
                  "Proposes base62 keys or hashing with rough scale numbers, without addressing index hotspots or collisions.",
                strong:
                  "Computes write, read, and storage load, picks leased counter ranges or Snowflake over base62, and explains why AUTO_INCREMENT creates a hotspot.",
              },
              {
                name: "Read path and caching",
                weak: "Sends every redirect directly to a relational database without a cache or sharding key.",
                adequate:
                  "Places Redis in front of a key-value store, without tying cache effectiveness to immutability or shard keys.",
                strong:
                  "Shards a KV store by short_key behind cache-aside Redis, explaining why immutable mappings keep hit rates near 99 percent.",
              },
              {
                name: "Redirect semantics and expiry",
                weak: "Picks 301 or 302 without stating how browser caching affects click analytics or link expiry.",
                adequate:
                  "Distinguishes 301 from 302 on caching behavior, while leaving custom aliases or TTL expiry unaddressed.",
                strong:
                  "Chooses 302 for analytics versus 301 for raw throughput, and covers lazy expiry checks plus background cleanup and custom alias checks.",
              },
            ],
          },
          practice: {
            id: "sd-l10-url-shortener-practice",
            prompt:
              "Design the redirect and link-creation path for Bitly's enterprise tier, where paid customers require real-time click analytics (geo, device, referrer) on every click, custom branded domains, and 99.99% redirect availability, at a sustained 500K redirects/sec globally.",
            thinkAbout: [
              "Why can't you rely on browser-cached 301s when analytics is the paid feature?",
              "How do you keep the redirect path fast while counting every click?",
              "How do branded domains and 99.99% availability shape the design?",
            ],
            modelAnswerOutline: [
              "Assumptions: every click must be counted (analytics is the paid feature), branded domains multiply the routing table, and availability is contractual (99.99% is ~52 min/year of downtime budget).",
              "**Every click must reach us**, so use 302 redirects (not browser-cached 301s), and put the redirect service at the edge: Anycast (one IP address announced from many places at once, so each user's traffic lands on the nearest copy) plus regional POPs (points of presence, small racks of servers in cities close to users), to hold the sub-50ms budget globally. The short-key -> long-URL map is immutable and small enough to replicate fully to every region; push it to a per-region cache (Redis or in-process LRU) backed by a globally replicated KV store (DynamoDB global tables). A redirect is then a pure in-memory lookup plus a fire-and-forget analytics event.",
              "**Analytics path:** on each redirect, emit an event (key, timestamp, geo from edge, user-agent, referrer) to Kafka rather than writing to a DB inline. A stream processor (Flink) aggregates counts into per-link rollups (per minute, hour, day) in a time-series or wide-column store, and raw events land in S3 for ad-hoc queries. This decouples the 500K/sec redirect path from analytics durability: if the pipeline lags, redirects are unaffected, and we accept eventual (seconds) freshness on dashboards.",
              "**Branded domains:** store a `domain -> tenant` mapping and namespace keys by tenant so `acme.link/promo` and `globex.link/promo` do not collide. TLS is handled with on-demand certificate issuance per custom domain over ACME (a protocol that automatically proves we control the domain and hands back a certificate, no human in the loop), cached at the edge.",
              "**Availability:** the redirect path has no synchronous dependency on a primary DB (it reads a replicated cache), so a regional DB failure still serves redirects from cache. Analytics is fail-open: if Kafka is unreachable, buffer events locally and keep redirecting rather than dropping the click or the redirect. Multi-region active-active with health-checked Anycast gives the four nines.",
              "Tradeoff: full replication of the key map to every region costs memory and write-propagation lag (new links visible after replication catches up, typically sub-second), acceptable for a globally fast, always-available redirect. Common wrong turn: writing an analytics row synchronously on the redirect path, coupling click-counting durability to redirect latency and availability.",
            ],
          },
        },
        {
          id: "sd-l10-rate-limiter",
          title: "Design a Distributed Rate Limiter",
          summary:
            "Token bucket for bursts, sliding window counter for an accurate cap, and one Lua script so twenty nodes cannot each grant the full limit.",
          estimatedMinutes: 35,
          difficulty: "medium",
          skills: ["rate-limiter", "redis", "distributed"],
          teach: {
            markdown: rateLimiterTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l10-rate-limiter-apply",
            prompt:
              "Design a rate limiter that enforces 100 req/min per API key across a fleet of stateless servers.",
            thinkAbout: [
              "Which algorithm balances burst tolerance and accuracy?",
              "How do you keep the shared counter atomic across nodes?",
              "What is the fail-open vs fail-closed decision on a Redis outage?",
            ],
            modelAnswerOutline: [
              "Assumptions: many stateless app servers behind a load balancer, the limit is per API key, small bursts are tolerable but the long-run cap must hold, and the limiter must add well under 5ms to the request.",
              "**Algorithm:** sliding window counter as the default because it enforces an accurate 100/min without the fixed-window boundary burst and uses O(1) memory per key. If the product wants to allow short bursts, token bucket (capacity 100, refill 100/60s) is the alternative; I confirm burst policy with the interviewer and name the tradeoff.",
              "**Placement:** enforce at the API gateway or an Envoy sidecar so every request is checked close to the app with shared policy, and keep the shared state in Redis so all nodes see one counter. Local-only counters are wrong: a client spread across N nodes would get up to Nx the limit.",
              "**Atomicity:** the counter operation must be a single atomic step. Use a Lua script (or `INCR` + conditional) executed in Redis: read the current count for `key = ratelimit:{apiKey}:{window}`, decide allow/deny, and increment in one round trip so two nodes cannot both read 99 and both allow. Set the TTL to the window length on creation so keys expire automatically. Computing the window and any token refill on the Redis side uses a single clock and sidesteps app-node clock skew.",
              "**Outage behavior:** if Redis is unreachable, this API fails open (allow) for a public, non-destructive endpoint to protect user experience, with an alert and a short local fallback limiter; for an abuse-sensitive endpoint (login, payments) it fails closed. I state the choice explicitly.",
              "**Response contract:** on limit, return 429 with `Retry-After` and `RateLimit-*` headers; support per-tier quotas by keying the limit on the API key's plan. Common wrong turn: per-node local counters (client gets Nx the limit) or a non-atomic GET-then-INCR that races under concurrency and overshoots.",
            ],
            rubric: [
              {
                name: "Algorithm selection",
                weak: "Names a single counter per minute without noticing the 2x boundary burst or burst policy.",
                adequate:
                  "Contrasts token bucket and fixed window, without naming memory cost or when sliding window counter wins.",
                strong:
                  "Matches algorithm to burst policy: sliding window counter for an accurate O(1) cap versus token bucket for controlled bursts.",
              },
              {
                name: "Distributed atomicity",
                weak: "Keeps counters in process memory per server or uses separate GET and INCR calls across stateless nodes.",
                adequate:
                  "Centralizes counters in Redis across nodes, without closing the read-modify-write race or clock skew.",
                strong:
                  "Uses one atomic Redis Lua script or INCR with TTL, computes window time on Redis to avoid clock skew, and explains the N-times local-counter failure.",
              },
              {
                name: "Outage policy and contract",
                weak: "Omits what happens when Redis is unreachable and does not specify the 429 response headers.",
                adequate:
                  "Returns HTTP 429 on rejection and picks one global Redis failure mode for every endpoint.",
                strong:
                  "Differentiates fail-open public reads from fail-closed login or payment routes, and returns 429 with Retry-After and RateLimit headers.",
              },
            ],
          },
          practice: {
            id: "sd-l10-rate-limiter-practice",
            prompt:
              "Read the incident timeline below and say what is happening to acct_4KQ. Account for why its concurrency rejections keep climbing after the ledger service recovered, tie the counter value 512 to a quantity elsewhere in the timeline, and say what the flat rate layer and the eu-west counter each eliminate.",
            thinkAbout: [
              "Which of the three layers is issuing the 429s, and what does the rate layer's untouched token bucket eliminate?",
              "Follow one timed-out charge call through the concurrency layer, from the INCR to the 504. What happens to the slot it took?",
              "The counter reads 512 while the load balancer sees 6 open connections for the account. Which of those two numbers is its real concurrency?",
            ],
            modelAnswerOutline: [
              "**What is happening:** `rl:inflight:acct_4KQ` has stopped tracking in-flight requests and is now a running total of requests that never reached the path that decrements it. Each of Tuesday's gateway timeouts cancelled the handler after the `INCR` and before the response path, and the key carries no TTL (`TTL` returns -1), so a slot taken that way is never given back. The counter reads 512 while the account's real concurrency is the 6 open connections the load balancer reports, and because 512 is far past the budget of 40, every charge call is rejected no matter how little traffic the account sends.",
              "**The arithmetic ties the counter to the timeouts:** 3.1% of the roughly 16,500 charge calls acct_4KQ sent between 09:12 and 11:00 is about 512, which is exactly what the key holds. The rejection rate going 4%, then 22%, then 61% while the ledger p99 fell back to 190ms is the signature of a value that only ratchets: the load dropped and the number did not.",
              "**What the flat signals eliminate:** rate-layer rejections are 0 all week and the token bucket held 100 tokens at three sampled rejections, so the account is not over its request rate. The endpoint layer rejected nothing on any route. Redis CPU is flat at 22% with no evictions and a Lua p99 flat at 1.9ms, so neither limiter latency nor Redis saturation is involved, and the local-fallback counter reads 0, so nothing failed open onto a permissive local limiter.",
              "**Ruling out the coincident deploy and the region hypothesis:** the Tue 02:50 change added an endpoint bucket for `/v1/reports`, but that route's traffic is unchanged at 3 req/min and it has rejected nothing. Per-region buckets can let an account exceed a global cap, but that error admits too much traffic rather than rejecting it, and eu-west's counter reads 2 while 96% of the account's traffic is in us-east. Neither explains a counter that only rises.",
              "**What closes it:** make a slot self-releasing instead of trusting a decrement to run. Register each in-flight request as its own key with a TTL comfortably longer than the 10s gateway timeout and count the set, or hold the decrement in a deferred path that also runs on cancellation, and add a reconciliation sweep, since this counter can only drift upward. The one-time repair is deleting the key so the next `INCR` recreates it at 0.",
              "**Keep the layer:** the concurrency limiter is precisely what catches Tuesday's failure, slow downstream calls piling up while the request rate still looks fine, so deleting it gives back the protection it was added for. Common wrong turn: raising the budget from 40 to some larger number, which buys a few hours before the same ratchet passes it.",
            ],
            supplied: {
              label: "Incident timeline",
              body: `
**System:** payments API. Every \`POST /v1/charges\` passes three limiter layers in the caller's region, each a Redis Lua script sharded by account.

- **Rate layer**, key \`rl:rate:{acct}\`: token bucket, capacity 100, refill 100/s. TTL 60s, set when the key is created.
- **Concurrency layer**, key \`rl:inflight:{acct}\`: the handler runs \`INCR\` before it calls the ledger service and \`DECR\` on the path that returns a response to the client. Budget 40 in flight. The key is created by \`INCR\` and no TTL is set on it.
- **Endpoint layer**, key \`rl:ep:{acct}:{route}\`: a tighter bucket per expensive route.

A rejection from any layer returns 429. The concurrency layer's 429 carries \`X-RateLimit-Signal: concurrency\`.

**Timeline**
- Tue 02:50 deploy adds an endpoint-layer bucket for \`POST /v1/reports\`. That route's traffic is unchanged at 3 req/min all week.
- Tue 09:12 ledger service p99 goes from 180ms to 9.4s. 3.1% of charge calls exceed the gateway's 10s timeout; the gateway returns 504 to the caller and cancels the handler's context.
- Tue 09:20 acct_4KQ starts seeing 429s carrying the concurrency signal, 4% of its charge calls.
- Tue 09:12 to 11:00 acct_4KQ sends roughly 16,500 charge calls.
- Tue 11:00 ledger p99 back to 190ms and the timeout rate back to 0.0%. acct_4KQ's concurrency rejections keep climbing: 22% at 11:00, 61% at 14:00.
- Wed 04:00 overnight trough. acct_4KQ sends 3 req/s and the load balancer reports 6 open connections for it. 100% of its charge calls are rejected with the concurrency signal.
- Wed 09:00 \`GET rl:inflight:acct_4KQ\` returns 512. \`TTL rl:inflight:acct_4KQ\` returns -1.

**Signals**
- Redis CPU flat at 22%, no evictions, 0 rejected connections. Limiter Lua p99 flat at 1.9ms since Friday.
- Rate-layer rejections for acct_4KQ: 0 all week. Sampled at three of the concurrency rejections, its token bucket held 100 tokens.
- Local-fallback counter (the limiter runs a permissive local bucket when Redis is unreachable): 0 for the week.
- Endpoint layer: 0 rejections on any route, including \`/v1/reports\`.
- acct_4KQ sends 96% of its traffic to us-east and 4% to eu-west. \`rl:inflight:acct_4KQ\` in eu-west reads 2.
- 11 other accounts saw no gateway timeouts on Tuesday. Their \`rl:inflight\` values sit between 0 and 31 and none of them has been rejected.
`.trim(),
            },
            rubric: [
              {
                name: "Cause named",
                weak: "Blames the account's own traffic or Redis capacity, and leaves the counter reading 512 during a 3 req/s trough unexplained.",
                adequate:
                  "Says the in-flight counter is too high without saying which request outcome left it that way.",
                strong:
                  "States that the 10s gateway timeouts cancelled handlers after the INCR and before the response path that decrements, and that with no TTL on rl:inflight those slots are never returned.",
              },
              {
                name: "Evidence tied to the numbers",
                weak: "Treats 512 as an arbitrary reading and never connects it to anything else in the timeline.",
                adequate:
                  "Notes that 512 is far above the budget of 40 but does not derive it from the timeout rate.",
                strong:
                  "Derives 512 from 3.1% of the roughly 16,500 charge calls sent between 09:12 and 11:00, and reads the 4, 22, 61 percent climb after the ledger recovered as a value that only ratchets.",
              },
              {
                name: "Hypotheses ruled out",
                weak: "Offers a single cause and tests it against none of the flat signals.",
                adequate:
                  "Rules out the rate layer but leaves the Tue 02:50 deploy or the per-region buckets standing as live possibilities.",
                strong:
                  "Uses the flat signals by name: 0 rate-layer rejections with 100 tokens in the bucket, Redis at 22% with a 1.9ms script p99, 0 local-fallback events, unchanged /v1/reports traffic, and eu-west reading 2.",
              },
              {
                name: "Remedy and blast radius",
                weak: "Stops at the diagnosis, or proposes deleting the concurrency layer that exists to catch a slow downstream.",
                adequate:
                  "Says the decrement has to run on every path, without covering the process that dies between the INCR and the DECR.",
                strong:
                  "Makes the slot self-releasing with a per-request key whose TTL outlives the 10s gateway timeout, names deleting the key as the immediate repair, and keeps the layer.",
              },
            ],
          },
        },
        {
          id: "sd-l10-unique-id-generator",
          title: "Design a Distributed Unique ID Generator (Snowflake)",
          summary:
            "How Snowflake spends 64 bits so every node mints sortable ids alone, and why a clock that jumps backwards must stop issuing.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["snowflake", "id-generation", "clocks"],
          teach: {
            markdown: uniqueIdGeneratorTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l10-unique-id-generator-apply",
            prompt:
              "Design a service issuing 64-bit, time-sortable, globally unique IDs at millions/sec without central coordination.",
            thinkAbout: [
              "How do you budget the bits (timestamp, worker, sequence)?",
              "How do you handle clock skew and rollback?",
              "What is the sortability vs unpredictability tension?",
            ],
            modelAnswerOutline: [
              "Assumptions: we need compact 64-bit ids (they will be clustered primary keys), rough time ordering is desired, and the generator must run locally on each node with no per-request coordination.",
              "**Layout:** a Snowflake scheme in 64 bits: 1 sign bit (0), 41 bits of millisecond timestamp from a custom epoch (~69 years of range), 10 bits of worker id (1,024 nodes), 12 bits of per-ms sequence (4,096 ids/ms/node). That yields ~4.096M ids/node/sec and over 4B/sec across a full fleet, comfortably meeting millions/sec. I would rebudget (fewer worker bits, more sequence) if the fleet is small but very hot.",
              "**Why this and not alternatives:** it is coordination-free (each node mints alone), sortable (timestamp in the high bits, so ids double as chronological clustered keys), and compact (64-bit fits a BIGINT). A DB auto-increment needs central coordination and does not shard; a ticket server reintroduces a bottleneck; UUIDv4 is coordination-free but random, so not sortable and fragments a clustered index. UUIDv7/ULID are good 128-bit alternatives if I do not want to manage worker ids.",
              "**Clock handling:** because the timestamp drives ordering, a backward clock jump could produce a duplicate or non-monotonic id. The generator tracks the last-issued timestamp; if the current time is less than it, it refuses to issue (waits or throws) until the clock catches up. Sequence overflow within a millisecond makes the node spin to the next ms. NTP keeps clocks disciplined but is not trusted blindly.",
              "**Worker-id assignment:** lease unique ids from ZooKeeper/etcd (or inject via the orchestrator on startup); recycle ids from dead nodes; rebudget bits if we exceed 1,024 live nodes.",
              "**Sortability vs unpredictability:** sortable ids leak creation time and enable enumeration and volume estimation. If ids are public, I expose a random UUID or opaque slug externally and keep the Snowflake id internal. Common wrong turn: using random UUIDv4 as a clustered primary key, which scatters inserts across the index and fragments it.",
            ],
          },
          practice: {
            id: "sd-l10-unique-id-generator-practice",
            prompt:
              "Read the incident report below and say what is happening to the 41 messages. Explain why every affected id decodes into the same 1.412s span on one host, say what the etcd lease audit and the sequence peak each eliminate, and say what the store did with the second write to that primary key.",
            thinkAbout: [
              "Which field of a Snowflake id moves when a host's clock steps backwards, and which two fields carry on as if nothing happened?",
              "Two hypotheses produce duplicate ids: two processes holding one worker id, and one process reusing a timestamp. Which does the etcd audit close?",
              "All 41 were delivered live and acked by fan-out. Between the socket and the stored row, where can the message still be lost?",
            ],
            modelAnswerOutline: [
              "**What is happening:** ids minted on `msg-gw-14` inside the 03:14:22.6 to 03:14:24.0 span were minted twice. The NTP step of -1.412s moved that host's clock back into a range it had already issued in, and nothing stopped the generator from re-issuing those 41-bit timestamps. The worker id is fixed for the process and the 12-bit sequence restarts each millisecond, so the whole 64-bit id repeats. Cassandra applies the second `INSERT` at that primary key as an upsert, so the second message replaces the first message's columns in place. The first message was never deleted, it was overwritten, which is why the row still exists, holds another author's text, and appears nowhere in the delete audit.",
              "**Why the evidence lands where it does:** all 41 ids decode through `(id >> 22) + epoch` into a window 1.412s wide, exactly the size of the step, and all 41 came from the three gateway processes on the one host the hypervisor migrated. A cause outside the id generator would not respect either boundary.",
              "**What the flat signals eliminate:** Cassandra logged 0 write timeouts, 0 dropped mutations and 0 unavailable exceptions, and repair ran clean on Wednesday, so nothing was lost or left unreplicated on write. The gateway acked all 41 with no socket errors, so delivery is intact and the loss is at the row. Fleet volume of 480K messages/min is inside the normal overnight band, so this is not load.",
              "**Ruling out the other duplicate-id hypothesis and the coincident deploy:** two processes sharing a worker id would produce exactly these collisions, but the audit shows 96 distinct etcd leases with no expiry or reissue in the window and worker ids 41, 42 and 43 held on that host since Monday. Sequence exhaustion is out too, since the peak was 610 of 4,096 per millisecond, nowhere near a wrap. The Wed 21:40 cursor change is coincident rather than causal: the messages are equally absent from a direct primary-key read, and every other host's channels paginate normally.",
              "**What closes it:** the generator has to track the last-issued timestamp and refuse to issue while the clock sits behind it, waiting or erroring rather than emitting a possibly duplicate id. A refusal counter reading 0 across the fleet is consistent with nothing being armed to fire. Configure NTP to slew rather than step where it can, and treat a live migration as a reason to pause issuance until the clock is verified. The 41 overwritten rows cannot be recovered from Cassandra, since the upsert left no prior version; recovery has to come from the fan-out log.",
              "**Alternatives worth pricing:** ULID or UUIDv7 keep time in the high bits without a worker-id lease but carry the same clock dependency. A lightweight transaction (`IF NOT EXISTS`) on the message id turns a silent overwrite into a visible failure at a real cost per write, and a per-channel sequence removes the clock entirely at the cost of the coordination Snowflake exists to avoid. Common wrong turn: widening the sequence bits, which does nothing about a timestamp that repeats.",
            ],
            supplied: {
              label: "Incident report: missing messages",
              body: `
**System:** chat service, 96 gateway processes. Messages land in Cassandra table \`messages\`, \`PRIMARY KEY ((channel_id), message_id)\`, clustered by \`message_id\` ascending. Cassandra applies an \`INSERT\` at an existing primary key as an upsert: the new columns replace the stored row's.

\`message_id\` is a 64-bit Snowflake minted inside the gateway process: 41 bits of milliseconds since a service epoch, 10 bits of worker id leased from etcd at process start, 12 bits of per-millisecond sequence. Clients decode the send time as \`(id >> 22) + epoch\`. History reads are a clustering-order range scan, \`WHERE channel_id = ? AND message_id < ? LIMIT 50\`.

**Reports, Thursday: 41 messages across 9 channels**
- Each was delivered live over the gateway socket and seen by other members, and is absent when the channel is reopened.
- Support looked up the id the sending client had recorded. In all 41 cases the row exists and holds a different message body, written by a different author in the same channel within the same second.
- A direct read by primary key returns that other message, not the original.

**What the ids decode to**
- All 41 decode to send times inside the span 03:14:22.6 to 03:14:24.0.
- All 41 were written by the 3 gateway processes on host \`msg-gw-14\`.

**Host and cluster state**
- 03:14:22.6 the hypervisor live-migrated \`msg-gw-14\`. Its NTP daemon logged \`time reset -1.412s\` at 03:14:22.6, then no further step that day.
- The generator exports \`id.clock_regression_refusals\`. It reads 0 for the week on every host in the fleet, \`msg-gw-14\` included.
- etcd worker-id lease audit for Thursday: 96 leases, all distinct, none expired or reissued. The three processes on \`msg-gw-14\` hold worker ids 41, 42 and 43, held since Monday.
- Per-millisecond sequence use on those three processes peaked at 610 of 4,096 during the window.

**Signals**
- Cassandra: 0 write timeouts, 0 dropped mutations, 0 unavailable exceptions on Thursday. Compaction and tombstone counts flat. Repair ran clean Wed 02:00.
- Gateway fan-out acked all 41; 0 socket errors in the window.
- Moderation delete audit: no delete recorded against any of the 41 ids.
- A history pagination cursor change shipped Wed 21:40. Channels served by other hosts paginate normally.
- Fleet message volume at 03:14 Thursday was 480K/min, inside the normal overnight band.
`.trim(),
            },
            rubric: [
              {
                name: "Cause named",
                weak: "Attributes the loss to a Cassandra write failure or a deletion, neither of which appears in any log in the report.",
                adequate:
                  "Says two writes collided on one id but does not say what made the same id come back on that host.",
                strong:
                  "States that the -1.412s step let msg-gw-14 re-issue timestamps it had already used, so the full 64-bit id repeated with the worker id fixed and the per-millisecond sequence restarting.",
              },
              {
                name: "What the store did with the duplicate",
                weak: "Leaves it unexplained that the row is present and holding another author's message.",
                adequate:
                  "Calls it a primary-key collision without saying what Cassandra does with an INSERT at an existing key.",
                strong:
                  "Says the second INSERT upserted over the first row's columns, which is why the message is gone, the row exists, and the delete audit is empty.",
              },
              {
                name: "Hypotheses ruled out",
                weak: "Names one cause and tests it against neither the etcd audit nor the flat Cassandra counters.",
                adequate:
                  "Eliminates one alternative, usually the Wed 21:40 cursor change, and leaves duplicate worker ids standing.",
                strong:
                  "Closes duplicate worker ids on the 96 distinct leases, sequence wrap on the 610 of 4,096 peak, delivery on the clean fan-out acks, and the cursor change on the direct primary-key read.",
              },
              {
                name: "Remedy and recovery",
                weak: "Stops at the diagnosis, or moves to random UUIDs without pricing what that costs the clustering-order range scan.",
                adequate:
                  "Says the host's clock has to be disciplined, leaving the generator free to issue ids while its clock sits behind.",
                strong:
                  "Puts a last-issued-timestamp guard in the generator that refuses to issue on a backward jump, and says the 41 overwritten rows survive only in the fan-out log.",
              },
            ],
          },
        },
        {
          id: "sd-l10-typeahead",
          title: "Design Typeahead / Autocomplete",
          summary:
            "Why a typeahead trie caches its top-k at every node, and how debouncing and edge caching shed most keystroke traffic before the origin.",
          estimatedMinutes: 35,
          difficulty: "medium",
          skills: ["typeahead", "trie", "ranking"],
          teach: {
            markdown: typeaheadTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l10-typeahead-apply",
            prompt:
              "Design autocomplete that returns the top 10 ranked completions within 100ms as a user types a prefix.",
            thinkAbout: [
              "How does a trie with cached top-k per node serve sub-100ms?",
              "How are suggestions ranked and updated from a stream?",
              "How do debouncing and edge caching cut load?",
            ],
            modelAnswerOutline: [
              "Assumptions: top 10 completions, hard 100ms budget, a request per keystroke at high QPS, and suggestions ranked by popularity with some recency, refreshed regularly rather than in real time.",
              "**Serving structure:** a trie where every node caches its top-10 completions (with scores) precomputed offline. A lookup walks the prefix (O(prefix length), a handful of characters) and returns the node's cached list with no subtree traversal, so serving is single-digit milliseconds, well inside 100ms. Hold the trie in memory on the suggestion service (sharded by prefix range if it does not fit one box), or buy it as an Elasticsearch completion suggester (FST-backed).",
              "**Ranking:** score completions offline by a blend of frequency (dominant), recency via time decay (so trending terms rise), and optional personalization from the user's or cohort's history. Because scores are baked into the cached top-k, ranking costs nothing at request time.",
              "**Freshness from a stream:** query logs flow through Kafka. A batch job aggregates counts and rebuilds the trie nightly for consistency, and a lightweight incremental path promotes newly trending terms within minutes. This is the batch-vs-incremental tradeoff: batch is simple and stale, incremental is fresh and complex, so I do both.",
              "**Cutting load before the origin:** debounce on the client (fire ~200ms after the last keystroke, collapsing seven keystrokes into one or two calls), cache results per prefix on the client (backspacing is a cache hit), and put hot short prefixes behind a CDN/edge cache with a short TTL. Because a small set of prefixes carries most traffic, these three together remove the majority of origin QPS.",
              "**Quality:** typo tolerance via an edit-distance or n-gram fallback so 'netlfix' still resolves, and a profanity/safety filter applied at build time. Common wrong turn: a per-keystroke `LIKE 'prefix%'` SQL query, which cannot hit the latency budget under this QPS and does not rank well.",
            ],
          },
          practice: {
            id: "sd-l10-typeahead-practice",
            prompt:
              "Design Google-scale search autocomplete: personalized, trend-aware suggestions in multiple languages returned within 100ms at the p99, at hundreds of thousands of prefix queries/sec globally, where a breaking-news query must start appearing in suggestions within minutes.",
            thinkAbout: [
              "How do you personalize without building a per-user trie?",
              "How do you get trending terms into suggestions within minutes?",
              "How does the system fail soft when a shard times out?",
            ],
            modelAnswerOutline: [
              "Assumptions: global multi-region traffic, hundreds of thousands of QPS, a hard 100ms p99, per-user personalization on top of global popularity, multilingual input, and minutes-fresh trending.",
              "**Serving:** a distributed in-memory trie with top-k cached per node, sharded by prefix and replicated to every region so a lookup is a local, in-region, single-digit-millisecond operation. Front it with per-region edge caches; because a small set of prefixes dominates, edge caching plus client debouncing (200ms) absorbs most of the QPS before it reaches the trie fleet. Language is part of the shard key so multilingual tries are served from the right index, with the user's locale narrowing candidates.",
              "**Two-layer ranking:** a global base score (frequency plus time-decayed recency) is precomputed and baked into the cached top-k. Personalization is a fast re-rank applied at request time over the small candidate set (10-20 items): blend the global candidates with the user's recent-query signals and a lightweight model, cheap because it only re-scores a handful of items. This keeps personalization within budget without a per-user trie.",
              "**Trending in minutes** is the hard freshness requirement. Query events stream through Kafka into a real-time aggregation (Flink) computing short-window trending scores; a fast incremental updater pushes newly hot terms into the live tries within minutes, layered on a nightly full rebuild that guarantees a consistent global baseline. The deliberate batch-plus-incremental split: batch for correctness and coverage, streaming for trending latency.",
              "**Reliability and quality:** fail soft, since a missing suggestion is not an outage, so on a shard timeout return the global (non-personalized) top-k rather than blocking. Apply per-language profanity and safety filters at build time, and add typo tolerance via an n-gram/edit-distance fallback.",
              "Common wrong turn at this scale: building a full per-user trie (memory explosion) or re-ranking the entire subtree per request; instead personalize by re-ranking a tiny candidate set and keep the heavy popularity ranking offline.",
            ],
          },
        },
        {
          id: "sd-l10-pastebin",
          title: "Design Pastebin (Text Sharing Service)",
          summary:
            "Split paste metadata from object storage payloads, mint collision-free base62 keys, enforce TTL expiry, and throttle abuse.",
          estimatedMinutes: 15,
          difficulty: "easy",
          skills: ["pastebin", "object-storage", "caching"],
          teach: {
            markdown: pastebinTeach,
            demoCode: `ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode_base62(num: int, width: int = 7) -> str:
    chars = []
    while num > 0:
        num, rem = divmod(num, 62)
        chars.append(ALPHABET[rem])
    return "".join(reversed(chars)).rjust(width, "0")

def safe_download_headers() -> dict[str, str]:
    return {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
    }

pastes_per_day, avg_kb, years = 1_000_000, 10, 5
keyspace = 62 ** 7
total_pastes = pastes_per_day * 365 * years
storage_tb = (total_pastes * avg_kb * 1024) / 1e12

keys = [encode_base62(100_000_000 + i * 7919) for i in range(5)]
assert len(keys) == len(set(keys)), "key collision detected"
headers = safe_download_headers()
assert headers["Content-Type"] == "text/plain; charset=utf-8"
assert headers["X-Content-Type-Options"] == "nosniff"
print(f"Sample keys (0 collisions): {keys[:3]}")
print(f"62^7 keyspace: {keyspace:,} ({total_pastes / keyspace:.4%} used over {years}y)")
print(f"5-year blob storage: {storage_tb:.2f} TB | Headers: {headers['Content-Type']} + nosniff")`,
            estimatedMinutes: 7,
          },
          apply: {
            id: "sd-l10-pastebin-apply",
            prompt:
              "Architect a Pastebin-style text sharing service supporting pastes up to 10 MB, 1M new pastes per day, custom expiration TTLs, and read spikes on viral links.",
            thinkAbout: [
              "Why should multi-megabyte paste bodies live in object storage rather than relational rows?",
              "How do you generate short keys that resist collisions and URL enumeration?",
              "Why does expiration require both lazy read checks and background storage cleanup?",
            ],
            modelAnswerOutline: [
              "Sizing: 1M pastes/day is ~12 writes/sec; at 10:1 reads that is ~120 reads/sec average with viral spikes; at 10 KB average size, raw storage grows ~10 GB/day (~3.6 TB/year before expiry).",
              "**Storage split:** store small indexed metadata (`paste_key`, `object_key`, `size_bytes`, `created_at`, `expires_at`, `visibility`) in Postgres or DynamoDB, and write the raw UTF-8 body to S3/GCS so megabyte blobs never bloat database buffer pools or backups.",
              "**Key generation:** mint 8-character base62 keys (over 218T combinations) via a leased Key Generation Service pool or cryptographically random tokens with conditional insert retries, avoiding sequential IDs that let scrapers enumerate unlisted pastes.",
              "**Read path and TTL:** serve small hot pastes (< 1 MB) from cache-aside Redis and put a CDN in front of public blobs for viral links. Enforce TTL in two steps: check `expires_at < now()` lazily on every read (returning 410 Gone immediately) plus run a background sweeper and S3 lifecycle rules to reclaim dead storage.",
              "**Abuse controls:** enforce the 10 MB size cap at the gateway before buffering, rate-limit writes per IP and account with a token bucket, and require sign-in or challenge gates on anonymous spikes.",
            ],
            rubric: [
              {
                name: "Storage split and sizing",
                weak: "Stores multi-megabyte paste text directly in SQL rows or skips write, read, and storage estimates.",
                adequate:
                  "Separates metadata from object storage with rough scale estimates, without explaining why SQL blob columns hurt performance.",
                strong:
                  "Sizes daily QPS and TB/year, keeps lightweight metadata in SQL/KV and raw bodies in S3, and caches hot reads via Redis and CDN.",
              },
              {
                name: "Key generation and privacy",
                weak: "Uses raw auto-increment integer IDs in public URLs or ignores key collisions.",
                adequate:
                  "Picks base62 or random short keys, without comparing collision handling or unlisted paste enumeration risk.",
                strong:
                  "Chooses 8-char base62 keys via leased KGS blocks or cryptographic random retries and explains why sequential counters leak unlisted links.",
              },
              {
                name: "Expiry and abuse controls",
                weak: "Relies only on a nightly delete cron for TTLs and leaves anonymous write endpoints unrestricted.",
                adequate:
                  "Adds basic rate limiting or read-time expiry checks, without pairing lazy checks with storage reclamation.",
                strong:
                  "Combines read-time lazy 410 checks with async sweeper and S3 lifecycle cleanup, plus gateway size caps and per-IP rate limits.",
              },
            ],
          },
          practice: {
            id: "sd-l10-pastebin-practice",
            prompt:
              "Propose the changes needed to turn Pastebin into a private-by-default code snippet host for an enterprise engineering org requiring burn-after-reading links, secret-leak scanning, and immediate deletion on takedown.",
            thinkAbout: [
              "How do you guarantee a burn-after-reading snippet is returned to at most one concurrent reader?",
              "Where should credential scanning run so leaked API keys never become visible?",
              "Why do CDN and Redis caches complicate immediate takedown deletion?",
            ],
            modelAnswerOutline: [
              "**Atomic burn-after-reading:** store a `remaining_reads = 1` flag in the metadata store and consume it atomically (`UPDATE ... SET remaining_reads = 0 WHERE paste_key = ? AND remaining_reads = 1 RETURNING object_key`, or Redis `GETDEL`) before streaming the body, so two simultaneous readers cannot both read the snippet.",
              "**Synchronous secret scanning:** run fast regex and entropy scanners (API keys, private key headers, tokens) inline during `POST /pastes` before publishing public or org-wide links, blocking or quarantining matches instead of letting secrets leak before an async scanner finishes.",
              "**Immediate takedown and cache discipline:** private-by-default snippets must carry `Cache-Control: private, no-store` so CDNs never cache them; for any Redis-cached snippet, delete the metadata row, issue synchronous Redis `DEL`, and enqueue async S3 deletion so reads return 404 immediately.",
              "**Access control:** authenticate every read against org SSO/RBAC and issue short-lived pre-signed S3 URLs (or stream through the API after authz) rather than exposing bare public bucket paths.",
            ],
          },
        },
        {
          id: "sd-l10-polling-voting-app",
          title: "Design a Live Polling and Voting App",
          summary:
            "Enforce one vote per user without locking one counter row on viral spikes, using sharded or buffered counts and SSE live tallies.",
          estimatedMinutes: 15,
          difficulty: "easy",
          skills: ["polling", "counters", "sse"],
          teach: {
            markdown: pollingVotingAppTeach,
            demoCode: `from collections import Counter

POLL_ID = "poll-42"
OPTIONS = ("A", "B", "C")
seen_ballots: set[tuple[str, str]] = set()
delta_buffer: Counter[str] = Counter()
sql_tallies: Counter[str] = Counter()

# Simulate 1,000 incoming vote requests (300 are duplicate retries)
incoming = [(POLL_ID, f"user-{i % 700}", OPTIONS[i % 3]) for i in range(1000)]
duplicates = 0

for poll_id, user_id, option in incoming:
    key = (poll_id, user_id)
    if key in seen_ballots:
        duplicates += 1
        continue
    seen_ballots.add(key)
    delta_buffer[option] += 1

# Flush 1 batched counter update per option instead of 1,000 SQL row locks
sql_updates = 0
for option, delta in sorted(delta_buffer.items()):
    sql_tallies[option] += delta
    sql_updates += 1

print(f"Incoming: {len(incoming)} | Unique: {len(seen_ballots)} | Duplicates dropped: {duplicates}")
print(f"SQL row updates: {sql_updates} (vs {len(incoming)} naive locks) | Tallies: {dict(sql_tallies)}")`,
            estimatedMinutes: 7,
          },
          apply: {
            id: "sd-l10-polling-voting-app-apply",
            prompt:
              "Architect a real-time polling and voting service for a broadcast with 2M concurrent viewers, enforcing one vote per user while pushing live results within 2 seconds.",
            thinkAbout: [
              "How do you enforce one vote per user without locking one shared counter row?",
              "How do sharded counters or stream-buffered batches survive 100K votes per second?",
              "Why is 1-second debounced SSE better than polling or broadcasting every individual vote?",
            ],
            modelAnswerOutline: [
              "Core separation: split write-time deduplication (one row per user per poll) from tally aggregation (one total per option) so viral writes never serialize on a single row lock.",
              "**Deduplication:** store individual ballots in `votes(poll_id, user_id, option_id, created_at)` with a composite `UNIQUE(poll_id, user_id)` constraint, partitioned by `poll_id` or user hash. Duplicate clicks fail cleanly and idempotently; authenticated user IDs give strict enforcement while anonymous flows layer signed tokens and rate limits.",
              "**Absorbing write spikes:** after accepting a unique ballot, increment one of `K` sharded Redis sub-counters (`poll:{id}:opt:{k}`) at random, or publish the accepted vote to Kafka where workers fold deltas in memory and flush one batched SQL `UPDATE` per option every second.",
              "**Live tally fan-out:** compute a combined poll snapshot once per second and publish it over Redis Pub/Sub to stateless edge fan-out servers streaming **Server-Sent Events (SSE)** over HTTP/2 to 2M viewers, eliminating both client polling storms and per-vote broadcast amplification.",
              "**Recovery and consistency:** treat the durable `votes` ledger as source of truth so a Redis restart can rebuild counts, and show slightly lagged (1-2s) live totals while running an exact reconciliation when the poll closes.",
            ],
            rubric: [
              {
                name: "Deduplication invariant",
                weak: "Checks whether a user voted only in client state or omits a database uniqueness rule.",
                adequate:
                  "Enforces one vote per user in a database table, without addressing duplicate retries or anonymous abuse limits.",
                strong:
                  "Uses a composite UNIQUE(poll_id, user_id) ledger separate from tally rows, handles idempotent retries, and notes auth versus anonymous tradeoffs.",
              },
              {
                name: "Write-spike counter design",
                weak: "Increments a single SQL poll_options counter row synchronously inside every vote request.",
                adequate:
                  "Moves counters into Redis or a queue, without detailing sharding across keys or batching window flushes.",
                strong:
                  "Removes single-row lock contention using K-way sharded Redis counters or Kafka 1-second micro-batched SQL flushes backed by the durable votes table.",
              },
              {
                name: "Live tally fan-out",
                weak: "Has every viewer poll the database every second or broadcasts every single ballot event to all viewers.",
                adequate:
                  "Uses WebSockets or SSE to push updates, without debouncing broadcasts or scaling fan-out nodes.",
                strong:
                  "Pushes one debounced snapshot per second over Redis Pub/Sub to edge SSE gateways so read load stays flat regardless of vote rate.",
              },
            ],
          },
          practice: {
            id: "sd-l10-polling-voting-app-practice",
            prompt:
              "Specify the architecture changes needed when voters can switch their choice before the poll closes and final results must be cryptographically auditable for a shareholder vote.",
            thinkAbout: [
              "How do you prevent double-counting when a user changes their vote from option A to option B?",
              "How do you preserve an immutable audit trail while letting users revise their active selection?",
              "How do you reconcile the live approximate tally with the final certified result?",
            ],
            modelAnswerOutline: [
              "**Vote changes without drift:** execute an atomic `INSERT INTO votes ... ON CONFLICT (poll_id, user_id) DO UPDATE` (returning the old `option_id` and new `option_id` inside one transaction) and emit a single change event containing `{prev_option, new_option}` so the counter pipeline applies `-1` to the old option and `+1` to the new one only when they differ.",
              "**Immutable audit log:** append every vote and vote-change record (weighted by shareholder shares, signed with timestamp and actor ID) to an append-only audit table hashed into a Merkle tree or signed receipt log, so changing a vote appends a superseding event rather than erasing history.",
              "**Certified final count:** freeze writes at the exact poll closing timestamp, then run a deterministic batch aggregation directly over the latest state per shareholder in the authoritative ledger (weighted by share count) and publish the signed tally along with verification receipts, rather than trusting in-memory Redis counters for legal certification.",
            ],
          },
        },
        {
          id: "sd-l10-booking-reservations",
          title: "Design a Booking and Reservation System",
          summary:
            "Prevent double-booking under concurrency with 10-minute holds, comparing pessimistic locks, optimistic CAS, and Redis leases plus DB constraints.",
          estimatedMinutes: 15,
          difficulty: "medium",
          skills: ["booking", "concurrency", "locking"],
          teach: {
            markdown: bookingReservationsTeach,
            demoCode: `HOLD_TTL_SEC = 600  # 10-minute checkout hold

class SeatInventory:
    def __init__(self, seat_id: str) -> None:
        self.seat_id = seat_id
        self.state = "AVAILABLE"
        self.holder: str | None = None
        self.expires_at = 0

    def try_hold(self, buyer: str, now: int) -> bool:
        if self.state == "HELD" and now >= self.expires_at:
            self.state, self.holder = "AVAILABLE", None
        if self.state != "AVAILABLE":
            return False
        self.state, self.holder, self.expires_at = "HELD", buyer, now + HOLD_TTL_SEC
        return True

    def confirm(self, buyer: str, now: int) -> bool:
        if self.state == "HELD" and self.holder == buyer and now < self.expires_at:
            self.state = "BOOKED"
            return True
        return False

seat = SeatInventory("A12")
print("t=0s   Buyer 1 hold:", seat.try_hold("buyer-1", now=0), seat.state)
print("t=0s   Buyer 2 hold:", seat.try_hold("buyer-2", now=0), "(blocked by active hold)")
print("t=601s Buyer 1 confirm:", seat.confirm("buyer-1", now=601), "(hold expired)")
print("t=601s Buyer 2 hold:", seat.try_hold("buyer-2", now=601), seat.state, f"holder={seat.holder}")
print("t=620s Buyer 2 confirm:", seat.confirm("buyer-2", now=620), seat.state)`,
            estimatedMinutes: 7,
          },
          apply: {
            id: "sd-l10-booking-reservations-apply",
            prompt:
              "Architect a reservation system for a 20,000-seat concert venue that supports interactive seat maps, 10-minute checkout holds, and zero double-bookings during on-sale spikes.",
            thinkAbout: [
              "Why must holding a seat and charging a credit card happen in two separate short transactions?",
              "When do pessimistic row locks beat optimistic version CAS, and why is Redis alone unsafe?",
              "How do you resolve a payment that succeeds seconds after the 10-minute hold expires?",
            ],
            modelAnswerOutline: [
              "**Two-phase state machine:** model each seat row as `AVAILABLE -> HELD (hold_token, hold_expires_at = now + 10m) -> CONFIRMED`. Acquire the hold in a millisecond-scale transaction and never hold a database lock while the buyer types card details or awaits external payment webhooks.",
              "**Concurrency guard:** for hot specific concert seats, acquire a pessimistic lock (`SELECT ... FOR UPDATE`) or conditional atomic update checking `status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at < now())` so expired holds become claimable immediately without waiting for a sweeper. Optionally front bursty on-sale traffic with a Redis `SET NX EX 600` hold, while always keeping a durable DB unique constraint on `(event_id, seat_id)` for confirmed tickets because Redis failover can drop keys.",
              "**Seat-map reads:** serve the interactive seat map from a short-TTL Redis/CDN cache updated asynchronously on hold/confirm events, accepting 1-2 seconds of map staleness while enforcing strict consistency only on the hold write path.",
              "**Payment-expiry race and idempotency:** attach `reservation_id` as the payment idempotency key so retries never double-charge. Confirm conditionally on `WHERE id = ? AND hold_token = ? AND status = 'HELD' AND hold_expires_at > now()`; if confirmation fails after authorization, auto-void or refund immediately so inventory and money stay consistent.",
            ],
            rubric: [
              {
                name: "Hold state machine and TTL",
                weak: "Holds an open SQL transaction across payment checkout or omits a temporary hold timeout.",
                adequate:
                  "Introduces a 10-minute HELD state with a background expiry job, without handling sweeper lag or seat-map caching.",
                strong:
                  "Splits AVAILABLE -> HELD -> CONFIRMED into short transactions, treats expired holds as immediately claimable, and caches read-heavy seat maps.",
              },
              {
                name: "Concurrency control choice",
                weak: "Checks availability with a plain SELECT before UPDATE or relies on Redis SET NX alone without a DB constraint.",
                adequate:
                  "Uses either row locks or optimistic versioning, without justifying the choice under high concert-seat contention.",
                strong:
                  "Selects pessimistic locking (or Redis burst shield backed by a DB unique constraint) and explains why optimistic CAS causes retry storms and Redis failover risks double-booking.",
              },
              {
                name: "Payment-expiry race handling",
                weak: "Assumes payment always finishes cleanly inside the 10-minute window and ignores duplicate payment retries.",
                adequate:
                  "Uses a payment idempotency key, without specifying what happens when payment clears right after hold expiry.",
                strong:
                  "Binds payment idempotency to reservation_id, confirms conditionally on hold_token and active TTL, and auto-voids or refunds if the hold already lapsed.",
              },
            ],
          },
          practice: {
            id: "sd-l10-booking-reservations-practice",
            prompt:
              "Outline the data model and locking strategy for a multi-night hotel booking platform where guests reserve date ranges across room types (50 identical Standard Queens) rather than individually numbered seats.",
            thinkAbout: [
              "Why does modeling per-(room_type, date) inventory counts beat locking 50 individual room rows?",
              "How do you prevent deadlocks when two transactions lock overlapping multi-night date ranges?",
              "How does intentional hotel overbooking (e.g., 105% capacity) fit into the constraint?",
            ],
            modelAnswerOutline: [
              "**Inventory-by-date model:** instead of assigning Room #304 upfront, store a `room_inventory(hotel_id, room_type_id, stay_date, total_inventory, reserved_count)` table with one row per room type per night. A 3-night stay updates 3 rows rather than hunting across 50 physical rooms.",
              "**Deadlock-free locking:** lock all required `stay_date` rows in **strict ascending date order** (`SELECT ... FROM room_inventory WHERE hotel_id = ? AND room_type_id = ? AND stay_date IN (...) ORDER BY stay_date ASC FOR UPDATE`) so two overlapping bookings (Mon-Wed and Tue-Thu) never acquire locks in opposite orders and deadlock.",
              "**Atomic capacity check:** verify `reserved_count + requested_rooms <= total_inventory` (or `floor(total_inventory * overbook_factor)` if the hotel allows controlled 5% overbooking) on every night in the range before incrementing `reserved_count` and inserting the reservation hold row; if any single night fails, roll back the entire range atomically.",
              "**Room assignment later:** assign a physical room number only at check-in, preventing artificial fragmentation where Room 101 is free Mon-Tue and Room 102 is free Wed-Thu.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l10-m2",
      title: "Social, Feed & Messaging",
      description:
        "Whiteboard the four social-scale classics under interview time pressure: a fan-out timeline with celebrity hot keys, a photo-sharing app that splits blobs from metadata behind a CDN, a real-time chat system with per-conversation ordering and offline delivery, and a reusable multi-channel notification backbone.",
      lessons: [
        {
          id: "sd-l10-news-feed",
          title: "Design a News Feed / Timeline (Twitter)",
          summary:
            "Push fan-out dies on celebrities and pull dies on power followers, so a home timeline pushes to normal followers and pulls the rest.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["news-feed", "fan-out", "celebrity"],
          teach: {
            markdown: newsFeedTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-news-feed-apply",
            prompt:
              "Design a home timeline that shows a user the recent posts of everyone they follow, at read latency under 200ms.",
            thinkAbout: [
              "When do you fan out on write vs on read?",
              "How does a hybrid handle celebrity accounts?",
              "How do ranking and deletes/edits change the design?",
            ],
            modelAnswerOutline: [
              "Assumptions: 300M users, average 200 follows, a heavy read skew, p99 read under 200ms, feed freshness of a few seconds is acceptable. Estimate: if 10% of users post twice a day that is 60M posts/day, ~700 posts/sec average and maybe 10x at peak. Read QPS is far higher, hundreds of thousands per second.",
              "**API:** `POST /posts`, `GET /timeline?cursor=<opaque>&limit=20`, `POST /follow`. **Data model:** `posts(post_id snowflake PK, author_id, body, created_at)` in Cassandra partitioned by post id (time-sortable ids for free). `follows` and its inverse for fan-out. Per-user timeline as a Redis sorted set `timeline:<user>` scored by post time, capped at ~800 ids.",
              "**Write path:** publish each post to Kafka; a fan-out worker looks up the author's followers. If the author is normal, it pushes the post id into each follower's Redis timeline. If the author is a celebrity (follower count over 100K), it skips fan-out.",
              "**Read path:** load `timeline:<user>`, merge in recent posts from the small set of celebrities the user follows (each celebrity's recent posts cached), rank (chronological or ML), then batch-hydrate bodies from Cassandra and return a page by cursor.",
              "**Deep dive, the celebrity hot key:** pure fan-out-on-write for a 50M-follower account is 50M writes per tweet, saturating the cache and delaying delivery by minutes. The hybrid caps write amplification because celebrities are pulled, and caps read cost because a user follows only a few celebrities.",
              "Tradeoffs: async fan-out means eventual timeline freshness (seconds of lag), fine for a feed. Deletes are tombstones filtered at hydration, so a delete is O(1) rather than chasing millions of cached copies. Common wrong turn: pushing a celebrity's post to all 50M followers on write, or storing full post bodies in every timeline (making edits/deletes an O(followers) rewrite).",
            ],
          },
          practice: {
            id: "sd-l10-news-feed-practice",
            prompt:
              "Design the timeline for X (Twitter) during a live event like the World Cup final, where a single account (the official league account) with 90M followers posts a goal, and 30M users are refreshing their timeline in the same 60-second window. Explain how you keep both the write and read paths from collapsing.",
            thinkAbout: [
              "Why is this a read hot-key problem, not a write-throughput problem?",
              "How do hot-key replication, coalescing, and short local caches survive 500K read QPS on one key?",
              "How does ranking degrade gracefully under the spike?",
            ],
            modelAnswerOutline: [
              "Assumptions: one hot author (90M followers, celebrity-tier so never fanned out on write), a spike of 30M concurrent readers in a minute, and a demand to see the goal within a few seconds.",
              "**Write path:** the goal post is one insert into Cassandra. Because the account is celebrity-tier, there is zero fan-out on write, so the 'goal tweet' costs one write regardless of 90M followers. This is precisely why the hybrid exists.",
              "**Read path is the hard part.** 30M readers in 60 seconds is ~500K read QPS, and nearly all want the same handful of recent posts from the same hot celebrity, a textbook hot key. Mitigations, layered: cache the celebrity's recent-posts list in Redis with hot-key replication (store the key on several replicas / multiple shards, or replicate it into every read-path cache node) so no single Redis node takes 500K QPS. Add request coalescing (single-flight) at the app tier so a cache miss triggers exactly one backend fetch while other requests wait on the same in-flight promise. Put a short-TTL (1 to 2 second) local in-process cache in front of Redis on each app server, enough to collapse a burst since the content barely changes second to second.",
              "**Serve the hot post body from a CDN or edge cache** keyed by post id, since the body is immutable once posted.",
              "**Ranking degrades gracefully:** during the spike, fall back to chronological merge and drop the expensive ML scoring to protect latency, then re-enable it as load subsides.",
              "Tradeoff: readers may see the goal a second or two apart because of the short local caches, an acceptable freshness cost to survive the spike. Common wrong turn: treating this as a write-throughput problem and trying to fan out to 90M timelines, when it is a read hot-key problem solved by cache replication and coalescing.",
            ],
          },
        },
        {
          id: "sd-l10-instagram",
          title: "Design Instagram (Photo Sharing)",
          summary:
            "The rule that makes a photo app scale: bytes go to object storage behind a CDN, the database gets a pointer, and uploads skip your app tier.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["instagram", "blob-storage", "cdn"],
          teach: {
            markdown: instagramTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-instagram-apply",
            prompt:
              "Design upload-to-view for a photo-sharing app including media storage, metadata, and feed delivery to a global audience.",
            thinkAbout: [
              "How do you split blob storage from metadata?",
              "How do presigned uploads and a CDN serve media efficiently?",
              "How does the feed reuse fan-out patterns?",
            ],
            modelAnswerOutline: [
              "Assumptions: 500M users, 100M photos/day at ~2MB average, global audience, read-heavy, feed freshness of seconds is fine. Estimate: 100M x 2MB = 200TB/day of new media before replication; ~600TB/day at 3x replication, or roughly 250 to 300TB/day erasure coded, which is the choice you make for cold media. Read bandwidth is many multiples of write, which forces a CDN.",
              "**API:** `POST /uploads` returns a presigned S3 PUT URL plus a `media_key`; client PUTs bytes to S3 directly; `POST /posts` with the `media_key` and caption; `GET /feed?cursor=...`; `POST /posts/{id}/like`. **Data model:** metadata store `posts(post_id, user_id, caption, media_key, created_at, like_count)`, `users`, `follows` and inverse. Media store: S3 buckets holding the original plus variants (1080/640/320/thumb). Per-user timeline as Redis sorted sets of post ids.",
              "**High-level design:** client requests a presigned URL and uploads directly to S3, so app servers never carry image bytes. An S3 put-event lands on a queue; a transcode worker generates resolution variants and a thumbnail, writes their keys, marks the post ready, and enqueues fan-out. Fan-out is the hybrid: push post ids to normal followers, pull for celebrities. The read path loads the user's timeline of ids, batch-hydrates metadata, resolves media keys to CDN URLs, and returns a page by cursor. All media is served through a CDN with long TTLs because it is immutable.",
              "**Deep dive, media delivery:** the CDN offloads 90%+ of read traffic from origin, which is what makes 500M users affordable. Clients fetch the variant matching their viewport, cutting bandwidth. Like counts on viral posts are sharded sub-counters or an approximate Redis counter, avoiding hot-row contention.",
              "Tradeoffs: async variant generation means a just-uploaded photo may briefly show a placeholder until variants exist; acceptable. Approximate like counts trade exactness for write throughput.",
              "Common wrong turn: storing image bytes in the database instead of object storage plus a pointer, which bloats the DB, kills cache hit rates, and cannot be CDN-served; or proxying uploads through app servers instead of presigned direct-to-S3.",
            ],
          },
          practice: {
            id: "sd-l10-instagram-practice",
            prompt:
              "Design Instagram Stories: media that 500M daily users post and view but that expires and is deleted after 24 hours. Explain how the ephemeral lifecycle changes storage, delivery, and the feed compared to permanent posts.",
            thinkAbout: [
              "How does a storage TTL/lifecycle policy replace a massive delete job?",
              "Why does fan-out-on-read fit Stories where fan-out-on-write fits permanent posts?",
              "How do CDN TTLs interact with the 24-hour expiry?",
            ],
            modelAnswerOutline: [
              "Assumptions: Stories are short photos/videos, viewed heavily in the first few hours then rarely, and hard-deleted at 24 hours. Volume is even higher than permanent posts because posting a Story is casual.",
              "**Storage lifecycle:** put Story media in an S3 bucket with a lifecycle policy that auto-expires objects after 24 hours, so deletion is the storage layer's job, not a cron scanning billions of rows. Metadata rows carry a TTL: DynamoDB native item TTL, or Cassandra write with a 24h TTL so tombstones and compaction reclaim them automatically. You never run an app-level delete sweep.",
              "**Delivery:** Stories are extremely hot in the first hours (recency skew), so CDN caching matters even more, but TTLs must not outlive the media. Set CDN TTL at or below the remaining Story lifetime, and rely on the origin returning 404/410 after expiry so stale edge copies drain. Because a Story is viewed in bursts right after posting, a short-TTL edge cache captures most reads.",
              "**Feed shape differs:** the Stories tray is not a ranked infinite timeline, it is 'which of the people I follow have an unexpired Story,' a bounded set. Rather than fan-out-on-write to every follower's tray, use fan-out-on-read: when a user opens the app, query the recent (unexpired) Stories of the accounts they follow, cheap because the candidate set is small and time-bounded, and cache it briefly. Track seen/unseen per viewer with a lightweight per-user read-state record (also TTL'd).",
              "Tradeoff: fan-out-on-read fits here precisely because Stories are short-lived and the query window is tiny, the opposite call from the permanent timeline. Common wrong turn: reusing permanent-post fan-out-on-write and then needing a massive delete job at 24 hours, when a storage TTL policy deletes for free.",
            ],
          },
        },
        {
          id: "sd-l10-chat-messaging",
          title: "Design a Chat / Messaging System (WhatsApp)",
          summary:
            "Why chat promises per-conversation ordering and never a global one, and how store-and-forward reaches a phone that has been offline for a day.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["chat", "websocket", "presence"],
          teach: {
            markdown: chatMessagingTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-chat-messaging-apply",
            prompt:
              "Design 1:1 and group messaging with delivery + read receipts, online presence, and offline delivery.",
            thinkAbout: [
              "What transport and connection layer sustain millions of persistent connections?",
              "How do you guarantee per-conversation ordering and dedup?",
              "How do you deliver to offline users and fan out to large groups?",
            ],
            modelAnswerOutline: [
              "Assumptions: 1B users, 50M concurrent connections, tens of billions of messages/day, 1:1 and group chats up to a few hundred members, delivery within a second when both parties are online. Estimate: 50B msgs/day is ~600K messages/sec average, several million/sec at peak, each message small.",
              "**API/transport:** clients hold a persistent WebSocket (or MQTT) to a connection server. `send(conversation_id, client_msg_id, body)`, ACK frames for delivered/read, and a `sync(last_seq)` on reconnect. Presence is a heartbeat over the same socket.",
              "**Data model:** `messages(conversation_id, seq, msg_id, sender_id, body, created_at)` in Cassandra partitioned by conversation_id so a chat is a contiguous, time-ordered partition. A session registry in Redis maps `user_id -> {device -> connection_server}`. Per-user undelivered mailboxes for offline recipients.",
              "**High-level design:** Alice's message hits connection server A, which assigns a per-conversation sequence number and persists it. A routing layer looks up each recipient in the session registry; online recipients get the message pushed via the pub/sub backplane to their connection server, offline recipients get it queued in their mailbox and pulled on reconnect by `sync(last_seq)`. Client message ids make sends idempotent and let clients dedup retries. Delivery and read receipts are small ACK control messages that advance a per-message state machine and notify the sender.",
              "**Deep dive, ordering:** per-conversation monotonic sequence numbers give a consistent order within a chat without any global coordinator. Clients sort by seq; gaps trigger a re-sync. Presence uses heartbeats with a short TTL in Redis so a dropped connection expires the 'online' flag. Group fan-out: write once, deliver per member via their connection server or mailbox; for huge channels, fan out hierarchically through worker layers.",
              "Tradeoffs: per-conversation (not global) ordering is the deliberate scale choice. Optional E2E encryption (Signal) means the server stores and forwards ciphertext blobs it cannot read. Common wrong turn: assuming a global total order across all messages instead of per-conversation ordering, which does not scale and is not needed.",
            ],
          },
          practice: {
            id: "sd-l10-chat-messaging-practice",
            prompt:
              "Design Slack-style channels where a busy engineering channel has 50,000 members and a message triggers a burst of typing indicators, reactions, and read-state updates. Explain how you keep the fan-out and the presence/typing signals from overwhelming the system.",
            thinkAbout: [
              "Why not individually queue a message to 50K offline members?",
              "Why are typing indicators best-effort, lossy, and never persisted?",
              "How do you collapse a burst of reactions and read-state updates?",
            ],
            modelAnswerOutline: [
              "Assumptions: workspaces with large channels (50K members), most members passive readers, and the noisy signals are typing indicators, reactions, and per-user read cursors, which vastly outnumber actual messages.",
              "**Message fan-out:** a channel message is written once to the channel's partition (Cassandra by channel_id), then delivered to the connection servers holding that channel's online members. For 50K members you fan out hierarchically, and you only push to currently-connected members (the session registry filters offline users). Offline members are not individually queued; they catch up by reading channel history from `last_read_seq`, far cheaper than 50K mailbox writes per message.",
              "**Typing indicators are the real flood:** high-frequency and disposable. Never persist them and never fan them out to all 50K. Debounce on the client (at most one 'typing' per few seconds), route them over an ephemeral pub/sub topic with no durability, and optionally only deliver to members who currently have the channel open (viewport-aware). A dropped typing signal is harmless.",
              "**Reactions and read state:** reactions are frequent but tiny; aggregate them (store counts, broadcast a debounced aggregate rather than one event per reaction) to collapse 500 reactions into a few update frames. Read state is per-user and does not need broadcasting: store each member's `last_read_seq` and compute unread counts on read, rather than pushing every read event to every member.",
              "Tradeoff: typing/presence are best-effort and lossy by design, traded for survivability; message delivery stays durable and ordered. Common wrong turn: treating typing indicators and read receipts as durable, ordered messages and fanning them out to all 50K members, producing orders of magnitude more traffic than the actual chat.",
            ],
          },
        },
        {
          id: "sd-l10-notification-system",
          title: "Design a Notification / Push System",
          summary:
            "A push pipeline is at-least-once by construction, so an idempotency key checked before dispatch is what stops a retry sending twice.",
          estimatedMinutes: 35,
          difficulty: "medium",
          skills: ["notifications", "fan-out", "queue"],
          teach: {
            markdown: notificationSystemTeach,
            estimatedMinutes: 13,
          },
          apply: {
            id: "sd-l10-notification-system-apply",
            prompt:
              "Design a system that delivers a notification to a user across push (APNs/FCM), SMS, email, and in-app with per-user preferences.",
            thinkAbout: [
              "How do provider adapters with retries/failover abstract channels?",
              "How do you prevent double-sends with idempotency?",
              "How do preferences, quiet hours, and batching fit?",
            ],
            modelAnswerOutline: [
              "Assumptions: multi-tenant, hundreds of millions of notifications/day across four channels, a mix of transactional (2FA, order shipped) and marketing traffic, and a hard requirement that a user is never double-notified for one event. Estimate: 200M/day is ~2.3K/sec average with large spikes, so the pipeline must absorb bursts on a queue.",
              "**API:** `POST /notifications` with `{event_id, user_id, category, channel_hint, payload, idempotency_key}`, returning 202 after enqueue. Delivery-status webhooks feed back into tracking. **Data model:** `user_preferences(user_id, category, channels_enabled, quiet_hours, digest_pref)`, `device_tokens`, a `dedup` store (Redis, key = idempotency_key, TTL), and a `delivery_log(notification_id, channel, provider, status, timestamps)`.",
              "**High-level design:** the ingestion API validates and pushes to Kafka, returning fast. Workers consume and run the pipeline: check the dedup store for the idempotency key (skip if already sent), apply the preference/eligibility filter (opt-out, channel enabled, quiet hours defer, digest batching), render channel-specific content, then enqueue onto per-channel priority lanes. Channel adapters (APNs/FCM, Twilio, SES) dispatch with retry/backoff and failover to a backup provider, record the send in the dedup store and delivery log, and messages that exhaust retries land in a DLQ for replay.",
              "**Deep dive, idempotency:** because the pipeline is at-least-once (queues redeliver, workers crash mid-send), a retry would re-push without protection. The idempotency key checked against the dedup store before dispatch, plus recording success atomically after, makes the user experience effectively exactly-once. Priority lanes keep a 2FA code from queuing behind a marketing blast.",
              "Tradeoffs: quiet-hours deferral and digest batching trade immediacy for user respect and cost, applied only to low-priority categories. Failover trades a little latency for resilience when a provider degrades.",
              "Common wrong turn: no idempotency, so a retry double-sends a push; or calling provider SDKs directly from application code instead of behind adapters, making a new channel or a failover impossible.",
            ],
            rubric: [
              {
                name: "Async pipeline and isolation",
                weak: "Calls APNs, FCM, SMS, and email providers synchronously inside the request handler.",
                adequate:
                  "Buffers notifications on a single queue behind workers, without separating urgent codes from marketing blasts.",
                strong:
                  "Accepts requests onto Kafka, isolates critical transactional alerts from bulk traffic with per-channel priority lanes, and uses provider adapters with DLQs.",
              },
              {
                name: "Idempotency and deduplication",
                weak: "Treats queue delivery as exactly-once and has no protection against duplicate pushes on retry.",
                adequate:
                  "Mentions deduplication on retries, without naming the idempotency key store or check-before-dispatch step.",
                strong:
                  "Checks a TTL-backed dedup store keyed by idempotency_key before provider dispatch and records sends to prevent double notifications under at-least-once delivery.",
              },
              {
                name: "Preferences and resilience",
                weak: "Ignores opt-outs, quiet hours, and what happens when a third-party vendor degrades.",
                adequate:
                  "Checks user channel preferences before sending, without addressing quiet-hours deferral or vendor failover.",
                strong:
                  "Filters opt-outs, defers low-priority messages during quiet hours, batches digests, and fails over across backup SMS or email providers with exponential backoff.",
              },
            ],
          },
          practice: {
            id: "sd-l10-notification-system-practice",
            prompt:
              "Design the notification system for an incident-alerting product like PagerDuty, where an alert must reach an on-call engineer within seconds and escalate through push, then SMS, then a phone call if unacknowledged. Explain the escalation state machine, idempotency, and how you avoid both missed pages and alert storms.",
            thinkAbout: [
              "How does a durable, timer-driven escalation state machine work?",
              "Why does this system bias toward delivery over avoiding duplicates?",
              "How do alert grouping and dedup prevent an alert storm?",
            ],
            modelAnswerOutline: [
              "Assumptions: alerts are high-priority and low-volume relative to marketing, correctness is life-or-death for uptime, and the key mechanic is timed escalation with acknowledgment. Latency target: first notification within a couple of seconds.",
              "**Escalation state machine:** an alert creates an escalation instance with an ordered policy: push immediately, if no ACK within 60s send SMS, if no ACK within another 120s place a phone call (Twilio Voice), then escalate to the next person in the rotation. Model this as a durable state machine driven by a scheduler / delayed queue: each step schedules a 'check for ACK' timer; when the timer fires, if still unacknowledged, advance to the next channel. An ACK (from any channel, via a deep link or reply) transitions the alert to Acknowledged and cancels all pending timers.",
              "**Idempotency and correctness:** each escalation step has an idempotency key (alert_id + step) so a retried timer does not double-page the same step. Because a missed page is worse than a duplicate, dispatch uses at-least-once with dedup, biased toward delivering. Phone and SMS go through provider failover (a second voice/SMS vendor) because a single provider outage during an incident is unacceptable.",
              "**Avoiding alert storms:** dedupe and group alerts at ingestion so 500 alerts from one failing service become one incident with a count, not 500 pages (alert grouping / suppression). Apply a per-service rate limit and maintenance windows to suppress known-noisy sources. Deduplication keys on the alert fingerprint (service + check) collapse repeats.",
              "Tradeoffs: this system biases hard toward delivery over cost and over avoiding duplicates, the opposite of a marketing system, because a missed page causes an outage. Quiet hours do NOT apply to on-call pages. Common wrong turn: treating pages like best-effort marketing notifications (batching, quiet hours, fire-and-forget) instead of a durable, timed, acknowledged escalation with failover.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l10-m3",
      title: "Geo, Media & Collaboration",
      description:
        "Walk an interviewer through seven real-time, spatial, and collaboration case studies: ride matching, file sync, VOD streaming, collaborative editing, proximity search, WebRTC video conferencing, and local-first sync engines.",
      lessons: [
        {
          id: "sd-l10-ride-sharing",
          title: "Design a Ride-Sharing Service (Uber)",
          summary:
            "Matching moving drivers to riders: a spatial index instead of a scan, locations as in-memory overwrites, and one exclusive assignment.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["ride-sharing", "geospatial", "dispatch"],
          teach: {
            markdown: rideSharingTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-ride-sharing-apply",
            prompt:
              "Design ride matching that pairs a rider with the nearest available driver and tracks live locations at city scale.",
            thinkAbout: [
              "Which spatial index (geohash, quadtree, S2, H3) fits nearby queries?",
              "How do you handle high-frequency driver location writes?",
              "How does the matching/dispatch engine and trip state machine work?",
            ],
            modelAnswerOutline: [
              "Assume a large city with roughly 100k active drivers, each sending a location every 4 seconds (about 25k location writes/sec), and tens of thousands of ride requests per hour with a p99 match latency target under 2 seconds. Three planes: a location ingest plane, a matching plane, and a durable trip plane.",
              "**Spatial index:** I choose **H3** (hexagonal cells): a driver's location maps to a cell id, and a rider query reads its own cell plus expanding neighbor rings until it collects enough candidates. Hexagons give uniform neighbor distance so ring expansion is even. I shard the index **by city/region** so each shard's write and query volume stays bounded, and keep it in **Redis (or a custom in-memory service)** treating each driver's location as an overwrite, not an append, since only the latest matters and durability is unnecessary for ephemeral positions.",
              "**Location writes:** 25k writes/sec is fine for an in-memory overwrite index. I do not persist every ping to a durable DB; that would be pointless write amplification. I only persist trip-relevant snapshots (pickup, drop-off, breadcrumb sampling for support/billing) to something like Cassandra.",
              "**Matching:** candidate generation via H3 ring query, then rank by **road-network ETA** (not straight-line distance), acceptance likelihood, and supply balance. Assignment must be **exclusive**: a conditional update on the driver's availability so only one match claims a driver, with a few-second offer TTL that returns unaccepted drivers to the pool. Surge multiplier is computed per cell from request/supply ratio.",
              "**The trip state machine** (requested -> matched -> arrived -> in-progress -> completed/canceled) lives in a strongly consistent store because it drives billing; state transitions are idempotent and event-sourced so a retry does not double-charge.",
              "Tradeoffs: in-memory index trades durability for speed (acceptable, positions are ephemeral); regional sharding trades cross-region flexibility for bounded load. Common wrong turn: a lat/lng bounding-box SQL scan, which is O(n) per query and cannot meet the latency target at this write and read rate.",
            ],
          },
          practice: {
            id: "sd-l10-ride-sharing-practice",
            prompt:
              "Design DoorDash-style dispatch where a single courier can carry multiple orders (batching) across a metro of 5 million people, and one dispatch decision must jointly consider restaurant prep time, courier location, and multiple in-flight deliveries. Explain how the matching objective and index differ from single-rider Uber matching.",
            thinkAbout: [
              "Why does the objective shift from nearest-driver to route optimization?",
              "Why deliberately delay assignment by 30-90 seconds?",
              "What does a prep-time model and per-stop route add over a single trip FSM?",
            ],
            modelAnswerOutline: [
              "Assumptions: a metro with tens of thousands of active couriers and hundreds of thousands of daily orders, where a courier may hold 2 to 3 orders and pickups happen at restaurants (clustered points), not arbitrary rider locations.",
              "**Same spatial index** (H3 cells, sharded by metro), but the **matching objective changes from nearest-driver to route optimization**. Instead of 'closest available courier,' dispatch solves a constrained assignment: minimize total delivery time and courier idle miles while respecting food-ready times and per-order lateness. This is effectively an online vehicle-routing problem, so I run a batch optimizer every few seconds per region rather than matching each order instantly. Delaying assignment by 30 to 90 seconds is deliberate: it lets the optimizer see more orders and batch two deliveries onto one courier heading the same direction.",
              "**Key additions over Uber:** (1) a **restaurant prep-time model** so a courier is dispatched to arrive when food is ready, not before (idle courier) or after (cold food); (2) a **batching engine** that groups orders with compatible routes and time windows; (3) each courier carries a small route (ordered list of pickups and drop-offs), so the state machine is per-stop, not a single trip. Courier live positions stay in the same in-memory H3 index, but candidate generation also filters by remaining capacity and current route detour cost.",
              "Tradeoffs: batching lowers cost per delivery and raises courier utilization but risks lateness on the first order, so the optimizer bounds added delay per order. Common wrong turn: greedily assigning each order to the nearest free courier the instant it arrives, which forbids batching and produces far worse total efficiency at metro scale.",
            ],
          },
        },
        {
          id: "sd-l10-file-sync",
          title: "Design a File Sync & Storage Service (Dropbox)",
          summary:
            "How content-defined chunking turns a one-byte edit in a 2GB file into a 4MB upload, and why a conflict keeps both copies instead of merging.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["file-sync", "chunking", "dedup"],
          teach: {
            markdown: fileSyncTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-file-sync-apply",
            prompt:
              "Design a service that syncs a user's files across devices, uploading only changed chunks and resolving conflicts.",
            thinkAbout: [
              "How does content-defined chunking + hashing enable dedup and delta sync?",
              "What does the metadata service track?",
              "How do you detect and resolve conflicts and keep versions?",
            ],
            modelAnswerOutline: [
              "Assumptions: hundreds of millions of files, files ranging from tiny docs to multi-GB videos, multiple devices per user syncing near-real-time, and a hard goal that a small edit costs proportionally small bandwidth.",
              "**API:** `commit(file_path, base_version, manifest[])` where manifest is the ordered chunk-hash list; `have_chunks(hashes[]) -> missing[]`; `put_chunk(hash, bytes)`; `list_changes(cursor) -> {changes, new_cursor}`. **Data model:** a metadata store (sharded SQL or a document DB) holds the file tree, and per file the current version plus manifest, and per device a sync cursor. A chunk store (S3-style, content-addressed by SHA-256) holds unique chunks once. A CDN fronts downloads.",
              "**Upload path:** the client runs **content-defined chunking** (Rabin rolling hash, ~4MB average) so an insert only rewrites the affected chunk, hashes each chunk, and calls `have_chunks` to learn which are missing. It uploads only missing chunks, then commits the new manifest with `base_version`. The server commits metadata **after** confirming chunks exist, so a manifest never dangles. Global dedup means a chunk uploaded by anyone is instantly 'have' for everyone (with per-user access still enforced at the metadata layer).",
              "**Conflict resolution:** `commit` is a conditional write on `base_version`. If the server has advanced, it is a conflict; the safe default is **keep both** (create a conflicted copy) and retain full version history, so no edit is lost. Text-specific merges are an optimization, not the default.",
              "**Sync protocol:** a filesystem watcher feeds an upload queue; a `list_changes(cursor)` long-poll feeds a download queue; the persisted cursor makes interrupted syncs resumable. Offline edits queue and reconcile on reconnect.",
              "Tradeoffs: CDC costs client CPU (hashing) to save bandwidth and storage, a good trade. Global dedup saves storage but needs careful access control so a hash guess cannot leak someone's file (the metadata ACL, not chunk possession, gates access). Common wrong turn: re-uploading whole files on any change, or trying to diff on the server before the client has sent its bytes.",
            ],
          },
          practice: {
            id: "sd-l10-file-sync-practice",
            prompt:
              "Design the sync layer for Google Drive / Dropbox handling a 500-person company sharing a 50GB folder of large binary assets (video, CAD files), where dozens of people may edit different files in that shared folder simultaneously. Explain how shared-folder sync and permissions change the design versus single-user sync.",
            thinkAbout: [
              "How does a per-namespace change log fan out one edit to 500 members?",
              "Why is chunk dedup an even bigger win for a shared binary folder?",
              "How do ACLs and removal interact with global dedup?",
            ],
            modelAnswerOutline: [
              "Assumptions: one shared namespace (a team folder) with ~500 members, 50GB of mostly large binaries, high concurrent edit activity across different files (rarely the same file), and a need for fast fan-out so member B sees member A's change within seconds.",
              "**Shared folders turn sync from per-user into per-namespace.** I model the shared folder as its own **namespace with its own change log** (a monotonic sequence of commits). Every member device holds a cursor into that log and pulls `list_changes(namespace, cursor)`, so a single edit fans out to all 500 members via their cursors rather than N independent copies. Because edits usually hit **different** files, per-file conditional writes on version handle correctness cleanly; genuine same-file conflicts still fall back to keep-both plus history.",
              "**Storage and dedup** are unchanged and pay off more here: chunk dedup means the 50GB is stored once, and a member who joins syncs by pulling manifests and only the chunks they lack. Large binaries (video, CAD) get big average chunk sizes and parallel multi-connection chunk transfer.",
              "**Permissions are the new hard part.** ACLs live at the namespace and can be scoped per subfolder. When someone is removed, their device's next `list_changes` must be rejected and its local cached chunks are no longer refreshable; sensitive setups additionally re-key. The metadata layer, not chunk possession, is the access gate, so global dedup is safe.",
              "**Fan-out scale:** a naive design that pushes every change to every member synchronously would thrash; instead members long-poll their cursor and the server batches notifications. Tradeoffs: a per-namespace log centralizes ordering (simple, consistent) but makes a hyper-active folder a hotspot, mitigated by sharding logs per subtree. Common wrong turn: treating a shared folder as N private copies, which multiplies storage and loses a single consistent ordering of who-changed-what.",
            ],
          },
        },
        {
          id: "sd-l10-video-streaming",
          title: "Design Video Streaming / VOD (YouTube/Netflix)",
          summary:
            "Transcoding runs once at upload, so a viral title is a read spike absorbed at the edge rather than a reason to scale the encoder fleet.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["video-streaming", "transcoding", "cdn"],
          teach: {
            markdown: videoStreamingTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-video-streaming-apply",
            prompt:
              "Design upload-to-playback for user videos including transcoding, storage, and adaptive streaming to a global audience.",
            thinkAbout: [
              "How does the async transcoding pipeline produce an ABR ladder?",
              "How does the CDN offload origin, and what is cached?",
              "How do you tier storage for popular vs cold content?",
            ],
            modelAnswerOutline: [
              "Assumptions: user-generated video (YouTube-like), hundreds of hours uploaded per minute, a global audience, playback start under ~2s, and read traffic orders of magnitude above write.",
              "**API:** `initiate_upload` (multipart) -> raw bytes to S3; on completion emit a `video.uploaded` event. Playback: `GET /manifest/{videoId}` returns the HLS/DASH manifest; players then `GET` immutable segment URLs from the CDN.",
              "**Ingest pipeline:** raw upload to **S3**, which enqueues a transcode job on **Kafka/SQS**. A **worker pool** splits the video into segments and transcodes in parallel into an **ABR ladder** (240p through 4K, H.264 plus AV1/VP9 for efficiency), cutting each rendition into 4s segments and writing a manifest. Jobs are idempotent and retryable; a failed segment re-transcodes without redoing the whole video. Status flows back so the UI shows 'processing' until ready.",
              "**Storage and delivery:** segments and manifests live in object storage as the **origin**, fronted by a **CDN**. Because segments are immutable, they cache with long TTLs; the cache key is the segment URL. New/cold content misses to origin, hot content is served entirely from edge. Netflix-style, the biggest players push caches into ISPs (Open Connect) to cut transit cost.",
              "**Adaptive streaming:** the **client** measures bandwidth and buffer and picks the next segment's bitrate from the manifest, stepping down on congestion and up on recovery, with no server session state. **Storage tiering:** hot titles stay on fast storage and many edges; cold catalog tiers to S3-IA/Glacier and fewer edges, re-warmed on demand. Thumbnails/preview frames are generated during transcode and cached as static assets.",
              "Separation of concerns: metadata and recommendations are a distinct serving path from delivery. Tradeoffs: bigger ABR ladders and more codecs improve quality-per-byte and device reach but multiply transcode compute and storage. Common wrong turn: serving video straight from origin with no CDN (saturates egress on the first viral video), or scaling transcoding to absorb a watch spike (that is a cached-read problem, not a compute one).",
            ],
          },
          practice: {
            id: "sd-l10-video-streaming-practice",
            prompt:
              "Design live streaming for a Super Bowl-scale event: 30 million concurrent viewers watching the same live feed with under 10 seconds of glass-to-glass latency. Explain how live differs from the VOD design above.",
            thinkAbout: [
              "Why is transcoding now real-time and continuous, not a one-shot batch?",
              "How does multi-tier CDN request coalescing survive 30M viewers of the same segment?",
              "Why is segment duration a direct latency knob?",
            ],
            modelAnswerOutline: [
              "Assumptions: a single live source, up to 30M concurrent viewers globally, a latency budget of roughly 5 to 10 seconds (low-latency HLS/DASH), and a hard requirement that one hot moment does not melt the origin.",
              "**Live inverts the timing of VOD:** transcoding is **real-time and continuous**, not a one-shot batch. The encoder ingests the live feed (via RTMP/SRT), transcodes it on the fly into an ABR ladder, and publishes short segments continuously, rewriting a rolling manifest that lists only the last few segments. Segment duration is a direct latency knob: 2s segments cut latency but raise request rate; low-latency HLS uses partial segments/chunked transfer to push latency toward a few seconds.",
              "**The delivery challenge** is that everyone wants the same newest segment at the same instant, so the CDN's job is request coalescing at massive fan-out: 30M requests for segment N collapse to one origin fetch per edge tier. Use a multi-tier CDN (edge -> mid-tier shield -> origin) so origin sees a handful of requests per segment regardless of viewer count. Pre-provision and pre-warm capacity; live events are scheduled, so you scale ahead rather than react.",
              "**Differences from VOD:** (1) no complete file exists, so no random seek beyond the DVR window and manifests are rolling, not static; (2) transcoding capacity must be reserved live and cannot fall behind; (3) latency, not just throughput, is a primary SLO; (4) a redundant encoder path and instant failover matter because you cannot re-run a live moment.",
              "Tradeoffs: shorter segments and low-latency modes cut delay but increase request volume and reduce coalescing efficiency, so you balance latency against origin protection. Common wrong turn: reusing the VOD assumption that content is fully transcoded and cacheable ahead of time, which is impossible when the segment being requested was encoded one second ago.",
            ],
          },
        },
        {
          id: "sd-l10-collaborative-editor",
          title: "Design a Collaborative Editor (Google Docs)",
          summary:
            "OT versus CRDTs for concurrent editing: what a central sequencer buys, what it costs you offline, and why last-write-wins is disqualifying.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["collaborative-editor", "crdt", "ot"],
          teach: {
            markdown: collaborativeEditorTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-collaborative-editor-apply",
            prompt:
              "Design a document that multiple users edit simultaneously with all edits converging and cursors shown live.",
            thinkAbout: [
              "What is the OT vs CRDT tradeoff for convergence and intention preservation?",
              "How do you broadcast presence and cursors in real time?",
              "How do you persist and replay edits and handle offline reconnection?",
            ],
            modelAnswerOutline: [
              "Assumptions: documents edited by up to a few dozen concurrent users, thousands of documents active at once, a hard requirement that no concurrent edit is lost and all replicas converge, and live cursors/presence.",
              "**Concurrency model:** I choose **server-ordered OT** for a server-backed product (Google Docs' approach). Edits are operations (`insert(pos, text)`, `delete(range)`); the server imposes a single canonical order and **transforms** each incoming op against the ops applied since the client's known version, so indices adjust and intent is preserved. I name CRDTs (per-character unique ids, commutative merge) as the alternative I would pick for an offline-first or P2P product, since they converge without a central sequencer at the cost of per-character metadata and tombstone GC.",
              "**Transport:** a persistent **WebSocket** from each client to a per-document collaboration server. Two channels: a reliable, ordered channel for document ops (each ack'd with a version number), and a lossy, ephemeral channel for **presence** (cursor position, selection, who is online), broadcast frequently and never persisted.",
              "**Persistence:** append every op to an **op log** and periodically write a **snapshot**. A joiner loads the latest snapshot plus the op tail rather than replaying from zero. Undo/redo and version history derive from the op log.",
              "**Reconnection/offline:** the client tracks its last-acknowledged version. On reconnect it sends queued local ops and pulls the ops it missed by version; the server transforms its queued ops against the missed history so it converges. This is the case LWW cannot handle.",
              "**Scaling and access:** route all editors of a document to one server via **consistent hashing on document id** so ordering is coherent; different docs shard horizontally. ACLs (view/comment/edit) are checked at connect and per op. Tradeoffs: OT is lean and proven but the transform functions are subtle and centralize ordering; CRDTs decentralize at a metadata cost. Common wrong turn: last-write-wins on the whole document, which silently discards concurrent edits.",
            ],
          },
          practice: {
            id: "sd-l10-collaborative-editor-practice",
            prompt:
              "Design the collaboration engine for Figma, where the shared document is not text but a tree of graphical objects (frames, shapes, layers with properties), edited by dozens of designers in real time. Explain why Figma chose a CRDT-style model and how editing a property tree differs from editing a text string.",
            thinkAbout: [
              "Why does a tree of typed-property objects favor CRDT registers over text OT?",
              "How do LWW-registers per property and ordered-list CRDTs converge?",
              "Why is losing one concurrent property edit acceptable for design tooling?",
            ],
            modelAnswerOutline: [
              "Assumptions: a design file is a tree of objects (frames containing shapes, each with properties like position, size, fill, and a parent/child and z-order), edited by dozens of designers concurrently, with live multiplayer cursors and instant local feedback.",
              "**Figma uses a CRDT-style model** rather than text OT because the data is a **document tree of objects with typed properties**, not a linear character sequence. Each object has a stable globally-unique id, and each property is a last-writer-wins register keyed by that id: if two designers set the fill of the same shape concurrently, a LWW-register (ordered by a logical timestamp) deterministically picks one and both clients converge, and crucially they edited a **property**, not overlapping text, so the loss is acceptable and bounded. Different objects and different properties never conflict, the common case, so most concurrent edits merge with zero contention.",
              "**The tree structure adds ordering and parenting** concerns absent in text: children under a parent and z-order are modeled as CRDT-ordered lists (fractional indexing between neighbors) so concurrent inserts/reorders converge without index rewrites. Object creation, deletion, and reparenting are operations on the tree; deletion leaves a tombstone so a concurrent edit to a just-deleted object resolves deterministically.",
              "**Architecture:** a server holds the authoritative document and relays operations; clients apply locally first for instant feedback (optimistic) and reconcile via the CRDT merge, so latency feels zero. Presence (multiplayer cursors, selection) is ephemeral and broadcast separately.",
              "**Why not text OT:** OT's transform functions are defined for sequence insert/delete and become very hard to generalize to a rich object tree with typed properties, whereas per-object, per-property CRDT registers plus ordered-list CRDTs map naturally onto the data model. Tradeoffs: CRDT metadata per object and tombstones need periodic GC, and LWW-per-property silently drops one value on a genuine conflict, acceptable for design tooling but wrong for financial text. Common wrong turn: treating the design file as a serialized blob and doing whole-file LWW, which loses concurrent edits across unrelated objects.",
            ],
          },
        },
        {
          id: "sd-l10-yelp-nearby",
          title: "Design Yelp / Nearby Places (Proximity Search)",
          summary:
            "Nearby-places is Uber inverted: the points barely move, so you build a rebuildable search index and cache hard instead of chasing writes.",
          estimatedMinutes: 40,
          difficulty: "medium",
          skills: ["geospatial", "search", "caching", "case-study"],
          teach: {
            markdown: yelpNearbyTeach,
            estimatedMinutes: 15,
          },
          apply: {
            id: "sd-l10-yelp-nearby-apply",
            prompt:
              "Design Yelp's 'nearby places' feature: given a user location and filters, return ranked places within a radius, and justify your spatial index, ranking, and caching for a read-heavy, mostly-static dataset.",
            thinkAbout: [
              "How is this different from Uber matching, where points move every few seconds?",
              "How do you combine spatial filtering with attribute filters (open now, category, rating) and ranking?",
              "What is cacheable when the underlying place data barely changes?",
            ],
            modelAnswerOutline: [
              "Assumptions: tens of millions of mostly-static POIs, heavy read traffic (tens of thousands of QPS at peak), and queries like 'coffee within 2km, open now, sorted by rating and distance.' The defining fact is read-heavy and rarely-changing, the opposite of Uber's write-heavy moving points.",
              "**Because data barely changes, I precompute, denormalize, and cache** instead of optimizing location writes. Source of truth for places and reviews lives in a relational or document store; the query-serving layer is a **denormalized read model in Elasticsearch/OpenSearch**, which handles spatial filtering (`geo_distance` over cell-bucketed coordinates), attribute filters, and text in one query.",
              "**Query flow:** (1) candidate generation by spatial cell/radius; (2) filter by category, open-now (from stored hours plus current time), price, minimum rating; (3) rank by a blend of distance, rating, popularity (review count), and sponsored boost. Spatial index choice: geohash/S2/quadtree buckets so a radius query reads a cell plus neighbors; I lean on ES's native geo support rather than a bespoke in-memory index because, unlike Uber, this index is rebuildable and read-optimized, not volatile.",
              "**Caching (the core lever):** cache popular `(cell, filter)` result pages and place-detail pages in Redis with **generous TTLs** (minutes to hours) since data is stable, plus CDN edge caching for common result sets and all media. Invalidate on the rare place update rather than expiring aggressively. Scale reads with ES replicas and the CDN.",
              "**Write path:** new reviews/edits/places are low-rate; they update the source of truth, then an indexing pipeline updates the ES read model and invalidates affected caches. I deliberately do not build high-throughput write ingestion.",
              "Tradeoffs: denormalized read model plus caching trades slight staleness (a just-added review may take seconds to appear) for huge read scalability, the right trade here. Common wrong turn: modeling it like Uber with constant location writes and geofencing, over-engineering write throughput the workload never has.",
            ],
          },
          practice: {
            id: "sd-l10-yelp-nearby-practice",
            prompt:
              "Design the 'restaurants near you, open now, delivering to your address' search for a food-delivery app (Uber Eats scale) where, unlike Yelp, availability is genuinely dynamic: a restaurant can go offline, hit capacity, or stop delivering to your zone within minutes. Explain how you keep Yelp-style read caching while a slice of the data is now fast-changing.",
            thinkAbout: [
              "How do you split the data by velocity (static attributes vs live availability)?",
              "How does a real-time overlay stage keep the search itself cacheable?",
              "Why is putting availability into the ES index the wrong turn?",
            ],
            modelAnswerOutline: [
              "Assumptions: millions of restaurants, very high read QPS, but with **two data velocities**: static-ish attributes (location, menu, cuisine, base hours) that change rarely, and **fast-changing availability** (open/paused, at-capacity, current delivery radius, prep-time estimate) that changes every few minutes.",
              "**The core move is to split the data by velocity** and cache them differently. Static attributes go in the Yelp-style path: a denormalized Elasticsearch read model for spatial plus attribute plus text search, with popular `(cell, filter)` result pages cached at generous TTLs. This gives the candidate set cheaply.",
              "**Fast-changing availability goes in a separate low-latency store** (Redis) keyed by restaurant id, updated by the availability service on each state change with short TTLs (tens of seconds) or push updates. The query does a two-stage flow: ES returns spatial/attribute candidates (cacheable), then a **real-time overlay** joins the live availability from Redis to filter out paused/at-capacity restaurants and those not delivering to the user's zone, and to attach live prep-time. So the expensive spatial/text search stays cached and static, while only a cheap per-candidate availability lookup is real-time.",
              "**Delivery-zone filtering** adds a geospatial twist: each restaurant has a dynamic delivery polygon/radius, so 'delivers to me' is a point-in-polygon check against the user's address, evaluated in the overlay stage against current zones (which can shrink under load).",
              "Tradeoffs: splitting velocities keeps 90% of the work cached while a small, cheap slice is fresh, versus the naive alternative of dropping all caching because 'availability changes,' which would collapse under read load. The risk is a brief inconsistency (a restaurant paused 5 seconds ago may still show, then get filtered on tap), acceptable and far better than uncached search. Common wrong turn: putting fast-changing availability into the ES index and reindexing constantly, turning a read-optimized search index into a high-write hotspot, exactly the Uber-modeling mistake applied to the wrong field.",
            ],
          },
        },
        {
          id: "sd-l10-live-video-webrtc",
          title: "Design Live Video Conferencing (Zoom / Meet)",
          summary:
            "Keep calls under 150ms with WebRTC signaling, ICE/STUN/TURN traversal, SFU routing, simulcast bitrates, and regional SFU cascading.",
          estimatedMinutes: 18,
          difficulty: "hard",
          skills: ["webrtc", "sfu", "video-conferencing"],
          teach: {
            markdown: liveVideoWebrtcTeach,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l10-live-video-webrtc-apply",
            prompt:
              "Architect a Zoom-style live video conferencing service supporting 100-participant meetings globally with sub-150ms glass-to-glass audio latency and mixed network qualities.",
            thinkAbout: [
              "How do signaling, ICE, STUN, and TURN cooperate to get UDP media through home routers and corporate firewalls?",
              "Why does an SFU with simulcast or SVC beat both P2P mesh and a transcoding MCU?",
              "How does regional SFU cascading keep cross-continent meetings fast and cheap?",
            ],
            modelAnswerOutline: [
              "**Transport and latency budget:** run real-time media over UDP with SRTP/RTCP (never TCP HLS) to avoid head-of-line blocking and stay under 150ms mouth-to-ear latency, using FEC and selective NACK for packet loss while always prioritizing audio packets over video.",
              "**Signaling and NAT traversal:** use a stateless WebSocket signaling service backed by a room state store to exchange SDP offers/answers and ICE candidates. Provision global STUN servers for public NAT discovery and regional TURN relays (including TURN over TLS/443) for the ~15-20% of users behind symmetric NATs or strict corporate firewalls.",
              "**SFU + Simulcast/SVC:** route rooms through Selective Forwarding Units rather than P2P mesh (collapses above ~4 callers) or transcoding MCUs (high server CPU and latency). Publishers send 2-3 simulcast layers (or SVC VP9/AV1) so the SFU forwards 720p for active speakers, 180p for gallery thumbnails, and steps down congested receivers dynamically using TWCC bandwidth estimation.",
              "**Global scale via cascading:** place callers on their nearest regional SFU for low first-hop RTT and cascade only active tracks once over a private backbone between regional SFUs instead of sending 20 duplicate trans-oceanic streams. Track active speakers via RTP audio-level header extensions so the SFU forwards only the top N speaking video feeds in a 100-person room.",
            ],
            rubric: [
              {
                name: "Signaling and NAT traversal",
                weak: "Runs video over HTTP/TCP or assumes browsers connect directly without signaling, STUN, or TURN.",
                adequate:
                  "Names WebRTC signaling and STUN/TURN, without distinguishing direct UDP discovery from symmetric-NAT relay fallback.",
                strong:
                  "Separates WebSocket SDP/ICE signaling from UDP/SRTP media and explains how ICE probes host, STUN, and TLS-capable TURN relays.",
              },
              {
                name: "SFU topology and bitrate adaptation",
                weak: "Uses P2P mesh for 100 callers or relies on server-side MCU transcoding for every participant.",
                adequate:
                  "Picks an SFU to avoid server transcoding, without explaining how mixed bandwidth viewers get different resolutions.",
                strong:
                  "Chooses SFU routing with publisher simulcast or SVC layers, active-speaker filtering, and RTCP congestion feedback per receiver.",
              },
              {
                name: "Global scaling and cascading",
                weak: "Routes all international participants into one centralized media server in a single region.",
                adequate:
                  "Deploys regional SFUs closer to users, without explaining how a cross-region meeting shares streams.",
                strong:
                  "Connects users to nearest regional SFUs and cascades active tracks once across a private backbone to cut latency and egress.",
              },
            ],
          },
          practice: {
            id: "sd-l10-live-video-webrtc-practice",
            prompt:
              "Propose how to add true end-to-end encryption (E2EE) to an SFU-based 50-person video meeting using WebRTC Insertable Streams without breaking server-side active-speaker switching or simulcast layer selection.",
            thinkAbout: [
              "Why does standard DTLS-SRTP terminate at the SFU rather than end-to-end?",
              "Which RTP headers must remain readable to the SFU while encoded frame payloads stay encrypted?",
              "How do clients distribute and ratchet the shared meeting key when a participant joins or leaves?",
            ],
            modelAnswerOutline: [
              "**Two layers of encryption:** standard DTLS-SRTP still encrypts hop-by-hop between each client and the SFU, while **SFrame** via WebRTC Encoded Transform (Insertable Streams) adds an inner end-to-end encryption layer over the compressed video/audio frame payloads before packetization.",
              "**Preserving SFU routing:** keep RTP headers and header extensions (sequence numbers, timestamps, simulcast RID/MID, dependency descriptor for SVC, and audio-level extension if permitted or client-signaled active speaker) outside the inner SFrame ciphertext so the SFU can still drop/select spatial layers and route packets without decrypting pixels.",
              "**Group key management:** establish per-sender media keys distributed over an authenticated group key protocol (such as MLS or pairwise E2EE data channels) and ratchet keys immediately on every join (backward secrecy) and leave (forward secrecy) so evicted participants cannot decrypt subsequent frames.",
              "**Tradeoffs:** server-side cloud recording, server-side SIP dial-in, and server-side live transcription must either be disabled in E2EE rooms or run via an explicitly visible trusted participant endpoint (or attested TEE).",
            ],
          },
        },
        {
          id: "sd-l10-local-first-sync-engine",
          title: "Design a Local-First Sync Engine (Linear)",
          summary:
            "Deliver zero-latency UX with a local IndexedDB/SQLite store, optimistic mutations, monotonic delta logs, rebase conflict handling, and partial sync.",
          estimatedMinutes: 18,
          difficulty: "hard",
          skills: ["local-first", "sync-engine", "offline"],
          teach: {
            markdown: localFirstSyncEngineTeach,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l10-local-first-sync-engine-apply",
            prompt:
              "Architect a Linear-style local-first sync engine for an issue tracker supporting offline edits, instant UI updates, multi-device sync, and workspaces with 500K issues.",
            thinkAbout: [
              "How do the local database and persistent outbox give sub-16ms optimistic UX without losing edits on crash?",
              "How do monotonic server sequence numbers and client rebasing converge concurrent offline edits?",
              "Why does a 500K-issue workspace require partial sync snapshots and retention-window resync?",
            ],
            modelAnswerOutline: [
              "**Local store and outbox:** embed IndexedDB (web) or SQLite (desktop/mobile) as the primary UI read/write layer. Each user action atomically updates the local projection (sub-16ms UX) and appends a mutation carrying a client-generated UUID and base version to a persistent FIFO outbox drained in the background.",
              "**Monotonic delta log:** on the server, validate each incoming mutation, deduplicate by client UUID, commit to the authoritative DB, and assign a strictly monotonic per-workspace `sync_id` inside the same transaction. Emit a tiny WebSocket poke containing the latest `sync_id` so peers pull `GET /sync?since=last_sync_id` without re-fetching full state.",
              "**Conflict resolution and rebasing:** separate confirmed server state from unacknowledged outbox mutations. On pull, apply incoming server deltas to confirmed state, drop acknowledged UUIDs, and deterministically rebase remaining local edits on top. Use field-level LWW (server order or HLC) for scalar attributes so distinct fields merge cleanly, and embed a CRDT (Yjs) for collaborative rich-text descriptions.",
              "**Partial sync and bootstrap:** avoid downloading 500K archived issues on cold start. Serve a compressed bootstrap snapshot of active teams/sprints plus its delta tail, lazily subscribe to archived scopes on demand under an LRU budget, and return `RESYNC_REQUIRED` when a client returns offline past the delta-log retention window.",
            ],
            rubric: [
              {
                name: "Local store and optimistic outbox",
                weak: "Waits on REST responses before updating UI state or stores queued edits only in volatile React memory.",
                adequate:
                  "Uses IndexedDB or SQLite for local reads and optimistic updates, without specifying idempotent outbox retries or rollback.",
                strong:
                  "Writes optimistic projections and UUID-keyed outbox records atomically in IndexedDB/SQLite, handles server rejection rollbacks, and deduplicates retries.",
              },
              {
                name: "Delta protocol and conflict rebase",
                weak: "Re-downloads full JSON lists on reconnect or applies whole-object overwrites that clobber offline teammates.",
                adequate:
                  "Fetches incremental changes with a timestamp cursor, without addressing transaction ordering gaps or rebasing pending edits.",
                strong:
                  "Assigns transactional monotonic sync_id cursors, triggers pulls via WebSocket pokes, and rebases unacked local mutations using field-level LWW plus CRDT text.",
              },
              {
                name: "Partial bootstrap and retention limits",
                weak: "Syncs all 500K workspace issues onto every browser tab on login with no eviction policy.",
                adequate:
                  "Mentions paginating initial data load, without defining scoped sync subscriptions or stale-cursor recovery.",
                strong:
                  "Bootstraps from a compact active-scope snapshot plus delta tail, loads cold scopes lazily with LRU eviction, and forces snapshot resync after log retention expiry.",
              },
            ],
          },
          practice: {
            id: "sd-l10-local-first-sync-engine-practice",
            prompt:
              "Specify how to enforce fine-grained permission revocation in a local-first sync engine when a user is removed from a confidential team while their laptop is offline and later reconnects.",
            thinkAbout: [
              "Why is filtering only future outgoing deltas insufficient when the removed user already holds local rows?",
              "How should the server signal which locally cached team records must be purged on reconnect?",
              "What happens to offline outbox mutations targeting the confidential team that the user queued before reconnecting?",
            ],
            modelAnswerOutline: [
              "**Permission epoch + scope tombstones:** include membership/ACL changes as high-priority events in the user's sync stream. When the laptop reconnects with `since=last_sync_id`, the sync API detects the revoked team scope and emits an explicit `SCOPE_REVOKED(team_id)` directive rather than silently stopping future deltas.",
              "**Local purge:** upon receiving `SCOPE_REVOKED`, the client sync engine atomically deletes all rows belonging to that team scope from IndexedDB/SQLite and clears derived search indexes so previously cached confidential issues disappear immediately.",
              "**Rejecting stale offline mutations:** every queued outbox mutation targeting `team_id` fails authorization on the server with a permanent `403 FORBIDDEN` code; the sync client drops those mutations permanently (never retrying forever), rolls back their optimistic previews, and notifies the user that their access changed.",
              "**Honest threat-model boundary:** acknowledge that until the offline laptop reconnects (or if the user inspects raw disk bytes before wiping), local-first storage cannot erase bytes remotely without network contact; enterprise deployments pair scope revocation with short-lived device keys and OS disk encryption.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l10-m4",
      title: "Storage & Infrastructure Systems",
      description:
        "Run the infrastructure 'design X' interviews that sit under almost every product: a distributed cache, a key-value store, an object store, a Kafka-style log, a job scheduler, a coordination service, a code sandbox, and a webhook delivery system, reasoning from durability and consistency guarantees down to the one hard correctness detail each problem is really testing.",
      lessons: [
        {
          id: "sd-l10-distributed-cache",
          title: "Design a Distributed Cache (Redis-like)",
          summary:
            "Consistent hashing with virtual nodes solves placement, and a hot key and a cache stampede each need a fix that placement cannot give.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["distributed-cache", "consistent-hashing", "eviction"],
          teach: { markdown: distributedCacheTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-distributed-cache-apply",
            prompt:
              "Design a distributed in-memory cache with consistent hashing, replication, and an eviction policy for a read-heavy service.",
            thinkAbout: [
              "How do consistent hashing and virtual nodes distribute keys?",
              "Which eviction policy and cache pattern fit?",
              "How do you handle stampede and hot keys?",
            ],
            modelAnswerOutline: [
              "Assumptions: a read-heavy service (say 90:10 read:write), millions of keys, values from bytes to a few KB, sub-millisecond p99 lookup target, and the cache is allowed to lose data on crash because the database is the source of truth.",
              "**Placement:** map keys and nodes onto a consistent hashing ring, with 150 virtual nodes per physical node so load is even and node loss spreads across survivors. A client library (or a proxy like Twemproxy or the Redis Cluster smart client) hashes the key and routes directly to the owning node, so there is no central bottleneck. Adding capacity moves only about 1/N of keys.",
              "**Eviction:** LRU with sampled approximation (evict the oldest of a small random sample) for O(1) writes, plus a TTL on every entry so stale data self-expires. If the workload is a stable popular set, switch to LFU so a burst of one-off reads does not evict the hot working set.",
              "**Pattern:** cache-aside. The app reads the cache, and on a miss reads the DB and populates the cache with a jittered TTL. Writes update the DB and either delete or update the cache key, so we never serve a value we know is stale.",
              "**Replication and failover:** each shard is a primary with one async replica. On primary failure, cluster gossip or a sentinel promotes the replica, accepting a sub-second window of possibly lost recent writes, which is fine because the DB is authoritative.",
              "**Stampede protection:** request coalescing so only one request per key fetches from the DB while others wait, plus randomized TTL jitter so popular keys do not all expire in the same second. **Hot keys:** detect via per-key request counters, then replicate the hot entry to several nodes and have clients read a random replica, or push a tiny local LRU into each app process. Common wrong turn: hash-mod-N sharding, which reshuffles nearly all keys and stampedes the DB whenever the fleet size changes.",
            ],
          },
          practice: {
            id: "sd-l10-distributed-cache-practice",
            prompt:
              "Design the caching tier for Twitter's home timeline reads, where a celebrity tweet from an account with 100M followers triggers a read fan-out spike, sustained reads run at 300K QPS globally, and a single trending key can attract 500K reads/sec.",
            thinkAbout: [
              "Why does a multi-tier cache (in-process + Redis cluster) matter for a trending key?",
              "How does hot-entry replication give N times serving capacity for one key?",
              "Why is fan-out-on-read for celebrities the core insight?",
            ],
            modelAnswerOutline: [
              "Assumptions: reads dominate massively, the working set is billions of small objects (tweet blobs, timeline id lists), latency budget is a few milliseconds, and traffic is bursty around trending content.",
              "**Topology: a multi-tier cache.** Tier 1 is a small in-process LRU in each application server holding the hottest few thousand keys, which absorbs the trending-key spike before it ever leaves the box. Tier 2 is a large sharded Redis cluster placed by consistent hashing with virtual nodes, replicated per region. A trending key at 500K reads/sec would melt one Redis node, so we explicitly replicate hot entries across N nodes and have clients read a random replica, giving N times the serving capacity for that key. The in-process tier means most of those 500K reads never reach Redis at all.",
              "**Fan-out choice:** for normal users we precompute and cache the timeline id list (fan-out on write). For celebrities with 100M followers, fan-out on write is catastrophic (one tweet writes 100M timelines), so we fan-out on read for their tweets: cache the celebrity's recent tweets as a hot key and merge them into each follower's timeline at read time. This hybrid is the core insight.",
              "**Stampede:** when a viral tweet's cache entry expires, coalesce so one request rebuilds it while others serve stale, and use TTL jitter across timeline keys.",
              "**Consistency:** timelines tolerate seconds of staleness, so async replication and cache-aside are fine; we optimize for availability and latency over freshness. Common wrong turn: treating a celebrity like a normal user (fan-out on write to 100M timelines) or letting a single trending key ride one Redis shard with no replication or local tier.",
            ],
          },
        },
        {
          id: "sd-l10-key-value-store",
          title: "Design a Key-Value Store (DynamoDB/Cassandra)",
          summary:
            "Why R plus W greater than N buys freshness and not linearizability, and where an LSM tree charges you back for its very fast writes.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["key-value-store", "quorum", "lsm"],
          teach: { markdown: keyValueStoreTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-key-value-store-apply",
            prompt:
              "Design a horizontally scalable KV store with tunable consistency and no single point of failure.",
            thinkAbout: [
              "How do consistent hashing and replication factor form the ring?",
              "How do R/W quorums give tunable consistency?",
              "How are conflicts resolved and replicas reconciled?",
            ],
            modelAnswerOutline: [
              "Assumptions: a multi-node cluster serving get/put on opaque keys, high write and read throughput, must survive node and rack failures with no coordinator SPOF, and callers want to trade consistency for latency per operation.",
              "**Partitioning:** consistent hashing ring with virtual nodes for even load. Replication factor N (default 3); each key lives on the N nodes clockwise from its hash (its preference list), ideally spread across racks or AZs. Any node can act as coordinator and forward to the preference list, so there is no single point of failure.",
              "**Tunable consistency:** expose W and R. A write acks after W replicas persist; a read gathers R responses and returns the newest. R + W > N guarantees the quorums overlap, so reads see the latest acknowledged write. Defaults N=3, W=2, R=2 tolerate one node down while staying fresh; a latency-sensitive path can drop to R=1, a durability-critical path can raise W=3.",
              "**Conflict resolution:** attach a version to each value. Vector clocks detect concurrent writes so we can surface siblings to the app or merge them; LWW by a hybrid logical clock is simpler but silently drops a write. Reconcile drifting replicas with read-repair on the read path and background anti-entropy using Merkle trees so only differing ranges sync.",
              "**Write path:** append to a commit log, update the memtable, flush to immutable SSTables, and compact in the background; a bloom filter per SSTable bounds read amplification. Availability: gossip for membership and failure detection, and hinted handoff so a temporary node outage does not block writes.",
              "Tradeoffs and the wrong turn: R + W > N gives read-your-writes freshness, not linearizability, because concurrent writes and sloppy quorums still allow anomalies; for true linearizable operations you need a consensus group (Raft) per partition, which costs latency. Claiming quorum overlap equals linearizability is the classic mistake.",
            ],
          },
          practice: {
            id: "sd-l10-key-value-store-practice",
            prompt:
              "Design the storage engine behind DynamoDB's single-digit-millisecond p99 for a shopping-cart workload at Amazon scale, where carts must never lose an item even during a network partition and traffic can spike 10x on Prime Day.",
            thinkAbout: [
              "Why choose AP (availability over consistency) for a cart?",
              "Why is last-write-wins a bug for carts, and what merges without loss?",
              "How do adaptive capacity and pre-warming survive a Prime Day spike?",
            ],
            modelAnswerOutline: [
              "Assumptions: billions of small cart items, extreme write availability required (a dropped 'add to cart' is lost revenue), p99 reads and writes in the low milliseconds, and correctness can be eventually resolved as long as no accepted write is ever lost.",
              "**Availability over consistency** (the original Dynamo motivation). Choose AP under partition. Writes are always accepted on the available replicas (W=1 or a sloppy quorum with hinted handoff), so a partition never blocks 'add to cart.' The cost is temporary divergence, which we resolve rather than prevent.",
              "**Conflict handling for carts:** model the cart as a set and resolve concurrent writes by merging, not by LWW. Vector clocks (or a CRDT set) let two partitioned writes each add a different item and then merge into the union on read, so nothing is lost. LWW here would be a bug because it would drop one of two concurrent additions. This merge-on-read is exactly why Dynamo chose vector clocks for carts.",
              "**Scale and hotspots:** partition by cart id with consistent hashing and adaptive capacity so a hot partition (a viral deal) can be split or given burst capacity, avoiding the throttling a fixed-partition scheme suffers on Prime Day. Pre-warm capacity ahead of the known spike.",
              "**Storage:** LSM engine for fast sequential writes, replicated across three AZs, with async cross-region replication (global tables) for locality. Read-repair and Merkle anti-entropy heal replicas after a partition ends.",
              "Latency: because reads can be R=1 against the nearest replica, p99 stays low; the occasional stale read is repaired and, for carts, a briefly stale read that merges to the union is acceptable. Common wrong turn: choosing strong consistency and blocking writes during a partition, trading revenue for a guarantee the cart does not need.",
            ],
          },
        },
        {
          id: "sd-l10-object-store-s3",
          title: "Design an Object Store (Amazon S3)",
          summary:
            "How erasure coding reaches eleven nines at 1.4x overhead instead of 3x, and why the metadata index is where read-after-write comes from.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["object-store", "erasure-coding", "durability"],
          teach: { markdown: objectStoreS3Teach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-object-store-s3-apply",
            prompt:
              "Design an object store offering 11-nines durability with multi-region replication and range reads.",
            thinkAbout: [
              "How do replication vs erasure coding trade durability against storage cost?",
              "How does the metadata/index service scale?",
              "What is the consistency model and how do multipart/range reads work?",
            ],
            modelAnswerOutline: [
              "Assumptions: trillions of objects from bytes to terabytes, 11 nines (99.999999999%) durability, high availability, flat bucket + key namespace, strong read-after-write for new writes, and cost matters at exabyte scale.",
              "**Data placement and durability:** erasure code each object with Reed-Solomon, say 10 data + 4 parity shards, spread across independent failure domains (disks, racks, AZs). Any 10 of 14 shards reconstruct the object, tolerating 4 concurrent losses at 40% overhead, far cheaper than 3-way replication's 200%. Small hot objects may use replication for read simplicity; large cold objects use wider erasure codes. Multi-region durability comes from async cross-region replication of both shards and metadata for buckets that opt in.",
              "**Metadata service:** a separately scaled, sharded, strongly consistent index mapping bucket + key to the shard map plus size, etag, version, and ACL. Partition by hash of bucket + key for even load, or range-partition for efficient prefix listing, and cache hot entries. This index, not the blob store, is the scaling and consistency bottleneck.",
              "**Consistency:** strong read-after-write. A PUT is acknowledged only after all shards are durable and the metadata commit is visible, so a subsequent GET always sees the new object. Versioning writes a new version rather than overwriting, and the index points at the latest.",
              "**Large objects and reads:** multipart upload splits a big object into parts uploaded in parallel with per-part retry, then a complete call assembles them. Range GET reads only the shards covering the requested byte range, enabling video seek and resumable downloads. **Durability maintenance:** checksum every shard on write, scrub periodically to catch bit rot, reconstruct lost shards from survivors, and rebalance on node changes. Lifecycle policies tier cold data.",
              "Tradeoffs and wrong turn: erasure coding trades CPU and degraded-read amplification for a roughly 2x storage saving over replication. Common wrong turn: full replication everywhere, which triples cost and still gives weaker fault tolerance than a 10 + 4 code, and forgetting that the metadata index, not the blobs, is the hard scaling problem.",
            ],
          },
          practice: {
            id: "sd-l10-object-store-s3-practice",
            prompt:
              "Design the storage backend for Dropbox, which stores deduplicated file blocks for hundreds of millions of users, must sync edits across a user's devices in seconds, and needs to keep storage cost low despite massive duplication of identical files across accounts.",
            thinkAbout: [
              "How does content-addressed block storage collapse cross-user duplication?",
              "How does a manifest plus block index enable seconds-fast delta sync?",
              "How does deletion become a garbage-collection problem?",
            ],
            modelAnswerOutline: [
              "Assumptions: hundreds of PB of user files, heavy cross-user and cross-version duplication (the same PDF or OS image stored by millions), fast multi-device sync, and cost pressure from duplication.",
              "**Content-addressed block storage:** split each file into fixed or content-defined chunks (say 4 MB blocks), hash each block (SHA-256), and store the block once under its hash. A file becomes a manifest: an ordered list of block hashes plus metadata. Because storage is keyed by content hash, two identical blocks anywhere collapse to one physical copy, the core cost win against duplication. New writes only upload blocks whose hashes the server does not already have.",
              "**Durability and placement:** store blocks in an erasure-coded object store (10 + 4 Reed-Solomon) across AZs for 11-nines durability at low overhead, with cross-region replication for the metadata that drives sync.",
              "**Metadata and sync:** a strongly consistent metadata service holds per-user file trees, manifests, and version history. Devices maintain a cursor and receive change notifications (long-poll or push) so an edit on one device produces a manifest delta that other devices pull in seconds, downloading only the changed blocks. Because blocks are immutable and content-addressed, sync is just 'fetch the blocks you are missing.'",
              "**Dedup safety:** guard against hash collisions (SHA-256 makes them astronomically unlikely) and handle privacy (per-user encryption complicates cross-user dedup, so real systems often dedup within a trust boundary). Deletion uses reference counting or garbage collection so a block is removed only when no manifest references it.",
              "Tradeoff: content-addressed dedup saves enormous storage but adds a metadata layer (block index, ref counts, manifests) and makes deletion a GC problem. Common wrong turn: storing whole files without chunking or dedup, which multiplies cost by the duplication factor and forces a full re-upload on every small edit.",
            ],
          },
        },
        {
          id: "sd-l10-message-queue",
          title: "Design a Message Queue / Streaming Log (Kafka)",
          summary:
            "Why exactly-once delivery is a lie, what idempotent consumers buy instead, and why partition count is both ordering unit and parallelism cap.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["message-queue", "kafka", "delivery-semantics"],
          teach: { markdown: messageQueueTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-message-queue-apply",
            prompt:
              "Design a durable, partitioned pub/sub log supporting at-least-once delivery and horizontal consumer scaling.",
            thinkAbout: [
              "What gives per-partition ordering and durability?",
              "How do consumer groups, offsets, and rebalancing scale reads?",
              "How do you make processing effectively-once?",
            ],
            modelAnswerOutline: [
              "Assumptions: many producers and consumers, high throughput (hundreds of thousands of messages/sec), messages must survive broker failure, ordering is required per key (per user or per entity) but not globally, and consumers process at varying speeds.",
              "**Log model:** topics split into partitions, each an append-only ordered sequence addressed by offset. Producers partition by key (hash of user id) so all messages for a key land in one partition and keep order; different partitions parallelize across brokers. Ordering is per partition, which I state explicitly as the constraint.",
              "**Durability:** replicate each partition with a leader and followers, track the in-sync replica set, and require acks=all so a message is acknowledged only after all ISR replicas hold it. On leader failure, elect an ISR follower. Retain by time or size, or compact for changelog topics.",
              "**Delivery:** at-least-once. The consumer processes a message and only then commits its offset, so a crash mid-processing causes reprocessing, not loss. Committing before processing would be at-most-once.",
              "**Effectively-once processing:** because at-least-once yields duplicates, make consumers idempotent (attach a stable message id and dedupe, or make the side effect naturally idempotent). For the produce side, use idempotent producers (producer id plus sequence number) so broker-level retries do not create duplicate appends, and transactional writes to tie processing output and offset commit into one atomic step. This is exactly-once processing, not exactly-once delivery.",
              "**Consumer scaling:** consumer groups assign each partition to one consumer, so throughput scales with partition count; add partitions and consumers together. On membership change the group rebalances. Backpressure is automatic (a slow consumer just lags), and a repeatedly failing message goes to a dead-letter topic after N retries. Common wrong turn: claiming exactly-once delivery; the honest answer is at-least-once delivery plus idempotent consumers.",
            ],
          },
          practice: {
            id: "sd-l10-message-queue-practice",
            prompt:
              "Design the event backbone for Uber, which ingests millions of GPS and trip events per second, must keep each driver's event stream strictly ordered, feeds both a real-time dispatch system (needs the freshest event) and a nightly billing batch (needs completeness), and cannot lose a payment-relevant event.",
            thinkAbout: [
              "How does partitioning by driver id give per-driver order at millions/sec?",
              "Why does one durable log serve both a real-time and a batch reader?",
              "How do you keep payment events lossless and exactly-once for billing?",
            ],
            modelAnswerOutline: [
              "Assumptions: millions of events/sec, per-driver ordering required, two very different consumers (low-latency dispatch and exhaustive batch), and payment events must be durable with no loss.",
              "**Partitioning for ordering:** partition by driver id so every event for a driver is ordered within one partition; use thousands of partitions to reach millions of events/sec, since throughput scales with partition count. Global order is neither needed nor affordable.",
              "**Durability for money:** for payment-relevant topics use acks=all with a replication factor of 3 across AZs, so no acknowledged event is lost even if a broker and its rack fail. Producers are idempotent so retries do not double-emit a fare event.",
              "**Two consumers, one log** (why a log beats a plain queue): the dispatch service is a consumer group reading the tail with low latency, committing offsets frequently, tolerating reprocessing because its actions are idempotent. The billing batch is a separate consumer group that reads the same partitions from an earlier offset each night, getting completeness because retention holds several days of events. The log's replayability lets one durable stream serve both readers without duplicating ingestion.",
              "**Exactly-once for billing:** billing dedupes on event id and uses transactional consume-process-produce so a fare is counted once even under at-least-once redelivery. Dispatch stays at-least-once with idempotent effects. **Late/out-of-order data:** the stream processor uses event-time windows with a watermark so a late GPS point still lands in the right minute.",
              "Tradeoff and wrong turn: high partition count buys throughput and per-driver order at the cost of more consumer coordination and rebalancing. Common wrong turn: using a traditional queue that deletes a message once consumed (cannot serve both real-time and replay-for-billing readers), or acks=1 on payment events and losing a fare when a leader dies.",
            ],
          },
        },
        {
          id: "sd-l10-job-scheduler",
          title: "Design a Distributed Job Scheduler / Cron",
          summary:
            "A lease makes a crashed worker's job retry rather than duplicate, and a fencing token handles the case a lease cannot: a worker that wakes up.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["job-scheduler", "leasing", "idempotency"],
          teach: { markdown: jobSchedulerTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-job-scheduler-apply",
            prompt:
              "Design a scheduler that fires each job at its scheduled time exactly once, even if worker machines crash mid-run.",
            thinkAbout: [
              "How do you index and poll for due jobs efficiently?",
              "How do leasing and visibility timeouts make a crashed job retry, not duplicate?",
              "How do you handle clock skew, missed windows, and recurring jobs?",
            ],
            modelAnswerOutline: [
              "Assumptions: millions of scheduled jobs, one-off and recurring, worker crashes and pauses are normal, jobs have side effects that must not run twice, and second-level firing precision is acceptable.",
              "**Storage and due query:** store jobs with a `next_run_at` timestamp and a status, indexed on `next_run_at`, or time-bucketed by minute. A poller queries jobs due now (`next_run_at <= now AND status = pending`) and dispatches them. Shard jobs across buckets or partitions so many pollers run in parallel.",
              "**Single-execution via leasing:** a worker claims a job with an atomic compare-and-set that flips status pending -> running, sets `locked_by` and `lease_expires_at = now + T`, and increments a fencing token. Only one worker wins the CAS. If that worker crashes, the lease expires and another worker re-claims it: the job is retried, not duplicated.",
              "**Paused-worker defense:** a worker that pauses past its lease can wake up and try to run or complete a job a second worker already took. Prevent the double effect with fencing tokens: every downstream write carries the lease's token, and the target rejects any token lower than the highest it has seen, fencing off the stale worker.",
              "**Effectively-once:** because execution is at-least-once, give each run an idempotency key and have the job's side effect dedupe on it, so a retried or double-run job produces exactly one effect. **Clock skew and misfires:** rely on the database clock or logical ordering, not a worker's local clock, and define a misfire policy for windows missed during downtime (catch up, or skip to next). For recurring jobs, on completion compute the next run time.",
              "Tradeoffs and wrong turn: leasing plus fencing plus idempotency gives effectively-once at the cost of extra coordination and a token check on the downstream. Common wrong turn: a naive lock with no fencing (a paused worker resumes and double-runs), or committing the job as done before the side effect succeeds (loses the run on a crash).",
            ],
          },
          practice: {
            id: "sd-l10-job-scheduler-practice",
            prompt:
              "Design the scheduling system behind Uber's or DoorDash's scheduled orders, where a customer schedules delivery for 7:00pm, the job must fire within a few seconds of its time, tens of millions of jobs may be due in the same dinner-rush minute, and a fired job kicks off a payment and a driver dispatch that must never double-fire.",
            thinkAbout: [
              "How do you drain tens of millions of jobs due in the same minute?",
              "How does an in-memory timer wheel give second-level precision with a durable backstop?",
              "How do idempotency keys and fencing keep payment and dispatch exactly-once?",
            ],
            modelAnswerOutline: [
              "Assumptions: tens of millions of jobs, sharp spikes where many jobs share the same minute, few-second firing precision, and each firing triggers a payment and a dispatch that must be exactly-once in effect.",
              "**Handling the thundering minute:** if millions of jobs are due at 7:00:00 a single poller cannot dispatch them in a few seconds. Shard the time index into many buckets (hash the job id into 1024 sub-buckets per second) and run a pool of pollers, each owning a slice, so dispatch parallelizes. Pre-load the upcoming minute into an in-memory timer wheel on each scheduler shard so firing is precise to the second rather than bounded by DB poll latency, with the database as the durable backstop for recovery.",
              "**Exactly-once effect on payment and dispatch:** the firing itself is at-least-once (lease expiry retries a crashed firing), so both downstream actions must be idempotent. The payment uses an idempotency key derived from the job id so a retried firing does not double-charge. Dispatch is guarded the same way, and a fencing token on the lease stops a paused scheduler from firing a job a second scheduler already fired.",
              "**Durability and recovery:** jobs persist in a replicated store; a scheduler shard that dies has its buckets reassigned and the new owner reloads pending jobs from the DB into its timer wheel, so no scheduled order is lost. Leases with visibility timeouts ensure a crashed firing is retried by another shard.",
              "Precision vs load tradeoff: the in-memory timer wheel gives second-level precision but must be rebuilt from the durable store on failover, and sharding by job id spreads the rush but requires rebalancing when shards change. Common wrong turn: a single DB-polling loop for the whole fleet (it cannot drain a 10M-job minute in seconds) or firing payment and dispatch without idempotency keys (double-charges a customer whenever a firing is retried).",
            ],
          },
        },
        {
          id: "sd-l10-distributed-lock",
          title: "Design a Distributed Lock (ZooKeeper, etcd, Fencing)",
          summary:
            "Why a Redis SETNX lock is unsafe at any TTL, and what consensus-backed leases plus fencing tokens add that the naive version never had.",
          seoDescription:
            "A distributed lock on Redis SETNX with a TTL is unsafe at any value: a paused holder wakes still believing it holds it. A fencing token is what fixes that.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["coordination", "consensus", "distributed-systems", "case-study"],
          teach: { markdown: distributedLockTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-distributed-lock-apply",
            prompt:
              "Design a distributed lock and coordination service (in the spirit of ZooKeeper or etcd), and explain how leases, fencing tokens, and watches keep it safe from split-brain and stale lock holders.",
            thinkAbout: [
              "Why is a lock in Redis with a TTL not safe on its own, and what does a fencing token add?",
              "What happens when a lock holder pauses (a long GC) past its lease and then wakes up?",
              "How do clients get notified when a lock is released or a leader changes?",
            ],
            modelAnswerOutline: [
              "Assumptions: many clients need mutual exclusion, leader election, and shared config, and they must stay correct across process pauses (GC, preemption) and network partitions. Correctness beats availability during a partition.",
              "**Foundation:** put the lock state in a consensus-backed store (etcd with Raft, or ZooKeeper with Zab) rather than a single node. A write commits only on a majority quorum, so the state is linearizable and survives minority failure. Under a partition only the majority side can grant the lock; the minority side is unavailable rather than returning stale state, which prevents split-brain.",
              "**Leases and auto-release:** a client holds the lock through a session with a TTL, renewed by heartbeat. If it dies or partitions away it stops heartbeating, the lease expires, and the lock frees automatically (an ephemeral znode disappears, or an etcd lease lapses), so no permanent deadlock.",
              "**Why leases alone are not safe, and the fix:** a holder can pause past its lease, the lock is granted to a second client, and then the paused holder wakes up still thinking it holds the lock. The fix is a fencing token: each grant carries a monotonically increasing token (etcd revision, ZooKeeper zxid), every write to the protected resource carries it, and the resource rejects any token below the highest it has seen. This is why a Redis SETNX with a TTL and no fencing is the classic unsafe lock: single-node failover can double-grant, and the TTL hole double-runs.",
              "**Watches:** clients watch the lock or leader key and get a callback on release or change instead of polling, enabling millisecond failover. **Leader election:** candidates create ordered ephemeral keys; the lowest wins; each other candidate watches its predecessor so exactly one takes over on failure, avoiding a herd.",
              "Tradeoffs and wrong turn: consensus adds write latency (a quorum round trip) and makes the minority side unavailable under partition, the correct trade for a lock. Common wrong turn: a single Redis SETNX with a TTL and no fencing token, which under a failover or a GC pause lets two clients each believe they hold the lock.",
            ],
          },
          practice: {
            id: "sd-l10-distributed-lock-practice",
            prompt:
              "Design the leader-election and coordination layer for a database like CockroachDB or a Kafka-style cluster, where exactly one node must own a partition's writes at a time, a network partition must never let two nodes both accept writes to the same range (split-brain would corrupt data), and failover must complete in a few seconds.",
            thinkAbout: [
              "Why is per-range Raft the structural defense against split-brain?",
              "How is the consensus term itself the fencing token?",
              "How does randomized election timeout give fast failover without split votes?",
            ],
            modelAnswerOutline: [
              "Assumptions: a cluster of nodes, each data range must have exactly one write owner (leaseholder), split-brain would silently corrupt data and is unacceptable, and failover should be seconds, not minutes.",
              "**Per-range consensus:** each data range is its own Raft (or Multi-Paxos) group with a small replica set (typically 3 or 5). Writes go only to the elected leader (leaseholder), and a write commits only after a majority of replicas persist it. Because a majority is required, two nodes on opposite sides of a partition cannot both commit writes to the same range: only the side with a quorum makes progress, so split-brain is structurally impossible, not merely unlikely.",
              "**Leases with fencing:** the leaseholder holds a time-bounded lease (an epoch or term number that increases on every election). A partitioned old leader whose lease has expired cannot commit because it cannot reach a quorum, and any straggler write it attempts carries an old term that followers reject, which is fencing built into the consensus term. You do not bolt on a separate lock; the consensus term is the fencing token.",
              "**Fast failover:** replicas run heartbeat timers; when the leader stops heartbeating, a follower times out and starts an election for the next term, and with a majority vote it becomes leader in a couple of seconds. Pre-vote and randomized election timeouts avoid split-vote herds.",
              "**Coordination for cluster metadata:** cluster-wide config and membership live in a consensus store (etcd for Kubernetes control planes, or an internal Raft group), watched by nodes so they react to membership changes immediately.",
              "Tradeoff and wrong turn: requiring a majority quorum for every write and every election costs a round trip of latency and makes a range unavailable if it loses its quorum, the correct price for never corrupting data. Common wrong turn: electing a leader with a simple TTL lock and no term or quorum, so a partitioned old leader keeps accepting writes on the minority side and split-brains the range.",
            ],
          },
        },
        {
          id: "sd-l10-code-sandbox",
          title: "Design a Code Execution Sandbox / Online Judge",
          summary:
            "Choosing an isolation boundary for hostile code: a container shares the host kernel, a Firecracker microVM does not, and a pids limit stops fork bombs.",
          seoDescription:
            "A code execution sandbox turns on one decision, the isolation boundary: a container shares the host kernel, a microVM boots its own in roughly 125 ms.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["sandboxing", "security", "isolation", "case-study"],
          teach: { markdown: codeSandboxTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-code-sandbox-apply",
            prompt:
              "Design a code execution sandbox / online judge that runs untrusted user submissions safely at scale, and justify your isolation boundary, resource limits, queueing, and result streaming.",
            thinkAbout: [
              "What isolation boundary is strong enough to run hostile code, and what are the tradeoffs of each option?",
              "How do you bound CPU, memory, time, disk, and network so one submission cannot harm the host or others?",
              "How do you absorb bursty submissions and stream results back to the user?",
            ],
            modelAnswerOutline: [
              "Assumptions: users submit arbitrary code in many languages, some actively hostile (fork bombs, exfiltration, escape attempts), at spiky volume around contests, and we must protect the host and other users while giving fast feedback.",
              "**Isolation boundary (the core decision):** run each submission in a Firecracker microVM. It gives each run its own guest kernel and hardware-virtualization isolation, so a kernel exploit does not reach the host, yet it boots in roughly 125 ms. A hardened container (seccomp syscall whitelist, AppArmor, non-root, read-only FS, dropped capabilities) is the fallback where microVMs are unavailable. I explicitly reject a plain container as the security boundary because it shares the host kernel; gVisor is a middle option that intercepts syscalls in user space at some perf cost.",
              "**Resource limits:** cgroups cap CPU and memory with a hard OOM kill; a wall-clock plus CPU-time timeout kills infinite loops; a pids limit defeats fork bombs; disk quotas stop disk-fill; and networking is off by default or a strict egress allowlist to prevent exfiltration. Each submission runs in a fresh sandbox destroyed after the run, so nothing leaks between users.",
              "**Architecture:** a stateless API enqueues each submission onto a durable queue (SQS or Kafka) and returns a job id. A pool of sandboxed workers pulls jobs, runs each in a fresh microVM, and reports results. The queue absorbs contest bursts and lets workers autoscale on queue depth. A warm pool of pre-booted microVMs hides cold-start latency.",
              "**Result streaming:** stream stdout, stderr, and per-test progress over SSE or WebSocket, store the final verdict durably, and cap output size so a runaway print cannot exhaust memory. **Fairness and blast radius:** per-user rate limits and concurrency quotas, abuse monitoring, and the entire execution fleet in an isolated network segment with no path to production, treating each sandbox host as potentially compromised.",
              "Tradeoffs and wrong turn: microVMs cost a little more startup time and memory than containers, which the warm pool and far stronger isolation justify. Common wrong turn: running submissions in a shared container as root with network access and only a language-level timeout, which is trivially escapable and lets one job exfiltrate data or take down the host.",
            ],
          },
          practice: {
            id: "sd-l10-code-sandbox-practice",
            prompt:
              "Design the execution backend for a browser-based coding platform like Replit or CodeSandbox, where each user gets a long-lived interactive dev environment (not a one-shot judge), can install arbitrary packages and run a web server, thousands of environments run concurrently, and cost per idle environment must stay near zero.",
            thinkAbout: [
              "Why does a long-lived untrusted workload compound kernel-sharing risk?",
              "How does snapshot-and-resume make idle cost near zero?",
              "How do preview subdomains wake a paused environment on demand?",
            ],
            modelAnswerOutline: [
              "Assumptions: long-lived interactive sessions (not one-shot runs), users install packages and run servers, thousands concurrent, most idle at any moment, and idle cost must be minimal.",
              "**Isolation for long-lived untrusted workloads:** give each workspace its own microVM (Firecracker) or a strongly isolated container (gVisor or Kata), because the code is untrusted and long-running, so kernel-sharing risk compounds over time. Each environment gets its own filesystem and network namespace with an egress policy, so one user's server cannot reach another's or production.",
              "**Idle cost, the defining constraint:** since most environments are idle, do not keep a VM running per user. Snapshot idle environments to disk (Firecracker snapshotting, or pause-and-persist the container filesystem and memory) and free the compute. On the next request, resume from snapshot in a few hundred milliseconds. Pay for compute only while a user is active, and only cheap storage while idle, keeping idle cost near zero across thousands of environments.",
              "**Persistence:** the user's files live on a network volume or content-addressed store that outlives the compute, so resuming attaches the same filesystem. Installed packages persist in that volume.",
              "**Networking and web servers:** give each running environment a subdomain routed through a proxy (Envoy) that maps hostname to the live VM, spinning the VM up from snapshot on the first inbound request if it was paused, so preview URLs work without keeping every server warm. A scheduler bin-packs active VMs onto hosts and autoscales the host fleet on active count (not total count).",
              "Tradeoff and wrong turn: snapshot-resume adds a few hundred ms of wake latency and snapshot storage cost, far cheaper than running thousands of idle VMs. Common wrong turn: a warm VM per user (cost scales with total users, not active users, and bankrupts you at idle) or a shared container per user with no per-workspace network isolation.",
            ],
          },
        },
        {
          id: "sd-l10-webhook-delivery",
          title: "Design a Reliable Webhook Delivery System",
          summary:
            "Never call a customer's endpoint inline: persist, enqueue, retry with backoff, sign with HMAC, and let a stable event id handle duplicates.",
          estimatedMinutes: 40,
          difficulty: "medium",
          skills: ["messaging", "reliability", "api-design", "case-study"],
          teach: { markdown: webhookDeliveryTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-webhook-delivery-apply",
            prompt:
              "Design a reliable webhook delivery system that notifies customer endpoints of events, and justify your delivery guarantee, retry and backoff, signing, idempotency, ordering, and dead-letter handling.",
            thinkAbout: [
              "What delivery guarantee do you offer, and what does that require of the consumer?",
              "How do you retry a flaky or slow customer endpoint without amplifying load or blocking others?",
              "How do consumers verify authenticity and safely handle duplicates and out-of-order events?",
            ],
            modelAnswerOutline: [
              "Assumptions: we emit events (payment.succeeded and similar) to many customer-controlled HTTPS endpoints of widely varying reliability and speed, some down for hours, and we must not lose events or let one bad endpoint hurt others.",
              "**Delivery guarantee:** at-least-once. Persist every event durably, enqueue a delivery task, and mark it delivered only on a 2xx. A crash between send and record causes redelivery, so duplicates are possible. Exactly-once delivery to an external endpoint is not achievable, so I move idempotency to the consumer: every payload carries a stable, unique event id and I document that delivery is at-least-once so consumers dedupe on it.",
              "**Architecture:** delivery runs in a separate, queue-driven service, never inline from the event producer, so a slow customer endpoint cannot back up our core pipeline. Producers just persist and enqueue.",
              "**Retries and backoff:** on a non-2xx, timeout, or connection error, retry with exponential backoff plus jitter over a long window (seconds to minutes to hours, up to a day) with a capped attempt count, and a short per-attempt timeout so a hung endpoint does not tie up a worker. Backoff lets a down endpoint recover; jitter avoids a thundering herd.",
              "**Signing:** HMAC-SHA256 over the raw body plus a timestamp with a per-customer secret, sent in a header; the consumer recomputes to verify authenticity and rejects stale timestamps to block replay. Support secret rotation with an overlap window. **Ordering:** default to no global order for parallelism; where a tenant needs per-resource order, key delivery by resource id and deliver sequentially per key, as an opt-in.",
              "**Dead-letter and fairness:** after max attempts, move the event to a dead-letter store, alert, and expose a manual replay/redrive API. Isolate per tenant with per-tenant queues, concurrency and rate limits, per-endpoint timeouts, and circuit breakers so one slow or dead tenant cannot starve the fleet. Common wrong turn: delivering synchronously from the producer with a couple of quick retries, so a single slow customer endpoint stalls the whole event pipeline.",
            ],
          },
          practice: {
            id: "sd-l10-webhook-delivery-practice",
            prompt:
              "Design Stripe's webhook delivery at scale, where a single Black Friday can generate tens of thousands of events per second, a large merchant's endpoint may go down for two hours mid-event, and merchants across the world each need their events delivered fairly and in a verifiable, replayable way.",
            thinkAbout: [
              "How does persist-then-enqueue decouple a spike from delivery?",
              "How do per-tenant queues and circuit breakers keep one merchant's outage from hurting others?",
              "How do signing and a replay API support reconciliation after an outage?",
            ],
            modelAnswerOutline: [
              "Assumptions: tens of thousands of events/sec at peak, hundreds of thousands of merchant endpoints of varying reliability, a merchant may be down for hours, and delivery must be fair, verifiable, and replayable.",
              "**Ingest and persist:** write every event to a durable, replicated store first (the event is the source of truth), then enqueue a delivery task. This decouples the spike from delivery: a burst buffers in the queue rather than overwhelming delivery workers, which autoscale on queue depth.",
              "**Per-tenant fairness at scale:** partition delivery so no single merchant can monopolize the fleet. Use per-tenant queues or a fair scheduler with per-tenant concurrency caps, so a two-hour outage at one large merchant parks that merchant's events in its own lane (retrying with long backoff) without consuming the workers serving everyone else. A circuit breaker detects the sustained failure and backs off aggressively, probing occasionally, so we stop hammering the dead endpoint and free capacity.",
              "**Long outage handling:** retries continue with exponential backoff and jitter over a day-plus window, so when the merchant recovers after two hours their queued events drain in order of arrival. Because we persisted every event, nothing is lost during the outage. After the attempt cap, events dead-letter and the merchant can redrive them from a dashboard.",
              "**Verification and replay:** each payload is HMAC-SHA256 signed with the merchant's secret plus a timestamp, so merchants verify authenticity and reject replays, and secrets rotate with an overlap window. A replay API and an event log let merchants re-fetch or re-receive any past event, essential for reconciliation after an outage. Global fairness: run regional delivery pools close to merchants, all fed from the durable event store.",
              "Tradeoff and wrong turn: per-tenant isolation and long-window retries cost more queues and state but are the only way one merchant's outage does not degrade everyone. Common wrong turn: a single global queue with shared workers, where one large merchant's two-hour outage fills the workers with its retrying deliveries and delays every other merchant's Black Friday events.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l10-m5",
      title: "Commerce, Money & Analytics",
      description:
        "Run the correctness-critical and high-volume 'design X' interviews that separate senior candidates: a payment ledger that never loses money, a flash-sale system that never oversells, a web crawler at web scale, a metrics platform, a real-time ad-click aggregator, a leaderboard, and a microsecond order-matching engine. Each is a repeatable pattern you can name and defend under pressure.",
      lessons: [
        {
          id: "sd-l10-payment-ledger",
          title: "Design a Payment System & Ledger",
          summary:
            "Idempotency keys, an append-only double-entry ledger with derived balances, and a saga instead of a two-phase commit across a payment provider.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["payments", "ledger", "idempotency"],
          teach: { markdown: paymentLedgerTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-payment-ledger-apply",
            prompt:
              "Design a payment service that charges a user and credits a merchant with no double-charges and an auditable ledger.",
            thinkAbout: [
              "How do idempotency keys make charges safe under retries?",
              "Why a double-entry immutable ledger?",
              "How do you coordinate across payment provider, wallet, and orders?",
            ],
            modelAnswerOutline: [
              "Assumptions: peak ~10K payments/sec, external provider (Stripe/Adyen) does the card network work, we own the wallet/ledger and orders, correctness beats latency, full audit is required. Estimation: 10K/sec is small; the constraint is that every cent is accounted for.",
              "**API:** `POST /payments {idempotencyKey, userId, merchantId, amount, currency}`. The idempotency key is client-minted per intent and is the uniqueness contract. **Data model:** an append-only `ledger_entries(id, account_id, amount_signed, currency, txn_id, created_at)` where every `txn_id` has entries summing to zero (double-entry). Balances are `SUM(amount_signed)` per account, never a mutable column. A `payments(idempotency_key PK, status, provider_ref, ...)` table dedups requests.",
              "**Flow:** the API first does a conditional insert on the idempotency key; a duplicate returns the stored result with no side effect. A saga orchestrator then posts a pending ledger entry (funds reserved), calls the provider with the same idempotency key so the provider also dedups, and on success posts the settled double-entry pair (debit customer, credit merchant payable) and marks the order paid. On provider failure or timeout, it posts a compensating reversal and fails the payment. Workflow state is durable so a crash resumes.",
              "**Async and reconciliation:** provider webhooks are idempotent (dedup on event id) and drive final state for delayed settlements. A daily job sums ledger entries and reconciles against the provider settlement file; any mismatch pages on-call.",
              "Tradeoffs: strong consistency on the ledger (single-writer per account or serializable transactions) costs throughput but is required for balance correctness; we accept eventual consistency only on downstream read models. PCI scope is minimized by tokenizing cards at the provider. Common wrong turn: mutable `balance = balance - amount` updates with no ledger, which makes reconciliation and audit impossible and hides double-spend bugs, plus non-idempotent charge and webhook handlers.",
            ],
          },
          practice: {
            id: "sd-l10-payment-ledger-practice",
            prompt:
              "Design the ledger and money-movement core for Stripe-style multi-currency payouts, where a marketplace collects from buyers in 135 currencies, holds funds, deducts platform fees, and pays out to sellers on a rolling schedule, with an auditable trail that survives a full external audit.",
            thinkAbout: [
              "How do you model every party as accounts in one double-entry ledger?",
              "Why must each account be single-currency, and how is FX an explicit transaction?",
              "How do payouts and holds become balanced, auditable ledger events?",
            ],
            modelAnswerOutline: [
              "Assumptions: funds are held between capture and payout, fees split per transaction, FX (foreign exchange, swapping one currency for another) conversion happens at payout, regulators can demand a full trace of any dollar.",
              "**Model every party as accounts** in one double-entry ledger: a buyer funding account, a platform fee account, a seller payable account, and per-currency clearing accounts. A single purchase becomes a balanced set of entries: debit buyer funding, credit seller payable (minus fee), credit platform fee account, all in the transaction currency. Because entries are immutable and balanced, any dollar is traceable from capture to payout by following `txn_id` links, exactly what an audit needs.",
              "**Multi-currency:** never mix currencies in one account. Each account is single-currency, and FX is an explicit transaction that debits a source-currency clearing account and credits a target-currency clearing account at a recorded rate, so the conversion itself is an auditable, balanced ledger event rather than a hidden arithmetic step.",
              "**Payouts:** a scheduled job sums each seller's payable balance, applies holds/reserves for risk, creates a payout transaction (debit seller payable, credit an outbound clearing account), and hands it to the bank rail (ACH/SEPA/wire) with an idempotency key. The payout is pending until the rail confirms; a webhook settles or reverses it, and the ledger reflects each state transition as new entries, never edits.",
              "**Correctness at scale:** shard the ledger by account to parallelize writes while keeping each account single-writer for balance integrity, and enforce a database constraint or write-time check that every transaction's entries sum to zero per currency. Reconcile daily against each bank partner's statement.",
              "Common wrong turn: a single mutable multi-currency balance with fees subtracted inline: it cannot survive an audit, cannot represent in-flight FX, and silently drifts from the banks.",
            ],
          },
        },
        {
          id: "sd-l10-ecommerce-flash-sale",
          title: "Design E-Commerce Inventory / Flash Sale (Ticketmaster)",
          summary:
            "One atomic conditional decrement prevents oversell, holds with a TTL cover the cart window, and a waiting room bounds what reaches the counter.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["flash-sale", "inventory", "contention"],
          teach: { markdown: ecommerceFlashSaleTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-ecommerce-flash-sale-apply",
            prompt:
              "Design ticket/seat purchasing that never oversells a finite inventory during a flash sale with millions of concurrent buyers.",
            thinkAbout: [
              "How do you prevent oversell under massive concurrency?",
              "How do reservation holds with timeouts work?",
              "How does a waiting room shed and fairly admit spike traffic?",
            ],
            modelAnswerOutline: [
              "Assumptions: fixed inventory (e.g., 20,000 seats), up to 5M concurrent buyers at on-sale, individually addressable seats, payment happens after seat selection, oversell is unacceptable, some queueing latency is acceptable. Estimation: 5M arrivals in the first minute is ~80K arrivals/sec of pressure, but only ~20K seats exist, so admit buyers at a rate the inventory store can serve (~5K attempts/sec) and shed the rest.",
              "**API:** `POST /reserve {seatId, userId}` returns a hold token or 'unavailable'; `POST /checkout {holdToken, payment}` converts the hold to a sale. Both are behind a waiting-room admission gate. **Waiting room:** on arrival, users get a signed queue token and a position. An admission controller releases tokens at the backend's safe rate, FIFO for fairness with per-account limits and bot defenses. Only admitted tokens can call `/reserve`.",
              "**Oversell prevention:** each seat is a row/key with a state. Reservation is a single atomic conditional operation, `UPDATE seats SET state='held', hold_expires=now+10m, holder=? WHERE seat_id=? AND state='available'`, and we succeed only if one row changed. Equivalent Redis approach: a Lua script that atomically checks-and-sets seat state. There is no separate read step, so no race.",
              "**Holds:** a successful reserve sets a 10-minute TTL. Checkout within the window converts `held -> sold`. On expiry, a sweeper (plus a lazy check on read) atomically returns `held -> available`, bounding cart-hold leakage. **Checkout saga:** reserve -> charge (idempotent payment) -> mark sold -> issue ticket, with compensation (release seat) if payment fails.",
              "Tradeoffs: per-seat atomicity serializes contention on hot seats, which is fine because there are only so many seats; the waiting room protects the store from the crowd. We choose strong consistency on seat state over availability of the buy button under overload (we show a queue instead). Common wrong turn: reading availability into the app, deciding, then writing back (oversells under concurrency), and letting all traffic hit checkout directly with no waiting room.",
            ],
          },
          practice: {
            id: "sd-l10-ecommerce-flash-sale-practice",
            prompt:
              "Design the on-sale system for Taylor Swift tickets on Ticketmaster, where 14 million people queued for 2 million seats across dozens of venues, bots made up a large share of traffic, and the previous system melted down. Prioritize fairness, oversell-safety, and graceful degradation under 10x the expected load.",
            thinkAbout: [
              "Why does a randomized lottery beat pure FIFO against bots?",
              "How does adaptive admission tied to backend health prevent the meltdown?",
              "How do you shard inventory so hot events do not share a contention domain?",
            ],
            modelAnswerOutline: [
              "Assumptions: demand is ~7x supply, traffic is globally distributed, a large fraction is bots, and the failure mode to avoid is total collapse plus double-sold seats.",
              "**Mandatory waiting room** that users enter before the sale even opens. Pre-registration issues verified codes so real fans are distinguished from bots up front (identity + payment pre-verification), and at on-sale time admission is a **randomized lottery** among verified users rather than pure FIFO, which defeats the bot advantage of hammering at t=0. Admitted users get a short-lived signed token that authorizes exactly one reservation session.",
              "**Shard inventory by venue and by section** so hot events do not share a contention domain, and within a section each seat is an atomically-guarded key (Redis-backed counter/state with durable Postgres or DynamoDB behind it). Reservation is a single atomic check-and-set with a strict per-account seat cap enforced at reservation time (not at checkout, where it is too late). Holds carry a tight TTL (5 minutes) because demand is so far above supply.",
              "**Graceful degradation is the headline lesson** from the real meltdown: the buy path must have no synchronous dependency that cannot absorb 10x. Serve the waiting-room and queue-position pages from a CDN/edge with cached, static-ish content so the queue itself never falls over even when 14M people watch it. Rate-limit admission dynamically based on live backend health (admit slower when the inventory store's latency climbs) rather than a fixed rate. If the payment provider degrades, extend holds and slow admission rather than dropping reservations.",
              "**Bot defense is layered:** verified pre-registration, device fingerprinting, per-account and per-payment-instrument caps, and anomaly detection that shadow-bans obvious scripts.",
              "Common wrong turn (the one that actually happened): letting unbounded verified-and-unverified traffic reach the reservation tier at once with no adaptive shedding, so the store saturates, latency explodes, and the site is down for everyone. The fix is admission control tied to backend health plus lottery fairness, so the system stays up and slow rather than down and unfair.",
            ],
          },
        },
        {
          id: "sd-l10-web-crawler",
          title: "Design a Web Crawler",
          summary:
            "Politeness is the first thing an interviewer probes here, and it is why the frontier is two layers of queues rather than one priority queue.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["web-crawler", "frontier", "dedup"],
          teach: { markdown: webCrawlerTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-web-crawler-apply",
            prompt:
              "Design a crawler that discovers, fetches, dedups, and indexes billions of web pages while respecting politeness.",
            thinkAbout: [
              "How does the frontier queue prioritize and respect robots.txt/per-host rate?",
              "How do you dedup URLs and content and avoid traps?",
              "How do you keep the index fresh with incremental recrawl?",
            ],
            modelAnswerOutline: [
              "Assumptions: target ~10B pages, refresh important pages frequently, must respect robots.txt and not get banned, output feeds a search index. Estimation: 10B pages / 30 days is ~3,900 pages/sec sustained just to cover once a month; hot pages need far more. Average page ~100 KB compressed means ~1 PB of corpus, so raw storage is S3/HDFS, not a database.",
              "**Frontier:** a distributed priority-and-politeness queue. Front queues assign priority (by estimated importance and staleness); back queues hold one host each and a per-host next-fetch-time heap enforces a minimum delay and robots `Crawl-delay`. Fetchers pull only hosts that are due, so no host is overwhelmed.",
              "**Politeness** (stated up front as non-negotiable): fetch and cache robots.txt per host, honor disallow rules and crawl-delay, send a truthful User-Agent with contact info, cap concurrent connections per host, and back off on 429/503.",
              "**Dedup:** normalize URLs (canonical scheme/host, strip tracking params) and check a bloom filter before enqueue for a cheap 'probably seen' test, backed by a durable seen-set. Hash page content and use simhash shingling to drop exact and near-duplicate pages. Bound traps with max-depth, per-host URL caps, and pattern detection on calendar/faceted URLs.",
              "**Fetching:** many async workers, aggressive DNS caching, connection reuse. Pages land in S3; a link-extraction stage emits new URLs back to the frontier and hands content to the indexer. **Freshness:** track per-page change frequency and recrawl adaptively; use conditional GET (If-Modified-Since/ETag) so unchanged pages return a cheap 304.",
              "Tradeoffs: bloom-filter dedup trades a small false-positive rate (a few new URLs dropped) for bounded memory at 10B scale. Politeness caps throughput per host, which we accept because getting banned is worse than being slow. Common wrong turn: no politeness / per-host rate limiting (the crawler gets blocked and trapped), and an exact in-memory seen-set that does not fit at billions of URLs.",
            ],
          },
          practice: {
            id: "sd-l10-web-crawler-practice",
            prompt:
              "Design the crawl and refresh pipeline for Googlebot-scale coverage of a fast-moving vertical (a news and social discovery crawler) that must surface breaking-news pages within 60 seconds of publication while still crawling the long tail of the web politely.",
            thinkAbout: [
              "How do you split the frontier into tiers for two very different SLAs?",
              "Why is discovery latency, not fetch latency, the bottleneck for the 60-second SLA?",
              "How does a dedicated hot fetch lane keep a cold-tier backlog from delaying breaking news?",
            ],
            modelAnswerOutline: [
              "Assumptions: two very different SLAs coexist. Breaking news must be indexed in under a minute; the long tail can wait days. Both must stay polite and deduplicated.",
              "**Split the frontier into tiers** with different scheduling policies rather than one uniform queue. A hot tier is driven by discovery signals (publisher sitemaps and RSS/Atom feeds polled on a tight loop, WebSub/PubSubHubbub push notifications where publishers support it, plus social-share velocity), so a newly published article is discovered from its feed within seconds and jumped to the front of the queue. A cold tier does normal breadth-first coverage of the long tail at a leisurely, polite rate. Each tier still runs through the same per-host politeness layer, so even a hot page respects the host's crawl-delay; we buy speed from earlier discovery, not from hammering the site.",
              "**For the 60-second SLA, the bottleneck is discovery latency, not fetch latency**, so invest there: subscribe to WebSub hubs, prioritize sitemaps with `lastmod`, and maintain a per-source publish-rate model to poll active news sources every few seconds and dormant ones rarely. On discovery, a hot URL skips the priority bands and goes straight to a low-latency fetch lane with its own dedicated fetcher pool so a backlog in the cold tier cannot delay it.",
              "**Freshness of already-known pages** uses conditional GETs and change-rate models, but news pages get a burst schedule (recrawl every few minutes for the first hour after publish, then decay) because comments, updates, and corrections change them rapidly. Dedup still applies: near-duplicate detection (simhash) collapses the syndication explosion where one wire story appears on hundreds of sites, keeping the canonical and clustering the rest.",
              "Common wrong turn: a single-priority frontier, where either you crawl politely and miss the 60-second window, or you crawl aggressively enough to hit it and get banned across the long tail. The tiered frontier with feed/push-based discovery and a dedicated hot fetch lane is what reconciles the two SLAs.",
            ],
          },
        },
        {
          id: "sd-l10-metrics-monitoring",
          title: "Design a Metrics & Monitoring System (Prometheus/Datadog)",
          summary:
            "High-cardinality labels are what actually take a metrics platform down, and retention tiers with rollups are the other half of the cost story.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["monitoring", "time-series", "alerting"],
          teach: { markdown: metricsMonitoringTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-metrics-monitoring-apply",
            prompt:
              "Design a metrics platform that ingests millions of data points/sec and serves dashboards + alerts over them.",
            thinkAbout: [
              "How do you handle high-throughput ingestion and TSDB storage?",
              "How do downsampling, rollups, and cardinality control bound cost?",
              "How does alerting/rule evaluation work?",
            ],
            modelAnswerOutline: [
              "Assumptions: ~5M samples/sec from ~50K hosts, dashboards query recent data most, a year of history at coarse resolution, sub-second dashboard reads, alert latency of tens of seconds is fine. Estimation: 5M samples/sec at ~1.3 bytes/sample compressed is ~6.5 MB/sec, ~560 GB/day of hot raw data before rollups. Cardinality: if each host emits 1,000 series, that is 50M active series, the real scaling number.",
              "**Ingestion:** host agents batch and compress; a stateless ingest tier writes to Kafka to absorb bursts and decouple producers; ingesters consume and write to the TSDB. Backpressure and buffering prevent data loss during spikes.",
              "**Storage:** a TSDB with delta-of-delta timestamp and XOR value compression, partitioned into time blocks, with recent blocks hot (memory/SSD) and old blocks flushed to object storage, indexed by label for series lookup.",
              "**Cost control:** reject/limit high-cardinality labels (no user_id/trace_id in labels), cap series per metric, and alert on cardinality spikes. Keep raw for ~15 days, then downsample to 5-minute and 1-hour rollups (min/max/avg/count) for long retention, so old dashboards read cheap rollups.",
              "**Query:** a query engine uses the label index to find matching series and range-scans blocks; shard by metric name and time to scale reads; cache frequent dashboard queries. **Alerting:** a rule evaluator runs each rule on a schedule (every 15s), fires on threshold breach, and an alert manager dedups and groups related alerts into one incident, applies silences, and routes to PagerDuty/Slack.",
              "Tradeoffs: pull vs push (pull gives the platform control over scrape timing and target health, push handles short-lived jobs and NAT better); support both. We trade query flexibility of a general DB for the compression and range-scan speed of a purpose-built TSDB. Common wrong turn: allowing unbounded tag cardinality (per-user or per-request labels), which explodes series count, storage, and query cost and eventually takes the system down.",
            ],
          },
          practice: {
            id: "sd-l10-metrics-monitoring-practice",
            prompt:
              "Design the metrics backend for a Datadog-style multi-tenant SaaS serving 20,000 customer organizations, where each org sends its own custom metrics, noisy neighbors must not degrade others, and per-org billing is based on ingested custom-metric cardinality. Prioritize tenant isolation and cardinality-based cost attribution.",
            thinkAbout: [
              "How do you isolate a noisy tenant so it cannot degrade the other 19,999?",
              "How do you count unique series per tenant cheaply for billing (HyperLogLog)?",
              "Why is a shared unpartitioned TSDB the wrong turn here?",
            ],
            modelAnswerOutline: [
              "Assumptions: 20K tenants with wildly uneven volume, one tenant can suddenly emit a cardinality explosion, and cardinality is literally the billing unit, so it must be measured accurately per tenant.",
              "**Tenant isolation is the headline.** Tag every sample with a tenant id from ingestion onward and enforce per-tenant quotas and rate limits at the ingest tier so a noisy neighbor cannot starve others. Partition storage by tenant (dedicated series namespaces, and for the largest tenants dedicated ingesters/shards) so one tenant's write and query load is contained. Kafka topics or partitions keyed by tenant let you throttle a runaway producer without touching everyone else. A per-tenant cardinality limiter tracks active series in real time and, when a tenant blows past its plan, applies backpressure (drop new series, keep existing ones) and alerts them, rather than silently exploding shared storage.",
              "**Cardinality-based billing** requires an accurate, cheap count of unique series per tenant per period. Exact counting of tens of millions of series per tenant is expensive, so use HyperLogLog per tenant to estimate distinct active series with under 1 percent error at kilobytes of memory, and reconcile against the storage index periodically for the authoritative bill. This gives real-time cardinality visibility plus an accurate month-end total.",
              "**Query isolation:** run per-tenant query quotas and a fair scheduler so one org's expensive dashboard query cannot monopolize the query fleet, and cache per-tenant. Hot/cold tiering and downsampling work as in the single-tenant design but are metered and retained per plan.",
              "Common wrong turn: a shared, unpartitioned TSDB with global cardinality, where one customer's bad deploy that adds a `request_id` label explodes series count, blows up storage and query latency for all 20,000 tenants, and you cannot even attribute the cost. Per-tenant partitioning, quotas, and HLL-based cardinality metering are what make the noisy neighbor a billing event instead of an outage.",
            ],
          },
        },
        {
          id: "sd-l10-ad-click-aggregator",
          title: "Design an Ad Click Aggregator / Real-Time Analytics",
          summary:
            "Idempotent counting so a Kafka replay does not double-bill, event-time windows with watermarks, and a batch path that reconciles the fast one.",
          estimatedMinutes: 40,
          difficulty: "hard",
          skills: ["ad-aggregator", "streaming", "dedup"],
          teach: { markdown: adClickAggregatorTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-ad-click-aggregator-apply",
            prompt:
              "Design real-time aggregation of ad clicks producing per-campaign counts with fraud-resistant dedup.",
            thinkAbout: [
              "How do windowing and watermarks handle late clicks?",
              "How do you dedup and count idempotently?",
              "How does Lambda vs Kappa reconcile real-time with batch truth?",
            ],
            modelAnswerOutline: [
              "Assumptions: ~1M clicks/sec at peak, advertisers want dashboard freshness within seconds, billing needs exact deduplicated fraud-filtered counts, clicks can arrive minutes late and out of order. Estimation: 1M clicks/sec at ~200 bytes is ~200 MB/sec into the log, ~17 TB/day of raw events in S3; the aggregated counts are tiny by comparison.",
              "**Ingestion:** all clicks land in Kafka as the durable, replayable raw log (retained days), which decouples producers from processing and is the backbone for both fast and exact paths.",
              "**Streaming (fast path):** Flink consumes Kafka, windows by event time into tumbling per-minute windows per campaign, uses watermarks to close windows once late arrivals are unlikely, and allows a bounded lateness to admit stragglers with late updates. Dedup on `clickId` using Flink keyed state (or a windowed Redis/bloom set); Flink's checkpointing plus a transactional sink gives exactly-once so a crash-replay does not double-apply. Results write to sharded counters serving the dashboard.",
              "**Batch (truth):** Spark runs hourly over the S3 raw log to recompute exact, fully-deduplicated, fraud-filtered counts that billing uses, correcting any streaming drift. This is Lambda; a Kappa alternative reprocesses via a second Flink run over Kafka retention, avoiding a separate codebase.",
              "**Hot campaigns:** shard each campaign counter into N sub-counters summed on read, and pre-aggregate in the Flink operator before the sink so one viral ad does not hotspot a single key. **Fraud:** in-stream filters (dedup, per-user rate caps, obvious bot signatures) for fast defense; the batch layer does the authoritative fraud purge before billing.",
              "Tradeoffs: the dashboard is fast but approximate (open windows, in-stream fraud only); billing is slower but exact. We choose event-time windowing over processing-time so lagging ingestion does not corrupt counts. Common wrong turn: naive per-event increments on at-least-once delivery (double-count under replay), and windowing on processing time (misattributes late clicks).",
            ],
          },
          practice: {
            id: "sd-l10-ad-click-aggregator-practice",
            prompt:
              "Design the real-time attribution and counting pipeline for TikTok-scale ad analytics, where 10M events/sec span impressions, clicks, and conversions that must be joined across a multi-day attribution window, advertisers see near-real-time spend, and click fraud is adversarial. Prioritize the cross-event join under late data and the fraud pipeline.",
            thinkAbout: [
              "How do you hold multi-day join state per user without blowing up memory?",
              "Why is state TTL equal to the attribution window the key mechanism?",
              "How does a two-tier (in-stream + batch/ML) fraud pipeline handle an adversary?",
            ],
            modelAnswerOutline: [
              "Assumptions: three event types (impression, click, conversion) must be attributed together, conversions can land days after the click, fraud actors actively try to inflate counts, and advertisers watch spend live.",
              "**The hard new problem is a stateful stream join across a multi-day window.** A conversion must be matched to the click and impression that drove it, but those happened days earlier, so the join key state (per user/device/campaign) must be held for the full attribution window (e.g., 7 days) in the stream processor. Use Flink with RocksDB-backed keyed state so the join state spills to disk and survives being large, keyed by device/user, with state TTL equal to the attribution window so it is garbage-collected automatically. When a conversion arrives, it looks up the retained click/impression state and emits an attributed event; late conversions still find their click because the state is retained. Event-time processing with watermarks tuned to the multi-day lateness is essential.",
              "**Because state for the full window at 10M events/sec is huge**, partition by device/user so each Flink task holds a bounded slice, and checkpoint frequently to durable storage so a failure does not lose days of join state.",
              "**Fraud is adversarial, so it is layered and partly offline.** In-stream, cheap defenses run first: dedup on event id, per-device and per-IP rate limits, and obvious bot fingerprints, so live spend is roughly clean. Offline, a batch/ML fraud pipeline over the S3 raw log detects click-farm coordination, anomalous conversion-rate patterns, and device-graph collusion that need a global view, then issues corrections that claw back fraudulent counts before final billing. Advertiser dashboards show provisional near-real-time numbers with a clear 'subject to fraud adjustment' reconciliation, and billing uses the post-batch authoritative figure.",
              "Common wrong turn: trying to do multi-day attribution with fixed short windows or stateless joins: you either lose the click by the time the conversion lands, or you hold unbounded state with no TTL and blow up memory. Keyed, TTL'd, disk-backed stream state plus a two-tier fraud pipeline is what makes adversarial, late-arriving attribution correct.",
            ],
          },
        },
        {
          id: "sd-l10-leaderboard-topk",
          title: "Design a Leaderboard / Top-K / Distributed Counter",
          summary:
            "Why a rank query melts under load when the top ten does not, and how a sharded sorted set answers both while the database stays the truth.",
          estimatedMinutes: 40,
          difficulty: "medium",
          skills: ["leaderboard", "redis", "approximation", "case-study"],
          teach: { markdown: leaderboardTopkTeach, estimatedMinutes: 15 },
          apply: {
            id: "sd-l10-leaderboard-topk-apply",
            prompt:
              "Design a real-time global leaderboard and the counters behind it for a game with tens of millions of players, and justify your use of Redis sorted sets, sharded counters, and approximate structures for scale.",
            thinkAbout: [
              "How do you get a player's rank and the top-K without scanning everyone on every request?",
              "What breaks when a single hot counter takes millions of increments per second?",
              "Where is an approximate answer good enough, and which structure gives it cheaply?",
            ],
            modelAnswerOutline: [
              "Assumptions: tens of millions of players, frequent score updates, reads for both top-K and 'my rank and neighbors,' near-real-time freshness, Redis available as the serving layer with a database as source of truth.",
              "**Top-K and rank:** use a Redis sorted set keyed by leaderboard segment. ZADD updates a score in O(log n), ZREVRANGE 0 k returns the top-K in O(log n + k), and ZREVRANK returns a player's rank in O(log n). 'My rank and neighbors' is ZREVRANK plus a ZREVRANGE around that index. This avoids the fatal `ORDER BY score LIMIT k` plus `COUNT(*) WHERE score > x` per request, which full-scans and collapses under load.",
              "**Scaling the ZSET:** shard by segment (region, league, daily/weekly window) so each set stays bounded, and keep a smaller global top-N ZSET merged from each shard's top entries for the global board. Exact global rank across all shards is costly, so global rank is bucketed/approximate while in-segment rank is exact. All-time boards are snapshotted on a cadence.",
              "**Distributed counters:** a single hot key (a viral player's score, global counts) taking millions of increments/sec is a write hotspot. Shard the counter into N sub-counters, increment a random shard per write, and sum on read, trading read cost for write parallelism.",
              "**Approximation:** use HyperLogLog for unique counts (unique players seen) at ~12 KB with ~0.8 percent error, and Count-Min Sketch for heavy-hitter/top-K frequency estimates in streams, both trading bounded error for large memory savings.",
              "**Durability and real-time:** persist authoritative scores in a database and treat Redis as a rebuildable index via write-behind or an event stream, so a Redis failure is a rebuild not data loss. Push rank changes to clients over WebSocket/SSE, and recompute expensive global boards on a cadence. Common wrong turn: SQL sort-and-count per request (full scan, collapses under load) and a single global counter row that becomes a lock hotspot.",
            ],
          },
          practice: {
            id: "sd-l10-leaderboard-topk-practice",
            prompt:
              "Design the leaderboard and engagement-counter backend for a live mobile battle-royale like Fortnite during a global event, where 100M+ players generate score updates in bursts at match-end, players demand their exact rank among friends instantly, and a global 'players online' and 'matches played' counter must be shown live. Prioritize the friends leaderboard and the hot global counters.",
            thinkAbout: [
              "Why compute the friends board on read from a shared ZSET instead of one ZSET per friend group?",
              "How do you absorb the synchronized match-end write burst?",
              "Which structure fits 'matches played' vs 'players online'?",
            ],
            modelAnswerOutline: [
              "Assumptions: 100M+ players, updates arrive in synchronized bursts (matches end together, so the write rate spikes hard), friends leaderboards are the primary social feature, and global aggregate counters are on every screen.",
              "**Friends leaderboard is the interesting twist** because it is per-viewer and small (a player has maybe 200 friends) but there are 100M viewers. Do not build a ZSET per friend group. Instead keep each player's score in a global or sharded ZSET as the source of scores, and compute a friends board on read by fetching the player's friend list and doing a small batched score lookup (ZSCORE/ZMSCORE for those 200 members) then sorting 200 items at the edge, which is trivial. This gives an exact friends ranking instantly without maintaining 100M overlapping leaderboards, and it caches well per player between score changes.",
              "**Burst writes at match-end are a thundering herd** on the ZSET and DB. Absorb them through Kafka: match results publish to a stream, consumers batch-apply ZADDs and DB writes, and dashboards read slightly-lagged values. Batching turns millions of simultaneous single updates into far fewer pipelined operations.",
              "**Global 'players online' and 'matches played'** are exactly the hot-counter problem at its worst. For 'matches played' (monotonic, high write rate) use sharded counters: N sub-counters incremented on random shards, summed (and cached for a second) on read, so no single key takes the full write rate. For 'players online' (a distinct count that goes up and down) use HyperLogLog to approximate unique concurrent players at under 1 percent error and tiny memory, refreshed every few seconds, since an exact live concurrent count across 100M is neither cheap nor necessary on a marketing counter.",
              "Common wrong turn: a per-friend-group materialized leaderboard (100M of them, impossible to keep fresh) and a single global counter row for matches-played that becomes a write bottleneck the instant a global event ends. Read-time friends computation over a shared ZSET, Kafka-batched burst writes, and sharded-counter-plus-HLL for the live aggregates are what hold up under the match-end spike.",
            ],
          },
        },
        {
          id: "sd-l10-stock-exchange",
          title: "Design a Stock Exchange: Order Matching Engine",
          summary:
            "Why a matching engine is single-threaded and in-memory: determinism and tail latency beat throughput, and a replayed journal rebuilds the book.",
          // Every query this page ranks for leads with "matching engine" ("matching engine design",
          // "order matching engine", "build a matching engine", 38 impressions, average position
          // ~51 in the 30 days to 2026-08-18), so the searched phrase leads the title instead of
          // trailing a colon where a 60-character SERP cut can reach it.
          seoTitle: "Matching Engine Design for a Stock Exchange",
          estimatedMinutes: 45,
          difficulty: "hard",
          skills: ["low-latency", "matching-engine", "event-sourcing", "case-study"],
          teach: { markdown: stockExchangeTeach, estimatedMinutes: 16 },
          apply: {
            id: "sd-l10-stock-exchange-apply",
            prompt:
              "Design a stock exchange order-matching engine targeting microsecond latency, and justify deterministic price-time-priority matching, single-writer sequencing, an in-memory order book, event-log replay recovery, and market-data fan-out.",
            thinkAbout: [
              "Why is a single-writer, in-memory design faster and more correct here than a sharded database?",
              "How do you make matching fully deterministic so replay reproduces the exact same fills?",
              "How do you recover state after a crash without losing or reordering orders?",
            ],
            modelAnswerOutline: [
              "Assumptions: match a single instrument's book fairly at microsecond latency with strict auditability, replicate the pattern per instrument for scale, and require that any replay reproduces identical fills.",
              "**Matching rule:** price-time priority over a limit order book. Bids sorted descending, asks ascending, each price level a FIFO by arrival. Limit orders rest, market orders take best price, cancels remove resting orders, all handled deterministically.",
              "**Architecture:** a sequencer assigns a monotonic sequence number to every inbound event and appends it to a durable, replicated journal, then a single-threaded matching engine consumes the sequenced stream from an in-memory ring buffer (LMAX Disruptor style). Single-writer and lock-free means no lock latency and no thread-scheduling nondeterminism, which is exactly what a general transactional database cannot provide. Horizontal scale is per-instrument sharding: each symbol has its own engine with no cross-symbol hot-path coordination.",
              "**In-memory book:** price levels in arrays/intrusive structures for O(1) best-price access, no per-order DB round-trip on the hot path, because a disk hit would break the microsecond budget. **Determinism:** derive time and ids from the sequence number, forbid wall-clock and random tie-breaks, and keep matching single-threaded, so the same ordered input always yields identical output.",
              "**Recovery:** append every accepted event to the replicated journal before matching (event sourcing); on crash, replay the journal into a fresh engine from the latest snapshot to reconstruct the exact book. Deterministic matching guarantees the replay matches the original.",
              "**Market data and availability:** publish trades and book deltas on a separate high-throughput multicast/streaming bus so slow subscribers cannot backpressure the matcher, run hot-standby replicas consuming the same sequenced log for deterministic takeover, and put pre-trade risk checks in front of the matcher. Tradeoffs: single-threaded caps per-instrument throughput at one core, which we accept because latency and determinism dominate and sharding by instrument scales out. Common wrong turn: putting the order book in a general-purpose transactional database with a lock per order, which adds milliseconds and nondeterminism and cannot reach microsecond latency or reproducible replay.",
            ],
          },
          practice: {
            id: "sd-l10-stock-exchange-practice",
            prompt:
              "Design the matching core for a Coinbase-style crypto exchange that runs 24/7 with no maintenance window, matches hundreds of trading pairs, must survive data-center failure without losing or reordering a single order, and faces bursty retail volume spikes of 50x during market events. Prioritize continuous availability and cross-datacenter failover of a deterministic engine.",
            thinkAbout: [
              "Why must the sequenced journal be synchronously replicated across datacenters?",
              "How does a hot standby take over deterministically without reordering orders?",
              "How do you fence a demoted primary to avoid split-brain double-matching?",
            ],
            modelAnswerOutline: [
              "Assumptions: no nightly downtime (crypto never closes), hundreds of pairs, zero tolerance for lost or reordered orders even across a DC failure, and 50x burst spikes that must not corrupt matching.",
              "**Keep the single-writer, deterministic, event-sourced engine per trading pair**, because the correctness argument is unchanged. The new problems are 24/7 availability, cross-DC failover, and bursts. The backbone is the replicated sequenced log. Every accepted order is sequenced and written to a synchronously replicated journal spanning at least two datacenters (Raft/quorum replication) before matching acts on it, so an order acknowledged to the client is guaranteed durable in multiple DCs and can never be lost or reordered. The sequence number is the single source of truth for ordering.",
              "**Failover:** run a hot standby in a second datacenter consuming the same sequenced log and rebuilding the identical book deterministically, kept in lockstep by replay. On primary failure, the standby, already caught up to the last committed sequence number, takes over from exactly that point. Because ordering is defined by the committed log and matching is deterministic, takeover cannot reorder or drop orders; it resumes at the next uncommitted sequence. Careful fencing (a single active writer via leader election, rejecting a demoted primary's writes) prevents split-brain double-matching.",
              "**Bursts of 50x:** the sequencer and journal must absorb the write spike, so use a high-throughput append-only log (the ring buffer plus batched fsync/replication) that batches under load, and apply admission control / rate limiting and pre-trade risk checks in front so malformed or abusive order floods are shed before the matcher. Per-pair sharding spreads the burst across engines; a single hot pair is still bounded by one core, so capacity-plan the busiest pairs and, if needed, place them on dedicated hardware.",
              "Common wrong turn: async replication of the journal for speed: an async gap means a DC failure loses acknowledged orders or lets the standby diverge, violating the no-loss/no-reorder requirement. Synchronous cross-DC quorum commit of the sequenced log, deterministic standby replay, and leader-fenced failover are what deliver 24/7 availability without sacrificing the exactly-reproducible matching that the single-writer design exists to guarantee.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l10-m6",
      title: "Security & Cryptographic Systems",
      description:
        "Design production cryptographic systems where even the server is untrusted: an end-to-end encrypted messenger with Double Ratchet keys, a zero-knowledge password vault, and a tamper-evident Merkle transparency log.",
      lessons: [
        {
          id: "sd-l10-e2ee-messenger",
          title: "Design an E2EE Messenger (Signal / WhatsApp)",
          summary:
            "Combine X3DH pre-key bundles, Double Ratchet forward secrecy, encrypted media envelopes, and sealed sender over an untrusted relay.",
          estimatedMinutes: 18,
          difficulty: "hard",
          skills: ["e2ee", "signal-protocol", "cryptography"],
          teach: {
            markdown: e2eeMessengerTeach,
            demoCode: `import hashlib
import hmac

def step_chain(chain_key: bytes) -> tuple[bytes, bytes]:
    message_key = hmac.new(chain_key, b"msg", hashlib.sha256).digest()
    next_chain_key = hmac.new(chain_key, b"chain", hashlib.sha256).digest()
    return next_chain_key, message_key

chain_key = hashlib.sha256(b"initial-x3dh-session-secret").digest()
message_keys: list[bytes] = []

for msg_num in range(1, 4):
    chain_key, msg_key = step_chain(chain_key)
    message_keys.append(msg_key)
    print(f"Msg {msg_num}: MK={msg_key.hex()[:16]}... | next CK={chain_key.hex()[:16]}...")

assert len(set(message_keys)) == 3, "every message must get a unique key"
chain_key_3 = chain_key
_, mk4 = step_chain(chain_key_3)
print(f"Compromised chain_key_3: {chain_key_3.hex()[:16]}...")
print(f"Attacker can step forward to MK_4 ({mk4.hex()[:16]}...) until a DH ratchet heals.")
print(f"Forward secrecy: SHA-256 is one-way, so chain_key_3 cannot invert back to message_key_1 ({message_keys[0].hex()[:16]}...).")`,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l10-e2ee-messenger-apply",
            prompt:
              "Architect a Signal-style end-to-end encrypted messenger supporting offline session start, forward secrecy, encrypted media attachments, and linked desktop devices.",
            thinkAbout: [
              "How does an X3DH pre-key bundle server enable encrypted first messages when the recipient is offline?",
              "How do the symmetric KDF ratchet and DH ratchet provide forward secrecy and post-compromise security?",
              "How do envelope-encrypted media blobs, Sealed Sender, and Safety Numbers close storage, metadata, and MITM gaps?",
            ],
            modelAnswerOutline: [
              "**Untrusted relay + X3DH pre-key server:** treat the messaging relay as an opaque ciphertext router and offline mailbox. Each device publishes an Identity Key (`IK`), rotated Signed Pre-Key (`SPK`), and pool of single-use One-Time Pre-Keys (`OPK`). A sender fetches the bundle, atomically consumes one `OPK`, runs X3DH locally to derive a root key, and sends an encrypted first message even while the recipient is offline (falling back to 3-DH if OPKs temporarily empty).",
              "**Double Ratchet:** derive a unique single-use message key via an HKDF symmetric chain on every message and delete old chain keys immediately (forward secrecy). Attach a fresh ephemeral DH key on every reply turn to advance the root key (post-compromise security / self-healing), while caching a bounded window of skipped message keys for out-of-order delivery.",
              "**Media and metadata:** encrypt large attachments client-side with a fresh random 256-bit key, upload the opaque ciphertext blob to S3/CDN, and transmit `{blob_url, media_key, ciphertext_sha256}` inside the Double Ratchet message so the recipient detects swapped blobs. Add Sealed Sender (encrypted sender certificate + recipient delivery token) to hide sender identity from the relay.",
              "**Multi-device and verification:** treat each linked device as its own identity key pair using client-side fan-out (Sesame) for small chats and Sender Keys or MLS for large groups. Expose Safety Numbers (QR fingerprint comparison) and Key Transparency logs so a compromised key server cannot silently substitute identity keys.",
            ],
            rubric: [
              {
                name: "Async handshake and ratcheting",
                weak: "Relies on TLS to the server or a single static shared key with no offline key-agreement protocol.",
                adequate:
                  "Names X3DH pre-keys and key rotation, without separating forward secrecy from post-compromise self-healing or OPK exhaustion.",
                strong:
                  "Walks through X3DH (IK, SPK, atomic OPK pop with 3-DH fallback) and Double Ratchet (KDF chain for forward secrecy, DH turns for self-healing, bounded skipped keys).",
              },
              {
                name: "Media and metadata protection",
                weak: "Pushes raw media bytes through chat queues or omits integrity verification and sender metadata leaks.",
                adequate:
                  "Uploads encrypted blobs to object storage with keys sent in chat, without checking ciphertext hashes or addressing relay metadata.",
                strong:
                  "Uses envelope-encrypted CDN blobs verified by ciphertext SHA-256 inside the E2EE message and adds Sealed Sender with delivery tokens to hide sender identity.",
              },
              {
                name: "Multi-device and key verification",
                weak: "Shares one private key across all linked devices or trusts the key server blindly for public key lookups.",
                adequate:
                  "Mentions per-device keys or QR verification, without explaining fan-out scaling or what attack Safety Numbers defeat.",
                strong:
                  "Gives each device its own key pair with client-side fan-out (or Sender Keys/MLS for groups) and pairs Safety Numbers with Key Transparency against MITM key swaps.",
              },
            ],
          },
          practice: {
            id: "sd-l10-e2ee-messenger-practice",
            prompt:
              "Outline the group-messaging encryption protocol and membership-change workflow for a 500-member E2EE chat where removed members must immediately lose access to future messages.",
            thinkAbout: [
              "Why does pairwise Sesame fan-out (500 encryptions per message) degrade battery and bandwidth in large groups?",
              "How do Signal Sender Keys differ from MLS (TreeKEM) when a member is removed?",
              "How do you defend against a malicious server that withholds a remove-member event from senders?",
            ],
            modelAnswerOutline: [
              "**Why not pairwise fan-out:** encrypting and uploading 500 separate Double Ratchet copies on every message burns mobile uplink and CPU linearly (`O(N)` per send).",
              "**Sender Keys (WhatsApp/Signal groups):** each member generates a random symmetric Sender Key chain, distributes it once to the 499 others over pairwise Double Ratchet sessions, and thereafter encrypts each group message once (`O(1)` encrypt). On member removal, every remaining member must discard their old Sender Key and re-distribute a fresh key (`O(N)` per member change) so the removed user cannot derive future chain keys.",
              "**MLS / TreeKEM (IETF RFC 9420):** organizes the 500 members as leaves of a binary ratchet tree. Removing a member blanks their leaf and updates only the `O(log N)` ancestor nodes along one path to the root, giving both post-compromise security and fast `O(log N)` membership churn at large group sizes.",
              "**Preventing server split-membership:** attach a group epoch/membership hash to every group message header (and authenticate group state changes via server-verified or client-signed group credentials) so a hostile relay cannot keep delivering messages encrypted to a removed member silently.",
            ],
          },
        },
        {
          id: "sd-l10-zk-password-manager",
          title: "Design a Zero-Knowledge Password Manager",
          summary:
            "Build a 1Password-style vault with Argon2id plus Secret Key derivation, AEAD per-item AAD binding, SRP/OPAQUE login, and emergency recovery.",
          estimatedMinutes: 16,
          difficulty: "medium",
          skills: ["zero-knowledge", "kdf", "aead"],
          teach: {
            markdown: zkPasswordManagerTeach,
            estimatedMinutes: 7,
          },
          apply: {
            id: "sd-l10-zk-password-manager-apply",
            prompt:
              "Architect a zero-knowledge password manager supporting multi-device sync, shared team vaults, master-password rotation without full re-encryption, and offline breach resistance.",
            thinkAbout: [
              "How do the Master Unlock Key, Account Key, and per-vault keys decouple password changes and team sharing?",
              "Why does per-item AEAD require AAD binding item and vault IDs?",
              "How do SRP/OPAQUE login and emergency recovery keep the server zero-knowledge end to end?",
            ],
            modelAnswerOutline: [
              "**Key hierarchy and 2SKD:** derive the Master Unlock Key (MUK) strictly client-side from `Argon2id(master_password, salt)` combined with a device-only 128-bit **Secret Key** (2SKD) so even a full database dump resists offline GPU cracking of weak passwords. Wrap a random 256-bit **Account Key** with the MUK (password rotation only re-wraps this single key), and wrap per-vault 256-bit **Vault Keys** under each member's public key (RSA-OAEP or X25519) for shared vaults.",
              "**Per-item AEAD with AAD:** encrypt each login record independently with AES-256-GCM or XChaCha20-Poly1305 and a fresh random nonce so syncing edits transfers single records cleanly. Pass `{vault_id, item_id, version}` as Associated Authenticated Data (AAD) so a compromised server cannot transplant valid ciphertexts between vaults or roll back an item silently.",
              "**Zero-knowledge authentication:** authenticate via an augmented PAKE protocol (**SRP-6a** or **OPAQUE**) so the client proves password knowledge and derives a mutually authenticated session key without ever sending the raw master password or a replayable password-equivalent hash to the server.",
              "**Recovery design:** since the server cannot reset forgotten master passwords, generate an offline printable Emergency Kit PDF holding the Secret Key and recovery code at signup, and support optional enterprise recovery via a quorum-controlled organization public key wrapping employee vault keys.",
            ],
            rubric: [
              {
                name: "Key hierarchy and derivation",
                weak: "Encrypts vault items directly with the master password or runs key derivation on the server.",
                adequate:
                  "Uses Argon2id or PBKDF2 on the client with a separate vault key, without addressing weak-password offline cracking or team sharing.",
                strong:
                  "Layers Argon2id plus a device-only Secret Key (2SKD) -> MUK -> wrapped Account Key -> public-key-wrapped Vault Keys for fast rotation and sharing.",
              },
              {
                name: "Per-item AEAD and AAD binding",
                weak: "Encrypts the whole vault as one blob or uses unauthenticated encryption without integrity tags.",
                adequate:
                  "Encrypts each item with AES-GCM and fresh nonces, without binding structural IDs via AAD.",
                strong:
                  "Encrypts per item with AEAD and fresh nonces, binding vault_id, item_id, and version in AAD to block ciphertext swap and rollback attacks.",
              },
              {
                name: "Auth protocol and recovery",
                weak: "Sends the raw master password to /login over TLS or promises standard email password resets.",
                adequate:
                  "Derives a separate client auth hash for login, without addressing replayable verifiers or account recovery.",
                strong:
                  "Uses SRP-6a or OPAQUE so the server never sees passwords or replayable hashes, and specifies offline Emergency Kits plus enterprise quorum recovery.",
              },
            ],
          },
          practice: {
            id: "sd-l10-zk-password-manager-practice",
            prompt:
              "Specify the key rotation and revocation protocol when an employee leaves a company that uses shared zero-knowledge vaults, explaining why deleting their account row alone is not enough.",
            thinkAbout: [
              "Why can a departed employee still decrypt future items added to a shared vault if the Vault Key does not rotate?",
              "How do you rotate a shared Vault Key without requiring an admin server to ever see plaintext secrets?",
              "What credentials inside the vault must still be rotated externally even after the Vault Key changes?",
            ],
            modelAnswerOutline: [
              "**Why account deletion is insufficient:** the departed employee's device already unwrapped the shared 256-bit Vault Key. If they cached it (or if a compromised server later leaks future ciphertexts encrypted under that same key), they can still decrypt newly added secrets.",
              "**Client-driven Vault Key rotation:** remove the employee's wrapped key entry from the vault ACL, then have an active authorized admin client generate a new 256-bit Vault Key `VK_v2`, wrap `VK_v2` under every remaining member's public key, and re-encrypt vault items under `VK_v2` (with AAD updated to `key_version = 2`) before uploading, keeping the server strictly zero-knowledge.",
              "**Lazy vs eager re-encryption tradeoff:** new writes immediately use `VK_v2`, while existing items should be re-encrypted eagerly by the admin client (or flagged for mandatory credential rotation) because any secret the employee previously had access to must be assumed already copied.",
              "**External secret rotation:** emphasize the fundamental zero-knowledge reality: rotating `VK_v2` protects *future* vault items, whereas any production API keys or shared database passwords the employee could already read before departure must be rotated at the upstream providers themselves.",
            ],
          },
        },
        {
          id: "sd-l10-verifiable-audit-log",
          title: "Design a Verifiable Audit Log (Merkle Tree)",
          summary:
            "Build a tamper-evident Certificate Transparency log with append-only Merkle trees, signed tree heads, log(N) proofs, and witness gossip.",
          estimatedMinutes: 18,
          difficulty: "hard",
          skills: ["merkle-tree", "transparency-log", "audit-log"],
          teach: {
            markdown: verifiableAuditLogTeach,
            demoCode: `import hashlib

def leaf_hash(data: bytes) -> bytes:
    return hashlib.sha256(b"\\x00" + data).digest()

def node_hash(left: bytes, right: bytes) -> bytes:
    return hashlib.sha256(b"\\x01" + left + right).digest()

def verify_inclusion(entry: bytes, proof: list[tuple[str, bytes]], root: bytes) -> bool:
    cur = leaf_hash(entry)
    for side, sibling in proof:
        cur = node_hash(sibling, cur) if side == "L" else node_hash(cur, sibling)
    return cur == root

entries = [b"cert:api.example.com", b"cert:auth.example.com", b"cert:pay.example.com", b"cert:cdn.example.com"]
leaves = [leaf_hash(e) for e in entries]
left_branch = node_hash(leaves[0], leaves[1])
right_branch = node_hash(leaves[2], leaves[3])
signed_root = node_hash(left_branch, right_branch)

# O(log N) inclusion proof for Entry 2: only 2 sibling hashes needed
proof_entry_2 = [("R", leaves[3]), ("L", left_branch)]
valid_ok = verify_inclusion(entries[2], proof_entry_2, signed_root)

# Mutate 1 byte of Entry 2 ("pay" -> "paz") and re-verify against the signed root
tampered = entries[2].replace(b"pay", b"paz")
tampered_ok = verify_inclusion(tampered, proof_entry_2, signed_root)
assert valid_ok and not tampered_ok
print(f"Signed Merkle root: {signed_root.hex()[:24]}...")
print(f"Entry 2 proof ({len(proof_entry_2)} sibling hashes) verified: {valid_ok}")
print(f"Entry 2 after 1-byte tamper verified: {tampered_ok}")`,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l10-verifiable-audit-log-apply",
            prompt:
              "Architect a tamper-evident audit and transparency log handling 5,000 events per second with O(log N) inclusion proofs, consistency verification, and split-view protection.",
            thinkAbout: [
              "How do domain-separated Merkle hashes, STHs, inclusion proofs, and consistency proofs guarantee append-only integrity?",
              "Why can a rogue operator still mount a split-view attack without external witnesses?",
              "How do decoupled batch sequencing and static tree tiles hit 5,000 events/sec and scale verification reads?",
            ],
            modelAnswerOutline: [
              "**Append-only Merkle tree + STH:** hash leaves with a `0x00` prefix and internal parent nodes with a `0x01` prefix (preventing second-preimage confusion), combining pairwise upward to a root hash signed with `tree_size` into a Signed Tree Head (STH). Serve `O(log N)` inclusion proofs (sibling path) for membership and `O(log M)` consistency proofs to prove every newer STH strictly extends earlier roots.",
              "**Split-view defense via witness cosigning:** because a compromised operator can maintain two internally valid trees for different audiences, submit each new STH and its consistency proof to an independent **witness quorum** (e.g., 3 of 5 organizations). Witnesses verify append-only consistency against their last checkpoint before cosigning; clients reject STHs lacking quorum cosignatures, turning equivocation into cryptographic proof of fraud.",
              "**5,000 events/sec batch sequencing:** decouple ingestion from root signing. An ingest API persists submissions to a durable queue (optionally returning a signed receipt or waiting on a short ~500ms-1s batch). A fenced single-leader sequencer assigns contiguous leaf indices to batches of thousands of leaves, computes the updated Merkle frontier in memory, and publishes one STH per batch.",
              "**Read scaling via static tiles:** store completed tree subtrees as immutable fixed-size tiles (256 leaves per tile, C2SP tlog-tiles style) in object storage behind a CDN so global auditors and clients fetch inclusion and consistency hashes as static cacheable HTTP GETs without touching the sequencer.",
            ],
            rubric: [
              {
                name: "Merkle proofs and domain safety",
                weak: "Relies on SQL permissions or an O(N) hash chain without logarithmic Merkle proofs.",
                adequate:
                  "Uses a Merkle tree and signed root for inclusion proofs, without covering consistency proofs or leaf/node hash prefixes.",
                strong:
                  "Combines 0x00/0x01 domain-separated Merkle hashing, STHs, O(log N) inclusion proofs, and O(log M) append-only consistency proofs.",
              },
              {
                name: "Split-view defense",
                weak: "Assumes a signed Merkle root alone stops a compromised log operator from lying to targeted victims.",
                adequate:
                  "Mentions external monitors or gossiping roots, without requiring quorum witness verification before client acceptance.",
                strong:
                  "Explains split-view equivocation and blocks it with independent quorum witnesses verifying consistency proofs before cosigning checkpoints.",
              },
              {
                name: "Batch sequencing and read scaling",
                weak: "Signs and persists a new Merkle root synchronously on every single incoming event.",
                adequate:
                  "Batches tree updates asynchronously behind a queue, without describing leader fencing or how proof reads scale.",
                strong:
                  "Decouples ingest via a durable queue and fenced single-leader batch sequencer, and serves immutable 256-leaf tiles through S3 and a CDN.",
              },
            ],
          },
          practice: {
            id: "sd-l10-verifiable-audit-log-practice",
            prompt:
              "Specify how to support GDPR right-to-erasure requests in an enterprise compliance system whose audit log is backed by an immutable Merkle transparency tree without breaking historical consistency proofs.",
            thinkAbout: [
              "Why does deleting raw PII directly from a Merkle leaf invalidate every historical root and consistency proof?",
              "How do cryptographic shredding (per-subject key deletion) or salted commitments keep proofs intact after erasure?",
              "What metadata must stay out of the committed leaf payload so deletion is legally complete?",
            ],
            modelAnswerOutline: [
              "**The core tension:** mutating or deleting a committed leaf changes its hash and invalidates every ancestor hash, breaking all past STHs and consistency proofs across the entire log.",
              "**Pattern 1, off-log payload with salted commitment:** store only the non-PII event metadata (`event_type`, `timestamp`, `actor_pseudonym`) plus a salted cryptographic commitment `SHA-256(salt || PII_payload)` inside the Merkle leaf, while keeping the raw PII and per-event random salt in a standard mutable database. On a GDPR erasure request, delete the raw PII row and its salt; the commitment hash inside the Merkle leaf stays untouched so every inclusion and consistency proof still verifies, while the hash alone cannot be reversed or dictionary-tested without the deleted high-entropy salt.",
              "**Pattern 2, cryptographic shredding:** encrypt the PII portion of each leaf under a per-user Data Encryption Key (DEK) stored in a separate KMS/key store; on erasure, destroy that user's DEK so the ciphertext committed in the immutable log becomes permanently unrecoverable noise while every Merkle hash remains intact.",
              "**Guardrails:** never place raw emails, names, or predictable low-entropy IDs directly in unencrypted, unsalted Merkle leaf headers, because unsalted hashes of emails or SSNs are trivially brute-forced and still qualify as personal data under GDPR.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l10-m7",
      title: "FDE & Enterprise AI Case Studies",
      description:
        "Architect flagship 2026 forward-deployed and agentic AI systems: an ACL-enforced enterprise AI workflow inside a customer VPC with human-gated writebacks, and a cloud AI coding agent platform built on durable workflows and Firecracker microVMs.",
      lessons: [
        {
          id: "sd-l10-enterprise-ai-copilot-fde",
          title: "Design a Forward-Deployed Enterprise AI Workflow",
          summary:
            "Unify ERP, SharePoint, and Slack data inside a customer VPC with pre-retrieval ACLs, human-gated writebacks, SME shadow evals, and audit lineage.",
          estimatedMinutes: 18,
          difficulty: "hard",
          skills: ["fde", "enterprise-ai", "rag-acls", "human-in-the-loop"],
          teach: {
            markdown: enterpriseAiCopilotFdeTeach,
            demoCode: `DOCS = [
    {"id": "po-104", "group": "ops-emea", "text": "PO-104 supplier delay: 3 days"},
    {"id": "ma-901", "group": "finance-exec", "text": "Confidential Q4 M&A term sheet"},
    {"id": "slk-88", "group": "ops-emea", "text": "Warehouse B expedited freight OK"},
]

def build_prompt_context(user_groups: set[str], docs: list[dict]) -> list[dict]:
    # Enforce document ACLs strictly BEFORE prompt assembly, never inside the LLM prompt.
    return [d for d in docs if d["group"] in user_groups]

def gate_writeback(action: str, amount_usd: int, confidence: float, approved_by: str | None) -> str:
    if amount_usd > 5000 or confidence < 0.90:
        if not approved_by:
            return f"PENDING_APPROVAL:{action}:USD {amount_usd}"
        return f"EXECUTED_WITH_APPROVAL:{action}:USD {amount_usd}:by={approved_by}"
    return f"AUTO_EXECUTED:{action}:USD {amount_usd}"

ctx = build_prompt_context({"ops-emea"}, DOCS)
assert [d["id"] for d in ctx] == ["po-104", "slk-88"], "restricted doc leaked into context"
blocked = gate_writeback("release_po_104", amount_usd=18500, confidence=0.94, approved_by=None)
approved = gate_writeback("release_po_104", amount_usd=18500, confidence=0.94, approved_by="mgr-42")
auto_ok = gate_writeback("tag_delay_po_104", amount_usd=0, confidence=0.97, approved_by=None)
assert blocked.startswith("PENDING_APPROVAL") and approved.startswith("EXECUTED_WITH_APPROVAL")
print(f"Prompt context IDs (ACL-filtered): {[d['id'] for d in ctx]}")
print(f"High-value writeback without human sign-off: {blocked}")
print(f"High-value writeback after manager approval: {approved}")
print(f"Low-risk high-confidence metadata action:    {auto_ok}")`,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l10-enterprise-ai-copilot-fde-apply",
            prompt:
              "Architect a forward-deployed enterprise AI workflow inside a customer VPC that unifies ERP, SharePoint, and Slack records under strict ACLs, executes confidence-gated writebacks with human approvals, and logs full audit lineage.",
            thinkAbout: [
              "How do BYOC VPC isolation, customer-managed KMS keys, and ZDR endpoints protect data residency while allowing vendor orchestration?",
              "Why must ACL security trimming run before top-K hybrid retrieval instead of inside the LLM prompt?",
              "How do typed ontology actions, confidence/value policy gates, SME shadow evals, and WORM lineage prevent silent ERP corruption?",
            ],
            modelAnswerOutline: [
              "**Customer VPC (BYOC) + Domain Ontology:** deploy connectors, indexes, policy gates, and WORM audit storage inside the customer's VPC over PrivateLink with customer-managed KMS keys and private ZDR model endpoints. Normalize SAP/NetSuite ERP tables, SharePoint PDFs, and Slack threads via incremental CDC into typed ontology objects (`Supplier`, `PurchaseOrder`, `Shipment`) with entity resolution and freshness timestamps so search and actions share one canonical record contract.",
              "**Pre-Retrieval ACLs + Hybrid RAG:** attach synced Okta/Entra group IDs, SharePoint site ACLs, and ERP cost-center tags to every chunk and ontology node. Resolve the caller's live IdP token on every query and apply mandatory security pre-filters across BM25 lexical search, dense vector search, and ontology graph hops before reranking and prompt assembly so restricted text can never leak via prompt injection or indirect summarization.",
              "**Confidence-Gated Writebacks + HITL Approvals:** wrap every ERP mutation in a typed Ontology Action carrying strict JSON schema validation, dry-run diff preview, and a client-minted idempotency key. Evaluate live caller RBAC, dollar blast radius (e.g., > $5,000), and calibrated confidence deterministically, routing high-risk or uncertain actions to a signed manager approval queue before dispatching idempotent ERP calls.",
              "**SME Shadow Evals + WORM Lineage:** launch in shadow mode alongside subject-matter experts, scoring groundedness, citation recall, and action agreement against SME-labeled golden datasets before promoting prompt or model changes. Write immutable WORM lineage records capturing actor, live group snapshot, prompt/model versions, retrieved chunk SHA-256 hashes, approver ID, and ERP receipt.",
            ],
            rubric: [
              {
                name: "VPC isolation and ontology",
                weak: "Streams raw ERP and SharePoint data into a shared multi-tenant vector store with no schema normalization.",
                adequate:
                  "Keeps data in a customer VPC with ZDR inference, without normalizing mismatched ERP and document IDs into an ontology.",
                strong:
                  "Separates the vendor control plane from a BYOC VPC data plane with ZDR endpoints and resolves silos into typed ontology objects.",
              },
              {
                name: "Pre-retrieval ACLs and hybrid RAG",
                weak: "Retrieves chunks globally and relies on an LLM system prompt to hide restricted documents from callers.",
                adequate:
                  "Uses hybrid BM25 plus vector search with synced ACL tags, without explaining live IdP group resolution or stale revocations.",
                strong:
                  "Enforces live IdP security trimming before top-K selection across BM25, vector, and ontology indexes so unauthorized text never enters prompts.",
              },
              {
                name: "Writeback gates, evals, and lineage",
                weak: "Lets the model issue direct ERP API writes with no approval queue, idempotency keys, or decision audit trail.",
                adequate:
                  "Adds human approvals or shadow evals for ERP actions, without specifying deterministic thresholds, idempotency, or WORM lineage.",
                strong:
                  "Gates typed ontology actions with live RBAC, confidence and dollar thresholds, idempotency keys, SME shadow evals, and WORM lineage.",
              },
            ],
          },
          practice: {
            id: "sd-l10-enterprise-ai-copilot-fde-practice",
            prompt:
              "Specify the permission-revocation and incident-recovery plan when a finance analyst switches departments while a cached RAG index and pending ERP writeback queue still hold stale group memberships.",
            thinkAbout: [
              "Why is relying on a 15-minute IdP token or nightly ACL batch sync unsafe when roles change mid-day?",
              "How do you prevent an already-queued ERP writeback proposed under old permissions from executing after a manager clicks approve?",
              "How does the WORM audit lineage support rapid blast-radius forensics after a permission sync lag incident?",
            ],
            modelAnswerOutline: [
              "**Two-layer ACL freshness:** subscribe to Okta/Entra SCIM and SharePoint webhook events to invalidate cached user group maps within seconds instead of waiting for nightly batch syncs, keeping query-time IdP group caches short-lived (under 30 seconds) with immediate push eviction on role change.",
              "**Mandatory live authorization re-check on writeback:** treat queued approvals as unverified proposals. At the exact moment an approver clicks Approve, the policy gate re-fetches both the requester's and approver's live ERP/IdP permissions and validates that the target object's state hash has not drifted before executing the idempotent ERP call, automatically aborting stale-permission proposals.",
              "**Index ACL lag mitigation:** store group-to-document ACL mappings in a fast sidecar/ReBAC lookup (or versioned filter table) updated immediately on SharePoint/ERP permission changes rather than re-embedding whole documents, so revoking a folder drops retrieval visibility in seconds.",
              "**Forensic recovery via WORM lineage:** query the immutable lineage table by `actor_id` and time window to list every chunk SHA-256 hash surfaced and every writeback request touched during the lag window, enabling exact compliance disclosure and targeted ERP compensating reversals.",
            ],
          },
        },
        {
          id: "sd-l10-ai-coding-agent-platform",
          title: "Design a Cloud AI Coding Agent Platform",
          summary:
            "Run autonomous coding agents with durable workflows, warm Firecracker microVMs, prefix-cache routing, scoped git proxies, and loop kill-switches.",
          estimatedMinutes: 18,
          difficulty: "hard",
          skills: ["ai-agents", "firecracker", "durable-execution", "kv-cache"],
          teach: {
            markdown: aiCodingAgentPlatformTeach,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l10-ai-coding-agent-platform-apply",
            prompt:
              "Architect a cloud AI coding agent platform that runs thousands of concurrent multi-turn tasks across isolated sandboxes, preserves KV-cache hits, isolates Git secrets, streams live diffs, and halts runaway loops.",
            thinkAbout: [
              "Why do 30-to-80 turn coding tasks require Temporal-style durable workflows instead of stateless job queues?",
              "How do warm Firecracker microVMs, CoW repository snapshots, and commit-keyed indexing cut startup below two seconds safely?",
              "How do prefix-cache affinity routing, credential-isolated egress proxies, and deterministic loop kill-switches protect cost and security?",
            ],
            modelAnswerOutline: [
              "**Durable Workflow Orchestration:** store every coding run as an append-only event history (Temporal-style workflow) committing LLM responses, tool results, workspace snapshot IDs, and human interrupts. Orchestrator deploys, crashes, or upstream LLM 429s replay cleanly from the last completed turn without re-paying earlier tokens or corrupting repository edits.",
              "**Warm Firecracker MicroVMs + CoW Repo Snapshots:** isolate untrusted builds and package installs inside dedicated Firecracker guest kernels with cgroups/pids/disk limits and default-deny egress. Maintain prebuilt read-only block snapshots of popular repo base commits and lockfiles, mounting a per-task Copy-on-Write overlay onto a pre-booted warm microVM in under two seconds alongside an incremental commit-keyed symbol and semantic index.",
              "**Prefix-Cache Affinity + Credential-Isolated Proxy:** keep system prompts, tool schemas, and base repo summaries byte-identical across turns and route sessions via bounded consistent hashing to preserve > 80 percent KV-cache hits. Keep GitHub PATs and private registry credentials outside the VM in a host-side proxy that verifies allowed branch prefixes (`agent/*`) and injects short-lived scoped tokens.",
              "**Streaming UX + Kill-Switches:** publish ordered terminal, tool, and diff events to a durable stream served via SSE/WebSocket with `afterSeq` cursor replay, snapshot paused VMs to object storage for near-zero idle cost, and run a deterministic supervisor enforcing hard dollar caps, max step counts, wall-clock timeouts, and repeated-error cycle detectors.",
            ],
            rubric: [
              {
                name: "Durable orchestration and sandboxing",
                weak: "Runs long multi-turn loops inside stateless workers and shared Docker containers with cold git clones.",
                adequate:
                  "Uses durable workflows or Firecracker microVMs, without pairing warm pools and CoW repo snapshots for fast startup.",
                strong:
                  "Combines event-sourced durable workflows with warm Firecracker microVMs, CoW repo snapshots, and commit-keyed code indexes.",
              },
              {
                name: "Prefix-cache routing and secret proxy",
                weak: "Round-robins LLM requests with dynamic prompt headers and mounts raw GitHub tokens inside the sandbox.",
                adequate:
                  "Keeps prompt prefixes stable or limits token scopes, without sticky affinity routing or host-side credential injection.",
                strong:
                  "Routes sessions via bounded consistent hashing for KV-cache hits and injects scoped Git tokens outside the VM in an egress proxy.",
              },
              {
                name: "Streaming UX and loop kill-switches",
                weak: "Returns final diffs only after completion and relies on the model itself to stop looping on failing tests.",
                adequate:
                  "Streams logs over SSE and sets a single timeout, without cursor replay, pause snapshots, or spend and cycle detectors.",
                strong:
                  "Streams cursor-replayable SSE diffs, snapshots paused VMs, and enforces hard dollar, step, and duplicate-error kill-switches.",
              },
            ],
          },
          practice: {
            id: "sd-l10-ai-coding-agent-platform-practice",
            prompt:
              "Outline the sandbox egress policy, secret-injection proxy, and blast-radius controls for an autonomous coding agent that runs untrusted third-party npm packages and opens pull requests on private repositories.",
            thinkAbout: [
              "What happens if a malicious npm postinstall script tries to read environment variables, metadata IPs, or Git credentials inside the sandbox?",
              "How do domain allowlists, private registry mirrors, and host-side Git proxies constrain exfiltration without breaking legitimate builds?",
              "Which repository-level guardrails prevent a prompt-injected agent from pushing directly to main or modifying CI workflows silently?",
            ],
            modelAnswerOutline: [
              "**Zero-secret VM + network default-deny:** boot every Firecracker microVM with zero Git tokens, cloud keys, or production `.env` secrets on disk or in environment variables, blocking RFC 1918 private subnets and cloud metadata endpoints (`169.254.169.254`) at the host virtual TAP firewall.",
              "**Two-phase build vs test egress policy:** allow dependency fetches only through a caching, allowlisted host-side package proxy (or disable network egress completely after mounting a prebuilt lockfile snapshot), cutting off arbitrary outbound HTTP/DNS exfiltration during untrusted `npm install` or test execution.",
              "**Scoped host-side Git & PR proxy:** broker `git fetch`, `git push`, and PR creation outside the microVM using short-lived GitHub App installation tokens restricted to the single target repository and non-default branch prefix (`agent/*`). Reject force-pushes, direct writes to protected branches, and unapproved edits to `.github/workflows/` unless explicitly policy-permitted.",
              "**Blast-radius containment:** enforce hard CPU/RAM/pids/disk quotas per VM, destroy the microVM immediately upon task exit so compromised state never recycles into the warm pool, and scan generated diffs for leaked secrets or suspicious dependency additions before opening the pull request.",
            ],
          },
        },
      ],
    },
  ],
}
