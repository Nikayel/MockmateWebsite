/**
 * System Design — Level 5: Distributed Systems Core.
 *
 * Authored by AGENT-2 from `docs/system-design-curriculum/content/sd-l5-m*.md` with lesson ids
 * verbatim from `docs/system-design-curriculum/curriculum-map.json` §L5. 18 lessons across 5
 * modules (sd-l5-m1..m5). Same lesson shape as the earlier levels: `apply` and `practice` are
 * both required by `TutorialLesson<E>`; the player completes them together (one design write per
 * lesson), with `practice` authored as a harder real-world variant.
 */
import type { DesignLevel } from "@/lib/tutorials/types"

const partialFailureTeach = `
## No global off switch

A single program has one failure mode a programmer really cares about: it crashes, and everything
stops together. A distributed system does not have an off switch. Some nodes and links fail while the
rest keep running, and that is **partial failure**. Node A is healthy, node B is on fire, the network
between them is dropping 3% of packets, and no component has a global view of any of this. Every hard
result in distributed systems descends from this one fact.

### The ambiguity of a timeout

When service A sends a request to service B and starts a timer, exactly one of these happened when
the timer expires, and **A cannot tell which**:

1. The request never reached B (lost on the way out). B did nothing.
2. B received it, did the work, and the response was lost on the way back. B did the work.
3. B is just slow (a garbage-collection pause, where the runtime briefly freezes the whole program to
   reclaim memory, or an overloaded box, or 200ms of queueing) and the response is still coming.
4. B crashed before, during, or after the work.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Service A sent 'charge 20 dollars' to B and its timer just expired. Which of the four outcomes can A rule out from its side?",
  "options": [
    {
      "label": "Outcome 3: B is just slow, because the timer already expired",
      "feedback": "Tempting, but a timer expiring is exactly what a slow B looks like. The response may still be in flight, and a retry could land right alongside the original."
    },
    {
      "label": "Outcome 2: B did the work, because no response arrived",
      "feedback": "A missing response does not mean missing work. The response itself can be lost after B commits the charge, which is the outcome that makes blind retries dangerous."
    },
    {
      "label": "None of them",
      "correct": true,
      "feedback": "Right. All four outcomes look identical from A: silence. Whatever reaction A picks has to be safe under all four at once."
    }
  ]
}
\`\`\`

A timeout is not "B failed." It is "I have no idea what B did." If A retries after case 2, B performs
the side effect twice. If A gives up after case 1 when the write actually needed to happen, data is
lost.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "The retry that is safe under all four outcomes",
  "actors": [
    {
      "id": "a",
      "label": "Service A"
    },
    {
      "id": "b",
      "label": "Service B (charges the card)"
    }
  ],
  "toggles": [
    {
      "id": "dropResponse",
      "label": "Lose the response",
      "description": "B commits the charge and the reply never reaches A."
    }
  ],
  "steps": [
    {
      "from": "a",
      "to": "b",
      "label": "charge 20 dollars, key k1",
      "kind": "request"
    },
    {
      "from": "b",
      "label": "commits the charge once",
      "kind": "note",
      "state": {
        "charges on B": "1"
      }
    },
    {
      "from": "b",
      "to": "a",
      "label": "200 OK, charge ch_1",
      "kind": "response",
      "when": "!dropResponse"
    },
    {
      "from": "a",
      "label": "done, and A knows it",
      "kind": "note",
      "when": "!dropResponse",
      "state": {
        "charges on B": "1"
      }
    },
    {
      "from": "b",
      "to": "a",
      "label": "200 OK, charge ch_1",
      "kind": "response",
      "status": "lost",
      "when": "dropResponse"
    },
    {
      "from": "a",
      "label": "timer expires, A observes silence",
      "kind": "timer",
      "status": "late",
      "when": "dropResponse",
      "predict": {
        "question": "A's timer just expired and nothing came back. What has A learned about the charge?",
        "options": [
          "B did not charge the card, so it is safe to send it again",
          "B charged the card, since it returned no error",
          "Nothing: lost request, lost response, slow peer and dead peer all look like this"
        ]
      }
    },
    {
      "from": "a",
      "to": "b",
      "label": "retry, same key k1",
      "kind": "request",
      "when": "dropResponse"
    },
    {
      "from": "b",
      "label": "key k1 already seen, returns the stored result",
      "kind": "note",
      "when": "dropResponse",
      "state": {
        "charges on B": "1"
      }
    },
    {
      "from": "b",
      "to": "a",
      "label": "200 OK, charge ch_1 replayed",
      "kind": "response",
      "when": "dropResponse"
    }
  ],
  "caption": "Flip the toggle and B still charges exactly once. The retry is safe not because A worked out which of the four outcomes happened, which it cannot, but because the idempotency key makes the duplicate a no-op."
}
\`\`\`

### The fallacies of distributed computing

The fallacies (Deutsch, Gosling, at Sun) are the false assumptions that make people write code that
ignores the four outcomes above. The load-bearing ones: the network is reliable (it is not), latency
is zero (a cross-region round trip is 60 to 150ms), bandwidth is infinite (one write that has to
reach thousands of followers, what Level 3 calls
[fan-out](/learn/system-design/scaling-data/sd-l3-denorm-fanout), saturates the links), topology is
static (nodes and routes change constantly), and transport cost is zero (serialization and TLS,
turning objects into bytes and encrypting them, burn real CPU). Believing any of these produces a
system that works in the demo and falls over in production.

Theory pins this down. In a fully **asynchronous** model (unbounded message delay, no clocks) you
cannot even reliably tell a dead node from a slow one, which is why consensus is impossible there
(FLP). Real systems assume **partial synchrony**: delays are usually bounded but occasionally are
not, and clocks drift. That "occasionally not" is exactly where split-brain and lost writes hide.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "A postmortem describes each incident below. Match each one to the fallacy the design believed.",
  "buckets": [
    "The network is reliable",
    "Latency is zero",
    "Topology is static"
  ],
  "items": [
    {
      "label": "Checkout falls over when a flaky link starts dropping 3 percent of requests",
      "bucket": "The network is reliable",
      "feedback": "The design assumed sends always arrive, so there was no retry or idempotency plan for lost messages."
    },
    {
      "label": "A cross-region call budgeted at 5ms actually takes 120ms and blows the SLO",
      "bucket": "Latency is zero",
      "feedback": "Cross-region round trips run 60 to 150ms. A 5ms budget was written for a network with no latency, which does not exist."
    },
    {
      "label": "Hardcoded replica addresses break when autoscaling replaces the instances",
      "bucket": "Topology is static",
      "feedback": "Nodes and routes change constantly. Anything pinned to a specific address will eventually point at nothing."
    }
  ]
}
\`\`\`

**Interview nuance:** the single most common junior mistake is treating a timeout as a definite
failure and re-issuing a side effect, causing a double charge or duplicate order. The senior answer:
make the operation **idempotent** (safe to repeat, so running it twice leaves the same result as
running it once) with an idempotency key and dedup on the receiver, the mechanism Level 1 builds in
[idempotency and retries](/learn/system-design/foundations/sd-l1-idempotency-retries), so a retry is
safe regardless of which of the four outcomes actually happened. Then retries become a
correctness-preserving tool instead of a bug.

The design implication: every remote interaction must assume the worst. Requests get retried (so
handle **duplicates**), messages arrive out of order (so handle **reordering**), and reads can be
**stale**. This is the baseline contract of talking over a network, not something you sprinkle in
later.

\`\`\`
   A ---- request ----> B      timeout fires. which one?
   A <--- response ---- B      (1) req lost   (2) resp lost
                               (3) B slow     (4) B dead
   A cannot distinguish them from A's side.
\`\`\`

Recap: partial failure means parts fail independently with no global off switch, a timeout is
fundamentally ambiguous (lost request, lost response, slow peer, or dead peer), the fallacies of
distributed computing are the false assumptions that ignore this, and the fix is to design every call
for retries, reordering, duplication, and stale reads, made safe by idempotency.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You are about to write the failure-mode analysis for A calling B. A retry policy is only safe if one property holds. Which one?",
  "options": [
    {
      "label": "The network guarantees exactly-once delivery",
      "feedback": "No network can promise that. Exactly-once behavior is built at the application layer, not the transport, which is why the burden falls on how B processes requests."
    },
    {
      "label": "Timeouts are tuned long enough that slow responses always arrive",
      "feedback": "Tempting, but no timeout value removes the ambiguity. However long you wait, silence still collapses lost request, lost response, slow peer, and dead peer into one observation."
    },
    {
      "label": "The operation is idempotent, so a duplicate attempt changes nothing",
      "correct": true,
      "feedback": "Right. With an idempotency key and dedup on the receiver, a retry is a no-op if the first attempt succeeded and does the work if it did not. Safe under all four outcomes."
    }
  ],
  "reveal": "Carry this into the write-up: enumerate the four timeout outcomes, show why A cannot tell them apart from its side, and make idempotent retry the one reaction that is correct under every outcome."
}
\`\`\`
`.trim()

const capCorrectTeach = `
## The most misquoted result in system design

The folklore version of CAP, "pick 2 of Consistency, Availability, Partition-tolerance," is wrong in
a way that will sink an interview. The correct statement, from Gilbert and Lynch's proof of Brewer's
conjecture, is much narrower: **when a network partition occurs, a system must choose between
consistency and availability.** That is it. CAP says nothing about normal operation, and it is not a
permanent three-way menu.

### What the letters actually mean

- **C (Consistency)** in CAP is **linearizability**: there is a single, up-to-date copy of the data,
  and every read sees the most recent completed write in real-time order. Far stronger than "the
  database doesn't corrupt data." It means no stale reads, ever.
- **A (Availability)** means **every request to a non-failing node gets a non-error response**,
  eventually. A node that returns "try again later" or refuses the write is not available in the CAP
  sense, even though the process is up.
- **P (Partition tolerance)** means the system keeps operating when the network drops or delays
  messages between nodes.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A vendor pitches a two-region database as CA: consistent and available, they simply did not choose partition tolerance. What should you conclude?",
  "options": [
    {
      "label": "Reasonable: CAP says pick two, and they picked C and A",
      "feedback": "That is the folklore version. P is not a menu item you can decline: the network between two regions will partition whether the vendor likes it or not."
    },
    {
      "label": "It can work if they buy a very reliable inter-region link",
      "feedback": "Tempting, but no link is partition-proof. Cables get cut, switches reboot, routes flap. Reliability lowers the frequency; it does not remove the forced choice."
    },
    {
      "label": "The claim is a red flag: for a multi-node system, CA is not a real operating point",
      "correct": true,
      "feedback": "Right. Partitions are a fact of nature for anything spanning a network, so the only honest question is what the system does, CP or AP, when one happens."
    }
  ]
}
\`\`\`

Here is why "pick 2" is nonsense: **P is not optional.** Networks partition. Cables get cut, switches
reboot, a cross-region link saturates. You do not get to choose a world without partitions, so you
cannot "give up P" to keep C and A. That means **CA is not a real operating point** for any system
that spans more than one machine. A single-node database is trivially "CA" only because it has no
network to partition, and calling it CA is the tell that someone learned CAP from a slide, not the
proof.

### The real decision, during a partition

Two nodes that cannot talk each get a write. They cannot both accept it and stay consistent, because
their copies would diverge. So:

- A **CP** system sacrifices availability during the partition: the minority side (or both sides)
  **refuses** writes it cannot safely coordinate, returning errors, to guarantee it never serves or
  accepts inconsistent data. Examples: ZooKeeper, etcd, HBase, a leader-based store where the
  minority steps down.
- An **AP** system sacrifices consistency: **both sides accept** the write and reconcile later
  (last-writer-wins, CRDTs, or surfacing siblings). Examples: DynamoDB, Cassandra, Riak in their
  default modes.

\`\`\`cswidget
{
  "type": "partition-sim",
  "title": "The Choice During a Partition: Refuse or Diverge",
  "predictPrompt": {
    "question": "The link between the two replicas drops and a client on each side writes a different value to the same register. Under AP with last-writer-wins reconciliation, what do you find after the partition heals?",
    "options": [
      "Both values survive and the application is handed siblings to resolve",
      "One side's write silently disappears: whichever timestamp lost",
      "Neither write was accepted, so the register never diverged"
    ]
  },
  "workedExample": "Both replicas agree on the register before anything goes wrong. Cut the link, then fire each side's write yourself: under AP every non-failing node keeps answering, so both replicas accept locally and their copies diverge. Heal, and last-writer-wins keeps whichever write carries the later timestamp and discards the other with no error and no warning: a client got an OK and its write is simply gone. Now flip to CP and replay: the minority side refuses the write it cannot coordinate, returning an error instead of accepting it. That is the whole forced choice CAP actually makes: refuse during the partition, or accept on both sides and pay at reconciliation.",
  "kind": "register",
  "writes": [
    {
      "side": "A",
      "value": "expedited",
      "label": "US client sets shipping to expedited"
    },
    {
      "side": "B",
      "value": "standard",
      "label": "EU client sets shipping to standard"
    }
  ],
  "strategies": [
    "lww"
  ],
  "caption": "CP sacrifices availability (the minority refuses); AP sacrifices consistency (both accept, and last-writer-wins silently drops one write on heal)."
}
\`\`\`

**Interview nuance:** the strongest candidates immediately add that real systems are **not globally
CP or AP.** Consistency is usually **tunable per operation or per key.** Cassandra lets you pick
consistency level ONE (AP-ish) or QUORUM/ALL (CP-ish) on each query. DynamoDB offers eventually
consistent reads (cheap) or strongly consistent reads (a leader round trip). So "is X CP or AP?" is
often the wrong question; the right one is "what does X do to *this* operation during a partition?"

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "A partition splits a cluster and writes keep arriving on both sides. Classify each behavior.",
  "buckets": [
    "CP behavior",
    "AP behavior"
  ],
  "items": [
    {
      "label": "The minority side returns errors for writes it cannot coordinate",
      "bucket": "CP behavior",
      "feedback": "Refusing the write keeps the copies from diverging. Availability is sacrificed on that side to preserve linearizability."
    },
    {
      "label": "Both sides accept the write and reconcile siblings after healing",
      "bucket": "AP behavior",
      "feedback": "Every non-failing node keeps answering, and the price is divergent copies that must be merged later."
    },
    {
      "label": "ZooKeeper rejecting requests after losing quorum",
      "bucket": "CP behavior",
      "feedback": "Coordination stores choose consistency: a node that cannot reach a majority steps back rather than serve possibly stale answers."
    },
    {
      "label": "A Cassandra query at consistency level ONE succeeding on either side",
      "bucket": "AP behavior",
      "feedback": "At level ONE a single replica suffices, so both sides keep taking writes. The same cluster at QUORUM would act CP-ish for that query, which is the tunability point."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Two regions, one severed link, and the choice CAP forces",
  "reveal": "all",
  "nodes": [
    {
      "id": "clientUs",
      "label": "US client",
      "kind": "client"
    },
    {
      "id": "clientEu",
      "label": "EU client",
      "kind": "client"
    },
    {
      "id": "us",
      "label": "Replica 1 (US, majority side)",
      "kind": "db"
    },
    {
      "id": "eu",
      "label": "Replica 2 (EU, minority side)",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "clientUs",
      "to": "us",
      "kind": "sync",
      "label": "write"
    },
    {
      "from": "clientEu",
      "to": "eu",
      "kind": "sync",
      "label": "write"
    },
    {
      "from": "us",
      "to": "eu",
      "kind": "replication",
      "label": "link severed"
    }
  ],
  "groups": [
    {
      "id": "usSide",
      "label": "US side of the partition",
      "nodes": [
        "clientUs",
        "us"
      ]
    },
    {
      "id": "euSide",
      "label": "EU side of the partition",
      "nodes": [
        "clientEu",
        "eu"
      ]
    }
  ],
  "caption": "CP: replica 2 refuses the write it cannot coordinate, so availability is lost on the minority side and linearizability is kept. AP: both replicas accept and reconcile after the heal, so availability is kept and consistency is lost. CA is not an operating point, because P is a fact of nature for anything spanning a network."
}
\`\`\`

Recap: CAP is a forced choice **only during a partition** between linearizable consistency and
availability, P is non-negotiable so CA is not a real operating point, C means linearizability and A
means every non-failing node answers, and most production systems are tunable per operation rather
than globally CP or AP.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The design write asks you to pick partition behavior for a cross-region shopping cart. What shape should a strong answer take?",
  "options": [
    {
      "label": "Declare the whole product CP: carts are user data, so never risk inconsistency",
      "feedback": "Sounds rigorous, but it means 'add to cart' returns errors during a partition, trading real conversions to protect data that can safely merge later."
    },
    {
      "label": "Declare it CA and argue partitions are too rare to design for",
      "feedback": "CA is the one answer that sinks the interview. Cross-region partitions are guaranteed eventually, so the choice cannot be dodged."
    },
    {
      "label": "Choose per operation: keep cart edits available and reconcile, make checkout consistent",
      "correct": true,
      "feedback": "Right. Real systems tune the choice per operation. The cart tolerates divergence and merging; the payment path is where you refuse to proceed without coordination."
    }
  ],
  "reveal": "In your write-up, define C as linearizability and A as every non-failing node answering, rule out CA explicitly, then defend the per-operation split by naming the user-visible consequence of each side."
}
\`\`\`

**Sources:** [Gilbert and Lynch, CAP proof](https://users.ece.cmu.edu/~adrian/731-sp04/readings/GL-cap.pdf) · [Brewer, CAP twelve years later](https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed/) · [Kleppmann: stop calling CP or AP](https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html)
`.trim()

const pacelcTeach = `
## CAP's blind spot: the other 99.99% of the time

CAP only describes behavior **during a partition**, which is a rare event. It says nothing about the
tradeoff you pay on every single request when the network is fine. **PACELC** (Abadi) fills that
hole. Read it as: **if Partition (P), choose Availability or Consistency (A/C); Else (E), choose
Latency or Consistency (L/C).** The first half is just CAP. The second half, the **ELC** part, is the
one that actually shapes your latency budget day to day.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A 3-region store promises linearizable writes. The network is perfectly healthy this week, not a partition in sight. What does each write cost?",
  "options": [
    {
      "label": "Nothing extra: the consistency price is only paid during a partition",
      "feedback": "That is CAP-only thinking, the exact junior tell this lesson names. The coordination that makes a write linearizable happens on every write, healthy network or not."
    },
    {
      "label": "A quorum round trip before every acknowledgement",
      "correct": true,
      "feedback": "Right. The write waits on the second-fastest region every single time, which is tens of milliseconds across three regions. That steady-state tax is the ELC half of PACELC, and it is charged whether or not a partition ever happens."
    },
    {
      "label": "Only reads pay a cost; writes commit locally and replicate in the background",
      "feedback": "Backwards for linearizability: a write acknowledged before reaching a quorum could be lost or invisible to the next reader, so writes are precisely what must wait for coordination."
    }
  ]
}
\`\`\`

### The else-case insight: strong consistency is never free

To guarantee a linearizable read or write, a system must coordinate, and coordination is round trips:

- A **linearizable write** must reach a majority **quorum** (or a single leader that then replicates
  to a quorum) before acknowledging. In a 3-region deployment, that quorum round trip can add **tens
  to over a hundred milliseconds** to every write, because you wait for the second-fastest region.
- A **linearizable read** cannot just read the nearest replica, because that replica might be stale.
  It must either go to the **leader** (a round trip, possibly cross-region) or read from a **quorum**
  and take the newest value.

That is the ELC tax. A system that chooses **EL** (latency over consistency in the normal case)
answers from the nearest replica immediately and risks a stale read. A system that chooses **EC**
pays the coordination round trip on every strongly-consistent operation. A real, measurable
tail-latency cost, not a philosophical one.

\`\`\`cswidget
{
  "type": "calc",
  "title": "The ELC tax, priced against a read SLO",
  "predictPrompt": {
    "question": "Your read p99 budget is 20 ms and the second-nearest region is an 80 ms round trip away. How much of that budget can a quorum read use?",
    "options": [
      "Most of it, as long as the replicas themselves are fast",
      "All of it four times over: geography alone blows the budget",
      "None of it, because quorum reads stay inside one region"
    ]
  },
  "workedExample": "The starting values are the ones from the lesson: a 4 ms read from the nearest replica, an 80 ms round trip to the second-nearest region, and a 20 ms p99 budget. On the EL posture the read costs 4 ms and uses a fifth of the budget. Switch the posture to EC and the same read costs 84 ms, which is 420 percent of the budget, and the headroom goes sharply negative. Then try to rescue it with the sliders you actually control: no local-replica speedup closes an 80 ms gap.",
  "inputs": [
    {
      "kind": "select",
      "id": "posture",
      "label": "Read posture in the else case",
      "options": [
        {
          "label": "EL: nearest replica, may be stale",
          "value": 0
        },
        {
          "label": "EC: leader or quorum read, cross-region",
          "value": 1
        }
      ],
      "initial": 0
    },
    {
      "kind": "slider",
      "id": "local",
      "label": "Read from the nearest replica",
      "min": 1,
      "max": 30,
      "scale": "linear",
      "step": 1,
      "initial": 4,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "cross",
      "label": "Round trip to the second-nearest region",
      "min": 5,
      "max": 250,
      "scale": "linear",
      "step": 5,
      "initial": 80,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "slo",
      "label": "Read p99 budget",
      "min": 5,
      "max": 300,
      "scale": "linear",
      "step": 5,
      "initial": 20,
      "unit": "ms"
    }
  ],
  "outputs": [
    {
      "id": "read",
      "label": "Estimated read p99",
      "expr": "(local + posture * cross) / 1000",
      "format": "duration"
    },
    {
      "id": "share",
      "label": "Share of the budget consumed",
      "expr": "(local + posture * cross) / slo",
      "format": "percent"
    },
    {
      "id": "headroom",
      "label": "Headroom left in the budget (negative misses the SLO)",
      "expr": "(slo - local - posture * cross) / 1000",
      "format": "duration",
      "sparkline": {
        "over": "slo"
      }
    }
  ],
  "caption": "The term that decides this is the one you cannot tune. Consistency in the else case is bought with a round trip whose length is set by the distance between regions, so the L-versus-C choice is settled by an SLO number rather than by preference, and the cure for the staleness users actually notice is a targeted session guarantee."
}
\`\`\`

### The major stores on the spectrum

- **DynamoDB: PA/EL.** Available under partition; normally favors latency, serving
  eventually-consistent reads from the nearest copy, with an opt-in strongly-consistent read as the
  per-operation EC lever.
- **Cassandra: PA/EL.** Available under partition, low-latency by default, with per-query tunable
  consistency (ONE is EL, QUORUM/ALL push toward EC).
- **Spanner: PC/EC.** Consistent during a partition (minority steps down), and even normally it pays
  for consistency: TrueTime commit-wait (deliberately waiting out the clock's uncertainty before
  calling a write done) and Paxos quorum round trips on every commit. Both get a full lesson later in
  this level:
  [physical time, clock uncertainty and HLC](/learn/system-design/distributed-core/sd-l5-physical-time-hlc)
  and [Raft and Paxos](/learn/system-design/distributed-core/sd-l5-raft-paxos).
- **CockroachDB: PC/EC.** Same posture via Raft per-range and hybrid logical clocks: strongly
  consistent, paying quorum latency to be so.
- **PA/EC** also exists (some tunable stores): available under partition but preferring consistency
  when healthy.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Place each behavior on the PACELC spectrum.",
  "buckets": [
    "PA/EL",
    "PC/EC"
  ],
  "items": [
    {
      "label": "DynamoDB default reads served from the nearest copy, possibly stale",
      "bucket": "PA/EL",
      "feedback": "Available under partition, latency-first when healthy. The opt-in strongly consistent read is the per-operation lever toward EC."
    },
    {
      "label": "Cassandra at consistency level ONE",
      "bucket": "PA/EL",
      "feedback": "One replica answers: fastest, possibly stale. Cranking the same query to QUORUM or ALL pushes it toward EC, one cluster spanning the spectrum."
    },
    {
      "label": "Spanner paying a Paxos quorum plus TrueTime commit-wait on every commit",
      "bucket": "PC/EC",
      "feedback": "Consistent during partitions, and it still pays coordination when healthy. That is why Spanner writes cost tens of milliseconds on a perfect network."
    },
    {
      "label": "CockroachDB waiting on a Raft quorum ack for the range",
      "bucket": "PC/EC",
      "feedback": "Same posture as Spanner with different plumbing: Raft per range and hybrid logical clocks instead of atomic-clock hardware."
    }
  ]
}
\`\`\`

**Interview nuance:** the mistake that reads as junior is reasoning **only about partitions**. If you
say "we'll use strong consistency, partitions are rare so it's cheap," you have missed that strong
consistency taxes **every** request. The staff-level move ties it to an **SLO**: "our read p99 budget
is 20ms and we serve from three regions, so I cannot afford a cross-region quorum on the read path; I
choose EL (nearest-replica reads) and layer session guarantees for the cases that need
read-your-writes."

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["System", "If partitioned", "Else (no partition)", "What that costs in practice"],
  "rows": [
    ["DynamoDB", "PA: stay available", "EL: favor latency", "Nearest-copy read, which may be stale"],
    ["Cassandra", "PA: stay available", "EL or EC, per query", "Tunable at the call site: ONE is EL, QUORUM is EC"],
    ["Spanner", "PC: keep consistency", "EC: favor consistency", "Quorum plus commit-wait on every commit"],
    ["CockroachDB", "PC: keep consistency", "EC: favor consistency", "A Raft quorum per range, on every write"]
  ],
  "highlightCols": ["Else (no partition)"],
  "caption": "PACELC reads: if P → (A or C), else E → (L or C). The highlighted column is the half CAP leaves out and the half you pay for constantly, because partitions are rare while the else-case is every single request."
}
\`\`\`

Recap: PACELC extends CAP with the else-case, the latency-vs-consistency tax paid on every request
even with no partition, because linearizable reads and writes need leader or quorum round trips;
DynamoDB and Cassandra are PA/EL while Spanner and CockroachDB are PC/EC, and the senior move is
tying the L-vs-C choice to a concrete latency SLO.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your feed serves three regions with a 20ms read p99 SLO, and the US-to-EU round trip alone is about 80ms. Which posture can hit the SLO on the hot read path?",
  "options": [
    {
      "label": "EC with quorum reads, since correctness comes first",
      "feedback": "Physically impossible: one cross-region round trip already blows the 20ms budget four times over. An SLO is a constraint the consistency choice must obey."
    },
    {
      "label": "EL nearest-replica reads",
      "correct": true,
      "feedback": "Right. Serving from the nearest replica costs single-digit milliseconds and fits inside the 20ms budget, at the price of eventual consistency. Then cure the one staleness users actually notice, their own write missing, with a targeted session guarantee instead of global coordination."
    },
    {
      "label": "EC, but only switched on when a partition is detected",
      "feedback": "This inverts PACELC: EC is the else case, the price paid when the network is healthy. Partitions are where the PA-versus-PC half applies instead."
    }
  ],
  "reveal": "That is the staff-level move to reuse in the design write: place each store on the spectrum, name the round trips behind its posture, and tie the L-versus-C choice to a concrete latency number."
}
\`\`\`

**Sources:** [Abadi, PACELC paper](https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf) · [Google Cloud: Spanner and CAP](https://cloud.google.com/blog/products/databases/inside-cloud-spanner-and-the-cap-theorem) · [Jepsen consistency models](https://jepsen.io/consistency)
`.trim()

const consistencySpectrumTeach = `
## Name the exact point, not the ends

"Strongly consistent" and "eventually consistent" are the two phrases most people know, and they are
not enough. Between them sits a spectrum, and a senior engineer names the exact point rather than
waving at the ends.

**Linearizability** is the strong end. Every operation appears to take effect instantaneously at some
point between its invocation and its response, and that single point respects real-time order: if
write B started after write A returned, every reader sees them in that order. The system behaves as
if there is one copy of the data. This is what lets you build a unique-username check, a distributed
lock, or a leader election, because "did anyone already take this?" has a single global answer. The
cost is coordination: a leader or a quorum, and round trips to agree on order.

**Sequential consistency** relaxes the real-time part. All clients agree on one total order, and each
client's own operations keep their program order, but that global order need not match wall-clock
reality. Cheaper than linearizable, and enough for many caches, but it can surprise you when two
users compare notes out of band ("I posted first, why is mine below yours?").

**Causal consistency** keeps only the orderings that matter: if event A *causally influenced* B (you
read a post, then reply to it), everyone sees A before B. Operations with no causal link can appear
in different orders on different replicas. The crucial property, proved by Mahajan, Alvisi and Dahlin:
**causal consistency is the strongest model you can provide while staying available under a
network partition**. Anything stronger forces you to block or reject writes when the network splits.

**Eventual consistency** promises only that if writes stop, replicas converge. Along the way you see
stale reads, reordered updates, and (without conflict handling) lost writes. Cheapest to run, highest
availability: shopping-cart-scale and like-count-scale systems live here.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Pick the weakest model that is still correct for each piece of data.",
  "buckets": [
    "Linearizable",
    "Causal",
    "Eventual"
  ],
  "items": [
    {
      "label": "Claiming a unique username at signup",
      "bucket": "Linearizable",
      "feedback": "'Did anyone already take this?' needs a single global answer, and only the strong end provides one."
    },
    {
      "label": "A reply must never appear before the comment it answers",
      "bucket": "Causal",
      "feedback": "Reading a comment and replying is a causal link, and causal is the strongest model that stays available under partition, so paying more here buys nothing."
    },
    {
      "label": "A like count that may lag a few seconds behind",
      "bucket": "Eventual",
      "feedback": "Nobody can verify a like count is instantaneously right, so convergence is enough and buys the highest availability."
    },
    {
      "label": "A distributed lock guarding a migration job",
      "bucket": "Linearizable",
      "feedback": "Two holders of one lock is a correctness disaster, so this needs the single-copy illusion with real-time order."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "ladder",
  "title": "The consistency spectrum, by coordination cost",
  "scale": "linear",
  "bands": [
    {
      "label": "Eventual",
      "value": 1,
      "display": "converges",
      "note": "Promises only that replicas converge once writes stop; along the way you see stale reads, reordered updates, and (without conflict handling) lost writes. Cheapest to run, highest availability: like counts and shopping carts live here."
    },
    {
      "label": "Causal",
      "value": 2,
      "display": "cause order",
      "note": "Keeps only the orderings that matter: if A causally influenced B, everyone sees A before B. The strongest model that stays available under a network partition; anything stronger must block or reject writes when the network splits."
    },
    {
      "label": "Sequential",
      "value": 3,
      "display": "total order",
      "note": "All clients agree on one total order and each client keeps its program order, but that order need not match wall-clock reality; two users comparing notes out of band can be surprised."
    },
    {
      "label": "Linearizable",
      "value": 4,
      "display": "real-time order",
      "note": "Behaves as if there is one copy of the data, with real-time order. What unique-username checks, distributed locks, and leader election need; the cost is coordination through a leader or a quorum, and round trips to agree on order."
    }
  ],
  "caption": "Coordination cost rises monotonically toward the strong end. The design skill is picking the weakest model that is still correct for the specific data."
}
\`\`\`

### Pricing coordination in round trips

**Interview nuance:** the coordination cost rises monotonically to the left. Stronger models need
leaders, quorums, or waiting, which costs latency and availability. The design skill is picking the
*weakest* model that is still correct for the specific data.

That cost is not a mood, it is round trips, and round trips are milliseconds you can put in a budget:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Model", "What a read waits for", "Typical read inside one region", "Typical read across three regions"],
  "rows": [
    ["Eventual", "Nothing: the nearest copy answers immediately", "1 to 5 ms", "1 to 5 ms, the copy is next door"],
    ["Causal", "A check that this copy already holds the writes the read depends on", "2 to 10 ms", "2 to 10 ms, plus a wait whenever the local copy is behind"],
    ["Sequential", "Its turn in one order everybody agrees on", "5 to 20 ms", "50 to 150 ms"],
    ["Linearizable", "A leader or a majority of copies, before anyone sees an answer", "10 to 30 ms", "100 to 200 ms"]
  ],
  "highlightCols": ["Typical read across three regions"],
  "caption": "Order of magnitude, not a benchmark. Each rung up buys its extra promise with another round trip, and once the copies sit in different regions that round trip is 60 to 150 ms of pure geography, which no amount of faster hardware shortens. A 20 ms read budget therefore rules out the bottom two rows before anyone argues about correctness."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Spanner advertises serializable transactions. Does that alone tell you its replicas never serve stale reads?",
  "options": [
    {
      "label": "Yes: serializable is the strongest level, so reads must be fresh too",
      "feedback": "Tempting because both sound like 'the strongest', but serializability is an isolation property about how concurrent transactions interleave. By itself it says nothing about replica freshness."
    },
    {
      "label": "No: transaction isolation and replication consistency are different axes",
      "correct": true,
      "feedback": "Right. One axis governs interleaving transactions, the other governs how up-to-date the copies are. Spanner happens to provide both, but neither implies the other."
    }
  ]
}
\`\`\`

### Replication consistency vs ACID isolation

One more axis people conflate. **Replication consistency** (this spectrum: how up-to-date are the
copies) is *not* the same as **ACID isolation** (serializable, snapshot, read-committed: how
concurrent transactions interleave). Spanner is linearizable *and* serializable; a system can be one
without the other. Naming which axis you mean is a fast credibility signal.

Recap: name the specific model (linearizable, sequential, causal, eventual) and its coordination
cost, remember causal is the strongest model available under partition, keep replication consistency
separate from ACID isolation, and always reach for the weakest model that is still correct.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A candidate designs every data path in their system as linearizable 'to be safe'. What is the main flaw?",
  "options": [
    {
      "label": "Nothing: stronger is always safer",
      "feedback": "Safer against staleness, but every operation now pays leader or quorum coordination in latency and availability, including data like counters that never needed it."
    },
    {
      "label": "Every path pays coordination it does not need",
      "correct": true,
      "feedback": "Right. Coordination cost rises monotonically toward the strong end, so a leader or quorum round trip now lands on paths that never needed one, and anything stronger than causal must block or reject writes during a partition. The graded skill is matching each piece of data to the weakest model that keeps it correct."
    },
    {
      "label": "Linearizability cannot actually be built in practice",
      "feedback": "It can, and systems like Spanner and etcd do. The objection is cost and blast radius, not feasibility."
    }
  ],
  "reveal": "In the design write, name the exact point per data item: linearizable for the uniqueness check or lock, causal for reply threads, eventual for counters, and say which axis, replication consistency or ACID isolation, each claim lives on."
}
\`\`\`
`.trim()

const sessionGuaranteesTeach = `
## Placing session guarantees on the consistency spectrum

Level 3's [replication lag and session guarantees](/learn/system-design/scaling-data/sd-l3-replication-lag-session)
lesson introduced the four **client-centric session guarantees** (from the Bayou system) and how to
implement them. This lesson credits that treatment and adds the theory frame the interview rewards:
where these per-client promises sit on the consistency spectrum from the previous lesson, and why
they are the pragmatic default for user-facing reads.

A self-contained recap of the four, since nothing here is corrupted (a read just hit a replica that
lags the primary, and each guarantee cures one symptom of that lag):

- **Read-your-writes:** after you write a value, your own later reads never return an *older* one.
- **Monotonic reads:** once you have seen a value, later reads never show an *earlier* state.
- **Monotonic writes:** your writes are applied in the order you issued them.
- **Writes-follow-reads:** if you read X and then write Y in response, everyone sees X before Y.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Match each bug report to the session guarantee it violates.",
  "buckets": [
    "Read-your-writes",
    "Monotonic reads",
    "Writes-follow-reads"
  ],
  "items": [
    {
      "label": "You save a new bio, refresh, and the old bio is back",
      "bucket": "Read-your-writes",
      "feedback": "Your own later read returned something older than your own write: the refresh hit a replica lagging the primary."
    },
    {
      "label": "A thread shows 10 comments, then a refresh shows 8",
      "bucket": "Monotonic reads",
      "feedback": "You saw a state and a later read showed an earlier one. Time went backwards because the second read hit a staler replica than the first."
    },
    {
      "label": "Some users see your answer to a question before the question itself",
      "bucket": "Writes-follow-reads",
      "feedback": "You read the question and wrote the answer in response, so everyone should observe them in that order. This one constrains what other observers see of your causal chain."
    }
  ]
}
\`\`\`

Implementation was covered in depth in Level 3, so one line here: pin a user's reads to the primary or
a caught-up replica for a short window after a write (**sticky routing**, single-device), or return a
**logical version token** (an LSN or commit timestamp) that later reads carry so the read path waits
for a replica caught up past it (**version tokens**, the only option that survives the phone-write then
laptop-read cross-device case, because a cookie-scoped sticky session does not travel).

\`\`\`cswidget
{
  "type": "replication-lag",
  "title": "Buying Session Guarantees: Token vs Stickiness",
  "predictPrompt": {
    "question": "The write commits on the primary during the burst and a later read lands on a lagging replica. Which mechanism honors read-your-writes while still letting a replica serve the read?",
    "options": [
      "Sticky routing, because the read is pinned to the primary",
      "A version token, because the read waits for a replica caught up past the write",
      "Neither, only linearizable reads can prevent the stale result"
    ]
  },
  "workedExample": "One primary streams to two replicas, and the second lags noticeably once the burst begins. The user writes during the burst and reads moments later from that lagging replica, so with no guarantee in place their own write is missing. Each cure maps to a session guarantee. Sticky routing pins the session to the primary for a window after the write: read-your-writes for that one device, and because the session keeps reading a single non-regressing view, monotonic reads too. The version token is the write's commit position carried with later reads: the read path holds the read until the replica has applied past the token, and since the token travels with the user rather than with one cookie, it is the option that survives the phone-write then laptop-read case.",
  "followers": 2,
  "writeRate": 2,
  "applyRate": 6,
  "ticks": 200,
  "burst": {
    "from": 20,
    "to": 50,
    "multiplier": 5
  },
  "scenario": {
    "writeTick": 30,
    "readTick": 33,
    "follower": 1
  },
  "caption": "Session guarantees are per-client promises bought cheaply: stickiness gives one device a single non-regressing view, the version token makes read-your-writes travel with the user, and neither costs anything close to linearizability."
}
\`\`\`

### Where they land, and why that is the point

The previous lesson lined up the *global* models: linearizable, sequential, causal, eventual, ordered
by how much they constrain what **all** clients observe. Session guarantees are a different cut of the
same problem. They are **client-centric**: each one constrains only what a *single* client sees of its
*own* actions, and says nothing about how two different users are ordered relative to each other. That
is exactly why they are cheap, and why they do not sit as one point on that global line.

Two framings worth carrying into an interview:

- **Relative strength.** For one client's own view the guarantees are real, but globally they are
  **weaker than causal consistency**: causal ordering holds across all observers, session guarantees
  hold only within your own session. Taken together, the four compose to *per-client* causal
  consistency, not the global causal consistency of the spectrum lesson.
- **Why they win in practice.** Almost every "the app feels broken" report (you edit your bio and the
  old one returns, a thread flickers between 8 and 10 comments) is a per-user staleness bug, not a
  cross-user ordering bug. Session guarantees kill exactly that class for the cost of a token compare
  while leaving the read fleet unpinned. The senior move is refusing to reach for linearizability when
  the product only needs "the user sees their own action," and reserving the strong end for genuinely
  global invariants (a uniqueness check, a lock, "claim this seat").

Recap: session guarantees are the client-centric cut of the consistency spectrum, weaker than global
causal because they bind only one client's own view (though the four together give per-client causal);
implement them with sticky routing or version tokens (Level 3 has the depth), and prefer them over
linearizability for user-facing reads, escalating only for truly global invariants.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The stale-bio bug must be fixed cross-device: the user edits on their phone, then reads on their laptop. Which fix actually works?",
  "options": [
    {
      "label": "Sticky routing: pin the user's reads to the primary via a session cookie",
      "feedback": "Tempting, and it works single-device, but a cookie-scoped sticky session does not travel from the phone to the laptop. The laptop's read path never learns a write happened."
    },
    {
      "label": "A logical version token from the write that the user's later reads carry",
      "correct": true,
      "feedback": "Right. The token travels with the user's account rather than one device, so the laptop's read can wait for a replica caught up past that commit point."
    },
    {
      "label": "Make all reads linearizable so staleness is impossible",
      "feedback": "It would fix the bug, but at global coordination cost on every read for every user, to cure a per-client symptom. That is exactly the escalation this lesson tells you to refuse."
    }
  ],
  "reveal": "That is the frame to carry into the design write: session guarantees are per-client promises, cheaper than any global model, so spend them on user-facing reads and reserve linearizability for genuinely global invariants like uniqueness checks and locks."
}
\`\`\`
`.trim()

const logicalClocksTeach = `
## Ordering events without a shared clock

In a distributed system you cannot trust wall clocks to order events, and there is no shared clock at
all. Yet you constantly need to answer "did A happen before B, or were they concurrent?" **Logical
clocks** answer that using only message passing, via Lamport's **happens-before** relation (written
A → B):

- If A and B are on the same node and A came first, then A → B.
- If A is a *send* and B is the matching *receive*, then A → B.
- Transitivity: if A → B and B → C then A → C.
- If neither A → B nor B → A, the events are **concurrent**, written A ∥ B. Concurrency is the
  interesting case: it is where two clients may have independently updated the same thing.

### What is a Lamport clock?

A **Lamport clock** is a single integer counter per node, advanced on every local event and carried
on every message, so that an event which causally precedes another always holds the smaller number.

Each node keeps an integer counter. Increment it on every local event; stamp outgoing messages; on
receive, set your counter to \`max(local, received) + 1\`. The guarantee: if A → B then
\`L(A) < L(B)\`. This gives a **total order** (break ties by node id) that never contradicts
causality: enough to agree on a single order for a replicated log.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Event A has Lamport timestamp 4 and event B has timestamp 9, on different nodes. What do the stamps prove?",
  "options": [
    {
      "label": "A happened before B",
      "feedback": "Tempting: the guarantee reads that way, but it only runs in one direction. Causality forces the timestamps; the timestamps do not prove causality."
    },
    {
      "label": "Nothing about causality: A and B may be concurrent",
      "correct": true,
      "feedback": "Right. Two concurrent events on different nodes can carry any pair of Lamport values, so 4 versus 9 says nothing about whether either influenced the other."
    },
    {
      "label": "B happened before A, since larger stamps mean later on the wall clock",
      "feedback": "Lamport counters are not wall clocks. A causally earlier event can never carry the larger stamp, but these two events may simply be unrelated."
    }
  ]
}
\`\`\`

The catch, and the single most-probed point here: the implication only goes one way. \`L(A) < L(B)\`
does **not** imply A → B. Two concurrent events on different nodes can have any Lamport values, so a
smaller timestamp tells you nothing about causation. **Lamport clocks cannot detect concurrency.**
They can order everything; they cannot tell you *which orderings were forced by causality and which
were arbitrary*.

### A Lamport clock message exchange, step by step

Three nodes, two messages, every counter starting at zero. Each row applies the same rule: a local
event adds one, a send carries the sender's new value, and a receive takes
\`max(local, received) + 1\`.

| # | Event | Counters after (A, B, C) | Timestamp of the event |
| --- | --- | --- | --- |
| 1 | A does local work | (1, 0, 0) | 1 |
| 2 | A sends m1 to B | (2, 0, 0) | 2, carried on m1 |
| 3 | C does local work, talking to nobody | (2, 0, 1) | 1 |
| 4 | B receives m1: max(0, 2) + 1 | (2, 3, 1) | 3 |
| 5 | B does local work | (2, 4, 1) | 4 |
| 6 | B sends m2 to C | (2, 5, 1) | 5, carried on m2 |
| 7 | C receives m2: max(1, 5) + 1 | (2, 5, 6) | 6 |

Read it twice. Step 1 on A genuinely happens-before step 7 on C, through m1 and then m2, and the
stamps climb 1 < 3 < 6 to match: causality forces the numbers. Now compare step 3 on C (stamp 1) with
step 2 on A (stamp 2). No message and no shared node connects them, so neither influenced the other,
yet the stamps still came out ordered. That order is an artifact of counting, and nothing in the pair
of numbers admits it.

### What is a vector clock?

A **vector clock** is one counter per node carried as a whole vector, so comparing two stamps element
by element proves either that one event caused the other or that the two were concurrent.

Each node keeps a vector with one counter per node. On a local event, increment your own slot. On
send, attach your whole vector. On receive, take the element-wise max, then increment your own slot.
Compare two vectors:

- V(A) < V(B) (every element ≤, at least one <) means **A → B**.
- V(B) < V(A) means B → A.
- Neither dominates means **A ∥ B, concurrent**, and if they touched the same key, a **conflict**.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "V(A) is [2,1,0] and V(B) is [1,2,0]. What is the relationship?",
  "options": [
    {
      "label": "A happened before B, because A leads in the first slot",
      "feedback": "Dominance must hold element-wise: every slot less-or-equal and at least one strictly less. B leads in the second slot, so A does not dominate."
    },
    {
      "label": "B happened before A, because B leads in the second slot",
      "feedback": "The same trap mirrored: A leads in the first slot, so B does not dominate either."
    },
    {
      "label": "Neither dominates: they are concurrent, and a conflict if they touched the same key",
      "correct": true,
      "feedback": "Right. Each vector leads somewhere, so no causal order exists between them. This detection is exactly what Lamport clocks cannot do."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Vector clocks detecting concurrency",
  "actors": [
    {
      "id": "a",
      "label": "Node A"
    },
    {
      "id": "b",
      "label": "Node B"
    },
    {
      "id": "c",
      "label": "Node C"
    }
  ],
  "steps": [
    {
      "from": "a",
      "label": "local event, A bumps its own slot",
      "kind": "note",
      "state": {
        "V(A)": "[1,0,0]",
        "V(B)": "[0,0,0]",
        "V(C)": "[0,0,0]"
      }
    },
    {
      "from": "a",
      "to": "b",
      "label": "message carrying [1,0,0]",
      "kind": "request",
      "state": {
        "V(A)": "[1,0,0]",
        "V(B)": "[0,0,0]",
        "V(C)": "[0,0,0]"
      }
    },
    {
      "from": "b",
      "label": "element-wise max, then bump own slot",
      "kind": "note",
      "state": {
        "V(A)": "[1,0,0]",
        "V(B)": "[1,1,0]",
        "V(C)": "[0,0,0]"
      }
    },
    {
      "from": "c",
      "label": "local event, no contact with A or B",
      "kind": "note",
      "state": {
        "V(A)": "[1,0,0]",
        "V(B)": "[1,1,0]",
        "V(C)": "[0,0,1]"
      }
    },
    {
      "from": "b",
      "label": "compare [1,1,0] against [0,0,1]",
      "kind": "note",
      "state": {
        "V(A)": "[1,0,0]",
        "V(B)": "[1,1,0]",
        "V(C)": "[0,0,1]"
      },
      "predict": {
        "question": "B holds [1,1,0] and C holds [0,0,1]. Which relationship do the vectors prove?",
        "options": [
          "B happened before C, because B leads in the A slot and the B slot",
          "C happened before B, because C leads in the C slot",
          "Neither dominates, so the two events are concurrent",
          "Nothing at all: vectors only order events on the same node"
        ]
      }
    },
    {
      "from": "c",
      "label": "neither dominates: concurrent",
      "kind": "note",
      "status": "late",
      "state": {
        "V(A)": "[1,0,0]",
        "V(B)": "[1,1,0]",
        "V(C)": "[0,0,1]",
        "result": "concurrent, surface both as siblings"
      }
    }
  ],
  "caption": "Dominance has to hold in every slot at once: B leads in the A and B slots, C leads in the C slot, so no causal order exists between them. A Lamport clock would still hand you an order here and never tell you it was arbitrary."
}
\`\`\`

That detection is why **Dynamo and Riak use vector clocks (technically version vectors, one entry per
replica) to surface *siblings***: when a read finds two concurrent versions, it returns both to the
application (or a merge function / LWW / CRDT) rather than silently picking one and losing a write.

### Lamport vs vector vs hybrid logical clocks

| Clock | Ordering it gives | Size per stamp | Detects concurrency | Reach for it when |
| --- | --- | --- | --- | --- |
| Lamport | Total order that never contradicts causality | One integer | No | One agreed order is all you need, as in a replicated log |
| Vector (version vector) | Partial order that is exactly causality: dominance means one caused the other | One integer per participant, so O(N) | Yes | Concurrent writes to a key must be found rather than silently resolved |
| Hybrid logical clock (HLC) | Total order that respects causality and stays close to wall-clock time | A physical timestamp plus a small counter, constant size | No | Timestamps must also mean something against real time, as in an MVCC read "as of" an instant |

The rule underneath the table: only per-participant state can prove two events were independent, so
the vector is the only one of the three that detects concurrency, and O(N) is what it charges for
that. The HLC row is the next lesson's whole subject,
[physical time, clock uncertainty and HLC](/learn/system-design/distributed-core/sd-l5-physical-time-hlc).

**Interview nuance, the costs.** Vector clocks are **O(N)** in the number of participants. Worse, in
a system with many transient actors (mobile clients writing directly), the vector grows without bound
because each new writer adds a slot, and you cannot easily garbage-collect entries for actors that
may still return. This **GC / unbounded-growth problem** is why Dynamo keys version vectors on the
small fixed set of storage nodes rather than per-client, and why pruning old entries risks
false-concurrent readings.

Recap: Lamport clocks give a causality-respecting total order but cannot detect concurrency;
vector/version clocks do detect concurrency and let leaderless stores surface conflict siblings, at
O(N) size and a real garbage-collection problem when actors churn.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Last pass before the design write: which clock does each job describe?",
  "buckets": [
    "Lamport clock",
    "Vector clock"
  ],
  "items": [
    {
      "label": "Agree on one total order of entries for a replicated log",
      "bucket": "Lamport clock",
      "feedback": "A single integer plus a node-id tiebreak yields a total order that never contradicts causality, which is all a log needs."
    },
    {
      "label": "Detect that two writes to a key were concurrent and surface both as siblings",
      "bucket": "Vector clock",
      "feedback": "Only element-wise comparison can prove concurrency, which is why Dynamo-style stores use version vectors instead of silently dropping a write."
    },
    {
      "label": "Stay constant-size no matter how many writers show up",
      "bucket": "Lamport clock",
      "feedback": "One counter per node, one integer per stamp. The price is blindness to concurrency."
    },
    {
      "label": "Risks unbounded growth, and false concurrency if old entries are pruned",
      "bucket": "Vector clock",
      "feedback": "One slot per participant means churny writers grow the vector without bound, the GC problem that pushes systems to key vectors on a small fixed replica set."
    }
  ],
  "reveal": "In the design write, pick the clock by the question you must answer: 'give me one order' is Lamport territory, while 'tell me whether these conflicted' demands a vector, paid for in O(N) size and GC care."
}
\`\`\`
`.trim()

const physicalTimeHlcTeach = `
## Wall-clock ordering silently destroys data

Stamping each write with \`now()\` and letting the highest timestamp win (last-writer-wins) feels
obvious and is wrong in a way that silently destroys data. Knowing exactly why is a staff-level
distinguisher.

**Clocks drift, and drift is not small.** Machine clocks are quartz oscillators that run fast or slow
with temperature. **NTP** disciplines them over the network but leaves them off by anywhere from a
few milliseconds to tens or even hundreds of milliseconds, and NTP can step a clock *backward* when
it corrects. **PTP** does better (sub-microsecond in a datacenter) but needs special hardware. So at
any instant, two nodes can disagree about "now" by tens of milliseconds.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Node A's clock runs 50 ms ahead of node B's. A user writes a fresh value on node B at real time T. A stale retry of an older write then lands on node A. Under last-writer-wins on wall-clock timestamps, which write survives?",
  "options": [
    {
      "label": "Node B's write, the genuinely newer one",
      "feedback": "Tempting, because LWW is supposed to keep the latest write. But it compares timestamps, not real time, and node A's clock runs 50 ms ahead, so the stale retry carries the higher stamp and B's newer value loses."
    },
    {
      "label": "Node A's stale retry",
      "correct": true,
      "feedback": "Right. Node A stamps the stale retry T plus 50 ms, which reads higher than B's stamp, so LWW keeps the older write and discards the genuinely newer one with no error and no log entry. Clock skew is a correctness input, not just a dashboard metric."
    },
    {
      "label": "Neither: LWW keeps both versions",
      "feedback": "Keeping both versions is what version vectors and sibling values do. Plain LWW detects nothing: it compares the two stamps, keeps the higher one, and silently throws the other write away."
    }
  ]
}
\`\`\`

**Now run last-writer-wins on wall-clock timestamps.** Node A's clock is 50 ms ahead. A user writes X
on node B (correct value, real time T). A stale retry lands on node A, whose clock reads T+50 ms even
though it happened *first* in real causal terms. LWW keeps the higher timestamp, so node A's write
wins and node B's newer, correct write is **silently discarded**. No error, no log, just a lost
update. This is the classic Cassandra LWW-under-skew data-loss story. **Clock skew is a correctness
input, not just a dashboard metric.**

### Hybrid Logical Clocks (HLC)

An HLC timestamp combines a **physical component** (kept close to NTP wall time) with a **logical
counter** that breaks ties and preserves causality. On an event, HLC takes
\`max(local physical clock, physical part of last seen timestamp)\` and, if the physical part did not
advance, bumps the logical counter. The result: timestamps stay within a bounded distance of real NTP
time (human-meaningful, roughly sortable), and they *also* guarantee that if A → B then
HLC(A) < HLC(B), which pure wall clocks do not. HLC needs **no special hardware**, just NTP, which is
why **CockroachDB and MongoDB use it**. Its limit: HLC gives causal ordering and monotonicity, but it
cannot by itself give *external* (linearizable) consistency across nodes.

### The residual window, and what a read does about it

HLC fixes causality but it cannot make two clocks agree, so a gap survives: a write stamped slightly
*after* your read timestamp may in real time have happened slightly *before* it, because the node
that stamped it runs ahead. A system on commodity hardware closes that gap on the read path. It
configures a **maximum clock offset** (CockroachDB's default is 500ms), and every read at timestamp
T carries an **uncertainty interval** \`[T, T + max offset]\`. A value found inside that interval
cannot be ordered against the read, so the transaction does not guess. It **restarts at a higher
timestamp**, above the ambiguous value, which makes the value unambiguously past.

\`\`\`
 max offset 500ms. Txn R starts on node n2 and reads at T = 10:00:00.000,
 so its uncertainty interval is [10:00:00.000, 10:00:00.500].

 Versions stored for key acct/9 (MVCC, HLC-stamped):
   v1  09:59:58.900  balance 40   below T, definitely in R's past
   v2  10:00:00.180  balance 90   INSIDE the interval, real order unknown
   v3  10:00:04.000  balance 25   above the interval, definitely later

 t0  R reads acct/9 and finds v2 stamped 10:00:00.180
 t1  did v2 happen before or after R started? The node that stamped it
     may run up to 500ms ahead, so that stamp could be real time
     09:59:59.680. Unknowable from the timestamps alone.
 t2  returning 40 might discard a write that really came first, and
     returning 90 at timestamp T would place it in R's past on a guess
 t3  R restarts with its read timestamp pushed just above v2, so v2 is
     now definitely past, and reads 90
 t4  v3 sits outside the new interval, so it stays invisible to R
\`\`\`

That restart is the commodity-hardware counterpart to Spanner's commit-wait, and the pair is worth
saying out loud in an interview: the same clock uncertainty has to be paid somewhere, and you choose
where. Spanner pays it on every **write**, holding locks for roughly 2 epsilon before acknowledging.
CockroachDB pays it on the **reads that actually hit an ambiguous value**, as a restart. Writes stay
cheap, contended recent rows restart more often, and a wider offset means a wider window and more
restarts. That is also why the offset is enforced rather than advisory: a node that finds its clock
out of sync with half the cluster by 80% of the configured maximum, 400ms at the 500ms default,
shuts itself down rather than serve orders it cannot justify.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A read transaction at timestamp T finds a value stamped 180ms after T. The configured maximum clock offset is 500ms, so that value sits inside the read's uncertainty interval. What does the transaction do?",
  "options": [
    {
      "label": "Returns the older value, since the newer one is stamped after the read timestamp and is therefore in the future",
      "feedback": "A stamp above T is exactly what makes it ambiguous rather than future. The writer's clock may run up to 500ms ahead, so a stamp of T plus 180ms can belong to an event that really happened before this read began."
    },
    {
      "label": "Restarts at a timestamp above that value, because their real order is unknown",
      "correct": true,
      "feedback": "Right. Push the read timestamp above the ambiguous value and retry: the value is now definitely in the past, so the result cannot violate the real order. The cost is a restart, which is why a wide offset is expensive."
    },
    {
      "label": "Waits out the 500ms window and then returns the newer value",
      "feedback": "That is commit-wait, and Spanner pays it on the WRITE path. Waiting does not help a reader: the ambiguous write already exists, so the only safe move is to order yourself after it."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Google built TrueTime on GPS receivers and atomic clocks in every datacenter. When Spanner asks TrueTime for the current time, what does the API return?",
  "options": [
    {
      "label": "A single exact timestamp: atomic clocks engineer the uncertainty away",
      "feedback": "Tempting, because the hardware is exotic. But no clock infrastructure can eliminate uncertainty, it can only shrink it, and pretending it is zero would reintroduce the LWW bug at a smaller scale."
    },
    {
      "label": "An interval from earliest to latest that is guaranteed to contain the true time",
      "correct": true,
      "feedback": "Right. TrueTime is honest about uncertainty: it returns a bounded interval a few milliseconds wide, and Spanner turns that bound into a safety guarantee by waiting it out before acknowledging commits."
    },
    {
      "label": "A physical timestamp plus a logical counter for breaking ties",
      "feedback": "That is HLC, the commodity-hardware approach. TrueTime does not need a logical counter because it exposes uncertainty directly as an interval and handles it with commit-wait."
    }
  ]
}
\`\`\`

### Google TrueTime

TrueTime attacks the problem from the hardware side. Every datacenter has **GPS receivers and atomic
clocks**, and the TrueTime API returns an **interval** \`[earliest, latest]\` with a guaranteed
bound: \`now()\` is somewhere in that window, and the uncertainty (epsilon) is typically a few
milliseconds. Spanner uses this for **commit-wait**: when a transaction commits at timestamp \`t\`,
Spanner *waits out epsilon* (until \`TT.now().earliest > t\`) before releasing locks and
acknowledging. That deliberate wait guarantees any transaction that starts later gets a strictly
higher timestamp, giving Spanner **external consistency (linearizability) globally**. The price: a
couple of milliseconds of added commit latency on every write, plus GPS and atomic clocks in every
datacenter. The interval is **twice epsilon wide**, so the expected wait is about \`2 * epsilon\`, and
the transaction spends all of it still holding its locks.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Commit-wait: what bounded clock uncertainty costs every write",
  "predictPrompt": {
    "question": "A GPS antenna degrades and TrueTime's uncertainty widens from 4 ms to 12 ms. What happens to one contended row?",
    "options": [
      "Nothing: the wait is per transaction, so throughput is untouched",
      "Its ceiling on commits per second nearly halves",
      "Reads slow down, but writes are unaffected"
    ]
  },
  "workedExample": "Start at Spanner's published numbers: about 4 ms of uncertainty and a 10 ms Paxos quorum round trip. The commit-wait is roughly 8 ms, the locks are held for about 18 ms in total, and one contended row therefore tops out near 55 commits per second no matter how much hardware you point at it. Now drag uncertainty out to 12 ms, which is what a failing time master looks like, and watch the ceiling fall while every individual commit still looks fast.",
  "inputs": [
    {
      "kind": "slider",
      "id": "epsilon",
      "label": "Clock uncertainty (epsilon) reported by TrueTime",
      "min": 0.5,
      "max": 20,
      "scale": "linear",
      "step": 0.5,
      "initial": 4,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "quorum",
      "label": "Paxos quorum round trip for the commit",
      "min": 1,
      "max": 100,
      "scale": "linear",
      "step": 1,
      "initial": 10,
      "unit": "ms"
    }
  ],
  "outputs": [
    {
      "id": "wait",
      "label": "Commit-wait, twice epsilon",
      "expr": "2 * epsilon / 1000",
      "format": "duration"
    },
    {
      "id": "hold",
      "label": "How long the commit holds its locks",
      "expr": "(quorum + 2 * epsilon) / 1000",
      "format": "duration"
    },
    {
      "id": "ceiling",
      "label": "Ceiling on commits per second for one contended row",
      "expr": "1000 / (quorum + 2 * epsilon)",
      "format": "number",
      "unit": "commits/s",
      "sparkline": {
        "over": "epsilon"
      }
    }
  ],
  "caption": "The wait is not latency you can hide behind more replicas: it happens with the locks held, so it sets a hard ceiling on how fast a single hot row can commit. Clock uncertainty is a throughput input as well as a correctness one, which is why Spanner alerts on epsilon rather than merely reporting it."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Approach", "How it orders writes", "What it guarantees", "What it costs"],
  "rows": [
    ["LWW on wall clock", "highest timestamp wins", "Nothing under skew: an older write can beat a newer one", "Silent data loss, with no error to alert on"],
    ["HLC", "physical time (NTP) plus a logical counter", "Causal and monotonic ordering", "No special hardware, paid for later by read restarts inside the uncertainty interval"],
    ["TrueTime", "an [earliest, latest] interval plus commit-wait ε", "External consistency, that is, global linearizability", "GPS and atomic clocks in every datacenter, plus a few ms on every commit"]
  ],
  "highlightCols": ["What it guarantees"],
  "caption": "The middle row is why HLC is the default answer: it buys real causal ordering for the price of a counter. The top row is the one to name as a hazard, because its failure mode is silent."
}
\`\`\`

**Interview nuance:** the choice is HLC versus TrueTime, and it is a hardware-versus-guarantee trade.
If you control your datacenters and need global linearizable transactions, TrueTime-style bounded
uncertainty plus commit-wait is worth the hardware cost. If you run on commodity cloud with only NTP,
HLC gets you causal, monotonic timestamps for free, and you accept that you are not externally
consistent without an extra coordination step. Saying "just use timestamps" without addressing skew
is the tell that someone has not built this.

Recap: NTP/PTP drift is tens of milliseconds and real, LWW on wall-clock timestamps silently drops
writes under skew, HLC gives causal + monotonic timestamps on plain NTP hardware, and TrueTime's
bounded interval plus commit-wait buys global external consistency at the cost of GPS/atomic-clock
infrastructure and a few ms per commit. The skew HLC cannot remove is handled on the read path: a
read carries an uncertainty interval of [T, T + max offset] and restarts at a higher timestamp when
it meets a value inside it, which is where commodity hardware pays what Spanner pays at commit.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Before you design timestamp ordering for the multi-region database, match each property to the approach it describes.",
  "buckets": [
    "Wall-clock LWW",
    "HLC",
    "TrueTime plus commit-wait"
  ],
  "items": [
    {
      "label": "Can silently discard a newer write when one clock runs tens of ms ahead",
      "bucket": "Wall-clock LWW",
      "feedback": "Under skew the older write carries the higher timestamp, so the newer value is dropped with no error."
    },
    {
      "label": "Causal, monotonic timestamps on plain NTP hardware, nothing special to install",
      "bucket": "HLC",
      "feedback": "The physical part tracks NTP and the logical counter preserves causality, which is why CockroachDB and MongoDB use it."
    },
    {
      "label": "Global external consistency, paid for with GPS and atomic clocks plus a few ms of commit latency",
      "bucket": "TrueTime plus commit-wait",
      "feedback": "Waiting out epsilon before acknowledging guarantees every later transaction gets a strictly higher timestamp."
    },
    {
      "label": "Preserves causal order but cannot alone guarantee external consistency across nodes",
      "bucket": "HLC",
      "feedback": "Two causally unrelated writes can still order in a surprising way; linearizability needs an extra coordination step on top."
    }
  ],
  "reveal": "This is your decision axis for the design write: HLC by default on commodity cloud, a TrueTime-style bounded interval plus commit-wait when you own the hardware and need global external consistency, and never bare wall-clock LWW."
}
\`\`\`

**Sources:** [Spanner paper (OSDI 2012)](https://research.google/pubs/spanner-googles-globally-distributed-database/) · [TrueTime external consistency](https://cloud.google.com/spanner/docs/true-time-external-consistency) · [Lamport: Time, Clocks, Ordering](https://lamport.azurewebsites.net/pubs/time-clocks.pdf)
`.trim()

const smrTotalOrderTeach = `
## One machine underneath them all

Almost every strongly consistent distributed system (etcd, ZooKeeper, Kafka's controller,
CockroachDB, Spanner) is secretly the same machine underneath. That machine is **state-machine
replication (SMR)**, and understanding it collapses a dozen scary systems into one idea.

Start with a deterministic state machine: a program whose next state depends only on its current
state and the next input. A key-value store is a perfect example. \`SET x=5\`, \`DELETE y\`,
\`INCR z\` are commands, and if you apply the same commands in the same order starting from the same
empty state, you land in exactly the same final state, every time, on every machine. That is the
whole trick. If you can get N replicas to apply the **same sequence of commands in the same order**,
they will all hold identical state, with no further coordination needed.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The command 'SET x = now()' enters the replicated log. Every replica applies the exact same log in the exact same order. Do the replicas end up with identical state?",
  "options": [
    {
      "label": "Yes: same commands in the same order always produce the same state",
      "feedback": "Tempting, that is the SMR promise you just read. But the promise only holds when apply is deterministic, and 'now()' evaluates differently on every replica's clock, so their states diverge even though the log matches."
    },
    {
      "label": "No: each replica evaluates 'now()' on its own clock, so they silently diverge",
      "correct": true,
      "feedback": "Right. The log looks perfectly healthy while the replicas quietly disagree. Keep reading for the fix: nondeterminism has to be resolved before the command enters the log."
    }
  ]
}
\`\`\`

So the replication problem reduces to one thing: getting every replica to agree on a single ordered
log of commands. This ordering primitive has a name, **total-order broadcast** (atomic broadcast):
every correct node delivers the same set of messages in the same order. The deep result:
**total-order broadcast is equivalent to consensus**. You can build one from the other. This is why
"how do I keep my replicas consistent" and "I need a consensus algorithm" are the same question
wearing different clothes.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your team has a working total-order broadcast primitive. A teammate insists you still need to bolt on a separate consensus algorithm to agree on values. Do you?",
  "options": [
    {
      "label": "Yes: broadcast just delivers messages, agreement on a value is a harder problem",
      "feedback": "Tempting, because 'broadcast' sounds like plain messaging. But total-order broadcast already forces every node to deliver the same messages in the same order, and that order is agreement in disguise."
    },
    {
      "label": "No: broadcast a proposal and adopt the first delivered",
      "correct": true,
      "feedback": "Right. Every node broadcasts its own proposal, and because total-order broadcast forces identical delivery order, every node adopts the same first one. That is agreement on a value, which is consensus. The reduction runs the other way too, which is why the two problems are equivalent in power."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "State-machine replication: one ordered log, identical replicas",
  "nodes": [
    {
      "id": "clients",
      "label": "Clients",
      "kind": "client"
    },
    {
      "id": "append",
      "label": "Leader append point",
      "kind": "service"
    },
    {
      "id": "log",
      "label": "Replicated ordered log (idx 1 SET, 2 INCR, 3 DEL, 4 SET)",
      "kind": "queue"
    },
    {
      "id": "ra",
      "label": "Replica A (state S)",
      "kind": "db"
    },
    {
      "id": "rb",
      "label": "Replica B (state S)",
      "kind": "db"
    },
    {
      "id": "rc",
      "label": "Replica C (state S)",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "clients",
      "to": "append",
      "kind": "sync",
      "label": "commands"
    },
    {
      "from": "append",
      "to": "log",
      "kind": "sync",
      "label": "one agreed order"
    },
    {
      "from": "log",
      "to": "ra",
      "kind": "sync",
      "label": "apply in index order"
    },
    {
      "from": "log",
      "to": "rb",
      "kind": "sync",
      "label": "apply in index order"
    },
    {
      "from": "log",
      "to": "rc",
      "kind": "sync",
      "label": "apply in index order"
    }
  ],
  "stages": [
    {
      "adds": [
        "clients",
        "append"
      ],
      "note": "The requirement is that every replica ends in the same state, and commands arrive from many clients at once, so something has to decide a single order before anything is applied."
    },
    {
      "adds": [
        "log"
      ],
      "note": "The log is that order: index 1 SET, 2 INCR, 3 DEL, 4 SET, identical on every replica. Getting all nodes to agree on this sequence is total-order broadcast, which is equivalent to consensus."
    },
    {
      "adds": [
        "ra",
        "rb",
        "rc"
      ],
      "note": "Because apply is deterministic, feeding all three the same entries in index order lands them in the same state S with no further coordination. A command that reads the local clock breaks this while the log still looks healthy."
    }
  ],
  "caption": "Consistency falls out of the ordered log: same commands, same order, deterministic apply, identical state. Snapshots truncate the log once a replica has persisted the state it covers."
}
\`\`\`

### The two non-negotiable preconditions

First, **apply must be deterministic**. If a command reads the wall clock, a random number, a map's
iteration order, or calls an external service, two replicas fed the identical log will diverge, and
your replicas silently disagree while the log looks perfectly healthy. This is the number one wrong
turn. The fix: move all nondeterminism into the command before it enters the log: the leader stamps
the timestamp or random seed into the entry, and every replica applies that recorded value. Second,
apply should be idempotent enough that replaying an entry twice (after a crash mid-apply) is safe.

The remaining practical problem is that the log grows forever. Bound it with **snapshots (log
compaction)**: periodically serialize the full state machine to disk, record the log index it
covers, and truncate everything at or below. A recovering or newly added replica installs the latest
snapshot and replays only the tail. Raft, Kafka, and etcd all do exactly this.

### The same log at Kafka scale: offsets, the ISR, and the high-water mark

Kafka is the version of this machine you are most likely to be handed in an interview, so it is
worth seeing its parts named. A partition **is** the replicated log. The leader assigns each record
the next **offset**, which is the log index. Followers fetch from the leader in offset order and
append, and the followers currently caught up form the **in-sync replica (ISR)** set: a moving
membership, not the static replica list. A follower that stops fetching for longer than
\`replica.lag.time.max.ms\` is evicted from the ISR and rejoins once it has caught up again.

The commit point has a name too. The **high-water mark** is the highest offset that *every* current
ISR member holds, and a consumer may read up to it and no further. Walk one partition at RF=3 as
follower b2 stalls and recovers:

\`\`\`
 RF=3: leader b1, followers b2 and b3. A consumer may read up to the HWM.

      b1 (leader)   b2            b3            ISR           HWM
 t0   0,1,2,3       0,1,2,3       0,1,2,3       {b1,b2,b3}      3
 t1   0,1,2,3,4,5   0,1,2,3       0,1,2,3,4,5   {b1,b2,b3}      3
 t2   0,1,2,3,4,5   0,1,2,3       0,1,2,3,4,5   {b1,b3}         5
 t3   0,1,2,3,4,5   0,1,2,3,4,5   0,1,2,3,4,5   {b1,b2,b3}      5
\`\`\`

At t1 the leader has appended 4 and 5 and b3 has fetched them, but b2 has not, so the high-water
mark stays at 3 and no consumer can see records that two of three brokers already hold. At t2 b2
misses its lag deadline and is evicted, the ISR becomes \`{b1,b3}\`, and the mark advances to 5
because every *remaining* ISR member holds 5. At t3 b2 refetches from offset 4, catches up, and is
added back. Appended-but-below-the-mark is Kafka's word for Raft's appended-but-not-committed: the
record exists, and nobody is allowed to depend on it yet.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A partition at RF=3 has ISR {b1,b2,b3} and a high-water mark of 3. The leader appends offsets 4 and 5 and b3 fetches both; b2 is mid-GC and has fetched neither. A consumer polls right now. Which offsets can it read?",
  "options": [
    {
      "label": "0 through 5: two of the three replicas already hold offsets 4 and 5, which is a majority",
      "feedback": "Kafka's commit point is not a majority. The mark advances to the highest offset EVERY current ISR member holds, and b2 is still in the ISR sitting at 3, so 4 and 5 stay invisible until b2 catches up or is evicted."
    },
    {
      "label": "0 through 3, because b2 has not fetched 4 and 5 yet",
      "correct": true,
      "feedback": "Right. The high-water mark is pinned at 3 by the slowest ISR member. Records 4 and 5 are on two brokers' disks and still uncommitted, which is exactly the appended-versus-committed line Raft draws."
    },
    {
      "label": "Nothing until the ISR is complete again",
      "feedback": "Reads never stop for a lagging follower. Everything at or below the high-water mark is committed and readable; only the tail above it waits."
    }
  ]
}
\`\`\`

### The knobs that decide what an acknowledgement means

Kafka does not run a majority quorum on the data path, so durability is configured rather than
structural. The producer's \`acks\` setting says who must hold the record before the write is
acknowledged: \`acks=1\` is the leader alone, \`acks=all\` is every member of the **current** ISR.
That word "all" does less work than it looks, because the ISR shrinks. Two more settings decide
whether it is safe: \`min.insync.replicas\` is the smallest ISR an \`acks=all\` write will be
accepted into, and \`unclean.leader.election.enable\` decides whether a replica that is **not** in
the ISR may be promoted to leader. Run the same acknowledged write under both configurations:

\`\`\`
 A) RF=3, acks=all, min.insync.replicas=1, unclean election ENABLED
 t0  ISR {b1,b2,b3}, HWM 41
 t1  b2 and b3 stall, ISR shrinks to {b1}
 t2  write of offset 42 arrives; "all of the ISR" is b1 alone; b1 acks   <- producer sees success
 t3  b1's disk fails permanently
 t4  b2 is out of sync, log ends at 41, but unclean election promotes it
 t5  b2 leads at offset 41; offset 42 is truncated                       <- acked record is gone

 B) RF=3, acks=all, min.insync.replicas=2, unclean election DISABLED
 t0  ISR {b1,b2,b3}, HWM 41
 t1  b2 and b3 stall, ISR shrinks to {b1}
 t2  write of offset 42 arrives; ISR size 1 < 2, broker returns
     NOT_ENOUGH_REPLICAS                                                 <- write refused, producer retries
 t3  b1's disk fails permanently
 t4  no in-sync replica exists, so the partition goes offline until one
     returns; nothing that was acknowledged was lost
\`\`\`

Trace A is not a bug report, it is a configuration doing what it was told. Trace B restores the
overlap Raft gets by construction: an acknowledged record is on at least two of three brokers, so
whichever one survives a single loss still holds it. Read the price off the trace as well as the
benefit. B refuses writes while the ISR is short and stays unavailable rather than promoting a
replica that would truncate, which is the same availability-for-durability trade a stalled Raft
minority makes, only here it is a setting rather than a property.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A topic runs RF=3 with acks=all and min.insync.replicas=1. Two followers stall, the ISR shrinks to the leader alone, and the producer's next write is acknowledged. Is that record safe from losing one broker?",
  "options": [
    {
      "label": "Yes: acks=all waits for every replica in the replication factor before acknowledging",
      "feedback": "It waits for every replica in the ISR, which is not the same set. The ISR had shrunk to one, so 'all' meant one broker and the record has a single copy."
    },
    {
      "label": "No: all of the ISR was one broker, so the ack covered one copy",
      "correct": true,
      "feedback": "Right. min.insync.replicas is what makes acks=all mean anything: at 1 it permits an ack from a lone leader, and RF=3 tells you how many replicas exist, not how many held the record."
    },
    {
      "label": "Only if unclean leader election is disabled",
      "feedback": "Disabling unclean election stops a lagging replica from truncating, but here the only copy died with the leader, so there is nothing left to preserve. The ISR size at ack time is the fact that settles it."
    }
  ]
}
\`\`\`

**Interview nuance:** if asked "how do you keep replicas consistent," do not jump to gossip or
last-write-wins. Say "I model each replica as a deterministic state machine and feed them one agreed
ordered log via a consensus protocol; consistency then falls out for free," then mention snapshots
for log growth. That framing signals you understand the primitive rather than a specific product.

Recap: identical replicas come from applying the same deterministic commands in the same order,
achieving that order is total-order broadcast which is equivalent to consensus, nondeterministic
apply is the classic silent-divergence bug, and snapshots bound otherwise-unbounded log growth. In
Kafka's vocabulary the log index is the offset, the commit point is the high-water mark over the
in-sync replica set, and \`acks\`, \`min.insync.replicas\` and unclean leader election are the
settings that decide what an acknowledgement is worth.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You are about to design a replicated key-value store on an ordered log. Sort each behavior.",
  "buckets": [
    "Breaks SMR",
    "Safe in SMR"
  ],
  "items": [
    {
      "label": "The apply function reads the local wall clock",
      "bucket": "Breaks SMR",
      "feedback": "Every replica sees a different time, so identical logs produce divergent state while the log looks healthy."
    },
    {
      "label": "The leader stamps the timestamp or random seed into the log entry",
      "bucket": "Safe in SMR",
      "feedback": "This is the standard fix: every replica applies the recorded value, so determinism is preserved."
    },
    {
      "label": "Replaying the last log entry after a crash, with the last-applied index tracked durably",
      "bucket": "Safe in SMR",
      "feedback": "Idempotent replay is the second precondition; tracking the applied index makes a double apply harmless."
    },
    {
      "label": "Apply iterates a hash map whose iteration order varies between runs",
      "bucket": "Breaks SMR",
      "feedback": "Iteration order is hidden nondeterminism: same log, different state, and nothing in the log reveals it."
    },
    {
      "label": "Truncating log entries already covered by a persisted snapshot",
      "bucket": "Safe in SMR",
      "feedback": "That is log compaction working as intended: the snapshot plus the remaining tail reconstructs the full state."
    }
  ],
  "reveal": "Your design write hinges on two rules: deterministic apply, with all nondeterminism pushed into the log entry, and idempotent replay, plus snapshots to bound the log. Get the ordered log right and consistency falls out for free."
}
\`\`\`
`.trim()

const raftPaxosTeach = `
## The consensus protocol you will actually name

Raft powers etcd (and therefore Kubernetes), Consul, CockroachDB, TiKV, and countless control planes.
Its selling point over Paxos is that it was designed to be *understandable*, by decomposing consensus
into three separable problems: leader election, log replication, and safety.

### Leader election

Raft time is divided into **terms**, each a monotonically increasing integer acting as a logical
clock. At most one leader exists per term. Every node is follower, candidate, or leader. If a
follower hears nothing from a leader within its **election timeout**, it becomes a candidate,
increments the term, votes for itself, and requests votes. A candidate that collects votes from a
**majority** wins. The clever bit that avoids endless split votes: each node's election timeout is
**randomized** (say 150 to 300ms), so nodes rarely time out simultaneously; one usually starts first,
gathers a majority, and shuts the others down. A node only grants its vote to a candidate whose log
is **at least as up to date** as its own, which prevents a stale node from ever becoming leader and
clobbering committed data.

### Log replication

Clients send commands to the leader. The leader appends the entry and sends \`AppendEntries\` to
followers. Once an entry is stored on a **majority**, the leader marks it **committed** and applies
it. The **commit rule** is the heart: an entry is durable the instant a majority has it. Majority
quorums work because any two majorities of N nodes must **overlap in at least one node**. That
overlapping node carries committed entries forward into any future leader's election, so committed
data is never lost.

![Raft consensus in a 5-node cluster: the Term 4 leader appends entry 42 to its WAL and replicates via AppendEntries until a 3-of-5 majority commits and applies to the state machine, even while one follower lags and another is partitioned](/images/learn/system-design/distributed-consensus-raft.svg)

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A Raft leader appends an entry to its own log, crashes before replicating it to anyone, and no client was told it committed. After a new leader is elected, what happens to that entry?",
  "options": [
    {
      "label": "It must be recovered: Raft never loses log entries",
      "feedback": "Tempting, but Raft's durability promise covers committed entries only. This entry never reached a majority, so no promise about it was ever made to anyone."
    },
    {
      "label": "It can be overwritten, and that is safe because it was never committed",
      "correct": true,
      "feedback": "Right. No majority stored it and no client was acknowledged, so discarding it breaks nothing. Commitment, not mere appending, is what makes an entry immortal."
    },
    {
      "label": "The cluster stalls until the crashed leader returns with the entry",
      "feedback": "One crashed node stalling everyone would be terrible availability. The surviving majority elects a new leader and moves on without the uncommitted entry."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "steps",
  "title": "A leader crash, one term later",
  "frames": [
    {
      "note": "Term 4, S1 leading. It has appended an entry that has not yet reached a majority, so the entry is not committed and no client has been acknowledged for it.",
      "rows": [
        {
          "label": "cluster",
          "cells": [
            {
              "text": "S1 leader",
              "state": "active"
            },
            {
              "text": "S2"
            },
            {
              "text": "S3"
            },
            {
              "text": "S4"
            },
            {
              "text": "S5"
            }
          ]
        },
        {
          "label": "term 4 entry",
          "cells": [
            {
              "text": "on S1 only",
              "state": "new"
            },
            {
              "text": "absent",
              "state": "dim"
            },
            {
              "text": "absent",
              "state": "dim"
            },
            {
              "text": "absent",
              "state": "dim"
            },
            {
              "text": "absent",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "S1 dies. The four survivors stop hearing AppendEntries, and each election timeout is randomized in a range like 150 to 300ms, which is what keeps them from all becoming candidates in the same instant and splitting the vote.",
      "rows": [
        {
          "label": "cluster",
          "cells": [
            {
              "text": "S1 crashed",
              "state": "dropped"
            },
            {
              "text": "S2 waiting"
            },
            {
              "text": "S3 waiting"
            },
            {
              "text": "S4 waiting"
            },
            {
              "text": "S5 waiting"
            }
          ]
        },
        {
          "label": "timeout fires at",
          "cells": [
            {
              "text": "-",
              "state": "dim"
            },
            {
              "text": "271ms"
            },
            {
              "text": "162ms",
              "state": "active"
            },
            {
              "text": "248ms"
            },
            {
              "text": "219ms"
            }
          ]
        }
      ]
    },
    {
      "note": "S3 fires first, increments the term to 5, votes for itself and sends RequestVote. A node grants its vote only to a candidate whose log is at least as up to date as its own, which is what keeps a stale node out of the leadership.",
      "rows": [
        {
          "label": "cluster",
          "cells": [
            {
              "text": "S1 crashed",
              "state": "dropped"
            },
            {
              "text": "S2"
            },
            {
              "text": "S3 candidate",
              "state": "active"
            },
            {
              "text": "S4"
            },
            {
              "text": "S5"
            }
          ]
        },
        {
          "label": "term",
          "cells": [
            {
              "text": "4",
              "state": "dim"
            },
            {
              "text": "4"
            },
            {
              "text": "5",
              "state": "new"
            },
            {
              "text": "4"
            },
            {
              "text": "4"
            }
          ]
        }
      ]
    },
    {
      "note": "S2 and S4 grant. With its own vote that is 3 of the 5 configured nodes, a majority of the whole cluster and not merely of the survivors, so S3 leads term 5 and resumes AppendEntries.",
      "predict": {
        "question": "S3 has asked the three reachable nodes for votes. How many does it need before it may lead term 5?",
        "options": [
          "All four survivors, since unanimity avoids a split brain",
          "3 of the 5 configured nodes, counting its own vote",
          "2 of the 5, because a dead node cannot object",
          "None: the highest term always wins automatically"
        ]
      },
      "rows": [
        {
          "label": "vote in term 5",
          "cells": [
            {
              "text": "S1 unreachable",
              "state": "dropped"
            },
            {
              "text": "S2 grants",
              "state": "new"
            },
            {
              "text": "S3 self",
              "state": "active"
            },
            {
              "text": "S4 grants",
              "state": "new"
            },
            {
              "text": "S5 no answer yet",
              "state": "dim"
            }
          ]
        },
        {
          "label": "tally",
          "cells": [
            {
              "text": "3 of 5 is a majority",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "S1 restarts, sees the higher term and steps down. Its uncommitted term-4 entry is overwritten, and that is correct rather than a data loss bug: no majority ever stored it, so no client was ever told it committed.",
      "rows": [
        {
          "label": "cluster",
          "cells": [
            {
              "text": "S1 follower",
              "state": "new"
            },
            {
              "text": "S2"
            },
            {
              "text": "S3 leader",
              "state": "active"
            },
            {
              "text": "S4"
            },
            {
              "text": "S5"
            }
          ]
        },
        {
          "label": "term 4 entry",
          "cells": [
            {
              "text": "overwritten",
              "state": "dropped"
            },
            {
              "text": "absent",
              "state": "dim"
            },
            {
              "text": "absent",
              "state": "dim"
            },
            {
              "text": "absent",
              "state": "dim"
            },
            {
              "text": "absent",
              "state": "dim"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Randomized timeouts stop the split vote, the majority is counted over the configured cluster rather than the survivors, and only a committed entry is immortal."
}
\`\`\`

### Safety

Raft guarantees: *election safety* (one leader per term), *leader append-only*, *log matching* (if
two logs share an entry at an index/term, all prior entries match), and *leader completeness* (a new
leader contains every committed entry from prior terms). Together: an entry, once committed, survives
every future leader change. An entry replicated but **not yet committed** when the old leader crashed
can be safely overwritten, and that is correct precisely because no client was ever told it
committed.

A **minority partition** cannot make progress: a partitioned old leader with 2 of 5 nodes can append
locally but never commits, and on heal it discovers a higher term and steps down, discarding its
uncommitted tail. **Membership changes** use **joint consensus** (a transitional configuration
requiring majorities of both old and new sets) so two disjoint majorities can never exist
mid-reconfiguration.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your 3-node Raft cluster tolerates 1 node failure. You get budget for a 4th node. How many failures does the 4-node cluster tolerate?",
  "options": [
    {
      "label": "2: more nodes means more failure tolerance",
      "feedback": "Tempting, but the majority of 4 is 3, so losing 2 nodes leaves only 2, short of a quorum. You paid for an extra machine and an extra vote to collect without gaining any tolerance."
    },
    {
      "label": "Still 1: the majority of 4 is 3, the same tolerance as 3 nodes",
      "correct": true,
      "feedback": "Right. Tolerance only steps up at odd sizes: 3 nodes tolerate 1 failure, 5 tolerate 2. An even cluster buys a bigger quorum, not more safety."
    },
    {
      "label": "0: even-sized clusters cannot elect a leader",
      "feedback": "A healthy even cluster works fine; 3 votes out of 4 is a valid majority. The problem is subtler: it tolerates no more failures than the odd size below it."
    }
  ]
}
\`\`\`

**Interview nuance on cluster size:** always use an **odd** number. A 5-node cluster tolerates 2
failures (majority 3); a 4-node cluster *also* tolerates only 1 failure (majority still 3) while
costing an extra machine and an extra vote to collect. The classic wrong turn is a 2-node cluster:
majority is 2, so a single failure leaves no majority and a hung, unwritable system.

### Serving a read is not free either

Everything above is the write path. Reads have their own trap, and it is the one interviewers use to
separate people who have read the paper from people who have run the thing: **a deposed leader does
not know it was deposed.** Partition a leader away from its cluster and it keeps its role until its
own timers fire. It has committed no wrong data, but its state machine is frozen at whatever it last
applied, so a read answered from local state can miss writes a newer leader has already committed.
Leader completeness protects the *new* leader; it says nothing about the old one.

The fix is **ReadIndex**: before serving, the leader re-confirms it is still the leader.

\`\`\`
 A) Stale read from a partitioned leader, no confirmation
 t0  S1 leads term 4, applied through index 812, x = 5
 t1  the network splits S1 from S2..S5; S1 hears nothing, keeps its role
 t2  S3 wins term 5 with 3 votes and commits index 813, SET x = 9
 t3  a client reads x from S1, which answers 5 from local state
     <- stale, and S1 has no way to know

 B) The same read through ReadIndex
 t0  S1 records its current commit index: 812
 t1  S1 sends one heartbeat round and waits for a majority to answer in
     term 4
 t2  only S1 answers, which is 1 of 5 and not a majority
 t3  S1 serves nothing, and steps down as soon as it learns of term 5
     <- no stale value leaves the node

 C) ReadIndex on a leader that really is the leader
 t0  S3 (term 5) records its commit index: 813
 t1  heartbeat round; S2 and S4 answer in term 5, so 3 of 5 is a
     majority and no other leader can have committed behind its back
 t2  S3 waits until its state machine has applied index 813
 t3  S3 serves x = 9 from local state, with no log entry written
\`\`\`

Read the three steps off trace C, because that is the answer an interviewer wants: record the commit
index, confirm leadership with a heartbeat quorum, wait until that index is applied locally, then
serve. It costs one round trip of heartbeats and no disk write, and a leader can batch many pending
reads behind a single confirmation round. A **leader lease** trims even that round trip by having
the leader treat a recent successful heartbeat as valid for a bounded window, which is faster and
only as safe as your bound on clock drift.

The cheap alternative is a **follower read**: answer from a follower's local state and accept
staleness. That is serializable, not linearizable, and calling it consistent is the classic wrong
turn. A follower can be made linearizable the same way, by asking the leader for the current read
index and waiting until it has applied that index itself.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A Raft leader is partitioned from the other four nodes and its election timer has not yet fired. A client read arrives and the leader answers it straight from its own state machine. What can go wrong?",
  "options": [
    {
      "label": "Nothing: leader completeness means a leader holds every committed entry, so its state is current",
      "feedback": "Leader completeness is a promise about a NEWLY ELECTED leader: it holds everything committed before its term. It says nothing about a leader that has already been replaced and has not found out."
    },
    {
      "label": "It can return a value a newer leader has already replaced",
      "correct": true,
      "feedback": "Right. A majority elected someone else in a higher term and has been committing writes this node never saw. It is not lying, it just has no way to know it stopped leading until it hears from someone, which is exactly the gap ReadIndex closes."
    },
    {
      "label": "The read blocks until the partition heals",
      "feedback": "Nothing blocks. The node still believes it leads, so it answers immediately out of local state. Silence from the rest of the cluster is not something the read path notices."
    }
  ]
}
\`\`\`

**Paxos family.** Basic Paxos solves single-value consensus; Multi-Paxos chains it for a log and
underlies Chubby and Spanner. Paxos is more flexible but famously hard to implement correctly, which
is why Raft constrains leadership to trade flexibility for a protocol engineers can get right. The
**FLP impossibility** result says no deterministic consensus can guarantee termination in a fully
asynchronous network with even one crash; real systems dodge it by assuming **partial synchrony**,
which randomized timeouts operationalize.

Recap: Raft splits consensus into randomized-timeout leader election, majority-quorum log replication
with commit-on-majority, and four safety properties that make committed entries immortal; minority
partitions stall safely, membership changes use joint consensus, and clusters should be odd-sized.
On the read path, a linearizable read costs a ReadIndex confirmation (record the commit index,
re-confirm leadership with a heartbeat quorum, wait for that index to apply) because a deposed
leader does not know it was deposed.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Before you walk a 5-node cluster through a leader crash, sort what Raft's safety properties allow.",
  "buckets": [
    "Can happen in Raft",
    "Cannot happen in Raft"
  ],
  "items": [
    {
      "label": "Two leaders elected in the same term",
      "bucket": "Cannot happen in Raft",
      "feedback": "Election safety: winning needs a majority of votes for that term, and two majorities would have to overlap in a node that voted twice."
    },
    {
      "label": "A committed entry disappears after a leader change",
      "bucket": "Cannot happen in Raft",
      "feedback": "Leader completeness: any two majorities overlap, so some voter carries every committed entry forward, and stale-logged candidates cannot win."
    },
    {
      "label": "An uncommitted entry on the crashed leader gets overwritten",
      "bucket": "Can happen in Raft",
      "feedback": "Safe and correct: the entry never reached a majority and no client was ever acknowledged."
    },
    {
      "label": "An old leader stranded in a 2-of-5 partition keeps appending entries locally",
      "bucket": "Can happen in Raft",
      "feedback": "It can append but never commit, since committing needs a majority. On heal it sees a higher term, steps down, and discards its uncommitted tail."
    },
    {
      "label": "A node with a stale log wins an election",
      "bucket": "Cannot happen in Raft",
      "feedback": "Nodes only grant votes to candidates whose log is at least as up to date as their own, so a stale node cannot gather a majority."
    }
  ],
  "reveal": "This is exactly the apply exercise: election with randomized timeouts and the up-to-date-log rule, commit on majority, and the fate of the uncommitted entry. Committed means immortal; merely appended means expendable."
}
\`\`\`

**Sources:** [Raft paper](https://raft.github.io/raft.pdf) · [etcd Raft learning docs](https://etcd.io/docs/v3.5/learning/api/) · [The Raft Consensus Algorithm](https://raft.github.io/)
`.trim()

const quorumsTunableTeach = `
## Raft gives one fixed answer; Dynamo hands you a dial

Dynamo-style systems (DynamoDB's underpinnings, Cassandra, Riak, ScyllaDB) let you choose three
numbers per operation, trading durability, consistency, and latency against each other.

The three knobs:

- **N**: the replication factor, how many nodes store each key (say 3).
- **W**: how many replicas must acknowledge a **write** before the client is told it succeeded.
- **R**: how many replicas must respond to a **read** before the client gets an answer.

The one rule to memorize is **R + W > N**. When that holds, the set of nodes a read touches and the
set a write touched must **overlap in at least one node** (pigeonhole: two subsets of N whose sizes
sum to more than N cannot be disjoint). That overlapping node has seen the latest write, so a read is
guaranteed to observe at least one copy of the freshest value.

\`\`\`cswidget
{
  "type": "quorum",
  "title": "R + W > N: the dial and the trap",
  "predictPrompt": {
    "question": "N=3, W=2, and you drop R to 1 to make reads fast. A write was just acknowledged by 2 replicas. What can that single-replica read return?",
    "options": [
      "Always the latest value: the write already reached a majority",
      "Possibly the old value: the one replica you ask may be the one the write missed",
      "An error: reads must wait until all 3 replicas converge"
    ]
  },
  "workedExample": "Start at N=3, R=1, W=2. A write is acknowledged once nodes 1 and 2 have it. A read asks a single replica, and R + W = 1 + 2 = 3, which is not greater than N = 3, so the read set and the write set can be disjoint: ask node 3 and you get the old value even though the write was acknowledged. Slide R to 2 and R + W = 4 beats N, so any read must overlap any acknowledged write in at least one node, exactly the diagram's read from nodes 2 and 3 touching node 2. Then remember what you bought: quorum consistency, a read sees at least one copy of the latest acknowledged write. Not linearizability.",
  "preset": "dynamo",
  "n": 3,
  "r": 1,
  "w": 2,
  "caption": "Find every configuration where R + W > N holds, then ask what it still does not promise."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "N=3, R=2, W=2, so 'R + W > N' holds and every read set overlaps every acknowledged write set. Does this configuration give you strong consistency (linearizability)?",
  "options": [
    {
      "label": "Yes: guaranteed overlap is strong consistency",
      "feedback": "This is the number-one trap in the lesson. Overlap only guarantees the read touches at least one fresh replica. Concurrent writes can still land on different quorums and conflict, and a read racing an in-flight write can return old or new depending on timing."
    },
    {
      "label": "No: that is quorum consistency",
      "correct": true,
      "feedback": "Right. Overlap buys exactly one thing: a read sees at least one copy of the latest acknowledged write. It says nothing about how two concurrent writes reconcile, which still needs version vectors or last-writer-wins, and nothing about the order clients observe events in. Linearizability requires consensus, not quorums."
    }
  ]
}
\`\`\`

\`\`\`
  N=3 nodes: [1][2][3]
  W=2 write acked by {1,2}
  R=2 read from {2,3}   -> overlap = node 2 -> sees latest
  since 2+2 > 3, no read/write pair can miss each other
\`\`\`

### What R+W>N does NOT give you

This is the number-one trap. Quorum overlap guarantees a read sees the latest *acknowledged* write,
but it does **not** give you **linearizability**. Concurrent writes to different quorums can produce
conflicting versions that must be reconciled with **version vectors** (Dynamo returns siblings) or
**last-write-wins** by timestamp (Cassandra, which silently drops the loser). A read during an
in-flight write may see the old or new value depending on timing, and there is no guarantee about the
order two clients observe events in. If you need true linearizability, you need consensus
(Raft/Paxos), not quorums. Claiming "R+W>N gives strong consistency" is the classic wrong turn; it
gives **quorum consistency**, which is weaker.

### Latency, sloppy quorums, and intent

**Latency is bounded by the slowest node in the quorum.** A write with W=2 of N=3 waits for the
2nd-fastest replica. Raising W or R toward N makes latency track a higher tail percentile: with N=3,
R=3, one slow node (GC pause, hot disk) drags every read to its p99. Mitigate with
**speculative/hedged reads** (send to R+1, take the first R) and keep W and R as low as the
consistency requirement allows.

**Sloppy quorum and hinted handoff** trade consistency for availability. In a strict quorum, if the W
home replicas are unreachable, the write fails. A **sloppy quorum** writes to the next W healthy
nodes on the ring even if they are not the key's usual owners, storing a **hint** so those temporary
holders forward the data back once the rightful replicas recover. Writes stay accepted during
partitions at the cost of a window where a strict-quorum read might miss the value.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each behavior by which quorum flavor produces it.",
  "buckets": [
    "Strict quorum",
    "Sloppy quorum plus hinted handoff"
  ],
  "items": [
    {
      "label": "A write fails when the key's W home replicas are unreachable",
      "bucket": "Strict quorum",
      "feedback": "Strict quorums only count the key's real owners, so a partition that hides them fails the write. Consistency kept, availability sacrificed."
    },
    {
      "label": "Writes keep succeeding during a partition, accepted by stand-in nodes on the ring",
      "bucket": "Sloppy quorum plus hinted handoff",
      "feedback": "The next W healthy nodes take the write and store a hint so they can forward it home once the rightful replicas recover."
    },
    {
      "label": "A window where a read can miss a write that was already acknowledged",
      "bucket": "Sloppy quorum plus hinted handoff",
      "feedback": "Until handoff delivers the data back to the real owners, the write may live entirely on stand-ins that a strict-quorum read never consults."
    },
    {
      "label": "The 'R + W > N' overlap guarantee actually holds",
      "bucket": "Strict quorum",
      "feedback": "The pigeonhole argument assumes reads and writes draw from the same fixed set of N owners; sloppy quorums break that assumption for availability's sake."
    }
  ]
}
\`\`\`

### When N is not one number: datacenter-scoped quorums

Everything above assumed a single pool of N replicas. Run the same store in two regions and N splits.
Cassandra's \`NetworkTopologyStrategy\` sets the **replication factor per datacenter**, so
\`{dc1: 3, dc2: 3}\` means six replicas per key, three in each, and the consistency level then says
*which* of those six an operation waits on. Same write, one client in dc1, five settings:

\`\`\`
 Keyspace {dc1: 3, dc2: 3}: 6 replicas per key. Client and coordinator
 are in dc1. The write is sent to all 6 either way; the level only sets
 how many acknowledgements the coordinator waits for before returning.

 level          waits for                           dc2 unreachable
 LOCAL_ONE      1 replica in dc1                    succeeds
 LOCAL_QUORUM   2 of the 3 replicas in dc1          succeeds
 QUORUM         4 of the 6 replicas, anywhere       fails, only 3 remain
 EACH_QUORUM    2 of 3 in dc1 AND 2 of 3 in dc2     fails
 ALL            all 6                               fails
\`\`\`

The \`LOCAL_\` prefix means "scoped to the coordinator's datacenter", which is what keeps the
cross-region round trip off the critical path. Note what that costs: R+W>N holds **within** dc1 when
reads and writes are both LOCAL_QUORUM (2 + 2 > 3), so a dc1 reader sees the latest dc1 write, but
nothing overlaps across datacenters, and a reader in dc2 can miss a write acknowledged in dc1 until
asynchronous replication lands. Buying that cross-region overlap means EACH_QUORUM writes, which
pays a cross-region round trip on every write and stops accepting writes entirely the moment one
datacenter is unreachable. Plain QUORUM is the setting people reach for by habit and regret: a
majority of *all* six can never be assembled inside one surviving datacenter.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A keyspace replicates {dc1: 3, dc2: 3}. A network fault makes dc2 unreachable from dc1. A client in dc1 writes at consistency level QUORUM. Does the write succeed?",
  "options": [
    {
      "label": "Yes: a quorum of the local datacenter's three replicas is still reachable and acknowledges it",
      "feedback": "That is LOCAL_QUORUM, which is scoped to the coordinator's datacenter. Plain QUORUM is not datacenter-aware at all: it counts replicas across the whole cluster."
    },
    {
      "label": "No: QUORUM counts all 6 replicas, so it needs 4",
      "correct": true,
      "feedback": "Right. QUORUM is a majority of the total replication factor, 4 of 6 here, which can never be assembled inside one datacenter of 3. This is the tuning mistake behind 'our writes stop whenever the other region blips'."
    },
    {
      "label": "Yes, hinted handoff covers dc2",
      "feedback": "Hints keep the missed writes for later delivery, but a hint is not an acknowledgement and does not count toward the level. The coordinator still needs 4 real acks before it can return success."
    }
  ]
}
\`\`\`

### What the second datacenter costs, and what the consistency level does not change

Replication factor is a money decision. Consistency level is a latency decision. Conflating the two
is the most expensive habit in this lesson, so put numbers on both using the telemetry cluster you
will design shortly: 500,000 writes a second at roughly 200 bytes a write. Cloud prices are
approximate and they drift, so treat the figures as orders of magnitude; the ratios are what survive.

\`\`\`
 500,000 writes/sec x ~200 B  ->  ~100 MB/sec  ->  ~8 TB/day of new data

 keyspace {dc1: 3}          ->  24 TB/day on disk
 keyspace {dc1: 3, dc2: 3}  ->  48 TB/day on disk

 replicated SSD storage runs on the order of $100 per TB-month, so the
 second datacenter adds ~$2,400/month for every single day you retain

 cross-region wire: the coordinator ships each mutation ONCE per remote
 datacenter and a replica there fans it out locally, so ~8 TB/day crosses
 at roughly $0.02/GB  ->  ~$160/day  ->  ~$4,800/month, steady state
\`\`\`

Now the part that surprises people: **switching every query from LOCAL_QUORUM to EACH_QUORUM moves
neither of those numbers by a cent.** The write is sent to all six replicas either way. The level
only decides how many acknowledgements the coordinator waits for, so what it buys is a cross-region
round trip of latency, on the order of 80 ms, and nothing else. Storage and egress are bought at the
keyspace, in the replication factor. Latency is bought at the call site, in the consistency level.

Two consequences worth saying out loud in an interview. First, if dc2 exists only for disaster
recovery and never serves a read, ask whether it earns replication factor 3, or whether a lower
factor, or scheduled snapshot shipping instead of live replication, meets the same recovery objective
for less. Second, at 8 TB a day of new data, retention dominates every figure above: 90 days at six
copies is roughly 4 petabytes, so a TTL and a tiering plan are not housekeeping, they are the design.

**Interview nuance, map numbers to intent:** W=N maximizes durability but breaks writes if any
replica is down. R=1, W=N gives fast reads and slow fragile writes. R=N, W=1 the reverse. W=1, R=1 is
fastest and weakest (no overlap). Also mention **flexible quorums** (write and read sets defined to
intersect without both being majorities) and **witness replicas** (vote for quorum without storing
full data, cutting storage cost while preserving overlap).

Recap: N/R/W is a per-operation dial, R+W>N forces read/write overlap so a read sees the latest
acknowledged write, but that is quorum consistency not linearizability, quorum latency tracks the
slowest node in the set, and sloppy quorum plus hinted handoff buy availability during partitions at
the cost of consistency. Across datacenters the replication factor is set per datacenter and the
level chooses the scope: LOCAL_ONE and LOCAL_QUORUM stay inside the coordinator's datacenter,
EACH_QUORUM demands a quorum in every one, and plain QUORUM counts a majority of them all.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Last pass before you pick your own N, R, and W: sort what quorum overlap actually buys you.",
  "buckets": [
    "Guaranteed by R + W > N",
    "Not guaranteed, needs more machinery"
  ],
  "items": [
    {
      "label": "A read sees at least one copy of the latest acknowledged write",
      "bucket": "Guaranteed by R + W > N",
      "feedback": "This is the pigeonhole overlap at work: two subsets of N whose sizes sum past N must share a node."
    },
    {
      "label": "Concurrent writes to different quorums resolve to one agreed value",
      "bucket": "Not guaranteed, needs more machinery",
      "feedback": "Conflicting versions need version vectors with sibling reconciliation, or LWW, which silently drops a loser."
    },
    {
      "label": "All clients observe writes in the same order",
      "bucket": "Not guaranteed, needs more machinery",
      "feedback": "Ordering guarantees are linearizability territory, and that takes consensus like Raft or Paxos, not quorum overlap."
    },
    {
      "label": "Overlap still holds while a sloppy quorum is accepting writes on stand-in nodes",
      "bucket": "Not guaranteed, needs more machinery",
      "feedback": "Sloppy quorums deliberately trade the overlap guarantee for availability until hinted handoff completes."
    },
    {
      "label": "Read latency tracks the slowest replica in the read set",
      "bucket": "Guaranteed by R + W > N",
      "feedback": "Comes with the territory: waiting for R responses means the Rth-fastest node sets your latency, so raising R drags reads toward the tail. Hedged reads mitigate."
    }
  ],
  "reveal": "In the design write, state your N, R, W and then name exactly what you get: quorum consistency. If the requirement is linearizability, say consensus. If availability under partition matters, name the sloppy-quorum window you are accepting."
}
\`\`\`
`.trim()

const twoPcThreePcTeach = `
## No shared log, no single owner

A single-node database transaction is atomic because one process owns the commit decision and one
write-ahead log records it. The moment your transaction spans two independently-owned services or two
databases, there is no shared log and no single owner, so you need a protocol to make N participants
agree to commit or abort together. Two-phase commit (2PC) is that baseline, and every alternative in
this module is defined against it.

2PC has a **coordinator** and **participants**. Phase 1 (prepare/vote): the coordinator asks every
participant "can you commit?" Each participant does the work, writes it durably in a *prepared*
state, locks the affected rows, and votes yes or no. A yes vote is a binding promise: "I will commit
if you tell me to, even if I crash and restart." Phase 2 (commit/abort): if all voted yes, the
coordinator writes a commit record and tells everyone to commit; if any voted no, it broadcasts
abort. This guarantees atomicity: all commit or all abort.

### 2PC vs 3PC vs consensus

**2PC** is that two-round atomic commit: everyone votes, then the coordinator broadcasts one
decision. **3PC** inserts a third round, a pre-commit, so participants can time out and finish on
their own when the coordinator vanishes. **Consensus** (Raft, Paxos) is a different job: it gets a
majority to agree on one value, which is why it hardens a commit protocol rather than replacing one.
Atomic commit needs every participant to say yes, and no majority can vote on another node's behalf.

| Property | 2PC | 3PC | Consensus (Raft, Paxos) |
| --- | --- | --- | --- |
| Who must agree | Every participant, each holding a veto | Every participant, each holding a veto | A majority of replicas, so a minority may be down |
| Blocking | Participants block in-doubt if the coordinator dies after the vote | Non-blocking, but only while the network stays synchronous | Non-blocking while a majority is reachable |
| Coordinator failure | Locks held until it recovers and replays its log | Participants time out and decide for themselves | A new leader is elected and the replicated log already carries the decision |
| Message rounds, happy path | 2 (prepare and vote, then commit and ack) | 3 (vote, pre-commit, commit) | 1 to a majority, once a leader is in place |
| Network partition | Safe but stalled: atomicity holds, progress stops | Sides can time out and decide differently, breaking atomicity | Majority side proceeds, minority side stalls |
| Where you see it | XA inside one cluster, and Spanner or CockroachDB with the coordinator replicated | Textbooks, almost never production | etcd, ZooKeeper, and the shard groups under those same databases |

\`\`\`cswidget
{
  "type": "sequence",
  "title": "2PC: prepare, vote, commit",
  "actors": [
    {
      "id": "coord",
      "label": "Coordinator"
    },
    {
      "id": "pa",
      "label": "Participant A"
    },
    {
      "id": "pb",
      "label": "Participant B"
    }
  ],
  "toggles": [
    {
      "id": "coordCrash",
      "label": "Coordinator crash",
      "description": "The coordinator dies after both yes votes, before broadcasting the decision."
    }
  ],
  "steps": [
    {
      "from": "coord",
      "to": "pa",
      "label": "prepare: can you commit?",
      "kind": "request"
    },
    {
      "from": "coord",
      "to": "pb",
      "label": "prepare: can you commit?",
      "kind": "request"
    },
    {
      "from": "pa",
      "to": "coord",
      "label": "vote yes (prepared, locked)",
      "kind": "response",
      "state": {
        "A_locks": "held"
      }
    },
    {
      "from": "pb",
      "to": "coord",
      "label": "vote yes (prepared, locked)",
      "kind": "response",
      "state": {
        "A_locks": "held",
        "B_locks": "held"
      }
    },
    {
      "from": "coord",
      "label": "writes commit record",
      "kind": "note",
      "when": "!coordCrash"
    },
    {
      "from": "coord",
      "to": "pa",
      "label": "commit",
      "kind": "request",
      "when": "!coordCrash"
    },
    {
      "from": "coord",
      "to": "pb",
      "label": "commit",
      "kind": "request",
      "when": "!coordCrash"
    },
    {
      "from": "pa",
      "label": "committed, locks released",
      "kind": "note",
      "when": "!coordCrash",
      "state": {
        "A_locks": "released"
      }
    },
    {
      "from": "pb",
      "label": "committed, locks released",
      "kind": "note",
      "when": "!coordCrash",
      "state": {
        "A_locks": "released",
        "B_locks": "released"
      }
    },
    {
      "from": "coord",
      "label": "crash before decision sent",
      "kind": "note",
      "status": "error",
      "when": "coordCrash",
      "predict": {
        "question": "Both participants voted yes and now hold row locks, and the coordinator is silent. What can they safely do?",
        "options": [
          "Time out and abort to free the locks",
          "Commit: they already voted yes",
          "Neither: hold locks and wait for the coordinator"
        ]
      }
    },
    {
      "from": "pa",
      "label": "cannot commit or abort alone",
      "kind": "timer",
      "status": "late",
      "when": "coordCrash",
      "state": {
        "A_locks": "held"
      }
    },
    {
      "from": "pb",
      "label": "cannot commit or abort alone",
      "kind": "timer",
      "status": "late",
      "when": "coordCrash",
      "state": {
        "A_locks": "held",
        "B_locks": "held"
      }
    },
    {
      "from": "pa",
      "label": "BLOCKED: in-doubt window",
      "kind": "note",
      "status": "error",
      "when": "coordCrash"
    },
    {
      "from": "pb",
      "label": "BLOCKED: in-doubt window",
      "kind": "note",
      "status": "error",
      "when": "coordCrash"
    }
  ],
  "caption": "With the toggle on, the coordinator dies after both yes votes: each participant can neither commit (maybe someone voted no) nor abort (maybe everyone voted yes and others were told to commit), so they hold their locks for as long as the coordinator is down."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A 2PC participant voted yes, and then the coordinator goes silent. The participant is holding row locks. Can it just time out and abort to free them?",
  "options": [
    {
      "label": "Yes: timing out and aborting is the safe default",
      "feedback": "Tempting, that is how ordinary RPC timeouts are handled. But the coordinator may already have told other participants to commit; if this one aborts, atomicity breaks with some committed and some aborted."
    },
    {
      "label": "Yes, but it should commit: it already voted yes, so commit must be the outcome",
      "feedback": "Voting yes only means 'I am able to commit.' Another participant may have voted no, making the decision abort. Committing unilaterally risks the mirror-image atomicity violation."
    },
    {
      "label": "No: it can neither commit nor abort on its own, it must hold its locks and wait",
      "correct": true,
      "feedback": "Right. The yes vote was a binding promise, and either unilateral choice can break atomicity. This is 2PC's in-doubt window, and it lasts exactly as long as the coordinator stays down."
    }
  ]
}
\`\`\`

### The fatal flaw: blocking

Between voting yes and hearing the decision, a participant holds locks and cannot unilaterally
decide. If the coordinator crashes *after* participants voted yes but *before* broadcasting the
decision, every participant is stuck: it cannot commit (maybe someone voted no) and cannot abort
(maybe everyone voted yes and the coordinator already told others to commit). They hold their locks
and wait. This is the classic in-doubt window, and it lasts as long as the coordinator is down.
Switch on the **Coordinator crash** toggle in the simulation above and step through it: both
participants end at "cannot commit or abort alone" with their locks still held.

The second problem is **throughput**. Locks are held across the *entire* protocol: multiple network
round trips plus disk forces. A single-node commit holds a lock for microseconds; a 2PC lock is held
for milliseconds to seconds across the fleet. Contended rows serialize behind it, so 2PC caps
concurrency hard. This is why it does not survive at internet scale.

Put numbers on it, because "caps concurrency" is not a design argument until it is a rate. One row
can only be updated by one transaction at a time, so the lock-hold time is the whole story:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Commit path", "How long one row stays locked", "What the lock is waiting on", "Updates per second on that one row"],
  "rows": [
    ["Single-node commit", "about 100 microseconds", "One flush of the local log to disk", "about 10,000"],
    ["2PC across 2 services, same datacenter", "about 4 ms", "2 round trips plus a log flush at each participant", "about 250"],
    ["2PC across 2 regions", "about 200 ms", "2 cross-region round trips (60 to 150 ms each) plus log flushes", "about 5"],
    ["2PC whose coordinator crashed after the votes", "as long as the outage", "A human or a failover, with the row untouchable meanwhile", "0 until it resolves"]
  ],
  "highlightCols": ["Updates per second on that one row"],
  "caption": "Same protocol, same correctness, four throughput ceilings. Nothing here is a slow implementation: a lock held for 4 ms instead of 100 microseconds is 40 times fewer updates on the contended row, and the last row is why the blocking problem above is a throughput problem too. Uncontended rows are unaffected, which is why 2PC survives inside a cluster and dies on a popular row."
}
\`\`\`

### When the coordinator dies at each phase

"The coordinator crashes" is not one failure, it is five, and only one of them is the famous one. The
rule underneath every row: the coordinator's log record is the decision, so what participants suffer
depends entirely on whether that record was written before the crash.

| Coordinator dies | Participants are | Outcome |
| --- | --- | --- |
| Before sending any prepare | Untouched, no locks | Nothing to undo. The client times out and retries a transaction that never began. |
| After some prepares, before all votes | Some prepared and locked, some idle | No commit record exists, so recovery aborts. Prepared participants hold locks until they hear it. |
| After all yes votes, before writing the commit record | All prepared, all locked | The decision was never made durable, so recovery aborts and everyone rolls back. |
| After writing the commit record, before broadcasting | All prepared, all locked | The outcome is already commit and nobody can see it yet. This is the in-doubt window, and it lasts as long as the coordinator is down. |
| Mid-broadcast, some told and some not | Mixed: some committed, the rest in-doubt | Atomicity still holds. Recovery replays the decision from the log; those already told stay committed, the rest finish on the retry. |

Two consequences worth carrying into the interview. First, a participant that crashes after voting
yes is not off the hook: on restart it reads its own prepare record, sees an unresolved transaction,
and must ask the coordinator for the outcome before releasing anything. Second, "no commit record
means abort" is a real optimization (presumed abort), and it is why the two pre-record rows above
resolve cheaply while the post-record row is the one that hurts.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "3PC adds a pre-commit phase so participants can time out and make progress when the coordinator vanishes. Why is it almost never used in production?",
  "options": [
    {
      "label": "It assumes bounded message delays",
      "correct": true,
      "feedback": "Right. Timeout-based progress is only safe when silence reliably means crash. Under a real partition each side times out independently and can reach a different decision, so some participants commit while others abort and atomicity is gone. That is a safety failure, which is fatal, not a performance one."
    },
    {
      "label": "It is strictly slower than 2PC, and nobody accepts the extra round trip",
      "feedback": "Tempting, and the extra phase does cost latency, but latency alone would not disqualify it. The real problem is safety: a partition can split the decision."
    },
    {
      "label": "It cannot express aborts, only commits",
      "feedback": "3PC handles aborts fine. Its weakness is the synchrony assumption: real networks partition, and then different sides can reach different outcomes."
    }
  ]
}
\`\`\`

**3PC** inserts a pre-commit phase so participants can time out and make progress if the coordinator
vanishes, reducing blocking. But it assumes a synchronous network with bounded delays; under a real
partition it can violate atomicity (different sides decide differently), so it is almost never used
in production.

**Interview nuance:** modern systems do not abandon 2PC, they *harden the coordinator*. Spanner and
CockroachDB run 2PC but replicate the coordinator's state via Paxos/Raft, so a coordinator crash is
just a failover to a replica that knows the decision, and the in-doubt window closes in seconds. XA
(the classic 2PC standard) is acceptable *within one cluster or trust domain* where the coordinator
is HA and latencies are bounded. It is a poor fit *across* independently-deployed microservices,
which is exactly why sagas exist.

Recap: 2PC guarantees cross-participant atomicity via prepare-then-commit, but a coordinator crash
after the vote leaves participants blocked holding locks, and lock-holding across the whole protocol
throttles throughput, so at scale you either replicate the coordinator with consensus or switch to
sagas.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Spanner and CockroachDB still run 2PC across shards at serious scale. What makes it survivable for them?",
  "options": [
    {
      "label": "They replicate the coordinator with consensus",
      "correct": true,
      "feedback": "Right. The fatal flaw was a single coordinator dying while it alone held the decision. Replicate that state through Paxos or Raft and a crash becomes a failover to a replica that already knows the outcome, so the in-doubt window shrinks from 'as long as the coordinator is down' to seconds."
    },
    {
      "label": "They quietly switched to 3PC internally",
      "feedback": "Tempting, since 3PC was designed for exactly this failure. But 3PC can violate atomicity under partitions, which a database cannot accept. Hardening the coordinator keeps 2PC's safety intact."
    },
    {
      "label": "They skip the prepare phase to shorten how long locks are held",
      "feedback": "Prepare is what turns a yes vote into a durable, binding promise; skipping it forfeits atomicity. They keep both phases and attack the coordinator's fragility instead."
    }
  ],
  "reveal": "For the design write: inside one cluster or trust domain with an HA coordinator, hardened 2PC is legitimate. Across independently deployed microservices it is a poor fit, and the answer is usually a saga, the next lesson's tool."
}
\`\`\`
`.trim()

const sagasTeach = `
## Local transactions, compensating undos

When a business transaction spans services and 2PC is too blocking, the standard answer is a
**saga**: a sequence of *local* transactions, one per service, where each step has a **compensating
action** that semantically undoes it. There is no global lock and no global commit. You make forward
progress step by step, and if a later step fails you run the compensations for the steps that already
succeeded, in reverse. A saga gives you **atomicity of outcome** (fully done or fully undone) but
crucially *not* isolation.

### Orchestration vs choreography

- **Orchestration:** a central orchestrator (a Temporal/Cadence workflow, an AWS Step Functions state
  machine) explicitly calls step 1, step 2, step 3, and on failure invokes the compensations. Pros:
  the flow lives in one place, easy to reason about, trace, and add timeouts/retries. Cons: the
  orchestrator is a component you must run and make reliable.
- **Choreography:** no central brain. Each service listens for events and reacts: Order emits
  \`OrderCreated\`, Inventory reacts and emits \`InventoryReserved\`, Payment reacts, and so on.
  Pros: highly decoupled. Cons: the end-to-end flow is *implicit*, scattered across services, hard to
  trace and debug, especially for compensations. Cyclic event dependencies sneak in.

Rule of thumb: choose **orchestration** for anything with more than a couple of steps, non-trivial
compensation logic, or where on-call must be able to see "where is this order stuck?" Choose
choreography only for short, simple, truly decoupled flows.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An order saga has finished step 1, reserve inventory, and is about to run step 2, charge the card. Right now another request reads that inventory row. What does it see?",
  "options": [
    {
      "label": "Nothing unusual: the saga's state stays hidden until it completes",
      "feedback": "That is ACID intuition, and it is exactly what sagas give up. Each step is a local transaction that commits immediately, so its effects are visible to everyone the moment the step finishes."
    },
    {
      "label": "It sees the reservation, already committed",
      "correct": true,
      "feedback": "Right. Step 1 was a local transaction that committed on its own, so 'reserved but unpaid' is observable by any other request. That is an anomaly a single ACID transaction would never expose: sagas buy atomicity of outcome and give up isolation to get it."
    },
    {
      "label": "It blocks until the saga finishes, like waiting on a row lock",
      "feedback": "There is no global lock; avoiding one is the whole reason to choose a saga over 2PC. Nothing holds other requests back from the committed intermediate state."
    }
  ]
}
\`\`\`

### The interview-critical property: no isolation

Between steps, intermediate states are *visible* to other transactions. In an order saga, inventory
is reserved (visible) before payment succeeds; another request can observe "reserved but unpaid."
This is a real anomaly a single ACID transaction would never expose. Manage it with
**countermeasures**:

- **Semantic lock:** mark a record with a pending/in-saga flag (order status \`PENDING\`) so others
  treat it as tentative.
- **Commutative updates:** design operations so order does not matter (increment/decrement rather
  than absolute set).
- **Reread / version check:** verify a version/state before compensating, so you compensate against
  current reality, not a stale snapshot.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A saga step shipped a package and emailed the customer a confirmation. A later step fails and compensation kicks in. What does compensating that step look like?",
  "options": [
    {
      "label": "Reverse it exactly: recall the email and delete the shipment, restoring the previous state",
      "feedback": "Tempting, because 'undo' sounds literal. But you cannot un-send an email or un-ship a box; some effects escape the system entirely, and compensation has to work anyway."
    },
    {
      "label": "A semantic undo: start a return flow, restock on receipt, and send a correction email",
      "correct": true,
      "feedback": "Right. Compensations undo the business meaning, not the bytes. They must also be idempotent and can themselves fail, which is why you back them with retries, a dead-letter queue, and operator escalation."
    }
  ]
}
\`\`\`

### Compensations are their own hazard

A compensation **must be idempotent** (it may be retried) and it **may itself fail**. "Un-charge a
card" is fine as a refund, but "un-send an email" or "un-ship a package" is not truly reversible, so
you compensate *semantically* (issue a recall, send an apology, restock on return). For compensations
that fail: retries with backoff, a dead-letter queue, and ultimately operator escalation. This
durability and retry machinery is exactly what Temporal / Step Functions give you for free.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "An order saga: forward steps, then compensations in reverse",
  "nodes": [
    {
      "id": "orch",
      "label": "Saga orchestrator (Temporal workflow)",
      "kind": "service"
    },
    {
      "id": "order",
      "label": "Order service (status PENDING, the semantic lock)",
      "kind": "service"
    },
    {
      "id": "inv",
      "label": "Inventory service (reserve stock)",
      "kind": "service"
    },
    {
      "id": "pay",
      "label": "Payment service (charge the card)",
      "kind": "service"
    },
    {
      "id": "dlq",
      "label": "Compensation DLQ, then operator escalation",
      "kind": "queue"
    }
  ],
  "edges": [
    {
      "from": "orch",
      "to": "order",
      "kind": "sync",
      "label": "step 1, commits on its own"
    },
    {
      "from": "orch",
      "to": "inv",
      "kind": "sync",
      "label": "step 2, commits on its own"
    },
    {
      "from": "orch",
      "to": "pay",
      "kind": "sync",
      "label": "step 3, card declined"
    },
    {
      "from": "pay",
      "to": "orch",
      "kind": "feedback",
      "label": "failure, so unwind"
    },
    {
      "from": "orch",
      "to": "inv",
      "kind": "feedback",
      "label": "compensate: release the stock"
    },
    {
      "from": "orch",
      "to": "order",
      "kind": "feedback",
      "label": "compensate: cancel the order"
    },
    {
      "from": "orch",
      "to": "dlq",
      "kind": "async",
      "label": "compensation still failing"
    }
  ],
  "stages": [
    {
      "adds": [
        "orch",
        "order"
      ],
      "note": "On-call has to be able to answer 'where is this order stuck?', which is the requirement that buys a central workflow instead of implicit event chains. Step 1 is a local transaction and commits by itself."
    },
    {
      "adds": [
        "inv",
        "pay"
      ],
      "note": "Every later step commits on its own too, which is exactly what makes 'reserved but unpaid' visible to other requests. The saga bought atomicity of outcome by giving up isolation."
    },
    {
      "adds": [
        "dlq"
      ],
      "note": "A compensation is a call like any other and can fail, and stock and money still have to reconcile, so the reversals need retries with backoff, a dead-letter queue, and finally a human."
    }
  ],
  "caption": "Three return arcs, and they are not the same thing: the first carries the failure back to the orchestrator, and the other two are the compensations it then issues, in reverse order of the forward steps. Nothing is rolled back. Each compensation is a new local transaction that semantically undoes the one before it."
}
\`\`\`

**Interview nuance:** the two things interviewers probe are (1) "sagas give atomicity but not
isolation, what anomaly does that allow and how do you contain it?" and (2) "what happens when a
compensation fails?" Concrete answers to both put you ahead of most candidates.

Recap: a saga chains local transactions each with a compensating undo, coordinated centrally
(orchestration, preferred for anything non-trivial) or via events (choreography); it guarantees the
outcome is all-or-nothing but exposes intermediate state, so you add semantic locks and version
checks, and make compensations idempotent with retries, DLQ, and escalation.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Last check before you design your own saga: attribute each property.",
  "buckets": [
    "Orchestration",
    "Choreography",
    "Any saga"
  ],
  "items": [
    {
      "label": "The end-to-end flow lives in one place, and on-call can see exactly where an order is stuck",
      "bucket": "Orchestration",
      "feedback": "A central workflow, like Temporal or Step Functions, makes the flow explicit, traceable, and easy to extend with timeouts and retries."
    },
    {
      "label": "Services react to each other's events with no central brain, and cyclic dependencies can sneak in",
      "bucket": "Choreography",
      "feedback": "Highly decoupled, but the flow is implicit and scattered across services, which is why it suits only short, simple flows."
    },
    {
      "label": "Intermediate state is visible to other requests between steps",
      "bucket": "Any saga",
      "feedback": "No isolation is inherent to the pattern regardless of coordination style; contain it with semantic locks, commutative updates, and version checks."
    },
    {
      "label": "Every step needs an idempotent compensating action that may itself fail",
      "bucket": "Any saga",
      "feedback": "Compensations are the pattern's price either way: retries with backoff, a dead-letter queue, and operator escalation are the safety net."
    }
  ],
  "reveal": "In the design write, pick orchestration for anything non-trivial, name the reserved-but-unpaid anomaly and a countermeasure for it, and say what happens when a compensation fails. Those are the two things interviewers probe."
}
\`\`\`
`.trim()

const outboxMessagingTeach = `
## The dual-write problem

Sagas and event-driven systems depend on a step that looks trivial and is not: "update my database
*and* publish an event." Doing both is the **dual-write problem**, and it has no atomic solution
across two independent systems without a distributed transaction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your service writes the order row to Postgres and the commit succeeds. It then crashes before publishing 'OrderCreated' to Kafka. What is the lasting damage?",
  "options": [
    {
      "label": "Nothing lasting: Kafka notices the missing event and requests it",
      "feedback": "Tempting, but Kafka has no idea an event was ever intended. A broker only knows about records that producers actually send it."
    },
    {
      "label": "The order exists but downstream systems never hear about it",
      "correct": true,
      "feedback": "Right. This is the lost event. Flip the ordering (publish first, then commit) and you get the opposite failure, a phantom event for an order that never committed. The next paragraph walks both orderings."
    },
    {
      "label": "Postgres rolls back the order because the publish failed",
      "feedback": "Tempting, but the transaction already committed and Postgres knows nothing about Kafka. There is no atomic transaction spanning two systems with separate logs."
    }
  ]
}
\`\`\`

Consider the naive code: write the order row to Postgres, then publish \`OrderCreated\` to Kafka. Two
failure orderings break you. If the service crashes *after* the DB commit but *before* the Kafka
publish, the order exists but no event was ever sent: downstream systems never hear about it, a
**lost event**. Flip the order (publish first, then write the DB) and a failed DB write leaves an
event for an order that does not exist: a **phantom event**. You cannot wrap a Postgres commit and a
Kafka publish in one atomic transaction, because they are separate systems with separate logs.

### The transactional outbox

Make the event part of the *same local database transaction* as the business data:

\`\`\`
BEGIN;
  INSERT INTO orders (...);                          -- business write
  INSERT INTO outbox (event_type, payload, ...);     -- event, SAME txn
COMMIT;                                              -- both or neither
\`\`\`

The order row and the "there is an event to publish" fact commit atomically, in one local transaction
in one database. A separate **relay** process reads unpublished outbox rows and publishes them to
Kafka, marking them sent after the broker acknowledges.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The transactional outbox, one box at a time",
  "nodes": [
    {
      "id": "svc",
      "label": "Order service",
      "kind": "service"
    },
    {
      "id": "db",
      "label": "Postgres (orders + outbox, one txn)",
      "kind": "db"
    },
    {
      "id": "relay",
      "label": "Relay (polling or Debezium CDC)",
      "kind": "service"
    },
    {
      "id": "broker",
      "label": "Kafka topic",
      "kind": "queue"
    },
    {
      "id": "consumer",
      "label": "Consumer (inbox dedup table)",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "svc",
      "to": "db",
      "kind": "sync",
      "label": "one local txn"
    },
    {
      "from": "db",
      "to": "relay",
      "kind": "async",
      "label": "unpublished rows"
    },
    {
      "from": "relay",
      "to": "broker",
      "kind": "async",
      "label": "publish"
    },
    {
      "from": "relay",
      "to": "db",
      "kind": "feedback",
      "label": "mark published"
    },
    {
      "from": "broker",
      "to": "consumer",
      "kind": "async",
      "label": "at-least-once"
    }
  ],
  "stages": [
    {
      "adds": [
        "svc",
        "db"
      ],
      "note": "No transaction spans Postgres and Kafka, so the requirement to never lose or fabricate an event is met by writing the order row and the event row in one local transaction: both or neither."
    },
    {
      "adds": [
        "relay"
      ],
      "note": "A separate relay publishes unpublished rows and only marks them sent after the broker acknowledges, which is why a relay crash costs a duplicate rather than a lost event."
    },
    {
      "adds": [
        "broker",
        "consumer"
      ],
      "note": "Delivery is therefore at-least-once, so the consumer records each event id in an inbox table inside the same transaction as its side effect. That is what makes the end-to-end result effectively-once."
    }
  ],
  "caption": "The outbox makes the write and the intent to publish atomic, the relay is deliberately at-least-once, and the consumer inbox turns duplicates into no-ops. Nothing here delivers exactly once."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The relay publishes an outbox row, Kafka acknowledges it, and the relay crashes before marking the row sent. After the relay restarts, what does a consumer see?",
  "options": [
    {
      "label": "Exactly one copy of the event, because the outbox made delivery exactly-once",
      "feedback": "This is the classic outbox misconception. The outbox makes the write plus the intent to publish atomic, but the relay itself is at-least-once: on restart it finds a row that still looks unsent and publishes it again."
    },
    {
      "label": "The same event twice",
      "correct": true,
      "feedback": "Right. The unmarked row gets republished on restart. Duplicates are the price of at-least-once, and the next section shows how the consumer-side inbox absorbs them."
    },
    {
      "label": "Nothing, the crash lost the event",
      "feedback": "Tempting to assume a crash means loss, but here it is the opposite. The unmarked row survives in the database, so the relay retries. The failure mode is duplication, not loss."
    }
  ]
}
\`\`\`

Two ways to run the relay:

- **Polling:** periodically \`SELECT ... FROM outbox WHERE published = false\` and publish. Simple,
  works anywhere, but adds polling latency and query load, and needs \`FOR UPDATE SKIP LOCKED\` to
  avoid double-scanning under concurrency.
- **Change Data Capture (CDC):** **Debezium** tails the database's write-ahead log and streams
  committed changes to Kafka directly. No polling, low latency, low DB load, more infrastructure.
  The production default at scale.

### At-least-once plus the inbox

The relay guarantees the event is published **at least once**: if it crashes after publishing but
before marking the row sent, it republishes on restart. So consumers can receive duplicates. The
**inbox** pattern closes this: the consumer records each processed event id in an inbox/dedup table
inside the same transaction as its side effect, and skips any id it has already seen. At-least-once
delivery plus an idempotent (inbox-backed) consumer equals **effectively-once** end-to-end
processing: the strongest realistic guarantee.

**Interview nuance:** be precise that the outbox does *not* give exactly-once *delivery*. It converts
"atomically write DB and publish" (impossible) into "atomically write DB and *record intent to
publish*" (a single local transaction), then relies on at-least-once relay plus consumer idempotency.
Interviewers love to hear the ordering-of-failures argument for why the naive dual write is broken.

Recap: writing the DB then publishing to Kafka is not atomic and either loses or fabricates events,
so write the event into an outbox table in the same local transaction and let a relay (polling or
Debezium CDC) publish it at least once, with a consumer-side inbox/dedup table making the end-to-end
result effectively-once.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each failure by which part of the pattern neutralizes it.",
  "buckets": [
    "The outbox transaction",
    "The consumer inbox"
  ],
  "items": [
    {
      "label": "Crash after the DB commit but before the Kafka publish (lost event)",
      "bucket": "The outbox transaction",
      "feedback": "The event row commits with the order in one local transaction, so the intent to publish can never be lost."
    },
    {
      "label": "A failed DB commit after the event already went out (phantom event)",
      "bucket": "The outbox transaction",
      "feedback": "Nothing is published until the transaction commits, so a rollback means no outbox row and no event."
    },
    {
      "label": "Relay crash after the broker ack but before marking the row sent (duplicate)",
      "bucket": "The consumer inbox",
      "feedback": "The relay republishes, and the inbox/dedup table skips an event id it has already recorded."
    },
    {
      "label": "The same event id redelivered to a consumer after a restart",
      "bucket": "The consumer inbox",
      "feedback": "Same defense: the dedup check and the side effect share one transaction, so a repeated id is a no-op."
    }
  ],
  "reveal": "The outbox turns an impossible atomic dual write into one local transaction, the relay is deliberately at-least-once, and the inbox turns duplicates into no-ops. In your design write, name all three parts and claim effectively-once, never exactly-once delivery."
}
\`\`\`
`.trim()

const deliveryIdempotencyTeach = `
## The most misunderstood phrase in distributed systems

The correct mental model: **exactly-once delivery over an unreliable network is impossible;
exactly-once *effect* is achievable by combining at-least-once delivery with idempotency.**

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A receiver processes a payment message, but its acknowledgement is lost on the way back. From the sender's point of view, what does this look like?",
  "options": [
    {
      "label": "Exactly like the message never arriving at all",
      "correct": true,
      "feedback": "Right. A lost ack and a lost message are indistinguishable to the sender, so to avoid losing data it must retry, and the retry risks a duplicate. That ambiguity is why exactly-once delivery is impossible at the network layer."
    },
    {
      "label": "The transport layer confirms delivery, so the sender knows it landed",
      "feedback": "Tempting, but a transport-level ack only says packets arrived, not that the application processed the message and survived. The acknowledgement that matters is the one that got lost."
    },
    {
      "label": "The receiver keeps resending the ack until the sender confirms receiving it",
      "feedback": "That confirmation can be lost too, and so can the confirmation of the confirmation. No finite exchange over a lossy channel makes both sides certain: the two-generals problem."
    }
  ]
}
\`\`\`

The three delivery semantics:

- **At-most-once:** send and forget. No duplicates, but possible loss. Fine for a metric sample,
  fatal for a payment.
- **At-least-once:** send and retry until acknowledged. No loss, but if the ack is lost the sender
  retries and the receiver may process twice: **duplicates possible**.
- **Exactly-once (delivery):** each message delivered and processed once, no loss, no duplicates.
  Over a real network you cannot have this at the delivery layer.

Why impossible? Because acknowledgements can be lost too. Sender sends, receiver processes,
receiver's ack is dropped. The sender cannot distinguish "message lost" from "ack lost," so to avoid
loss it must retry, and retrying risks a duplicate. A consequence of the two-generals problem: no
finite exchange over a lossy channel makes both sides certain. So every real system that "cannot lose
data" runs **at-least-once** and deduplicates.

### The idempotency key

The client attaches a unique key to a request (\`Idempotency-Key: a1b2...\`, as Stripe does). The
server, on first receipt, does the work and **stores the result keyed by that idempotency key** (with
a TTL). On any retry with the same key, the server returns the stored result instead of redoing the
work. The effect happened exactly once even though the request arrived multiple times. The critical
detail: recording the key and performing the side effect must be **atomic** (same transaction), or a
crash between them reopens the double-execution window.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A server charges the card first, then records the idempotency key in a separate transaction. It crashes between the two steps. The client retries with the same key. What happens?",
  "options": [
    {
      "label": "The key lookup finds the earlier attempt and returns the stored result",
      "feedback": "Tempting, but the key was never recorded: the crash happened before that step. The lookup finds nothing."
    },
    {
      "label": "The charge runs a second time",
      "correct": true,
      "feedback": "Right. With no key on record, the retry looks brand new and the card is charged twice. This is exactly why the key record and the side effect must commit in one transaction."
    },
    {
      "label": "Reversing the order is safe: record the key first, then charge",
      "feedback": "That ordering fails the other way. A crash after recording the key means the retry finds the key and returns success for a charge that never happened. Only atomicity fixes both orderings."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Exactly-once effect: at-least-once delivery plus one atomic dedupe record",
  "reveal": "all",
  "nodes": [
    {
      "id": "client",
      "label": "Client (retries with the same Idempotency-Key)",
      "kind": "client"
    },
    {
      "id": "api",
      "label": "Payment API (charge handler)",
      "kind": "service"
    },
    {
      "id": "keys",
      "label": "Idempotency key record (key, stored result, TTL)",
      "kind": "db"
    },
    {
      "id": "ledger",
      "label": "Charge row (the side effect)",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "api",
      "kind": "sync",
      "label": "POST /charge, Idempotency-Key: a1b2"
    },
    {
      "from": "api",
      "to": "keys",
      "kind": "sync",
      "label": "insert the key, unique constraint settles the race"
    },
    {
      "from": "api",
      "to": "ledger",
      "kind": "sync",
      "label": "apply the charge"
    },
    {
      "from": "keys",
      "to": "api",
      "kind": "feedback",
      "label": "key already present: return the stored result"
    },
    {
      "from": "api",
      "to": "client",
      "kind": "feedback",
      "label": "ack, which the network may drop"
    }
  ],
  "groups": [
    {
      "id": "txn",
      "label": "One local transaction: both rows or neither",
      "nodes": [
        "keys",
        "ledger"
      ]
    }
  ],
  "caption": "The dashed lane is the whole trick. Commit the key record and the charge separately and a crash between them reopens the double-charge window, because the retry that follows looks brand new."
}
\`\`\`

### How long to keep the key, which is a money question and not a caution question

The TTL is the one parameter in this design that nobody derives, and the instinct that gets it wrong
is "this is payment data, never delete it." The charge row is the audit record and it keeps its full
retention. The idempotency record is something else: a key, a request fingerprint, and a stored
response body, useful only for as long as a client might still retry. So price the two instincts
against each other at a service taking 1,000 charges a second. The figures below are approximate and
storage prices move, so read them as orders of magnitude; the gap between the rows is the part that
stays true.

\`\`\`
 1,000 charges/sec  ->  ~86 million records/day, call it 90 million
 one record = key + request fingerprint + stored response body ~= 1 KB
 90 million x 1 KB  ->  ~90 GB of new rows per day

 primary transactional storage, all-in once you count replicas and
 backups, is on the order of $0.50 per GB-month

 TTL = 24 hours  ->  ~90 GB resident, flat forever        ->  ~$45/month
 TTL = 7 days    ->  ~630 GB resident, flat forever       ->  ~$315/month
 TTL = never     ->  ~33 TB after one year, still growing ->  ~$16,000/month
                     and larger every month after that
\`\`\`

Twenty-four hours is the window Stripe publishes, and the reason is not caution. Every real retry
arrives within seconds to minutes, so day two onward of that table serves nobody while its bill never
stops climbing. Set the TTL to your clients' maximum retry horizon and no further.

The same arithmetic settles a tempting micro-optimization in the other direction. Storing only a
status and a charge id instead of the full response body takes the record from roughly 1 KB to
roughly 100 bytes, which at a 24-hour TTL saves about 40 dollars a month and costs every client an
extra round trip to fetch the charge it just created. Forty dollars a month does not buy an API
change. Running the number is what tells you when to stop optimizing, and that is the same skill as
knowing when to start.

Distinguish the operation types:

- **Naturally idempotent:** \`SET balance = 5\`, \`PUT user.email = x\`, delete by id. Applying
  twice yields the same state: safe to retry with no machinery.
- **Non-idempotent:** \`balance = balance + 100\`, "charge $50," "append to list." Applying twice
  doubles the effect. Make them safe with an idempotency key plus stored result, or convert to
  conditional/versioned updates (compare-and-set, or a unique constraint on the operation id).

### Fencing tokens (Kafka EOS lives in Level 6)

One boundary to name and then hand off: **Kafka's "exactly-once semantics" (EOS)** convert
at-least-once into effectively-once, but only *within a Kafka-to-Kafka pipeline*, never for external
side effects like charging a card. Level 6's
[Kafka internals](/learn/system-design/event-driven/sd-l6-kafka-internals) lesson owns that scoping in
depth, so this lesson states it in one line and keeps its own distinct ground: fencing tokens.

**Fencing tokens** protect against a different failure: a *stale* operation from a delayed or paused
actor. A process pauses (long GC), is presumed dead, a new one takes over, then the old one wakes and
issues a now-stale write. A monotonically increasing **fencing token** attached to each operation,
rejected by the storage layer if lower than the highest seen, neutralizes the zombie write.
Idempotency keys stop *duplicates of the same intent*; fencing tokens stop *stale operations from a
superseded actor*. Different problems, both needed.

**Interview nuance:** if you say "we use exactly-once delivery" you will get pushed. Say instead
"at-least-once delivery plus idempotent processing gives exactly-once *effect*," and name where the
dedup state lives and how it is made atomic with the side effect.

Recap: networks force at-most-once (may lose) or at-least-once (may duplicate); build exactly-once
*effect* with an idempotency key whose stored result is written atomically with the side effect; and
fencing tokens separately reject stale writes from a superseded actor (Kafka's own EOS scoping is
covered in Level 6's Kafka material).

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Two defenses, two different failures. Sort each situation by which mechanism neutralizes it.",
  "buckets": [
    "Idempotency key",
    "Fencing token"
  ],
  "items": [
    {
      "label": "A client times out and resends the same charge request",
      "bucket": "Idempotency key",
      "feedback": "A duplicate of the same intent: the server returns the stored result instead of redoing the work."
    },
    {
      "label": "A GC-paused worker wakes up and issues a write from its superseded term",
      "bucket": "Fencing token",
      "feedback": "A stale actor, not a duplicate: storage rejects any token lower than the highest it has seen."
    },
    {
      "label": "Two concurrent retries of one payment race to execute first",
      "bucket": "Idempotency key",
      "feedback": "The unique constraint on the key means exactly one wins; the other sees the in-flight record or the stored result."
    },
    {
      "label": "A replaced leader tries to finish an in-flight operation after a new leader took over",
      "bucket": "Fencing token",
      "feedback": "The old leader's token is lower than the new leader's, so the resource refuses the zombie write."
    }
  ],
  "reveal": "Idempotency keys dedupe repeats of the same intent; fencing tokens reject writes from a superseded actor. Different problems, both needed. In your design write, claim at-least-once delivery plus idempotent processing equals exactly-once effect, name where the dedup state lives, and say it commits atomically with the side effect."
}
\`\`\`
`.trim()

const crdtsTeach = `
## How diverged replicas come back together

When you go AP you accept that replicas diverge, and you need a story for how they come back
together. The naive story is last-write-wins with a timestamp, which silently discards concurrent
edits. CRDTs (Conflict-free Replicated Data Types) are the disciplined answer: data structures whose
merge function is defined so that any two replicas that have seen the same set of updates are
byte-for-byte identical, with no conflict resolution and no coordination. That property is **Strong
Eventual Consistency (SEC)**: eventual consistency plus a guarantee that convergence is
deterministic.

The property that makes it work: the merge operation must be **commutative, associative, and
idempotent**. Order does not matter, grouping does not matter, and applying the same update twice is
harmless. Together these mean you can deliver updates in any order, duplicated, across an unreliable
network, and every replica lands in the same state. Merge is often a mathematical **join** on a
lattice (for a counter, element-wise max; for a set, union).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two replicas of a CRDT counter receive the same set of updates in opposite orders, and one replica also gets a duplicate copy of an update through a second gossip path. Do they end up identical?",
  "options": [
    {
      "label": "Yes, byte-for-byte",
      "correct": true,
      "feedback": "Right. Commutativity makes order irrelevant, associativity makes grouping irrelevant, and idempotence makes the duplicate a no-op. Those three properties are the whole trick."
    },
    {
      "label": "Only if a coordinator replays the updates in one agreed order",
      "feedback": "Tempting, because ordered replay is how state machine replication works. CRDTs are built so that no agreed order is needed: the merge itself absorbs reordering."
    },
    {
      "label": "No, the duplicate inflates one replica's count",
      "feedback": "It would if merge were addition, which is exactly why merge is element-wise max per replica slot. Max applied twice gives the same answer: idempotent."
    }
  ]
}
\`\`\`

### The workhorse types

- **G-Counter / PN-Counter**: a grow-only counter is a vector of per-replica counts; the value is the
  sum, merge is element-wise max. A PN-Counter is two G-Counters (increments and decrements).
- **OR-Set (Observed-Remove Set)**: tags each add with a unique id so a concurrent add and remove
  resolve to "add wins" correctly. The set most people actually want.
- **LWW-Register**: a single value with a timestamp; simple, but it still *loses* concurrent writes
  by design.
- **RGA / sequence CRDTs**: ordered lists for collaborative text (the basis of Yjs and Automerge).

### How a sequence CRDT orders concurrent inserts

The counter and the set both merge values. A sequence has to merge *positions*, and that is where the
obvious representation fails: an array index is not a stable name for a place. "Insert at index 1"
means something different the moment somebody else's insert shifts the text. So a sequence CRDT gives
every element a **unique, densely orderable position id** and inserts carry the id rather than the
index. Densely orderable means there is always room to mint a new id strictly between any two
existing ones.

\`\`\`
 Document "AC". Each character carries a position id:
   A -> 0.20        C -> 0.60

 Two offline clients both type at "index 1", between A and C:
   client r1 inserts B, minting a position between 0.20 and 0.60 -> 0.40
   client r2 inserts X, minting a position between 0.20 and 0.60 -> 0.40

 With array indices
   apply r1 then r2 -> A X B C
   apply r2 then r1 -> A B X C        two replicas, two documents

 With position ids, sorting on (position, replica id)
   ids are (0.40, r1) and (0.40, r2); the replica id breaks the tie the
   same way on every replica, so both orders sort to A B X C, in any
   delivery order and however many times a message is redelivered
\`\`\`

Deleting is where the other piece of CRDT machinery appears. A delete does not remove the position,
it marks it dead and keeps it, and that dead marker is a **tombstone**. It has to stay because a
concurrent insert on another replica may already be anchored between that character and its
neighbor. Drop the position and that insert has nowhere to land; keep the tombstone and the insert
still sorts into the right slot, invisible neighbor and all. The decimal above is a teaching convenience: real implementations use a variable-length
identifier (a list of digits, or a path through a tree) because unbounded dense insertion needs
unbounded precision, and ids plus tombstones are the metadata that makes a long-lived document need
periodic compaction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two offline clients each insert a character at index 1 of the same document. Their operations reach the other replicas in different orders. What makes the merged text identical everywhere?",
  "options": [
    {
      "label": "Applying the operations in timestamp order, so every replica replays the same sequence of index operations",
      "feedback": "Timestamps do give you an order, but the operations are still index-based, and index 1 names a different place once another insert has shifted the text. Replaying in a fixed order still lands a character in the wrong slot."
    },
    {
      "label": "Each insert carries a unique position id that sorts the same way on every replica",
      "correct": true,
      "feedback": "Right. The order comes from the ids, not from delivery: unique and densely orderable, so each insert has a defined place between its neighbors no matter when it arrives or how often."
    },
    {
      "label": "The server rewrites the second operation's index",
      "feedback": "That is operational transform with a central server, which is the design a sequence CRDT exists to avoid. It also has nothing to transform against after an hour offline."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "partition-sim",
  "title": "A PN-Counter Merge Loses Nothing",
  "predictPrompt": {
    "question": "A partition splits two replicas of a counter and offline devices keep incrementing on both sides. When the partition heals and the replicas merge, what is the value?",
    "options": [
      "The sum of every increment from both sides, each counted exactly once",
      "Whichever side's total carries the later timestamp; the other side's edits are discarded",
      "A double-counted total wherever gossip delivered an update twice"
    ]
  },
  "workedExample": "Each replica owns its own slot in the counter and only ever raises that slot. Cut the link and fire the increments on both sides yourself: each side's slot grows locally while the other side sees nothing. Heal, and the merge takes the element-wise max of every slot. Because max is commutative, associative, and idempotent, the updates can arrive in any order, even duplicated, and every increment from both sides survives. Compare that with last-write-wins, which would keep one side's state and silently discard the other's concurrent edits. One honest caveat: the heal step here is doing anti-entropy's job. The merge is only the safe math; gossip and Merkle-tree reconciliation are what actually deliver the missed updates to merge.",
  "kind": "counter",
  "writes": [
    {
      "side": "A",
      "value": "3",
      "label": "Phone increments while offline"
    },
    {
      "side": "B",
      "value": "2",
      "label": "Laptop increments on the other side"
    },
    {
      "side": "A",
      "value": "1",
      "label": "Phone increments again"
    },
    {
      "side": "B",
      "value": "4",
      "label": "A second device on side B increments"
    }
  ],
  "strategies": [
    "crdt-counter"
  ],
  "caption": "Per-replica slots merged with element-wise max: no coordination, no lost update, and duplicated deliveries are no-ops."
}
\`\`\`

### The metadata bill, in bytes

"CRDTs cost metadata" is the sentence everyone says, and it decides nothing until you size it. Take
the editing trace these libraries benchmark against: roughly 260,000 keystrokes that leave about
100,000 characters of surviving text. Store one record per keystroke and each record carries a unique
position id, the replica id that minted it, a counter, and the character itself, which lands on the
order of 30 bytes once the struct is counted. These are order-of-magnitude figures and the exact
overhead depends on the library and its id encoding, but the ratio is not a rounding error.

\`\`\`
 260,000 keystroke records x ~30 bytes  ->  ~8 MB of CRDT state
 surviving text                         ->  ~100 KB
 ratio                                  ->  ~80x

 run-length encode instead: one record per RUN of consecutive
 inserts, and ordinary typing is almost entirely runs
 same document                          ->  a low single-digit multiple
\`\`\`

Eighty times is why the first generation of these libraries was unusable on a phone. Eight megabytes
over a 1 Mbps mobile link is about a minute of staring at a blank document before it appears, and
250 KB is not. That one number forces three decisions you would otherwise file under "nice to have":
snapshot the materialized document so a new joiner never replays the op log, sync deltas against the
client's state vector instead of shipping raw state, and run-length encode insertion runs in the
representation itself.

Tombstones are the other half of the bill, and they grow with **history** rather than with content.
OR-Set elements carry add/remove tags, and removed elements leave **tombstones** so a late-arriving
add does not resurrect deleted data. A set that has absorbed 10 million adds and removes over its
lifetime holds a tag per operation at roughly 24 bytes each, so about 240 MB of metadata guarding
live contents that might be a few tens of megabytes, and none of it shrinks on its own. That is why
**garbage collection** is part of the design rather than an afterthought, and it needs some
coordination or a causal-stability threshold (a point in the update history that every replica has
confirmed it has seen, so nothing older can still be in flight toward you) to know that a late update
can never arrive again. And CRDTs **cannot enforce global invariants**: "this username is globally
unique" or "the balance never goes negative" require agreement, and agreement is exactly what CRDTs
avoid. For invariants you need consensus.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A partition heals. Replica A accepted writes during the partition that replica B never saw. Both hold a correct CRDT. Do they now converge on their own?",
  "options": [
    {
      "label": "Yes, convergence is exactly what the CRDT guarantees",
      "feedback": "Tempting, but the guarantee is conditional: replicas that have seen the same set of updates are identical. B has not seen A's updates, and nothing in the data type itself ships them across."
    },
    {
      "label": "Only once some mechanism delivers B the writes it missed",
      "correct": true,
      "feedback": "Right. A CRDT is a safe merge function, not a delivery system. The next section covers anti-entropy: gossip, Merkle trees, read repair, and hinted handoff, the machinery that actually moves the missed updates."
    }
  ]
}
\`\`\`

### Anti-entropy: the part people forget

Convergence does not happen by magic. Replicas must actually exchange the updates they missed.
**Gossip**: each node periodically pushes/pulls state with a few random peers, so updates spread
epidemically in O(log n) rounds. **Merkle trees**: to compare a huge key range cheaply, each replica
hashes its data into a tree; two replicas swap root hashes and only descend into subtrees whose
hashes differ, finding the diverged ranges in log time. Dynamo and Cassandra use exactly this. Two
more mechanisms fill gaps: **read repair** (a read that sees stale replicas writes the fresh value
back) and **hinted handoff** (a down node's writes are held by a neighbor and replayed on return).

**Interview nuance:** the classic wrong turn is describing CRDTs and stopping. Without anti-entropy,
a write that lands on replica A during a partition never reaches replica B, so they never converge.
CRDTs give you a *safe merge*; gossip plus Merkle-tree reconciliation is what actually *delivers the
updates to merge*.

Recap: CRDTs give Strong Eventual Consistency because their merges are commutative, associative, and
idempotent, they cost metadata and tombstones and cannot enforce global invariants, and they only
converge if paired with anti-entropy (gossip, Merkle trees, read repair, hinted handoff). A sequence
CRDT takes its order from unique, densely orderable position ids rather than array indices, and its
tombstones are what hold the anchor points open for a concurrent insert beside a deleted character.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Your design write will need all three layers. Sort each requirement by what satisfies it.",
  "buckets": [
    "The CRDT merge",
    "Anti-entropy",
    "Consensus"
  ],
  "items": [
    {
      "label": "Concurrent increments from two offline devices both survive",
      "bucket": "The CRDT merge",
      "feedback": "Per-replica slots merged with element-wise max mean neither device's increments are lost, unlike last-write-wins."
    },
    {
      "label": "A concurrent add and remove of the same element resolves deterministically",
      "bucket": "The CRDT merge",
      "feedback": "OR-Set add-wins semantics: the new add carries a unique tag the remover never observed."
    },
    {
      "label": "A replica that was partitioned away actually receives the writes it missed",
      "bucket": "Anti-entropy",
      "feedback": "Gossip spreads updates epidemically, and Merkle trees find the divergent key ranges in log time."
    },
    {
      "label": "Usernames are globally unique",
      "bucket": "Consensus",
      "feedback": "A global invariant needs agreement before acting, which is exactly the coordination CRDTs give up."
    },
    {
      "label": "An account balance never goes negative",
      "bucket": "Consensus",
      "feedback": "Two replicas can each accept a withdrawal that is only invalid once merged. Enforcing the invariant requires agreement, not a cleverer merge."
    }
  ],
  "reveal": "CRDTs give you a safe merge, anti-entropy delivers the updates to merge, and consensus is the escape hatch for global invariants. A design answer that names all three layers, plus tombstone garbage collection as the cost, is the complete one."
}
\`\`\`
`.trim()

const failureDetectionTeach = `
## "Is that node dead?" You can never know for sure

A dead node and a node that is merely slow (stalled by a garbage-collection pause, stuck behind a
network blip, or starved by an overloaded network card) look
identical from the outside: both go quiet. This is the **impossibility at the heart of failure
detection**, and it forces a tradeoff you must be able to name.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You tune the heartbeat timeout to 500ms for fast detection. A healthy node then takes a routine 800ms GC pause. What does your detector do?",
  "options": [
    {
      "label": "Nothing: the detector can tell a GC pause from a crash",
      "feedback": "Tempting, but from the outside both are identical: silence. No signal distinguishes paused from dead."
    },
    {
      "label": "Declares the node dead and triggers a needless failover",
      "correct": true,
      "feedback": "Right. This is flapping: an aggressive threshold buys fast detection at the price of falsely evicting slow-but-alive nodes, and re-replication storms follow."
    },
    {
      "label": "Waits for the pause to end before deciding",
      "feedback": "It has no way to know the silence is a pause that will end. Waiting longer is just a bigger timeout, which trades this false positive for carrying real crashes longer."
    }
  ]
}
\`\`\`

That tradeoff is **completeness vs accuracy**. Completeness means you eventually detect every real
crash. Accuracy means you never wrongly declare a live node dead. You cannot maximize both. Set your
timeout aggressively (500ms) and you detect crashes fast but you **flap**: a routine 800ms GC pause
evicts a healthy node, triggering a needless failover or re-replication storm. Set it conservatively
(30s) and you never false-positive but you carry dead nodes for half a minute, sending traffic into a
black hole.

The classic mechanism is a **fixed-timeout heartbeat**: node A pings B every second; three misses in
a row and B is declared dead. Simple, but the fixed threshold is exactly the flapping problem: a
threshold tuned for a quiet datacenter false-positives the moment latency rises under load, precisely
when you least want spurious failovers.

\`\`\`cswidget
{
  "type": "calc",
  "title": "One fixed timeout, two costs, moving in opposite directions",
  "predictPrompt": {
    "question": "You halve the heartbeat interval so a real crash is caught twice as fast. What happens to the other cost?",
    "options": [
      "Nothing: detection simply gets faster",
      "It eats the margin that absorbs a routine GC pause",
      "Both costs fall together, which is why fast detection is free"
    ]
  },
  "workedExample": "The starting values are the ordinary ones: a 1 second heartbeat, three missed beats before declaring death, and a node carrying 500 requests per second. Detection takes 3 seconds, so roughly 1,500 requests are routed into a node that is already dead. The margin over a routine 800 ms stall is 2.2 seconds, so a healthy but paused node survives. Now drag the interval down to 200 ms to buy fast detection and watch the margin go negative: the detector starts evicting healthy nodes, which is flapping.",
  "inputs": [
    {
      "kind": "slider",
      "id": "interval",
      "label": "Heartbeat interval",
      "min": 100,
      "max": 3000,
      "scale": "linear",
      "step": 100,
      "initial": 1000,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "misses",
      "label": "Missed beats before declaring the node dead",
      "min": 1,
      "max": 10,
      "scale": "linear",
      "step": 1,
      "initial": 3
    },
    {
      "kind": "slider",
      "id": "stall",
      "label": "Worst routine stall on a healthy node (GC pause, NIC hiccup)",
      "min": 100,
      "max": 3000,
      "scale": "linear",
      "step": 100,
      "initial": 800,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "qps",
      "label": "Requests per second routed to that node",
      "min": 10,
      "max": 2000,
      "scale": "linear",
      "step": 10,
      "initial": 500,
      "unit": "QPS"
    }
  ],
  "outputs": [
    {
      "id": "detect",
      "label": "Time to notice a real crash",
      "expr": "interval * misses / 1000",
      "format": "duration"
    },
    {
      "id": "blackhole",
      "label": "Requests sent into the black hole before anyone notices",
      "expr": "ceil(detect * qps)",
      "format": "compact",
      "unit": "requests"
    },
    {
      "id": "margin",
      "label": "Margin over the routine stall (negative evicts a healthy node)",
      "expr": "(interval * misses - stall) / 1000",
      "format": "duration",
      "sparkline": {
        "over": "interval"
      }
    }
  ],
  "caption": "The two costs disagree, and no setting of a fixed timeout makes both small. That is completeness versus accuracy as a number rather than a slogan, and it is the argument for a detector that adapts its threshold per link instead of one number chosen for the whole fleet."
}
\`\`\`

### Phi-accrual: adapt to the link

**Phi-accrual failure detection** (the Cassandra/Akka lineage) outputs a continuous **suspicion level
phi** instead of a boolean. It records the recent **inter-arrival times** of heartbeats and fits a
distribution. When a heartbeat is overdue, phi is the negative log of the probability that a
heartbeat this late is still normal for *this* link. A link that normally jitters by 50ms yields a
huge phi at a 2-second gap; a normally-bursty link yields a modest one. You act at a threshold (phi >
8 is roughly a 1-in-10^8 chance this is normal). The win: it adapts to each link's actual behavior
with no hand-tuning.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two links go quiet for exactly 2 seconds. Link A normally jitters by about 50ms; link B routinely bursts to a full second. Which one does phi-accrual suspect more?",
  "options": [
    {
      "label": "Link A, by far",
      "correct": true,
      "feedback": "Right. Phi measures how abnormal this gap is for this link's own history. Two seconds is wildly out of character for A and only mildly unusual for B, so A's phi is far higher."
    },
    {
      "label": "Both equally, since 2 seconds is 2 seconds",
      "feedback": "That is fixed-timeout thinking. Phi-accrual's whole point is that the same gap means different things on different links, judged against each link's inter-arrival distribution."
    },
    {
      "label": "Link B, because it was already the unreliable one",
      "feedback": "Tempting, but backwards: B's history says long gaps are normal there, so a 2-second gap barely raises suspicion on B."
    }
  ]
}
\`\`\`

### SWIM: membership at scale

All-to-all heartbeats are O(n²): 500 nodes each pinging 499 others is ~250k messages per interval.
**SWIM** makes per-node load **O(1)**. Each period, a node **directly probes one random peer**. If
that peer does not ack, the node asks **k other random members to probe it indirectly** (the target
might be fine but the direct path congested; indirect probes distinguish a path problem from a dead
node). Only if both fail does it act. Crucially, SWIM adds a **suspicion sub-protocol**: a
non-responsive node is marked **suspect**, not dead, gossiped as suspect, and given a window to
refute ("I'm alive") before being confirmed dead: sharply cutting false positives from transient
blips. Membership changes **piggyback on probe messages** and spread infection-style, so the whole
cluster learns in O(log n) rounds. This is what HashiCorp memberlist (Consul, Serf) implements.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Scheme", "Messages per interval at n = 500", "Growth per node", "What happens as the cluster grows"],
  "rows": [
    ["All-to-all heartbeat", "~250,000: every node pings all 499 others", "O(n²)", "The detector itself becomes the bottleneck"],
    ["SWIM", "1 direct probe, plus k indirect probes only on a miss", "O(1)", "Flat. Membership piggybacks on probe traffic and spreads in O(log n) rounds"]
  ],
  "highlightCols": ["Growth per node"],
  "caption": "The highlighted column is the whole argument for gossip-based membership: all-to-all heartbeating does not fail at 500 nodes because the messages are expensive, but because the count grows with the square of the cluster."
}
\`\`\`

And a node that misses a probe is not declared dead, it is declared **suspect**:

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "SWIM suspicion lifecycle",
  "stages": [
    { "label": "Alive", "note": "answering direct probes" },
    { "label": "Suspect", "note": "missed a probe; gossiped as suspect, not as dead" },
    { "label": "Refute window", "note": "the node can answer 'I am alive' and return straight to alive" },
    { "label": "Confirmed dead", "note": "only after the window closes, gossiped on ordinary probe traffic" }
  ],
  "highlight": ["Refute window"],
  "caption": "The refute window is the cheap accuracy buy. Without it every GC pause and transient blip evicts a healthy node, and the cluster spends its time reacting to its own false positives."
}
\`\`\`

**Interview nuance:** the tell of a weak answer is tuning a single timeout as if slow and dead were
distinguishable. The strong framing: pick an *adaptive* detector (phi-accrual), add a *suspicion*
window to buy accuracy, and use *gossip-based* membership (SWIM) so detection load stays flat as the
cluster grows.

Recap: dead and slow are indistinguishable, so failure detection is a completeness-vs-accuracy
tradeoff; use phi-accrual to adapt the threshold per link, a suspicion window to cut false positives,
and SWIM's random direct/indirect probes plus infection-style gossip to keep per-node load O(1).

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Each mechanism in this lesson mainly buys one of two things. Sort them.",
  "buckets": [
    "Accuracy: fewer false evictions",
    "Scalability: flat per-node load"
  ],
  "items": [
    {
      "label": "Asking k other members to probe a silent node indirectly",
      "bucket": "Accuracy: fewer false evictions",
      "feedback": "If any indirect probe succeeds, the target was fine and only the direct path was congested."
    },
    {
      "label": "Marking a node suspect and giving it a window to refute",
      "bucket": "Accuracy: fewer false evictions",
      "feedback": "The refutation window absorbs GC pauses and transient blips before any eviction happens."
    },
    {
      "label": "Each node probing just one random peer per period",
      "bucket": "Scalability: flat per-node load",
      "feedback": "O(1) probes per node, versus roughly 250,000 messages per interval for all-to-all heartbeats at 500 nodes."
    },
    {
      "label": "Piggybacking membership updates on existing probe traffic",
      "bucket": "Scalability: flat per-node load",
      "feedback": "No separate broadcast channel: updates spread infection-style and reach the cluster in O(log n) rounds."
    },
    {
      "label": "Replacing the fixed timeout with a per-link phi threshold",
      "bucket": "Accuracy: fewer false evictions",
      "feedback": "The threshold adapts to each link's real behavior, so latency rising under load stops causing flapping."
    }
  ],
  "reveal": "The strong design answer stacks all of these: phi-accrual for the adaptive threshold, suspicion plus indirect probes to buy accuracy, and SWIM's probe-and-gossip structure so detection load stays O(1) as the cluster grows. Name the completeness-vs-accuracy tradeoff explicitly when you write yours."
}
\`\`\`
`.trim()

const leaderElectionFencingTeach = `
## One leader, guaranteed, even when the network lies

**The short answer.** A **fencing token** is a monotonically increasing number, stamped on every
write, that storage rejects once a higher one has already landed. Leader election alone cannot stop
split-brain: an election only appoints a successor, it does not reach back to stop what the previous
leader still has in flight.

Many systems need a **single active primary**: one node that owns writes, holds a lock, or
coordinates work. The hard part is not electing one, it is guaranteeing there is *never* a second one
acting at the same time, because the asynchronous network gives you no reliable way to tell a dead
primary from a slow one.

**Electing** is the easy half. Run it through a consensus system: **etcd, ZooKeeper, or Consul**, or
a Raft/Paxos group directly. The primary holds a **lease**: a time-bounded grant ("you are leader
until T+10s") it must renew. If renewals stop, the lease expires and a new election runs. Leases need
no per-request coordination, but they carry a hidden assumption: **bounded clocks and bounded
pauses**. A healthy process freezes for reasons nobody scheduled, most often a **stop-the-world
garbage-collection pause**: the runtime halting the whole program for a moment to reclaim memory,
while every other node sees nothing but silence.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Leader L holds a valid 10-second lease and is mid-write when a 15-second stop-the-world GC pause hits. The lease expires and L2 is elected. What does L do the instant it wakes?",
  "options": [
    {
      "label": "Notices its lease expired and steps down",
      "feedback": "Tempting, but L does not know time passed. Any lease check is code that runs after the wake-up, and the in-flight write can complete before such a check ever runs."
    },
    {
      "label": "Completes its in-flight write as if it were still leader",
      "correct": true,
      "feedback": "Right. L's view of 'I hold the lease' is stale, and nothing on L's side can reliably fix that. Two leaders have now both written: split-brain from a perfectly legal pause."
    },
    {
      "label": "It cannot act: the lease system suspends a paused holder's pending writes",
      "feedback": "No such mechanism exists. The lease is just a timestamped grant in a coordination service; it has no power over a paused process's in-flight operations."
    }
  ]
}
\`\`\`

### The canonical failure

Leader L holds a 10-second lease and is mid-write. L suffers a **stop-the-world GC pause** (or the VM
is descheduled, or a disk stall) for 15 seconds. From everyone else's view, L went silent, its lease
expired, and a new leader L2 was elected and started writing. Then L **wakes up**. L does not know
time passed. It believes it still holds the lease and completes its in-flight write. Now **two
leaders** have both written: split-brain, and the data is corrupted. No clock was "wrong" and no bug
was hit; a legal pause alone produced two active leaders.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Where must the defense live so that the woken leader's stale write actually fails?",
  "options": [
    {
      "label": "In the leader: re-check the lease immediately before every write",
      "feedback": "Tempting, but the process can pause again between the check and the write. Any client-side check leaves the same gap it is trying to close."
    },
    {
      "label": "In the coordinator: use much shorter leases",
      "feedback": "Shorter leases shrink the window and add renewal load, but a pause longer than any lease still reproduces the failure. The window never fully closes."
    },
    {
      "label": "At the storage layer: reject writes carrying a stale token",
      "correct": true,
      "feedback": "Right. Only the resource being written sees every write, so only it can enforce the rule. A monotonic fencing token plus a highest-seen check makes the zombie write bounce."
    }
  ]
}
\`\`\`

The middle option is worth pricing, because tuning the lease is the first thing everyone reaches for.
A holder normally renews at about a third of the lease, so the length sets both the renewal traffic
and how long a shard has no writer after a real crash:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Lease length", "Renewals per leader per minute", "Dead leader leaves the shard unwritable for", "What a routine 800 ms pause does"],
  "rows": [
    ["2 seconds", "about 90", "up to 2 seconds", "Eats 40 percent of the lease: one slow renewal and a healthy leader is evicted for nothing"],
    ["10 seconds", "about 18", "up to 10 seconds", "Absorbed: the pause is a quarter of a single renewal interval"],
    ["60 seconds", "about 3", "up to 60 seconds", "Absorbed easily, but a real crash stalls every write on that shard for up to a minute"]
  ],
  "highlightCols": ["Dead leader leaves the shard unwritable for"],
  "caption": "Every length is somebody's bad day: short leases fail over fast and evict healthy leaders that paused, long leases ride out pauses and leave a crashed leader's work stalled for a minute. And no length is a fix, because a pause longer than the lease reproduces the failure at any setting, which is the whole reason the next section moves the defense somewhere else."
}
\`\`\`

### Fencing token: what it is and where it's enforced

Leases alone cannot fix this, because the paused leader's problem is that its own view of "do I still
hold the lease" is stale. The fix lives at the **resource**. Every time leadership is granted, the
coordinator hands out a **monotonically increasing number** (etcd revision, ZooKeeper zxid, a Raft
term). The leader attaches that token to **every write**. The storage layer **remembers the highest
token it has seen and rejects any write with a lower token**. When paused L wakes and writes with
token 33, storage has already accepted L2's token-34 writes and rejects L. This is the piece a
distributed lock *must* have: a lock that only tells the client "you have it" is unsafe, because the
client can be paused between acquiring and using it. This is exactly Martin Kleppmann's **critique of
Redlock**.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The token is checked where the damage would happen",
  "layout": "lr",
  "nodes": [
    { "id": "coord", "label": "Coordinator (etcd, ZooKeeper, Raft)", "kind": "external" },
    { "id": "old_leader", "label": "L: old leader, GC-paused 15s", "kind": "service" },
    { "id": "new_leader", "label": "L2: new leader", "kind": "service" },
    { "id": "storage", "label": "Storage: accept iff token > highest_seen", "kind": "db" }
  ],
  "edges": [
    { "from": "coord", "to": "old_leader", "kind": "sync", "label": "grants lease, token = 33" },
    { "from": "coord", "to": "new_leader", "kind": "sync", "label": "lease expired, token = 34" },
    { "from": "old_leader", "to": "storage", "kind": "sync", "label": "write(token = 33) → REJECTED" },
    { "from": "new_leader", "to": "storage", "kind": "sync", "label": "write(token = 34) → accepted" }
  ],
  "stages": [
    { "adds": ["coord", "old_leader"], "note": "Leadership is granted with a monotonically increasing token: an etcd revision, a ZooKeeper zxid, or a Raft term." },
    { "adds": ["new_leader"], "note": "L pauses for 15 seconds. Its lease expires and the coordinator elects L2 with a strictly higher token. L does not know any of this happened." },
    { "adds": ["storage"], "note": "The enforcement point. Storage has already accepted token 34, so when L wakes and writes token 33 it is rejected on arrival." }
  ],
  "caption": "A paused leader cannot be trusted to check whether it is still the leader, because its own view is exactly what went stale. Only the resource can know, which is why a lock that merely tells the client 'you have it' is unsafe. This is Kleppmann's critique of Redlock in one picture."
}
\`\`\`

### Split brain on a 3-2 partition

Take a 5-node cluster split **3-2**. Consensus-based leadership requires a **majority quorum (3 of
5)**. The majority side can elect and keep a leader and stays **writable**; the minority side cannot
reach quorum, steps down, and refuses writes. This is the **CP** choice (Raft/etcd/ZooKeeper). The
**AP** alternative (Dynamo-style) lets both sides keep accepting writes and reconciles later with
CRDTs/version vectors. Either way, **fence the minority**: the losing side must be provably unable to
affect shared state. A 2-2 split of 4 nodes has no majority on either side, which is why consensus
clusters use **odd numbers**.

**Interview nuance:** the answer that gets you hired names *both* halves: consensus/lease for who
leads, and a **fencing token enforced at the storage layer** for why a paused old leader cannot
corrupt state. Stopping at "etcd elects a leader" fails the follow-up "what happens during a GC
pause?"

### Interview follow-ups

**"What if the storage layer cannot check a token?"** Then the fence moves to whatever in the path
can compare one: a conditional write on a version column, an object-store request conditioned on the
current ETag, or a row that holds the highest term seen. If nothing between the leader and the data
can reject a stale writer, there is no fence, only a lock and an assumption.

**"Is a Raft term or an etcd revision a real fencing token?"** Yes. Both increase monotonically and
both are issued by the same system that granted leadership, which is the entire requirement. The
failure is rarely the number; it is forgetting to carry it on the write and compare it at the far
end.

**"Does Redlock give you this?"** No. It hands the client a random value used to release the lock
safely, not a monotonically increasing number the resource can compare, which is the gap Kleppmann's
critique names.

Two neighboring lessons finish the picture. A coordinator that goes silent mid-protocol leaves
participants unable to decide alone, the same stale-view ambiguity seen from the transaction side:
[two-phase vs three-phase commit](/learn/system-design/distributed-core/sd-l5-2pc-3pc). The applied
build of everything above is [distributed lock design with fencing tokens](/learn/system-design/case-studies/sd-l10-distributed-lock).

Recap: elect one leader via consensus and a lease, but because a GC pause can briefly create two
leaders, enforce fencing tokens (monotonic numbers the storage rejects if stale); on a 3-2 split the
majority stays writable (CP) or both sides reconcile (AP), and either way the minority is fenced.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "A 5-node cluster splits 3-2. Sort each behavior by which side of the partition it belongs to.",
  "buckets": [
    "Majority side (3 nodes)",
    "Minority side (2 nodes)"
  ],
  "items": [
    {
      "label": "Keeps or elects the leader and stays writable",
      "bucket": "Majority side (3 nodes)",
      "feedback": "Three of five is a quorum, so consensus proceeds. This is the CP choice."
    },
    {
      "label": "Cannot reach quorum and steps down",
      "bucket": "Minority side (2 nodes)",
      "feedback": "Two of five can never form a majority, so it must refuse writes rather than risk a second leader."
    },
    {
      "label": "Its late writes bounce off the highest-token rule after the partition heals",
      "bucket": "Minority side (2 nodes)",
      "feedback": "Fencing is the backstop: even a node that still thinks it leads cannot affect shared state with a stale token."
    },
    {
      "label": "Hands out the next, higher fencing token with the new leadership grant",
      "bucket": "Majority side (3 nodes)",
      "feedback": "Each new grant carries a larger monotonic number, which is what makes storage-side rejection possible."
    }
  ],
  "reveal": "The complete design answer names both halves: consensus plus a lease decides who leads, and a monotonic fencing token enforced at the storage layer decides whose writes count. State the 3-2 behavior explicitly: majority writable, minority fenced."
}
\`\`\`
`.trim()

const byzantineFaultToleranceTeach = `
## When nodes can lie

Most consensus you will design assumes the **crash-stop** failure model: a faulty node either follows
the protocol correctly or halts. It never *lies*. Under that model, **Raft and Paxos** tolerate f
failures with **2f+1** nodes, because any two majority quorums of f+1 overlap in at least one node
carrying the committed truth forward.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Tolerating one crashed node takes 3 nodes under Raft. How many nodes does it take to tolerate one node that can lie?",
  "options": [
    {
      "label": "3: a fault is a fault, and the majority still outvotes it",
      "feedback": "Tempting, but a liar does not go silent. It keeps voting and can tell different stories to different peers, so with only 3 nodes the sole overlap between two quorums can be the liar itself."
    },
    {
      "label": "4",
      "correct": true,
      "feedback": "Right. Lies force 3f+1 nodes, so f equal to 1 needs 4 with quorums of 3. The next section unpacks why the extra node is unavoidable."
    },
    {
      "label": "2: just cross-check the pair against each other",
      "feedback": "With two nodes and one liar you have one honest report against one dishonest one and no way to break the tie."
    }
  ]
}
\`\`\`

The **Byzantine** model drops the honesty assumption. A Byzantine node can send **wrong** values,
**equivocate** (tell node A "the value is X" and node B "the value is Y" in the same round), forge or
replay messages, selectively drop, or **collude** with other faulty nodes. The name comes from the
Byzantine Generals Problem: generals agreeing to attack or retreat while traitors send contradictory
orders. The crucial difference: a crash is *detectable-ish* (silence) whereas a lie is **actively
deceptive**: the node participates, so you cannot wait it out.

### Why 3f+1

To make a decision you need a quorum that (a) still forms even if the f liars refuse to participate,
and (b) is large enough that the honest members of any two quorums overlap despite the liars. With
**3f+1** total, a quorum of **2f+1** always contains at least **f+1 honest** nodes, so any two
quorums share at least one honest node, and honest nodes always **outvote** the f liars. Concretely:
tolerating 1 Byzantine node needs **4** nodes, not 3; tolerating 2 needs **7**. You pay f extra nodes
purely to survive lies rather than silence.

\`\`\`cswidget
{
  "type": "quorum",
  "title": "3f+1: four generals, how many traitors?",
  "predictPrompt": {
    "question": "Four generals must agree to attack or retreat, but a traitor can send contradictory orders to different generals. How many traitors can 4 generals tolerate and still agree?",
    "options": [
      "0: a single equivocating traitor can always split them",
      "1: quorums of 3 out of 4 always share an honest general",
      "2: loyal generals still hold a simple majority"
    ]
  },
  "workedExample": "Start at n = 4. Solve 3f + 1 <= 4 for f: f = 1, so this cluster survives exactly one traitor. Decisions need a quorum of 2f + 1 = 3 generals, and any two quorums of 3 out of 4 overlap in at least 2 members, so even if the 1 traitor sits in the overlap, at least 1 shared member is honest and refuses to endorse two contradictory decisions. Slide n to 5 or 6 and f stays 1: the extra nodes buy nothing until n = 7, where f becomes 2.",
  "preset": "bft",
  "n": 4,
  "caption": "Raise n and watch f: tolerance steps up only at the 3f + 1 sizes, 4 and then 7."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A 4-node BFT cluster (f equal to 1) commits with quorums of 3. Two decisions are approved by two different quorums. What stops them from committing contradictory values?",
  "options": [
    {
      "label": "Any two quorums of 3 share an honest node",
      "correct": true,
      "feedback": "Right. Two quorums of 3 out of 4 must overlap in at least 2 nodes, and at most 1 of those can be the liar, so at least 1 honest node sits in both and refuses to endorse two contradictory values. That guaranteed honest overlap is the entire point of the 3f+1 sizing: the liar can never be the only bridge between two quorums."
    },
    {
      "label": "The primary serializes all decisions, so contradiction is impossible",
      "feedback": "Tempting, but the primary can itself be the liar, equivocating to different quorums. That is exactly why PBFT includes a view-change to depose a faulty primary."
    },
    {
      "label": "Digital signatures prevent any node from voting for two values",
      "feedback": "Signatures stop a node from forging others' messages, but a Byzantine node can validly sign two contradictory votes of its own. Quorum overlap, not signatures, prevents the split decision."
    }
  ]
}
\`\`\`

The other cost is **messages**. Because a node cannot trust a single report, classic BFT makes
everyone cross-check everyone: **O(n²)** messages per decision, which means doubling the cluster
quadruples the traffic, versus Raft's near-linear cost where the leader talks to each follower once.
Protocols to name:

- **PBFT** (Castro-Liskov 1999): the classic. Three phases (pre-prepare, prepare, commit), a primary
  that proposes, and a **view-change** protocol to depose a faulty primary. O(n²) messages.
- **Tendermint** (Cosmos): BFT with a rotating proposer, suited to proof-of-stake chains.
- **HotStuff** (Meta's former Diem): reduces message complexity to **linear O(n)** via threshold
  signatures (one combined signature that proves a quorum already agreed, so the leader forwards a
  single small proof instead of collecting and relaying every individual vote) and adds
  **pipelining**. The modern reference.

Big-O hides how fast that bites, so count the messages:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Cluster size n", "Liars it survives (f, since n is 3f+1)", "Votes needed (2f+1)", "PBFT messages per decision", "Raft or HotStuff messages per decision"],
  "rows": [
    [4, 1, 3, "about 16", "about 4"],
    [7, 2, 5, "about 49", "about 7"],
    [10, 3, 7, "about 100", "about 10"],
    [100, 33, 67, "about 10,000", "about 100"]
  ],
  "highlightCols": ["PBFT messages per decision"],
  "caption": "At 4 nodes the difference is 16 messages against 4, which nobody notices. At 100 nodes it is 10,000 against 100, on every single decision, and each message is signed and verified. That gap, not the extra hardware, is why classic BFT clusters stay small and why HotStuff's combined signature was worth inventing."
}
\`\`\`

### The threat-model decision

BFT is justified when participants are **mutually distrusting or potentially compromised**: public
blockchains, some cross-organization financial settlement, hardware fault domains with undetectable
silent corruption. It is **over-engineering** when all nodes sit inside one trusted datacenter under
one operator: there, the realistic failures are crashes, disk faults, and partitions, not malice.
**Raft plus checksums (bit rot), TLS (tampering in transit), and authentication (unauthorized
actors)** covers the plausible threats at a fraction of BFT's node count and latency.

**Interview nuance:** the sophisticated answer is not "BFT is more robust so use it." It is a
threat-model decision: state who the participants are and whether any could be adversarial. If yes,
BFT (name HotStuff for scale). If one trusted operator, say so and pick Raft plus
checksums/TLS/auth.

Recap: crash-stop consensus (2f+1) assumes nodes may halt but never lie; the Byzantine model allows
lying, equivocation, and collusion, forcing 3f+1 nodes and often O(n²) messages (PBFT, or linear
HotStuff); use BFT only across real trust boundaries and Raft plus checksums/TLS/auth inside one
trusted operator.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Robustness is not free: BFT costs extra nodes and heavier messaging. For each system, pick the right tool.",
  "buckets": [
    "BFT (real trust boundary)",
    "Raft plus checksums, TLS, auth"
  ],
  "items": [
    {
      "label": "Ten competing banks each running one node of a settlement ledger",
      "bucket": "BFT (real trust boundary)",
      "feedback": "Mutually distrusting participants by construction: any node might equivocate, so honesty cannot be assumed."
    },
    {
      "label": "A 500-node cluster in one datacenter under one operator",
      "bucket": "Raft plus checksums, TLS, auth",
      "feedback": "The realistic failures are crashes, disk faults, and partitions. Paying 3f+1 nodes and O(n²) messages to defend against your own insiders is over-engineering."
    },
    {
      "label": "Public blockchain validators run by anonymous strangers",
      "bucket": "BFT (real trust boundary)",
      "feedback": "The canonical Byzantine setting: participants are unknown and possibly adversarial."
    },
    {
      "label": "Silent disk corruption flipping bits on a trusted replica",
      "bucket": "Raft plus checksums, TLS, auth",
      "feedback": "Tempting to call corrupted data a lie, but checksums catch bit rot at a tiny fraction of BFT's cost. No adversary means no BFT."
    }
  ],
  "reveal": "The sophisticated answer is a threat-model call, not a robustness ranking: name the participants, ask whether any could be adversarial, and only then choose. Across a real trust boundary, BFT (HotStuff for scale); inside one trusted operator, Raft plus checksums, TLS, and authentication."
}
\`\`\`
`.trim()

export const systemDesignLevel5: DesignLevel = {
  id: 5,
  slug: "distributed-core",
  title: "Level 5: Distributed Systems Core",
  tagline:
    "CAP/PACELC, consistency, clocks, consensus, distributed transactions, and failure handling.",
  estimatedHours: 9,
  modules: [
    {
      id: "sd-l5-m1",
      title: "Failure Models & CAP",
      description:
        "Reason like a staff engineer: why a timeout tells you almost nothing, CAP as a per-partition choice rather than pick-2-of-3, and real databases placed on the PACELC spectrum with their latency tax named.",
      lessons: [
        {
          id: "sd-l5-partial-failure",
          title: "Partial Failure & the Fallacies of Distributed Computing",
          summary:
            "Why a timeout tells you nothing about what the other service actually did, and why idempotent retry is the only safe reaction.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["fallacies", "partial-failure"],
          teach: {
            markdown: partialFailureTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-partial-failure-apply",
            prompt:
              "Write a failure-mode analysis for a service A calling service B over the network: enumerate every outcome A can observe and how A should react to each.",
            thinkAbout: [
              "Why can A not distinguish a lost request from a slow or dead peer?",
              "Which fallacies of distributed computing bite here?",
              "What must every call handle: retries, reordering, duplication, stale reads?",
            ],
            modelAnswerOutline: [
              "Assumptions: A calls B synchronously over HTTP/gRPC, B performs a side effect ('charge $20'), A has a 500ms timeout, and the network is partially synchronous: usually fast, occasionally not.",
              "**Three observable results, with the failure ones ambiguous.** Success: a 2xx before the timeout, A knows B did the work. Explicit error: a 5xx or connection refused, honest but still not always telling A whether the side effect ran (a 500 can fire after the charge committed). Timeout / no response: the hard case, collapsing four physically distinct events into one observation: request lost (B did nothing), response lost (B did the work), B slow (work in flight), or B dead. A genuinely cannot distinguish them: absence of a reply looks identical in all four.",
              "**The reaction cannot be 'assume failure' or 'assume success': it is retry with idempotency.** A attaches an idempotency key; on timeout or 5xx it retries the same key; B deduplicates so a replayed 'charge $20' charges once. Safe under all four outcomes: if the first attempt succeeded, the retry is a no-op; if it failed, the retry does the work. Bound retries (say 3 attempts) with exponential backoff plus jitter, and after exhaustion route to a dead-letter queue or compensating action rather than looping forever.",
              "**The fallacies that bite:** the network is reliable (drops cause outcomes 1 and 2), latency is zero (slowness causes outcome 3 and forces the timeout choice), topology is static (B's instances come and go behind a load balancer).",
              "**Beyond retries:** handle reordering (retry N+1 can land before a delayed attempt N, so B orders by key/sequence, not arrival), duplication (the dedup above), and stale reads (replication lag means A must not treat a read of B's state as confirmation of its own write).",
              "Common wrong turn: treating the timeout as a definite failure and re-charging, producing a double charge. The whole discipline: ambiguous outcome plus idempotent retry equals correctness.",
            ],
          },
          practice: {
            id: "sd-l5-partial-failure-practice",
            prompt:
              "Design the client-side failure handling for a mobile checkout calling Stripe's payment API at 2,000 requests/second, where the app is on flaky cellular networks and a duplicate charge is a Sev-1 incident. Enumerate the outcomes the app observes and the exact mechanism that prevents a second charge.",
            thinkAbout: [
              "What must be stable across retries for the idempotency mechanism to work at all?",
              "How does the app behave when fully offline mid-checkout?",
              "Where does your own backend add a second line of dedup defense?",
            ],
            modelAnswerOutline: [
              "Assumptions: cellular RTT swings from 80ms to seconds, connections drop mid-request, users tap 'Pay' again when a spinner hangs. At 2,000 rps a 1% ambiguous-timeout rate is 20 potential double-charge events per second, so this must be structurally safe.",
              "**Mechanism:** generate an idempotency key per checkout attempt on the client (a UUID tied to the cart, NOT regenerated on retry) and send it as Stripe's Idempotency-Key header. Stripe stores the first request's result under that key for 24 hours and returns the identical response to any replay, so a lost-response retry and a user double-tap both collapse to a single charge. Regenerating the key per attempt defeats the entire mechanism: the classic wrong turn.",
              "**Outcomes and reactions:** 2xx: persist the charge id locally, done. 4xx (card declined, bad key): terminal, show the user, do not retry. Timeout / connection dropped: ambiguous, retry the same key with exponential backoff and jitter, capped (~4 attempts over ~30s). Network offline: queue the attempt durably on device and replay when connectivity returns, still with the same key, so offline-then-online cannot double charge.",
              "**Reordering:** because the key is per checkout, out-of-order retries are harmless; Stripe resolves them to one outcome.",
              "**The backend's second line of defense:** record the Stripe charge id under the cart id with a unique constraint, so even an application-level replay cannot create two orders.",
              "The load-bearing insight: correctness comes from the idempotency key end to end (client generates, Stripe dedups, your DB uniquely constrains), not from trying to make the flaky network reliable, which is impossible.",
            ],
          },
        },
        {
          id: "sd-l5-cap-correct",
          title: "CAP Theorem (Correct Framing)",
          summary:
            "CAP is a forced choice only during a partition, which is why CA is not a real operating point for anything that spans a network.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["cap", "consistency", "partition"],
          teach: {
            markdown: capCorrectTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-cap-correct-apply",
            prompt:
              "Decide CP vs AP behavior for a globally-replicated shopping cart during a cross-region partition and justify the user-visible consequence of each choice.",
            thinkAbout: [
              "Why is CA not a real operating point?",
              "What exactly do C and A mean in CAP?",
              "Why are most systems tunable/mixed rather than globally CP or AP?",
            ],
            modelAnswerOutline: [
              "Assumptions: a shopping cart replicated across US and EU regions. During a partition, the replicas cannot exchange writes, and the cart may be touched from multiple devices. Decide what the cart does while the link is down.",
              "**CA is off the table first:** the system spans two regions connected by a network that will partition (transatlantic links degrade, BGP flaps), so P is a fact, not a dial. The only real choice is CP or AP during the partition.",
              "**Choose AP for the cart, defended hard.** C means linearizability, A means every non-failing region still answers. Going CP would mean the minority region rejects writes during the partition: the user clicks 'Add to cart' and gets an error. For a cart that directly costs conversion, and the data is not safety-critical. So keep the cart available: both regions accept 'add item' writes locally and reconcile when the partition heals. The user-visible consequence of AP: a stale or divergent cart that must merge after healing.",
              "**The reconciliation is the real design work:** a cart is close to an add/remove set, so model it as a CRDT (an OR-Set) or track per-item add/remove with causal metadata, so a concurrent 'add socks' in the US and 'add shoes' in the EU merge to a union rather than one clobbering the other via naive last-writer-wins.",
              "**Flip to stronger guarantees at checkout/payment:** route to a single authoritative region or use a CP path (quorum write) so there is never a double-charge or oversell, accepting that checkout can fail during a partition where cart edits do not. Exactly the 'tunable per operation' point: the cart is AP, the purchase is CP, in the same product.",
              "Common wrong turn: calling this system 'CA,' or claiming a global 'the cart is a CP system.' The honest framing is per-operation, naming linearizability vs availability precisely rather than hand-waving 'consistency.'",
            ],
          },
          practice: {
            id: "sd-l5-cap-correct-practice",
            prompt:
              "Choose CP or AP for a hotel-booking inventory system (like Booking.com) holding the last room in a hotel during a partition between the booking service's two data centers, and justify the choice against the cart decision you just made.",
            thinkAbout: [
              "How does the business cost structure here invert the cart's?",
              "What mechanism guarantees two data centers cannot both sell the last room?",
              "Does all inventory deserve the CP tax, or only the scarce tail?",
            ],
            modelAnswerOutline: [
              "Assumptions: inventory tracks a finite, oversell-sensitive resource (the last available room). Two data centers each receive a booking request for that room during a partition. The cost structure is the opposite of a cart: a rejected booking is a lost sale (recoverable), but an oversell is a real-world failure (a guest arrives to no room, compensation, brand damage).",
              "**Choose CP for 'commit the last unit.'** C here is linearizability on the room count: a single authoritative decrement so two data centers cannot both sell unit number one. During the partition, the side that cannot reach the authority (or form a quorum) refuses to confirm the booking, sacrificing availability for that operation. The user-visible consequence: some booking attempts fail or fall back to 'on request' during the partition: acceptable because a failed booking is far cheaper than an oversell. The deliberate inverse of the cart: same CAP machinery, opposite choice, because the cost of inconsistency flipped.",
              "**Mechanics:** hold inventory in a CP store (a consensus-backed row in Spanner/CockroachDB, or a single-leader Postgres behind a quorum) and perform the decrement as a conditional compare-and-set (`UPDATE rooms SET available = available - 1 WHERE available > 0`). During a partition, only the majority/leader side can commit; the minority returns 'unavailable' rather than risk a phantom sale.",
              "**The nuance that scores points: not all inventory is scarce.** For a hotel with 200 rooms and 3 booked, run AP and reconcile, because the odds of a true conflict are negligible and availability is worth more. Apply the CP tax only to the scarce tail (near-sold-out inventory). The mature design is tunable by scarcity: AP when plentiful, CP when down to the last few units, optimizing availability without ever overselling the resource that matters.",
            ],
          },
        },
        {
          id: "sd-l5-pacelc",
          title: "PACELC & the Steady-State Tradeoff",
          summary:
            "PACELC's else-case: what a linearizable read really costs per request when the network is perfectly healthy and no partition is in sight.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["pacelc", "consistency", "latency"],
          teach: {
            markdown: pacelcTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-pacelc-apply",
            prompt:
              "Classify DynamoDB, Cassandra, Spanner, and CockroachDB on the PACELC spectrum and explain what each choice costs a request in the no-partition case.",
            thinkAbout: [
              "What does the else-case (no partition) tradeoff cost per request?",
              "Why do linearizable reads need a leader round-trip or read quorum?",
              "How is consistency often per-operation tunable?",
            ],
            modelAnswerOutline: [
              "Assumptions: all four run multi-region or multi-AZ, so coordination has real network cost, and the concern is read/write p99, not just the partition edge case.",
              "**DynamoDB: PA/EL.** Available under partition. Normally favors latency: a default read is eventually consistent, served from the nearest replica (one local hop, single-digit ms) but possibly stale. The per-operation lever: a strongly-consistent read flips that call to EC, paying a round trip to the item's leader replica, roughly doubling read latency for freshness.",
              "**Cassandra: PA/EL.** Available under partition, low latency by default, with the ELC cost fully tunable per query: ONE reads/writes a single replica (EL, fastest, may be stale), QUORUM waits for a majority (EC-leaning, higher latency), ALL waits for every replica (strongest, worst tail, fragile to one slow node). One cluster spans the spectrum; the cost is however many replicas the request blocks on.",
              "**Spanner: PC/EC.** Consistent under partition (the minority loses the ability to commit). Normally it still chooses consistency over latency: every read-write transaction goes through Paxos to a majority and then does TrueTime commit-wait, deliberately waiting out the clock-uncertainty epsilon so timestamps are externally consistent. Per-request cost: a quorum round trip (cross-region if spread) plus commit-wait, which is why Spanner writes are tens of ms. Stale/bounded-staleness reads are the escape hatch.",
              "**CockroachDB: PC/EC.** Same posture, different plumbing: each range replicated by Raft, writes need a quorum ack, and hybrid logical clocks (no atomic-clock hardware) mean it sometimes restarts transactions under uncertainty instead of commit-waiting. Cost: the Raft quorum round trip to the range leaseholder.",
              "**Why a linearizable read costs a round trip:** the nearest replica may not have applied the latest committed write, so reading it locally can return the past. To be linearizable you must confirm you have the newest value: go to the leader/leaseholder or read a quorum and take the max: a coordination hop you cannot skip.",
              "Common wrong turn: reasoning only about the partition column and ignoring the ELC tax, then being surprised that a 'strongly consistent' store has 40ms writes when the network is perfectly healthy.",
            ],
          },
          practice: {
            id: "sd-l5-pacelc-practice",
            prompt:
              "Design the datastore choice for a multi-region social feed's two hardest operations, the write of a new post and the read of a user's home timeline, at 50,000 writes/second with a 30ms read p99 SLO across US, EU, and APAC. Pick the PACELC posture for each operation and justify it against the SLO.",
            thinkAbout: [
              "Is a cross-region quorum read physically possible under a 30ms budget?",
              "Which single user-visible staleness case must be patched, and how?",
              "Which rare operation might genuinely deserve a PC/EC store?",
            ],
            modelAnswerOutline: [
              "Assumptions: 3 regions, users read mostly their own region, a 30ms read p99 budget, the product tolerates a timeline a second or two stale but not a post silently vanishing.",
              "**The read path is SLO-binding.** A cross-region quorum read is physically impossible under 30ms when US-to-EU RTT alone is ~80ms. The timeline read must be EL: serve from the nearest regional replica, accepting eventual consistency. Back the fan-out/timeline store with a PA/EL store (Cassandra or DynamoDB) replicated per region, so a Tokyo user reads from the APAC replica in single-digit ms.",
              "**Patch the one staleness case users notice:** their own new post missing from their own timeline. Add a read-your-writes session guarantee: route the author's timeline read through their home region or merge their recent writes client-side, rather than making the whole feed strongly consistent.",
              "**The write path (create post):** durability and no lost writes matter more than raw latency, and 50k writes/s must not bottleneck on a global quorum. Make the post write local-region durable first (quorum within the author's region: a few ms), replicating asynchronously to other regions. Still PA/EL globally: the user's post is not blocked on an APAC ack.",
              "**Carve out the rare truly-global operation:** if something genuinely needs global linearizability (username uniqueness at signup), put THAT operation on a PC/EC store (Spanner or a CockroachDB table) and let it eat the cross-region quorum latency, because it is rare and correctness-critical.",
              "**The load-bearing point:** pick a PACELC posture per operation, not one database for the product: EL for hot feed reads and regional writes to hit the SLO, EC only for the rare global-uniqueness case. Exactly how real multi-region systems reconcile a tight latency budget with correctness where it counts.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l5-m2",
      title: "Consistency & Time",
      description:
        "Place any system precisely on the consistency spectrum with its coordination cost, fix staleness bugs with the four session guarantees, order events without a shared clock, and treat clock drift as a correctness input.",
      lessons: [
        {
          id: "sd-l5-consistency-spectrum",
          title: "Consistency Models Spectrum",
          summary:
            "Linearizable, sequential, causal, eventual: what each model costs in coordination, and how to pick the weakest one that is still correct.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["consistency-models", "linearizability"],
          teach: {
            markdown: consistencySpectrumTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-consistency-spectrum-apply",
            prompt:
              "Design the read path for a bank balance versus a social like-count, and for each pick the weakest consistency model that is still correct, justifying the choice.",
            thinkAbout: [
              "What separates linearizable, sequential, causal, and eventual?",
              "Why is causal the strongest model available under partition?",
              "Why is replication consistency a different axis from ACID isolation?",
            ],
            modelAnswerOutline: [
              "Assumptions: the bank balance drives overdraft decisions and is legally binding; the like-count is engagement UI that tolerates being off by a few for a few seconds.",
              "**Bank balance: linearizable reads.** The read a withdrawal or overdraft check depends on must reflect every committed write in real-time order, because two concurrent withdrawals both reading a stale positive balance is exactly how you double-spend. Serve balance reads from the leader (or a quorum read with R+W>N plus read-repair): a Spanner/CockroachDB-style or single-leader Postgres primary read. The price: leader-round-trip latency and lost availability on the minority side during a partition: correct, because a bank prefers rejecting a request over authorizing an overdraft.",
              "**The separate axis, stated:** that was the *replication* choice; on top of it the transfer still needs serializable *isolation* so the read-modify-write does not interleave. A system can have either without the other.",
              "**Like-count: eventual consistency.** A like is commutative (an increment), the exact value is not safety-critical, and users cannot tell 4,207 from 4,209 for a second. Serve from local replicas or an edge cache, accept per-replica counters that merge (a G-Counter CRDT or periodic aggregation), and let the number converge. Buys single-digit-ms local reads and full availability under partition. If 'did *I* like this?' must feel instant, that is a read-your-writes session guarantee on top, not linearizability for the global count.",
              "**Where causal fits:** threaded comments (a reply must not appear before the comment it answers): the strongest model that stays available under partition, sitting between the two examples.",
              "Common wrong turn: treating consistency as a binary and making the like-count linearizable 'to be safe,' forcing global coordination on the hottest write path for correctness nobody needs.",
            ],
          },
          practice: {
            id: "sd-l5-consistency-spectrum-practice",
            prompt:
              "Choose consistency models for Amazon's checkout flow at Prime Day scale (tens of thousands of orders/sec) across three surfaces: the shopping cart, the 'only 2 left in stock' inventory badge, and the final 'place order' decrement of real inventory. Justify the weakest correct model for each and name the anomaly you are accepting.",
            thinkAbout: [
              "Which surface is advisory UI and which holds a hard invariant?",
              "How do you scope the expensive coordination to a single hot key?",
              "What spreads contention when one SKU becomes the doorbuster?",
            ],
            modelAnswerOutline: [
              "Assumptions: cart is per-user, the stock badge is advisory UI, and final inventory must not oversell beyond a small tolerable margin.",
              "**Cart: eventual + causal per user.** The cart is Dynamo's canonical case: availability wins, writes accepted on any replica and merged. The accepted anomaly: temporary divergence and even a resurrected deleted item (Dynamo's add-to-cart bias), resolved by conflict merge (union add-to-cart, or vector-clock siblings). Within one user's session, add read-your-writes so their own add is instantly visible.",
              "**Stock badge ('only 2 left'): eventual.** Advisory. Serving from a cache that lags a few seconds is fine; the accepted anomaly is showing '2 left' when there is really 1 or 3. Making it linearizable would put a coordinated read on every product-page view at Prime Day scale: absurd.",
              "**Place-order decrement: linearizable, single-key.** The actual 'reserve one unit' must be a linearizable conditional decrement on the item's stock key (compare-and-set: decrement only if remaining > 0), so the (N+1)th sale of an N-stock item is never authorized. Scope the coordination to the single hot key (a per-item leader/partition or an atomic counter in a strongly consistent store): per-SKU coordination, not global.",
              "**The hot-SKU mitigation:** a doorbuster becomes a serialization point, so pre-allocate stock into per-shard buckets (sell 1000 units as 10 buckets of 100) to spread contention.",
              "**The through-line:** each surface gets the weakest model that keeps *its* invariant, with the anomaly named (stale badge, resurrected cart item) and real coordination spent only where overselling is unacceptable.",
            ],
          },
        },
        {
          id: "sd-l5-session-guarantees",
          title: "Client-Centric Session Guarantees",
          summary:
            "Why a sticky session cannot deliver read-your-writes across two devices, and what a logical version token buys you instead.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["session-guarantees", "consistency"],
          teach: {
            markdown: sessionGuaranteesTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-session-guarantees-apply",
            prompt:
              "Add read-your-writes and monotonic-reads guarantees for a user who writes on their phone and moments later reads on their laptop, where writes go to the primary and reads are load-balanced across lagging replicas. Explain why sticky routing cannot deliver either guarantee across the two devices, and what has to change.",
            thinkAbout: [
              "Which guarantee does each user-visible symptom violate?",
              "How do sticky routing and version tokens implement them?",
              "Where do cross-device cases break sticky sessions?",
            ],
            modelAnswerOutline: [
              "Assumptions: a single primary handling writes, async read replicas lagging tens of ms normally and seconds under load, reads load-balanced across the pool. Bug reports: 'I saved it but it shows the old value' (read-your-writes violation) and 'I refreshed and my item count went down' (monotonic-reads violation).",
              "**Design with version tokens:** on every write, the primary returns the commit position (replication log LSN / commit timestamp). The client stores this token per user and sends it on every read; the read router picks a replica whose applied-LSN is at least the token's, waiting briefly or falling back to the primary if none has caught up. This gives read-your-writes, and because the token only moves forward, monotonic reads too. Advance the client's stored token to the max LSN seen on reads, not just writes, so monotonic-reads holds even for read-only sessions.",
              "**The cheaper, coarser alternative: sticky routing.** For N seconds after a write, route that user's reads to the primary via a signed cookie. One flag, no per-request LSN bookkeeping, covers most single-device cases. Ship stickiness first; add tokens where the guarantee must survive replica changes or long sessions.",
              "**Cross-device:** sticky-session state lives in one browser's cookie, so a write on the phone does nothing for a read on the laptop. Fix: carry the version token server-side, keyed on the user ('user U has committed up to LSN L' in Redis, checked on every read for U), converting a per-connection guarantee into a per-user one.",
              "Common wrong turn: promising read-your-writes while reading off async replicas with neither sticky routing nor a token. Replica lag guarantees a stale read some fraction of the time; 'we have replicas' does not fix it.",
            ],
          },
          practice: {
            id: "sd-l5-session-guarantees-practice",
            prompt:
              "Read the incident timeline below and say what is happening. Name the session guarantee each of the two reported symptoms violates, work out how much of the reported traffic the 30s sticky-routing window actually covers, and say what the signals do to the lost-write and CDN-change hypotheses.",
            thinkAbout: [
              "Which symptom is about a client's own write, and which is about a view moving backwards?",
              "Where does the ryw cookie live, and what is left of it when the compose happens in the app and the read happens in a browser?",
              "Which of the listed numbers are flat or normal, and what does each one eliminate?",
            ],
            modelAnswerOutline: [
              "**What is happening:** every read in these reports is served by a replica that has not applied the compose yet, and nothing in the read path makes a read wait for that user's own commit. The two symptoms are two different session guarantees going unmet, not one bug. The missing post is a read-your-writes violation. The reply count reading 12, then 9, then 12 is a monotonic-reads violation, produced by least-connections balancing sending each refresh to a replica with a different apply lag while nothing pins the user to one replica.",
              "**How little the sticky window covers:** the `ryw` cookie is scoped to the browser that sent the write, so the 82% who composed in the iOS or Android app and read in a desktop browser arrive with no cookie at all and are balanced onto the replica pool like any anonymous read. The other 18% stayed in one browser but read a median of 44 seconds after composing, outside the 30s window, while apply lag runs to a p99 of 47s during the backfill that 78% of the reports fall inside. The window is wrong on scope and too short for the lag it is meant to cover.",
              "**What the flat signals eliminate:** the write path sits at a flat 0.02% error rate and the new row is readable on the primary within 120ms in every sampled case, so nothing is being dropped on write. Zero tickets describe a post that never appeared, and the fan-out queue peaks at 4,000 and drains within 2s, so a fan-out backlog is not holding posts back. The Redis timeline cache is flat at a 91% hit rate with CPU flat at 30%, so the cache is not behaving differently than it did last week.",
              "**Ruling out the CDN change:** the routing rule shipped Tue 09:14, and the missing-post report was already running at 140 a day the previous Thursday and Friday, so it predates the change. Timeline responses also carry `private, no-store`, so no shared cache holds them. Coincident change, not the mechanism.",
              "**What closes it:** move the guarantee off the browser and onto the user. Return the commit position (LSN or commit timestamp) from the write, record 'user U has committed up to L' in a per-user marker in a fast shared store such as Redis, and have every timeline read for U require a replica whose applied position is at least L, waiting a bounded few hundred ms or falling back to the primary for U's own posts. That marker travels from the phone to the desktop, which is exactly what a cookie cannot do. Carrying the highest observed position forward across refresh and paging also stops the 12, 9, 12 flapping.",
              "**What not to reach for:** making the whole timeline linearizable would put global coordination on every feed read for every user to cure a per-client staleness symptom. Read-your-writes on the author's own recent posts, merged over the eventually consistent fan-out, buys the same UX at a fraction of the cost.",
            ],
            supplied: {
              label: "Incident timeline",
              body: `
**Product:** Chirp, a fan-out timeline. Writes commit to one primary per shard. Profile and home timelines are served from 40 read replicas plus a Redis timeline cache across three regions.

**Support queue, Mon 09:00 to Thu 18:00, 612 tickets:**
- 511: "I posted from the phone, opened the site, and my post is not on my profile." Median time from compose to the failing read is 22 seconds. The post shows up on a later refresh, median 38 seconds after compose, longest sampled 52 seconds.
- 101: "The reply count on my post read 12, then 9, then 12 again across three refreshes."
- 0 tickets describe a post that never appeared at all.

**Client split of the 511, from the session log:**
- 82% composed in the iOS or Android app and read in a desktop browser within 90 seconds.
- 18% composed and read in the same browser, a median of 44 seconds after composing.
- 78% of the 511 are timestamped inside the 08:00 to 11:00 fan-out backfill window.

**Read-path config, unchanged since March:**
- On a successful write the edge sets a \`ryw\` cookie for 30s on the browser that sent the write, and routes that browser's timeline reads to the primary for the window.
- Requests without the cookie are balanced across the replica pool by least connections. Replica choice is not pinned per user.
- Timeline responses carry \`Cache-Control: private, no-store\`.

**Signals over the window:**
- Write path error rate 0.02%, flat all week. In every sampled case the new row is readable on the primary within 120ms of the compose call.
- Replica apply lag: p50 900ms outside the backfill, p50 11s and p99 47s during it.
- Redis timeline cache hit rate 91%, flat. Cache CPU flat at 30%.
- Fan-out worker queue depth peaks at 4,000 and drains within 2s. No backlog alarm fired.

**Change log:** a CDN routing rule for static assets shipped Tue 09:14. The missing-post report was already running at 140 a day on the previous Thursday and Friday.
`.trim(),
            },
            rubric: [
              {
                name: "Symptom to guarantee mapping",
                weak: "Calls the timeline stale without separating the missing post from the reply count that moved backwards.",
                adequate:
                  "Names read-your-writes for the missing post but treats the 12, 9, 12 count as the same symptom.",
                strong:
                  "Maps the missing post to read-your-writes and the 12, 9, 12 reply count to monotonic reads, and ties the second one to least-connections balancing across replicas at different lags.",
              },
              {
                name: "Scope of the sticky window",
                weak: "Treats the 30s cookie window as adequate coverage and hunts for the cause elsewhere in the read path.",
                adequate:
                  "Notes that the cookie is per browser without connecting it to the 82% who switched clients.",
                strong:
                  "Ties the cookie's browser scope to the 82% cross-client reports and the 30s window to the 44 second same-browser median against a 47s lag p99.",
              },
              {
                name: "Use of the flat signals",
                weak: "Leaves a dropped or delayed write on the table, citing none of the write-path numbers.",
                adequate: "States that no write was lost without naming the signal that shows it.",
                strong:
                  "Eliminates a lost write with the flat 0.02% error rate and the row readable on the primary within 120ms, and eliminates fan-out backlog with the queue draining in 2s.",
              },
              {
                name: "Handling of the CDN change",
                weak: "Accepts the Tue 09:14 CDN rule as a cause or a contributor with no argument from the timeline.",
                adequate:
                  "Sets the CDN rule aside but rests on only one of the two available reasons.",
                strong:
                  "Rules the CDN rule out on the dates, since the report ran at 140 a day the previous week, and on the private, no-store header that keeps timelines out of shared caches.",
              },
              {
                name: "Where the guarantee is stored",
                weak: "Proposes another cookie or client-side pin, which lands back where the reports came from.",
                adequate:
                  "Reaches for a version token but leaves it on the client, or makes the whole timeline linearizable.",
                strong:
                  "Puts a per-user commit marker server-side, has reads for that user wait for a replica past it, and leaves everyone else's fan-out reads eventually consistent.",
              },
            ],
          },
        },
        {
          id: "sd-l5-logical-clocks",
          title: "Logical Time: Lamport & Vector Clocks",
          summary:
            "Lamport clocks order events but cannot spot concurrency, which is exactly why leaderless stores reach for vector clocks and pay O(N) for them.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["logical-clocks", "vector-clocks", "causality"],
          teach: {
            markdown: logicalClocksTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-logical-clocks-apply",
            prompt:
              "Use vector clocks to detect concurrent conflicting writes in a leaderless key-value store, and specify how the read path surfaces siblings.",
            thinkAbout: [
              "Why can Lamport clocks give a total order but not detect concurrency?",
              "What do vector clocks capture that Lamport clocks cannot?",
              "What is the O(N) cost and GC problem of vector clocks?",
            ],
            modelAnswerOutline: [
              "Assumptions: a Dynamo-style leaderless store, N replicas per key, writes accepted on any replica, clients that may write the same key from different replicas concurrently.",
              "**Why not Lamport:** a Lamport timestamp puts all writes in one total order, but it forces an order even between genuinely concurrent writes, and picking the 'later' value silently discards the other write. Since L(A) < L(B) does not imply A → B, Lamport cannot even tell that two writes were concurrent, so the conflict cannot be detected, let alone resolved. The need is to distinguish 'B is an update built on A' from 'A and B are rival updates.'",
              "**Design with version vectors** keyed on the replica nodes (a small fixed set, not clients, to bound size). Every write bumps its replica's slot and carries the vector it derived from. When a write W with V_w arrives against stored V_s: if V_w dominates V_s, W is a strict successor: overwrite. If V_s dominates V_w, W is stale: drop. If neither dominates, W is concurrent: keep **both** as siblings under the same key.",
              "**Read path surfacing siblings:** on a read with multiple concurrent versions, return all siblings plus a context (the combined causal metadata). The application resolves (a merge function, an OR-Set CRDT for a cart, or LWW if truly acceptable) and writes back the merged value carrying the context, which dominates the siblings and collapses the conflict. Read-repair and hinted handoff propagate the resolution. Amazon's cart is the canonical example: concurrent add/remove become siblings merged by union so an item is never silently lost.",
              "**Costs acknowledged:** the vector is O(replica count) per key. The dangerous version keys the vector on clients, which grows unbounded as devices churn and cannot be safely garbage-collected (an actor might return), so key on the fixed replica set and prune with care.",
              "Common wrong turn: a Lamport total order (or a wall-clock timestamp) declaring the higher value the winner, claiming causality it cannot prove and silently dropping one of two concurrent writes.",
            ],
          },
          practice: {
            id: "sd-l5-logical-clocks-practice",
            prompt:
              "Design conflict detection and resolution for a collaborative note-taking app like Notion or Apple Notes syncing across a laptop, phone, and tablet that all edit the same note offline and reconnect, at a scale of millions of devices. Explain why plain vector clocks keyed on devices are a trap here and what you use instead. One tool you have not met yet, and the one this scenario wants: a CRDT (conflict-free replicated data type) is a data structure whose merge rule is built into the type itself, so any two copies that have seen the same edits end up identical with nobody coordinating, and a text CRDT gives every character its own id so concurrent inserts merge in one order every device agrees on. This level gives CRDTs a full lesson later; here you only need that one property.",
            thinkAbout: [
              "What happens to a device-keyed vector when the device population is huge and churning?",
              "What converts 'concurrent edit' into automatic convergence instead of a sibling to reconcile?",
              "Where can a small version vector still be used safely?",
            ],
            modelAnswerOutline: [
              "Assumptions: each device edits offline then syncs; the same note can be edited concurrently on multiple devices; users must never silently lose text; the device population is huge and churning.",
              "**The trap:** keying a version vector on devices is exactly the unbounded-growth failure. With millions of devices constantly added/reinstalled/retired, the vector per note grows without bound, every sync ships and compares a giant vector, and a retired device's slot cannot be safely garbage-collected because it might sync again. Pruning risks two later edits looking causally ordered when they were concurrent, corrupting merges.",
              "**What to use instead: make the data structure converge automatically with CRDTs.** Text becomes a sequence CRDT (RGA / Yjs / Automerge-style), where each character/block gets a unique, causally-stamped id and concurrent inserts merge by a deterministic total order, so all devices converge to the same document without a central coordinator and without losing anyone's text.",
              "**Causality inside the CRDT** is tracked with compact per-replica clocks and Lamport-style timestamps, and the CRDT's own GC (tombstone compaction after all peers acknowledge) bounds growth: no ever-growing device vector at the note level.",
              "**Where a small vector survives:** coarse whole-note metadata (title, last-edited) can use a small version vector keyed on a fixed server-side sync layer plus LWW, keeping the unbounded client set from ever becoming the ordering key.",
              "**The through-line:** vector clocks are the right idea (detect concurrency by causality, not wall clock), but at device-churn scale conflict handling moves into a CRDT that merges deterministically, so 'concurrent edit' becomes 'automatic convergence' instead of a sibling a human reconciles.",
            ],
          },
        },
        {
          id: "sd-l5-physical-time-hlc",
          title: "Physical Time, Clock Uncertainty, HLC & TrueTime",
          summary:
            "Why last-writer-wins on wall-clock time silently eats writes under clock skew, and what HLC and TrueTime each do about it.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["hlc", "truetime", "clocks"],
          teach: {
            markdown: physicalTimeHlcTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-physical-time-hlc-apply",
            prompt:
              "Design correct timestamp ordering for a multi-region database where node clocks can drift, choosing between HLC and a TrueTime-style bounded-uncertainty approach.",
            thinkAbout: [
              "Why does last-writer-wins on wall-clock timestamps lose data?",
              "How do Hybrid Logical Clocks preserve causality near NTP time?",
              "What does TrueTime's commit-wait buy, and at what infra cost?",
            ],
            modelAnswerOutline: [
              "Assumptions: a multi-region OLTP database, nodes synced by NTP with tens of milliseconds of skew, and a requirement that concurrent writes to the same row are ordered correctly and no committed write is silently lost.",
              "**Naive wall-clock LWW is disqualified:** with tens of ms of skew, a node whose clock runs ahead can stamp a logically-stale write with a *higher* timestamp than a genuinely newer write on another node. LWW keeps the higher timestamp, so the newer write is discarded with no error. Any ordering scheme trusting a raw now() comparison across nodes is unsafe.",
              "**Default choice: HLC** for a system on commodity cloud (NTP only). Each timestamp is (physical, logical): physical tracks NTP, logical breaks ties. On every send/receive, take the max of local and incoming, bumping the logical counter if the physical part did not move. Guarantees that if A causally precedes B then HLC(A) < HLC(B), so causally related writes never invert, and timestamps stay near real time for MVCC snapshot reads. The CockroachDB/Mongo approach, no special hardware.",
              "**What HLC alone lacks:** external consistency. Two causally unrelated writes in different regions can still order in a way a wall-clock observer finds surprising, so where strict serial order is needed, add explicit coordination (a Raft commit on the range plus an uncertainty-interval read-retry, as CockroachDB does).",
              "**When to pay for TrueTime:** if you own the datacenters and genuinely need global external consistency, deploy GPS + atomic clocks, expose time as a bounded interval [earliest, latest] with a few-ms epsilon, and use commit-wait: hold locks and delay the commit ack until the timestamp is guaranteed past everywhere. Converts uncertainty into a small bounded latency and buys linearizability, at the cost of specialized hardware in every datacenter.",
              "**Decision:** HLC by default (no hardware, causal + monotonic, with a small coordination add-on); TrueTime-style bounded uncertainty + commit-wait only when you control the hardware and require global external consistency. Common wrong turn: plain LWW on wall-clock timestamps, which under realistic NTP skew silently drops writes.",
            ],
          },
          practice: {
            id: "sd-l5-physical-time-hlc-practice",
            prompt:
              "Read the incident timeline below and say what is happening to the ledger rows that revert. Name the mechanism that decides which of two writes to a row survives, say what the signals do to the stale-read and driver-upgrade hypotheses, and state the timestamp scheme you would move this ledger to.",
            thinkAbout: [
              "What does write B carrying a lower stamp than write A tell you about the two clocks that produced them?",
              "Which signals would look different if this were a stale read rather than the stored value?",
              "What does repointing api-7 at a good NTP source do to the size of the window, and what does it not do?",
            ],
            modelAnswerOutline: [
              "**What is happening:** conflict resolution on this table is last-writer-wins over a client-supplied wall-clock stamp, and api-7's clock has been 412ms ahead since it was repointed on the 3rd. Write A, handled by api-7 at real time 14:41:02.118, carries stamp 14:41:02.530. Write B, the correction handled 284ms later in real time by api-4 whose offset is under 8ms, carries 14:41:02.402. LWW compares stamps rather than real time, keeps the higher one, and discards the genuinely newer write with no error and no log line. Cassandra's LWW resolution is doing exactly what it is configured to do on numbers it has no reason to distrust.",
              "**Why nothing alerted:** both writes were acknowledged, and the loss happens later at conflict resolution, so a flat 0.00% error rate and a flat 3ms coordinator p99 are what this failure looks like from the write path. There is no counter for 'a newer write lost a timestamp comparison', which is why 1,412 rows accumulated over 9 days before reconciliation caught them.",
              "**The stale-read hypothesis does not survive:** reads and writes are both LOCAL_QUORUM on RF=3, so R+W = 4 > 3 and every read quorum overlaps every write quorum. Staleness would also heal, and this does not: all nine replicas across three regions return 240.00, nightly repair completed clean, 0 hints were stored and 0 mutations dropped. The 240.00 is what is durably stored, not a stale view of something else.",
              "**The driver upgrade does not survive either:** 4.17 reached 100% of hosts on the 2nd at 11:00, and the earliest flagged row is stamped the 3rd at 14:44, eight minutes after api-7 was repointed at 14:36. The anomaly tracks the clock change, not the rollout.",
              "**Blast radius:** only a write landing within 412ms after an api-7 write to the same row can be inverted, which is why the count is 1,412 rows rather than every contended row in 9 days. Repointing api-7 shrinks that window without closing it: NTP leaves anywhere from a few ms to tens of ms of offset on a healthy host and can step a clock backward while correcting, so the same inversion returns at a smaller scale.",
              "**Where the ledger lands:** stop deriving order from a bare wall-clock comparison. On commodity cloud, HLC gives causal and monotonic stamps on plain NTP (a physical part tracking NTP plus a logical counter, taking the max of local and incoming on every send and receive), and CockroachDB-style uncertainty-interval read restarts close the residual window. For the audit requirement that the ledger owes a single agreed order, put the order in a per-shard consensus log so the replicated log is the authority, with HLC riding along for MVCC rather than as the source of truth. On owned hardware, TrueTime-style bounded uncertainty plus commit-wait pays roughly 2 epsilon per commit and guarantees every later transaction a strictly higher timestamp.",
            ],
            supplied: {
              label: "Incident timeline: settlement ledger",
              body: `
**System:** the settlement ledger, a Cassandra keyspace at RF=3 per region (three copies of every row in each region) across us-east, eu-west and ap-south. Each API host stamps its own write with \`USING TIMESTAMP\`, taken from that host's system clock, and conflicting writes to a row resolve by keeping the highest stamp. Reads and writes both run at LOCAL_QUORUM: each write waits for 2 of the 3 local copies to acknowledge it and each read is answered by 2 of the 3, and since 2 plus 2 is more than 3, every read is guaranteed to touch at least one copy that took part in the last successful write.

**Reported symptom:** Monday's reconciliation flags 1,412 ledger rows from the previous 9 days whose exported balance equals the value from before the last acknowledged update. Support has 37 matching tickets, all of the form "the correction showed, then the old amount came back".

**Sampled row \`merchant/8831\`:**
- 14:41:02.118 real time: write A (amount 240.00) handled by api-7 in eu-west, acknowledged, stamped 14:41:02.530.
- 14:41:02.402 real time: write B (amount 0.00, the correction) handled by api-4 in eu-west, acknowledged, stamped 14:41:02.402.
- All nine replicas across the three regions now return 240.00. The row has not changed since.

**Signals across the 9 days:**
- Write error rate 0.00%. All 1,412 updates returned an ack to the caller.
- Coordinator write latency p99 flat at 3ms, read p99 flat at 4ms.
- Hinted handoff: 0 hints stored. Nightly \`nodetool repair\` completed clean every night.
- Dropped mutations: 0. Read repair counts in line with the previous month.

**Clock and change data:**
- \`chronyc tracking\` on api-7 reports a system time offset of +412ms, and has reported it since Wed the 3rd at 14:36, when the host was repointed to a new NTP source. The other 23 API hosts, api-4 included, report offsets under 8ms.
- The Java driver upgrade to 4.17 reached 100% of API hosts on Tue the 2nd at 11:00.
- The earliest of the 1,412 flagged rows is stamped Wed the 3rd at 14:44.
`.trim(),
            },
            rubric: [
              {
                name: "Ordering mechanism",
                weak: "Attributes the reverted rows to replication or a race without saying how a winner between two writes is chosen.",
                adequate:
                  "Names last-writer-wins on wall-clock stamps but never walks the two stamps on merchant/8831.",
                strong:
                  "Walks write A stamped 14:41:02.530 against write B stamped 14:41:02.402 and states that keeping the higher stamp lets api-7's 412ms offset carry the older write.",
              },
              {
                name: "Stale-read hypothesis",
                weak: "Leaves eventual consistency as the explanation, or calls the reconciliation export a stale view.",
                adequate:
                  "Says the old value is durably stored without citing the quorum overlap or the clean repairs.",
                strong:
                  "Rules a stale read out with LOCAL_QUORUM on RF=3 giving R+W = 4 > 3, all nine replicas returning 240.00, 0 hints stored and clean nightly repair.",
              },
              {
                name: "Driver upgrade hypothesis",
                weak: "Keeps the 4.17 upgrade as a cause or a contributor with no dates attached to the claim.",
                adequate:
                  "Discounts the driver upgrade but offers nothing from the timeline beyond it sounding unrelated.",
                strong:
                  "Puts the 4.17 rollout finishing on the 2nd at 11:00 against the earliest flagged row on the 3rd at 14:44, eight minutes after the 14:36 NTP repoint.",
              },
              {
                name: "Why nothing alerted",
                weak: "Never accounts for the 0.00% error rate, leaving the reader to assume something logged a failure.",
                adequate:
                  "Notes that no error was raised without saying the discarded write was acknowledged first.",
                strong:
                  "Explains that both writes were acknowledged and the loss happens at conflict resolution, so a flat 3ms p99 and 0.00% errors sit alongside 1,412 lost updates.",
              },
              {
                name: "Replacement timestamp scheme",
                weak: "Stops at repointing NTP or tightening the offset alarm on api-7.",
                adequate:
                  "Reaches for HLC without saying what it guarantees or where the ledger's audit order comes from.",
                strong:
                  "Moves to HLC for causal and monotonic stamps on NTP hardware, sources the audit order from a consensus log or TrueTime commit-wait, and says NTP tuning shrinks the window without closing it.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "sd-l5-m3",
      title: "Consensus & Coordination",
      description:
        "Replicating a service correctly reduces to agreeing on an ordered log; reason through Raft across a leader crash, and pick concrete N/R/W quorum settings while naming exactly what consistency you get.",
      lessons: [
        {
          id: "sd-l5-smr-total-order",
          title: "State-Machine Replication & Total-Order Broadcast",
          summary:
            "How replicas stay identical: deterministic commands applied in one agreed order, which turns out to be consensus wearing different clothes.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["smr", "total-order-broadcast"],
          teach: {
            markdown: smrTotalOrderTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-smr-total-order-apply",
            prompt:
              "Design a replicated state machine for a key-value store and explain why an ordered replicated log is the core primitive.",
            thinkAbout: [
              "Why do deterministic, ordered ops give identical replicas?",
              "Why is atomic broadcast equivalent to consensus?",
              "How do snapshots bound log growth?",
            ],
            modelAnswerOutline: [
              "Assumptions: a 3- or 5-replica KV store that must survive node crashes and serve linearizable reads/writes, commodity hosts in one region, a few thousand writes per second.",
              "**Model each replica as a deterministic state machine:** state is the key-value map, commands are SET/DELETE/compare-and-swap. The core decision: replicas never talk about state directly. They agree on a single ordered log of commands and apply it in index order. Because the state machine is deterministic, applying the same commands in the same order from the same start produces byte-identical maps: consistency is a consequence of ordering, not something maintained separately.",
              "**Getting the agreed order IS total-order broadcast**, which is equivalent in power to consensus, so implement the log with a consensus protocol (Raft in practice): a leader assigns each command a monotonically increasing index, replicates to a majority, and only then marks it committed; replicas apply committed entries in index order.",
              "**Correctness rule 1, determinism:** any nondeterministic input (timestamps, random values, TTL expiry moments) must be resolved by the leader and written INTO the log entry, so every replica uses the recorded value. Apply that reads the local clock or map iteration order silently diverges despite an identical log: the classic wrong turn. **Rule 2, idempotent replay:** applying an entry twice after a crash must be safe, so track the last-applied index durably.",
              "**Snapshots stop unbounded log growth:** periodically serialize the entire map plus the covered log index, persist, truncate the log up to that index. A restarting or newly joined replica installs the latest snapshot and replays only the tail.",
              "**Tradeoffs:** writes cost a round trip to a majority (higher latency than a single node); reads come from the leader for linearizability or followers for stale-but-cheap. The payoff: node crashes never lose committed data and replicas cannot disagree.",
            ],
          },
          practice: {
            id: "sd-l5-smr-total-order-practice",
            prompt:
              "Explain how Apache Kafka replicates a partition and why its design is state-machine replication in disguise, then identify the one place Kafka deliberately trades away strict SMR semantics for throughput.",
            thinkAbout: [
              "What plays the role of the log index and the commit point in a Kafka partition?",
              "Why does Kafka not need per-record consensus like Raft?",
              "Which configuration combination can lose acknowledged records?",
            ],
            modelAnswerOutline: [
              "Assumptions: a topic partition with replication factor 3, one leader and two followers, high write throughput (hundreds of MB/s).",
              "**A Kafka partition IS an ordered, append-only log: the SMR primitive made explicit.** The leader assigns each record a monotonically increasing offset (the log index). Followers pull records in order and append; the leader advances the high-water mark only once records are replicated to the in-sync replica (ISR) set. Consumers read only up to the high-water mark, so every replica and consumer observes the same records in the same offset order: total-order broadcast over that partition.",
              "**Why no per-record consensus:** the 'state machine' is trivial (append the byte record), so Kafka needs agreement on the log and on who the leader is, not Raft per record. Leader/ISR metadata historically lived in ZooKeeper; KRaft now runs an actual Raft log for it. The split: metadata consensus is strict (Raft), data replication is leader + tunable ISR acks: exactly how Kafka gets correctness where it matters and multi-GB/s throughput where strict consensus per record would be too slow.",
              "**The deliberate trade:** Kafka does not use a strict majority quorum for data. With acks=all, a write is acknowledged once all *current ISR* members have it, and ISR can shrink to just the leader under failures. Leaving min.insync.replicas=1 and allowing unclean leader election means a lagging replica can become leader and truncate acknowledged records: durability sacrificed for availability and throughput.",
              "**The safe configuration:** acks=all with min.insync.replicas=2 on RF=3 and unclean election disabled, restoring majority-like overlap. Log growth is bounded with retention and log compaction: the streaming analog of SMR snapshots (compaction keeps the latest value per key).",
            ],
          },
        },
        {
          id: "sd-l5-raft-paxos",
          title: "Consensus in Depth: Raft (and the Paxos Family)",
          summary:
            "How Raft elects a leader and commits on a majority, and why a committed entry survives every future leader change while an appended one may not.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["raft", "paxos", "consensus"],
          teach: {
            markdown: raftPaxosTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-raft-paxos-apply",
            prompt:
              "Walk through how Raft keeps a 5-node cluster consistent across a leader crash: cover election, log replication, and what happens to an uncommitted entry.",
            thinkAbout: [
              "How does randomized-timeout election avoid split votes?",
              "What is the commit rule, and why do majority quorums guarantee overlap?",
              "How does a minority partition behave, and why is an even cluster wasteful?",
            ],
            modelAnswerOutline: [
              "Assumptions: 5 nodes (S1 to S5), S1 is the term-4 leader, clients write through the leader, majority is 3.",
              "**Normal replication:** a client sends SET x=5 to S1, which appends it at the next log index in term 4 and sends AppendEntries to S2-S5. When at least 3 nodes (including S1) have persisted it, S1 marks it committed, applies it, and returns success. The commit rule: durable once a majority holds it. Any two majorities of 5 share at least one node, and any future leader election also needs 3 votes: at least one voter held the committed entry with an up-to-date log, so the entry propagates forward and cannot be lost.",
              "**Leader crash and election:** S1 dies. S2-S5 stop hearing heartbeats; after randomized election timeouts, one (say S3) fires first, increments the term to 5, votes for itself, and requests votes. Randomized timeouts mean nodes rarely become candidates simultaneously, so split votes are rare; when one happens, nobody reaches 3 and nodes retry with fresh random timeouts. Critically, votes are granted only to a candidate whose log is at least as up to date, so a node missing committed entries can never win. S3 collects 3 votes and resumes replication as term-5 leader.",
              "**The uncommitted entry:** S1 had appended SET y=9 in term 4 but crashed before a majority stored it: never committed, client never told it succeeded. S3's AppendEntries consistency check detects the mismatch and overwrites the dangling entry on any follower holding it. Correct precisely because no client observed it as durable; a *committed* entry, by contrast, survives via leader completeness.",
              "**Minority partition:** if S1 returns but is partitioned with only S2, it cannot reach majority 3, so it appends locally but never commits. On heal it sees term 5 > 4, steps down, truncates its uncommitted tail.",
              "**Cluster size:** 5 is odd and tolerates 2 failures; a 4-node cluster tolerates only 1 (majority still 3) while wasting a machine. The 2-node trap: one failure leaves no majority and the system hangs.",
            ],
          },
          practice: {
            id: "sd-l5-raft-paxos-practice",
            prompt:
              "Design the coordination layer for a Kubernetes-style control plane storing cluster state in etcd across three regions with 80ms inter-region round-trip latency. Explain how you place the Raft members, what write latency you should expect, and how you avoid the split-brain and stale-read pitfalls.",
            thinkAbout: [
              "Which member placement guarantees no single region holds a majority?",
              "What is the physical floor on write latency across 80ms links?",
              "How do you serve a linearizable read without trusting a possibly-deposed leader?",
            ],
            modelAnswerOutline: [
              "Assumptions: etcd runs a single Raft group holding all control-plane state, read-heavy but writes must be strongly consistent, three regions A/B/C with ~80ms RTT.",
              "**Member placement:** a 5-member cluster spread so no single region holds a majority: 2 in A, 2 in B, 1 in C. Majority is 3, so losing any one region still leaves at least 3 reachable members and the cluster stays writable. Putting 3 members in region A means an A failure loses the majority and the control plane goes read-only: the placement mistake to avoid. Be precise about the budget, because interviewers push here: five members tolerate 2 failures total, so losing a 2-member region leaves exactly the majority of 3 with zero margin, and one more node going down (a crash, or a routine restart during the outage) takes the control plane read-only. Five members (not 3) buys tolerance of 2 independent node failures instead of 1; it does not buy slack once a 2-member region is gone. If the requirement is genuinely 'survive a region loss and still tolerate a node failure', no 5-member layout over 3 regions delivers it: that needs a wider spread, such as 5 members across 5 regions or 9 members as 3/3/3.",
              "**Write latency:** every committed write needs the leader plus a majority to persist, and members are cross-region, so a commit costs one inter-region round trip to the nearest quorum member: expect tens of milliseconds per write (order 40-80ms), far above a single-region cluster. Pin the leader to the region with the most members, use etcd leases and batching, and if that latency is unacceptable, the honest answer is that strong consensus across 80ms links has a floor: the fix is fewer cross-region hops (regional clusters federated), not pretending Raft is free.",
              "**Split-brain:** Raft makes it impossible: a partitioned minority (region C's single member, or a 2-member island) can never reach majority 3, so it cannot elect a leader or commit, and it steps down on heal. Disable any unclean/forced reconfiguration that could manufacture a second majority.",
              "**Stale reads:** follower reads can lag committed state. For linearizable reads, route through the leader with a ReadIndex confirmation (the leader verifies it is still leader via a heartbeat quorum before serving), accepting the latency. Where staleness is tolerable (dashboards, watches), allow serializable follower reads for speed. The wrong turn: serving follower reads and calling them consistent.",
            ],
          },
        },
        {
          id: "sd-l5-quorums-tunable",
          title: "Quorums & Dynamo-Style Tunable Consistency",
          summary:
            "Why R+W>N buys read and write overlap but never linearizability, and what a sloppy quorum trades away to keep taking writes.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["quorums", "tunable-consistency", "dynamo"],
          teach: {
            markdown: quorumsTunableTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-quorums-tunable-apply",
            prompt:
              "Choose N/R/W for a session store that must survive one AZ loss and still serve fast reads, and state the consistency you actually get.",
            thinkAbout: [
              "What does R+W>N guarantee, and what does it NOT guarantee?",
              "Why is quorum latency bounded by the slowest node?",
              "How do sloppy quorum and hinted handoff trade consistency for availability?",
            ],
            modelAnswerOutline: [
              "Assumptions: a session/token store on a Dynamo-style system across 3 AZs, read-heavy (every request validates a session), writes on login/refresh, must tolerate losing one full AZ, reads must be single-digit ms, and rare briefly-stale reads are acceptable.",
              "**Choose N=3, one replica per AZ, W=2, R=2.** R+W = 4 > N = 3, so every read quorum overlaps every write quorum in at least one node: a read is guaranteed to see at least one copy of the latest acknowledged write.",
              "**AZ-loss survival:** losing an AZ removes exactly one replica. W=2 still succeeds (two AZs remain) and R=2 still succeeds, so reads and writes keep working through a full AZ outage. W=3 would maximize durability but a single AZ loss would halt all writes: the tradeoff consciously avoided.",
              "**What you actually get: quorum consistency, not linearizability.** A read sees the latest acknowledged write, but concurrent writes to the same session (a login racing a refresh) can create conflicting versions reconciled by LWW timestamp or version vectors, and two clients are not guaranteed a single real-time order. Fine for a session store where tokens are effectively immutable per issuance. Linearizable semantics would require a consensus-backed store, deliberately not chosen to keep reads fast.",
              "**Latency:** both R and W wait on the 2nd-fastest of 3 replicas, so latency tracks a moderate tail, not the slowest node (which R=3 would). Protect read p99 with hedged reads (query all 3, take the first 2).",
              "**Availability under partition:** enable sloppy quorum + hinted handoff so that if two home replicas are briefly unreachable, writes land on the next healthy nodes and forward back on recovery: favoring availability (a login should not fail on a transient blip) at the cost of a small window where a strict read might miss the newest value.",
            ],
          },
          practice: {
            id: "sd-l5-quorums-tunable-practice",
            prompt:
              "Design the replication settings for a Cassandra-backed IoT telemetry store ingesting 500k writes/sec from sensors across two regions, where writes must almost never be rejected but analytics reads can tolerate seconds of staleness. Choose consistency levels and explain what breaks if a region is partitioned.",
            thinkAbout: [
              "Why does LOCAL_QUORUM beat EACH_QUORUM for the never-reject-writes requirement?",
              "Where does R+W>N hold in this design, and where deliberately not?",
              "What reconciles the regions after a partition heals?",
            ],
            modelAnswerOutline: [
              "Assumptions: Cassandra, time-series telemetry keyed by sensor+time, 500k writes/sec, append-mostly, batch analytics reads tolerating staleness. Two regions, each a datacenter with per-region replication factor 3 (N=6 total).",
              "**Write path: LOCAL_QUORUM** (2 of the 3 local replicas), optimizing for write availability. Writes stay fast and confined to one region's replicas (no cross-region latency on the write path) and survive one local replica being down. Avoid EACH_QUORUM (needing a quorum in both regions): a single-region blip would reject writes, violating the requirement. CL=ONE would be even faster but LOCAL_QUORUM is the right durability/availability balance.",
              "**Read path: LOCAL_QUORUM or LOCAL_ONE** for speed. Because writes and reads are both LOCAL_QUORUM within a region, R+W>N holds *within the region* (2+2>3), so intra-region reads see the latest local write. Cross-region propagation is asynchronous and lags by replication delay: fine for batch analytics.",
              "**Partition behavior:** if the regions partition, each keeps accepting LOCAL_QUORUM writes independently (the deliberate AP choice: never reject telemetry), and the regions diverge for the duration. Cassandra reconciles on heal via hinted handoff (hints stored for the unreachable region, replayed later), read repair, and anti-entropy repair, with last-write-wins by timestamp resolving conflicts. For append-only telemetry keyed by time, conflicts are rare and LWW is safe.",
              "**What 'breaks':** cross-region read consistency during the partition: a global query misses the other region's just-written points until heal, absorbed by the seconds-of-staleness tolerance.",
              "Common wrong turn: demanding EACH_QUORUM or SERIAL (lightweight-transaction) consistency here, tanking throughput and rejecting writes during exactly the partition you most need to keep ingesting through.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l5-m4",
      title: "Distributed Transactions",
      description:
        "Atomicity across independently-owned services: why 2PC blocks at scale, how sagas trade isolation for progress, how the outbox kills the dual-write problem, and why exactly-once is an application property.",
      lessons: [
        {
          id: "sd-l5-2pc-3pc",
          title: "Distributed Transactions: 2PC / 3PC & Their Limits",
          summary:
            "Two-phase commit buys atomicity and pays in blocking: what happens to participants holding locks when the coordinator dies after the vote.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["2pc", "distributed-transactions"],
          teach: {
            markdown: twoPcThreePcTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-2pc-3pc-apply",
            prompt:
              "Design an atomic transfer of $100 across two independently-owned services (an Accounts service and a Ledger service, each with its own database) and explain why classic 2PC is a poor fit, including the exact failure that blocks it.",
            thinkAbout: [
              "What blocks participants when the coordinator crashes after prepare?",
              "Why is holding locks across the protocol a throughput killer?",
              "How do modern systems harden the coordinator?",
            ],
            modelAnswerOutline: [
              "Assumptions: two services, two databases, separately deployed and possibly separately owned. The transfer must be atomic. Show the 2PC design first, then argue it is the wrong tool.",
              "**The 2PC version:** a coordinator runs the transfer. Phase 1: 'prepare: debit $100 from A' to Accounts and 'prepare: credit $100 to B' to Ledger. Each performs the write in a prepared state, locks the affected rows, and votes yes only if it can durably guarantee the commit. Phase 2: on all-yes, the coordinator writes a commit record and broadcasts commit; on any no, abort and both roll back. True atomicity.",
              "**The exact blocking failure:** both vote yes, then the coordinator crashes before broadcasting the decision. Both services are in-doubt: they hold row locks and cannot decide alone. Accounts cannot commit (Ledger might have been told to abort) and cannot abort (the coordinator may have durably decided commit and told others). Account A's balance is locked until the coordinator recovers: an unbounded in-doubt window.",
              "**Throughput cost:** balance-row locks are held across two full round trips plus disk forces (milliseconds to seconds, not microseconds). Any other transfer touching account A serializes behind it; for a hot account this collapses concurrency.",
              "**Hardening, if 2PC were insisted upon:** replicate the coordinator's log via Raft/Paxos so a crash is a fast failover to a replica that already knows the decision (the Spanner/CockroachDB approach). Keep XA only inside one cluster with bounded latency.",
              "**What to actually build across independently-owned services: a saga.** Accounts commits the debit locally and emits an event, Ledger commits the credit locally, and if the credit fails a compensating transaction re-credits A. No cross-service locks, no coordinator in-doubt blocking. The trade: strict isolation (a brief window where the debit is visible without the credit) for availability and throughput: right across service boundaries.",
              "Common wrong turn: proposing 2PC across microservices and stopping there, without naming the coordinator-crash blocking window or the lock-held-across-the-protocol throughput hit.",
            ],
          },
          practice: {
            id: "sd-l5-2pc-3pc-practice",
            prompt:
              "Explain how a system like Google Spanner or CockroachDB runs 2PC across shards at global scale without the classic coordinator-blocking problem crippling it, and quantify roughly where the latency goes. Lead with the mechanism that removes the blocking.",
            thinkAbout: [
              "What makes the coordinator's decision survive its own crash?",
              "How long is the in-doubt window after the fix, and why?",
              "Why do architects still keep transactions single-shard when possible?",
            ],
            modelAnswerOutline: [
              "Assumptions: a horizontally-sharded SQL database where one transaction can touch rows on multiple shards, each shard replicated across zones/regions.",
              "**The mechanism: consensus under the 2PC.** Each shard is a Raft/Paxos group. The 2PC coordinator is not a single process: it is one of the participant groups, and its transaction record is written through Raft, replicated to a majority before the protocol proceeds. When the leader coordinating the commit crashes, a new leader elected in that Raft group *already has the committed transaction record in its log*, knows the decision, and finishes the protocol. The in-doubt window shrinks from 'until a single coordinator recovers' to one leader-election round (single-digit seconds), and correctness is never lost because the decision was durable in a majority before anyone acted on it.",
              "**Locks and isolation:** participants still take write locks during prepare, but each shard's writes are replicated via its own consensus group, so a prepared state survives replica failure. Spanner adds TrueTime commit-wait to order transactions globally: a deliberate few-ms wait for clock uncertainty.",
              "**Where the latency goes:** a multi-shard commit pays one WAN round trip for prepare to reach each participant leader, a Raft majority-replication round trip inside each shard to make prepare durable, then the commit phase and its replication. Cross-region, each consensus round trip is tens of ms, so a global multi-shard write is often 50-150 ms versus sub-millisecond for a single-shard local write. The price of strict serializability at global scale.",
              "**The tradeoff:** atomic, strongly-consistent, non-blocking distributed transactions, paying extra WAN round trips and consensus replication on every distributed commit. The wrong turn: assuming Spanner 'solved' 2PC for free. It made every role consensus-backed and accepted higher commit latency, which is why architects keep transactions single-shard whenever possible.",
            ],
          },
        },
        {
          id: "sd-l5-sagas",
          title: "Sagas: Orchestration vs Choreography & Compensation",
          summary:
            "Sagas trade atomic transactions for compensating undos: you keep the all-or-nothing outcome, you lose isolation, and you design for both.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["saga", "compensation", "orchestration"],
          teach: {
            markdown: sagasTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-sagas-apply",
            prompt:
              "Design an order-checkout saga that reserves inventory, charges payment, and books shipping across three services, with compensations, and specify the exact behavior when payment fails after inventory has already been reserved.",
            thinkAbout: [
              "What does a saga give (atomicity of outcome) and NOT give (isolation)?",
              "Orchestration vs choreography: which do you pick and why?",
              "How do you handle non-idempotent or failing compensations?",
            ],
            modelAnswerOutline: [
              "Assumptions: three services (Inventory, Payment, Shipping), each with its own database; the checkout must not double-charge, must not sell inventory it cannot ship, and must release held stock on failure. Strict cross-service ACID is off the table.",
              "**Coordination: orchestration** with a durable workflow engine (Temporal or Step Functions). Checkout has multiple steps, real compensation logic, and on-call needs 'where is this order?' A central orchestrator makes the flow explicit with built-in retries, timeouts, and durable state. Choreography would scatter this across event handlers and make the failure path hard to trace.",
              "**Forward path:** (1) Inventory reserves the items (local txn, stock marked reserved for this order); (2) Payment charges the card (local txn with an idempotency key so retries do not double-charge); (3) Shipping books the delivery. Each step commits locally; the orchestrator advances on success.",
              "**The specified failure, payment fails after inventory reserved:** the orchestrator catches it and runs compensation for the one completed step: Inventory.release(orderId) un-reserves the stock, and the order is marked FAILED. Payment never succeeded, so nothing to refund. The compensation is idempotent (releasing an already-released reservation is a no-op keyed on orderId), so a retry is safe.",
              "**The missing isolation:** between step 1 and the failure, inventory is reserved-but-unpaid and visible. Contain it with a semantic lock: the order sits in PENDING, the reservation is explicitly a hold with a TTL, not a sale; a stalled saga auto-releases via the TTL so stock is not stranded, and availability counts treat reserved-pending as tentative.",
              "**Failing / non-reversible compensations:** if Inventory.release fails, retry with backoff; persistent failure goes to a DLQ and pages an operator, with durable workflow state guaranteeing the owed release is never forgotten. Refunds are semantic compensations (idempotent by key). Shipping, once a label prints, may not be reversible, so its compensation is a cancellation/recall, and charge-then-ship sequencing ensures shipping never precedes cleared payment.",
              "Common wrong turn: treating the saga as if it had isolation (exposing reserved-but-unpaid inventory as sold), or ignoring that a compensation can fail with no retry/DLQ/escalation path.",
            ],
          },
          practice: {
            id: "sd-l5-sagas-practice",
            prompt:
              "Design the booking saga for a service like Expedia or Booking.com that reserves a flight, a hotel, and a rental car from three independent third-party suppliers in one trip, where any supplier can be slow or reject the booking and some confirmations are effectively non-reversible. Lead with the deliverable, then walk the compensation and isolation strategy.",
            thinkAbout: [
              "How do hold-then-confirm APIs change the compensation story?",
              "Where do you sequence the non-reversible step, and why?",
              "What do you do when a supplier call times out ambiguously?",
            ],
            modelAnswerOutline: [
              "Assumptions: three external suppliers, each its own API with its own latency and failure behavior, no shared transaction, some confirmations (a non-refundable fare) that cannot be cleanly undone. Goal: a trip books fully or the customer is left in a clean, refunded state.",
              "**Deliverable: an orchestrated saga with a durable workflow per trip** (Temporal or equivalent), one workflow instance per booking, calling each supplier as an activity with per-supplier timeouts and retries. Durable state is essential because a trip can span minutes and the process must survive orchestrator restarts.",
              "**Ordering to minimize irreversible exposure:** sequence the hardest-to-reverse or most-likely-to-fail step so failures are cheap. Prefer suppliers that support two-step hold-then-confirm: hold all three (reversible), then confirm. Holds are semantic locks with supplier-side TTLs: the isolation mechanism, since an expired hold auto-releases and a stalled saga does not strand supplier inventory.",
              "**Compensation:** if the car fails after flight and hotel are held, cancel the flight and hotel holds (idempotent, keyed on booking id). If a supplier only supports confirm (no hold) and the fare is non-refundable, place that step last; if an earlier reversible step later fails after this non-reversible confirm, compensate semantically (rebook the failed leg, offer credit, escalate to an agent) and never silently drop the customer's money.",
              "**Slow/uncertain suppliers:** timeouts are ambiguous (did the booking happen?), so every call carries an idempotency key, and on timeout QUERY the supplier for booking status rather than blindly retrying, avoiding a double-booking. Failed compensations retry with backoff, then DLQ and page ops.",
              "**The trade:** no isolation across suppliers means a customer can briefly see a partially-booked trip: contained with holds/TTLs and a PENDING trip status. Wrong turn: firing all three confirmations in parallel with no holds, so a single rejection leaves confirmed, non-refundable bookings you cannot cleanly undo.",
            ],
          },
        },
        {
          id: "sd-l5-outbox-messaging",
          title: "Transactional Messaging: Outbox, Inbox & CDC",
          summary:
            "The dual-write problem, and why a transactional outbox plus a consumer inbox is the standard cure for lost and phantom events.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["outbox", "cdc", "messaging"],
          teach: {
            markdown: outboxMessagingTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-outbox-messaging-apply",
            prompt:
              "Guarantee that an OrderCreated event is published if and only if the order row commits, without using a distributed transaction between the database and the message broker.",
            thinkAbout: [
              "Why is writing to the DB then to Kafka not atomic?",
              "How does the outbox table make it atomic?",
              "Why is at-least-once + idempotent consumers the realistic end-to-end guarantee?",
            ],
            modelAnswerOutline: [
              "Assumptions: an Order service on Postgres publishing to Kafka, downstream consumers (fulfillment, email, analytics) that must react to every real order and never a phantom one, no XA/2PC between Postgres and Kafka.",
              "**Why the naive dual write is broken:** commit the order then publish, and a crash in between commits the order but loses the event (fulfillment never runs). Publish first then commit, and a failed DB commit fabricates an event for a nonexistent order. Postgres and Kafka have separate logs: no atomic 'commit both.'",
              "**The outbox design:** in the SAME Postgres transaction that inserts the order, insert a row into an `outbox` table with the event type, payload, aggregate id, and a unique event id. The transaction commits both or neither, so 'an event exists to be published iff the order committed' holds atomically in one local transaction.",
              "**Publishing:** a relay ships outbox rows to Kafka. At scale, Debezium CDC tailing the Postgres WAL turns committed outbox inserts into Kafka records with low latency and no polling load; the simpler alternative is a polling relay using `SELECT ... FOR UPDATE SKIP LOCKED` to claim rows. Either way the relay is at-least-once: a crash after Kafka acks but before marking the row published means a republish on restart.",
              "**Effectively-once end to end:** consumers can see duplicates, so each is idempotent. Every event has a stable event_id, and each consumer keeps an inbox/dedup table: within the same transaction as its side effect, it checks whether the event_id was already processed and skips if so.",
              "**Tradeoffs:** an extra table, a relay to operate, a little publish latency. Partition Kafka by aggregate id (order id) so per-order events stay ordered. Prune published outbox rows.",
              "Common wrong turn: publishing to Kafka and committing the DB as if that pair were atomic, or claiming the outbox gives exactly-once *delivery*: it gives an atomic local write plus at-least-once delivery, and idempotent consumers finish the job.",
            ],
          },
          practice: {
            id: "sd-l5-outbox-messaging-practice",
            prompt:
              "Design the change-propagation pipeline for a service like Shopify or an e-commerce platform that must reliably fan out every product/inventory change from its OLTP database to a search index (Elasticsearch), a cache (Redis), and an analytics warehouse, at tens of thousands of writes per second, with no lost or fabricated updates. Lead with the deliverable.",
            thinkAbout: [
              "Why does tailing the WAL structurally eliminate both lost and fabricated updates?",
              "How do three sinks of very different speeds stay independent?",
              "What makes replays and duplicates harmless at every sink?",
            ],
            modelAnswerOutline: [
              "Assumptions: a Postgres/MySQL OLTP store as the source of truth, three async downstream consumers (search, cache, warehouse), 10k-50k writes/sec peak, and a hard requirement that every committed change reaches all three and no rolled-back change ever does.",
              "**Deliverable: CDC-driven propagation with idempotent consumers.** Make the OLTP database's committed WAL the single source of change truth and stream it with Debezium, rather than asking application code to dual-write to four systems (four dual-write problems at once). Debezium emits exactly the committed changes in commit order: a rolled-back transaction never reaches the WAL, and a committed one always does: structurally eliminating both lost and fabricated updates.",
              "**Topology:** Debezium publishes change events into Kafka, one topic per table (or an outbox topic for curated event shapes), partitioned by product id so all changes to one product stay ordered on one partition. Three independent consumer groups: an Elasticsearch sink (idempotent upserts), a Redis updater, and a warehouse loader (micro-batched sink). Independent consumers mean a slow warehouse never blocks search.",
              "**Correctness under at-least-once:** on restarts, events replay. Every consumer is idempotent: use the change's LSN/offset or a per-row version, applying an event only if newer than what was last applied for that key (upsert with a version guard). Replays and duplicates become harmless and per-product ordering is preserved.",
              "**Scale and lag:** scale Kafka partitions and consumer instances horizontally; CDC keeps DB overhead low (reads the WAL, not the tables). Monitor replication lag (WAL-to-consumer delay) as the key freshness SLO. Backfills use a Debezium snapshot then switch to streaming.",
              "Common wrong turn: the app writing to Postgres, then Elasticsearch, then Redis, then the warehouse in sequence, where any crash between writes silently desynchronizes the systems.",
            ],
          },
        },
        {
          id: "sd-l5-delivery-idempotency",
          title: "Delivery Semantics, Idempotency & Exactly-Once Reality",
          summary:
            "Exactly-once delivery is impossible: what at-least-once plus idempotency keys buys you instead, and where fencing tokens fit in.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["delivery-semantics", "idempotency", "exactly-once"],
          teach: {
            markdown: deliveryIdempotencyTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-delivery-idempotency-apply",
            prompt:
              "Make a payment-charge API safe to retry, so that a client which times out and retries the same charge never double-charges the customer.",
            thinkAbout: [
              "Why is true network exactly-once impossible?",
              "How do idempotency keys with a stored result achieve effectively-once?",
              "What do fencing tokens protect against?",
            ],
            modelAnswerOutline: [
              "Assumptions: a `POST /charges` API over HTTP, clients that time out and retry, and a hard requirement of at most one actual charge per intended payment.",
              "**Why exactly-once delivery is off the table:** a timed-out client cannot tell whether the charge succeeded and the response was lost, or the request never landed. To avoid losing a legitimate charge it must retry, and retrying risks a duplicate: acks can be lost like requests, and no protocol makes both sides certain in finite messages. So: at-least-once transport, dedup at the application.",
              "**Idempotency-key design:** the client generates a unique key per payment intent (a UUID reused across retries of the SAME charge). Server logic: (1) look up the key; (2) if present and completed, return the stored response verbatim: no second charge; (3) if present but in-flight (a concurrent retry), return 409/'processing' or block on a lock so two retries do not both execute; (4) if absent, insert the key in PENDING state (a unique constraint makes concurrent first-requests race-safe: exactly one wins), perform the charge, and store the result under the key in the same transaction that records completion.",
              "**The crux is the atomicity in step 4:** recording the key and committing the charge must be one transaction, or a crash between them lets a retry re-charge. Also validate that a reused key carries the same request parameters, rejecting a key reused for a different amount (Stripe does this).",
              "**TTL and storage:** keys live in a durable store with a TTL covering realistic client retry windows (24h).",
              "**Fencing, a different risk:** idempotency keys stop duplicate submissions of the same intent, not a stale actor. A worker that pauses (GC), is presumed dead, is replaced, then wakes and tries to finalize is a zombie write: attach a monotonically increasing fencing token and have the ledger reject any token lower than the highest seen. Also idempotency-key the downstream processor call so the retry to *them* is deduped too.",
              "Common wrong turn: claiming 'exactly-once delivery' as a network guarantee, or recording the idempotency key in a separate step from the charge so a crash in between still double-charges.",
            ],
          },
          practice: {
            id: "sd-l5-delivery-idempotency-practice",
            prompt:
              "Design end-to-end effectively-once processing for a service like Uber's payment pipeline, where a trip-completed event flows through Kafka to a billing consumer that charges the rider's card and credits the driver, at high throughput, and neither the rider double-charge nor the driver double-credit is acceptable even under consumer restarts and Kafka rebalances. Lead with the guarantee you actually provide.",
            thinkAbout: [
              "Where exactly does Kafka EOS stop covering you in this pipeline?",
              "What makes a redelivered event a no-op at the billing consumer?",
              "How does the external processor call survive a consumer crash mid-charge?",
            ],
            modelAnswerOutline: [
              "Assumptions: TripCompleted events in Kafka, a billing consumer performing *external* side effects (charge the rider via a payment processor, credit the driver's ledger), high volume, inevitable consumer crashes and rebalances causing redelivery.",
              "**The guarantee provided:** not 'exactly-once delivery' but at-least-once delivery plus idempotent processing = exactly-once effect. Kafka EOS covers the pipeline (idempotent producer + transactional offset commits), but the moment the consumer charges an external processor, EOS no longer covers the side effect: application idempotency handles the money movements.",
              "**Producer side:** the trip service produces TripCompleted with a stable event id = trip id and Kafka's idempotent producer, so producer retries do not duplicate records within Kafka. Partition by rider id (or trip id) for ordering.",
              "**Consumer side (the real protection):** treat every event as possibly-redelivered (a rebalance can reprocess a handled-but-uncommitted offset). For each event, run an idempotent transaction against the billing DB: check an inbox/dedup table for trip_id; if already processed, skip and commit the offset; if not, perform the charge and driver credit and record trip_id as processed in the SAME database transaction. Redelivery after a crash finds the trip processed and does nothing.",
              "**External call idempotency:** the processor charge carries idempotency key = trip_id, so a consumer crash after calling the processor but before recording completion is safe: the retry hits the processor with the same key and is deduped: the card is charged once. The driver credit is a ledger append guarded by a unique constraint on trip_id.",
              "**The trade:** a dedup-table lookup and a durable idempotency store on the hot path, accepting that ordering plus idempotency, not magic delivery, makes it safe. Wrong turn: trusting Kafka 'exactly-once' to cover the external card charge and driver credit, which it does not, so a rebalance re-runs the side effects and someone gets double-charged.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l5-m5",
      title: "Membership & Failure Handling",
      description:
        "Converge replicas without coordination via CRDTs and anti-entropy, detect crashes without falsely evicting slow nodes, prevent split-brain with leases and fencing tokens, and know when BFT is justified.",
      lessons: [
        {
          id: "sd-l5-crdts",
          title: "CRDTs, Strong Eventual Consistency & Anti-Entropy",
          summary:
            "CRDTs converge without coordination because their merges commute, and the bill arrives as tombstones and no global invariants.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["crdt", "anti-entropy", "gossip"],
          teach: {
            markdown: crdtsTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-crdts-apply",
            prompt:
              "Design the merge logic for a collaboratively-edited counter and set that converge with no coordination under concurrent offline edits, and the background mechanism that reconciles missed writes.",
            thinkAbout: [
              "What operation properties make CRDTs converge without conflict resolution?",
              "What do CRDTs cost (metadata, tombstones), and where can they not help?",
              "How do gossip and Merkle trees reconcile divergent replicas cheaply?",
            ],
            modelAnswerOutline: [
              "Assumptions: N replicas (mobile clients plus servers), each editing offline, no central coordinator, deterministic convergence required on reconnect. Every replica has a stable id.",
              "**Counter: a PN-Counter.** Two maps keyed by replica id, one for increments (P), one for decrements (N); the value is sum(P) - sum(N). Merge is element-wise max on both maps. Max is commutative, associative, and idempotent, so merges apply in any order, duplicated, from any peer, and always land on the same state. Each replica only increases its own slot, so concurrent increments on different devices both survive: no lost update, which LWW would not guarantee.",
              "**Set: an OR-Set.** Each add(x) attaches a unique tag (replica id + monotonic counter); remove(x) records the tags it observed into a tombstone set. An element is present if it has at least one add-tag not in the removed set: add-wins semantics, so a concurrent add and remove resolves to present because the new add carries a tag the remover never saw. Merge is union of add-tags and union of removed-tags.",
              "**The cost and its GC plan:** tags and tombstones accumulate, so GC tombstones once an update is causally stable (every replica has acknowledged it), tracked with a version vector.",
              "**Anti-entropy (the part people forget):** each node gossips every second with a few random peers (push/pull), spreading updates epidemically. For large state, replicas build a Merkle tree over the keyspace, exchange root hashes, and recurse only into differing subtrees, finding divergent ranges in log time. Add read repair and hinted handoff so reads heal stale replicas and writes to a briefly-down node replay on return.",
              "**The limitation stated:** CRDTs cannot enforce 'unique username' or 'balance >= 0': those need consensus. And the common wrong turn: defining the merge but omitting anti-entropy, leaving post-partition replicas permanently divergent.",
            ],
          },
          practice: {
            id: "sd-l5-crdts-practice",
            prompt:
              "Design the sync and conflict model for a Notion-style collaborative document editor supporting real-time co-editing by up to 50 users plus fully offline edits that merge on reconnect, targeting sub-100ms local edit latency and no lost keystrokes.",
            thinkAbout: [
              "Why do array indices fail for concurrent inserts, and what replaces them?",
              "What role does the server play when the CRDT merge is the arbiter?",
              "What bounds metadata growth in a long-lived document?",
            ],
            modelAnswerOutline: [
              "Assumptions: rich-text documents (nested blocks, formatting), 50 concurrent editors, offline clients reconnecting hours later, and correctness means every client converges with no dropped edits.",
              "**Document body: a sequence CRDT** (RGA or Automerge/Yjs-style). Each character or block gets a globally unique, densely-orderable position id (a fractional index or tree-path id) rather than an array index, so concurrent inserts at 'position 5' on two clients do not collide: both ids are unique and totally ordered, so the merged order is deterministic. Deletes leave tombstones so a concurrent insert next to a deleted character still lands correctly. This is what lets an offline client type for an hour and merge cleanly, with no operational-transform server rewriting operations.",
              "**Formatting:** an OR-Set of marks over character ranges, so concurrent formatting is add-wins and never flickers. **Block structure:** a move-aware tree CRDT to avoid cycles when two users reparent concurrently.",
              "**Transport:** while online, clients send small op deltas over a WebSocket relay for sub-100ms echo; the server is a dumb fan-out and durability layer, not an arbiter, since the CRDT merge is associative and idempotent. Offline edits queue in IndexedDB and replay on reconnect. Anti-entropy on reconnect: client and server exchange state vectors (per-replica clocks) and ship only missing ops: the practical Merkle-diff for op logs.",
              "**Costs and mitigations:** tombstones and position metadata bloat long-lived docs, so compact periodically once history is causally stable across live replicas, and snapshot the materialized doc so new joiners do not replay the full op log. The trade: CRDT metadata makes on-wire and at-rest size larger than the visible text: the price of coordination-free offline merge.",
              "Common wrong turn: array-index operational transform with a central server: it breaks under long offline windows and is far harder to make correct than a sequence CRDT.",
            ],
          },
        },
        {
          id: "sd-l5-failure-detection",
          title: "Failure Detection: Heartbeats, Phi-Accrual & SWIM",
          summary:
            "You cannot tell a dead node from a slow one, so detectors trade accuracy against speed: phi-accrual, suspicion windows, and SWIM.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["failure-detection", "swim", "gossip"],
          teach: {
            markdown: failureDetectionTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l5-failure-detection-apply",
            prompt:
              "Design failure detection for a 500-node cluster that detects real crashes within a few seconds without falsely evicting nodes during latency spikes.",
            thinkAbout: [
              "Why is the completeness-vs-accuracy tradeoff fundamental?",
              "How does phi-accrual adapt to the inter-arrival distribution?",
              "Why does SWIM scale where all-to-all heartbeats do not?",
            ],
            modelAnswerOutline: [
              "Assumptions: 500 nodes, occasional latency spikes (GC pauses, load bursts) up to ~1s, and a high cost for false eviction (re-replication and failover). Target: detect real crashes within a few seconds with near-zero false positives.",
              "**Reject all-to-all heartbeats:** at 500 nodes that is ~250k messages per interval, growing quadratically. Use a SWIM-style gossip membership protocol (memberlist, as in Consul/Serf): per-node detection load is O(1), each period a node directly probes one random peer.",
              "**Avoid evicting slow-but-alive nodes with two SWIM mechanisms:** (1) indirect probes: if a direct probe to X times out, ask k (say 3) other random members to probe X; if any succeeds, X is alive and the direct path was congested: kills most false positives from transient blips. (2) A suspicion window: a node failing direct and indirect probes is marked suspect, gossiped as suspect, and given a refutation window (a couple of probe periods) to broadcast 'I'm alive' before confirmation: absorbing a 1-second GC pause without eviction.",
              "**The timeout itself is phi-accrual,** not fixed: the threshold adapts to each link's recent inter-arrival distribution (a jittery link gets a looser effective timeout than a steady one) with no hand-tuning. Act on suspicion at phi ~8.",
              "**Membership state** (join, suspect, confirm, leave) piggybacks on probe messages and spreads infection-style, so with a ~1s probe period the cluster converges on a change in O(log 500): a handful of rounds, giving few-second detection.",
              "**The trade:** the suspicion window and indirect probes add a second or two to confirming a real crash, in exchange for far fewer false evictions: right when a false positive triggers expensive re-replication. Common wrong turn: tuning one aggressive timeout, which flaps the instant latency rises under load.",
            ],
          },
          practice: {
            id: "sd-l5-failure-detection-practice",
            prompt:
              "Design membership and failure detection for a 100,000-node edge fleet spread across 300 points of presence on flaky WAN links, where a false eviction re-shards traffic and a missed crash black-holes user requests. Keep control-plane traffic bounded and detection under ~10 seconds.",
            thinkAbout: [
              "Why does flat gossip over 100k nodes on WAN links fail, and what bounds it?",
              "What distinguishes membership-driven re-sharding from data-path request routing?",
              "How do you stop one bad WAN path from evicting a healthy remote node?",
            ],
            modelAnswerOutline: [
              "Assumptions: 100k nodes across 300 PoPs, high and variable WAN latency between PoPs, low latency within a PoP, and both false positives (needless re-shard) and false negatives (black-holed requests) costly.",
              "**Hierarchical, locality-aware membership:** flat SWIM over 100k nodes would gossip cross-PoP too aggressively. Within each PoP, nodes run SWIM with a short probe period (sub-second LAN), so intra-PoP crashes are detected in 1-2 seconds. Across PoPs, a small set of gateway/seed nodes per PoP gossip PoP-level membership summaries at a slower cadence: cross-WAN traffic is O(PoPs), not O(nodes). Per-node load stays O(1); cross-PoP load scales with 300, not 100k.",
              "**Phi-accrual is essential on flaky WAN links:** a fixed LAN-tuned timeout would false-positive constantly. Phi-accrual learns each cross-PoP link's inter-arrival distribution, so a normally-1s-jittery link is not evicted at 1.2s. Widen the suspicion window for cross-PoP suspicions specifically, and require both direct and indirect probes routed through a *different PoP* before confirming a remote node dead, so a single bad WAN path cannot evict a healthy remote node.",
              "**Do not rely on membership alone at the data path:** because false negatives black-hole requests, the load balancer also runs active health checks and passive outlier detection (Envoy-style ejection after N consecutive 5xx/timeouts), draining traffic from a bad node in a couple of seconds even before membership confirms the crash. Membership drives placement/re-sharding; data-path health checks drive request routing: together, fast request-level protection with conservative membership changes.",
              "**The trade:** hierarchy and wider cross-PoP suspicion windows add a second or two to confirming remote crashes, accepted because a WAN false positive re-shards 300 PoPs' worth of traffic. Common wrong turn: one flat gossip mesh with one global timeout: it floods the WAN and flaps endlessly on jittery links.",
            ],
          },
        },
        {
          id: "sd-l5-leader-election-fencing",
          title: "Leader Election, Leases, Fencing & Split-Brain",
          summary:
            "A GC pause can produce two leaders both holding valid leases, and only a fencing token checked at the storage layer stops the old one.",
          seoDescription:
            "A fencing token is a rising number stamped on every write, which storage rejects if it is below the highest seen. Election alone cannot stop split-brain.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["leader-election", "fencing", "split-brain"],
          teach: {
            markdown: leaderElectionFencingTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-leader-election-fencing-apply",
            prompt:
              "Design a single-active-primary system so that when the primary is wrongly suspected and a new one is elected, the old primary cannot corrupt shared state, and specify behavior on a 3-2 partition.",
            thinkAbout: [
              "How can a GC pause make a live leader look dead and cause two leaders?",
              "What do fencing tokens do that leases alone cannot?",
              "How does a 5-node cluster behave when split 3-2?",
            ],
            modelAnswerOutline: [
              "Assumptions: a 5-node control group coordinating writes to shared storage, one active primary at a time, and correctness means shared state is never corrupted by two concurrent writers. Safety outranks brief unavailability.",
              "**Election and lease:** elect the primary through etcd/ZooKeeper or a Raft group. The primary holds a ~10s lease it must renew (a session/lock key kept alive). If renewals stop, the lease expires and a new primary is elected. No per-write coordination: the hot path stays fast.",
              "**Why leases are not enough:** a lease assumes bounded pauses, and that fails. A 15-second stop-the-world GC pause expires the lease, a new primary is elected, and then the old one wakes still believing it is leader and completes an in-flight write: two writers, split-brain, from a perfectly legal pause.",
              "**Fencing, the core of the answer:** make the storage layer the enforcer. Each leadership grant carries a monotonically increasing fencing token (etcd revision, ZooKeeper zxid, Raft term). The primary stamps it on every write; storage tracks the highest token accepted and rejects anything lower. The paused old primary wakes, writes with token 33, and is rejected because token-34 writes already landed. Only the resource, remembering the newest token, can catch a leader whose own view is stale. A lock without this is unsafe: the Redlock trap.",
              "**3-2 partition:** consensus needs a majority (3 of 5). The 3-node side keeps or elects a leader and stays writable; the 2-node side cannot reach quorum, steps down, refuses writes (the CP choice). On heal, the minority rejoins and catches up; any stale write attempts are rejected by the token rule. Odd cluster size guarantees a majority side exists.",
              "**The trade:** the minority is unavailable during the partition, accepted to guarantee a single writer.",
            ],
          },
          practice: {
            id: "sd-l5-leader-election-fencing-practice",
            prompt:
              "Design leader election and fencing for a distributed job scheduler like a Kubernetes controller-manager or a cron system where exactly one active scheduler may assign jobs, running 5 replicas across 3 availability zones, so that a network partition or a 30-second scheduler pause can never cause a job to run twice.",
            thinkAbout: [
              "Where must fencing be enforced so a paused scheduler's stale claim fails?",
              "What second net catches a duplicate even after fencing?",
              "How does the AZ layout interact with etcd quorum?",
            ],
            modelAnswerOutline: [
              "Assumptions: 5 scheduler replicas across 3 AZs, jobs assigned by writing to a shared datastore (etcd or SQL), and 'runs twice' is the failure to prevent. Brief scheduling delay is acceptable.",
              "**Leader lease:** leader election on etcd, literally how the Kubernetes controller-manager works: a Lease object renewed every few seconds with a leader-elect duration and renew deadline. One replica schedules; others idle and watch. If the leader stops renewing (crash, partition, pause), a standby acquires the lease. 5 replicas across 3 AZs means a single-AZ failure still leaves an etcd majority and a live standby.",
              "**Fencing at the effect, not just the lock:** a 30-second pause can let a standby take over while the paused leader still thinks it is scheduling. Each leadership term carries a monotonic token (etcd lease revision / term counter), and job claims are written with a compare-and-set conditional write: assigning job J succeeds only if J is unclaimed AND the token is the highest seen. The woken old leader's stale-token CAS fails, so it cannot double-assign.",
              "**Idempotent execution as the second net:** each job carries a stable idempotency key (job id + scheduled-time bucket); workers do a conditional insert on that key, so any residual duplicate assignment is deduplicated at execution and the job runs at most once per tick. Fencing prevents two schedulers competing; the idempotency key prevents any residual duplicate from executing.",
              "**Partition behavior:** etcd requires majority, so only the quorum side can hold the lease and schedule; the minority's schedulers cannot renew and go passive. On heal, stale claim attempts are rejected by the token CAS.",
              "**The trade:** a few seconds of no-scheduling during failover (lease timeout plus acquire) in exchange for never double-running a job. Common wrong turn: trusting the lease alone: a bare leader lock without fencing plus idempotent claims will double-schedule the instant the leader pauses past its lease.",
            ],
          },
        },
        {
          id: "sd-l5-byzantine-fault-tolerance",
          title: "Byzantine Fault Tolerance & BFT Consensus",
          summary:
            "Why tolerating nodes that lie costs 3f+1 replicas instead of 2f+1, and when a real trust boundary makes that price worth paying.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["consensus", "distributed-systems", "fault-tolerance"],
          teach: {
            markdown: byzantineFaultToleranceTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l5-byzantine-fault-tolerance-apply",
            prompt:
              "Explain how you would decide whether a system needs Byzantine fault tolerance, contrast the crash-stop and Byzantine failure models, and describe how BFT consensus tolerates malicious nodes.",
            thinkAbout: [
              "What can a Byzantine node do that a crash-stopped node cannot?",
              "Why does BFT need 3f+1 nodes where crash-tolerant consensus needs only 2f+1?",
              "When is BFT justified, and when is it expensive over-engineering?",
            ],
            modelAnswerOutline: [
              "Assumptions: a replicated state machine agreeing on an ordered log of operations. The design question is entirely about who the participants are and whether any could be adversarial or compromised.",
              "**The two models:** crash-stop means a node follows the protocol or halts, never lies: Raft/Paxos tolerate f failures with 2f+1 nodes because any two majority quorums overlap in a node carrying the committed value. Byzantine means a faulty node can lie, equivocate (different values to different peers in the same round), forge messages, or collude. The difference that matters: a crash is passive and detectable by absence; a Byzantine fault is active deception: the node keeps talking, so you cannot wait it out and cannot trust any single report.",
              "**How BFT tolerates lies, the 3f+1 math:** honest nodes must cross-check and vote. To tolerate f liars you need 3f+1 total and quorums of 2f+1: every quorum contains at least f+1 honest nodes, so (a) a quorum still forms if the liars withhold votes, and (b) any two quorums overlap in at least one honest node, so honest nodes always outvote the liars and the system cannot split into two inconsistent decisions. Tolerating 1 Byzantine fault needs 4 nodes, not Raft's 3, and classically O(n²) messages. PBFT implements this with pre-prepare/prepare/commit and a view-change to depose a faulty primary; HotStuff cuts messaging to linear with threshold signatures and pipelines decisions.",
              "**The decision is a threat-model call:** participants spanning a trust boundary (mutually distrusting orgs, a public network, hardware domains with undetectable corruption) justify BFT (HotStuff for scale). All nodes inside one datacenter under one operator face crashes, disk faults, and partitions, not malice: Raft plus checksums (bit rot), TLS (tampering in transit), and authentication covers the actual threats far more cheaply.",
              "Common wrong turn: reaching for BFT or a blockchain inside a single trusted org: paying f extra nodes and O(n²) messaging to defend against malicious insiders the trust boundary already excludes.",
            ],
          },
          practice: {
            id: "sd-l5-byzantine-fault-tolerance-practice",
            prompt:
              "Choose a consensus/fault-tolerance approach for a consortium payment network where 10 competing banks each run a node, must agree on a shared ledger, no single bank is trusted to be honest, and a compromised or cheating bank must not be able to forge or reorder settled transactions. Justify the node count and protocol, and contrast with what you would use if one bank operated all 10 nodes.",
            thinkAbout: [
              "How many Byzantine banks can 10 nodes tolerate, and what quorum size follows?",
              "Why permissioned BFT over proof-of-work for settlement?",
              "What changes the moment one operator owns every node?",
            ],
            modelAnswerOutline: [
              "Assumptions: 10 nodes, one per competing bank, mutually distrusting, agreeing on a shared settlement ledger; a cheating or compromised bank must not forge, double-spend, or reorder committed transactions; finality matters and throughput is modest.",
              "**A genuine Byzantine setting:** the participants are adversarial by construction (competitors), so any node might lie or equivocate. Crash-tolerant consensus (Raft) is disqualified because it assumes honesty: a single cheating bank could equivocate and break agreement. Use permissioned BFT: HotStuff (as in Diem) or Tendermint, for linear message complexity, pipelining, and immediate finality (no probabilistic rollback).",
              "**Node count:** BFT tolerates f faults with 3f+1. With 10 nodes, 3f+1 <= 10 gives f = 3: safe and live as long as at most 3 of the 10 banks are Byzantine. Quorums are 2f+1 = 7, so every commit requires 7 signatures, guaranteeing at least 4 honest nodes in any quorum and overlap across quorums. Transactions are signed and hash-chained, so no node can forge another's transaction or reorder a committed block without breaking signatures.",
              "**Why not proof-of-work:** PoW gives only probabilistic finality and wastes energy; a permissioned consortium knows its 10 members, so identity-based BFT with signatures is faster, cheaper, and gives the instant finality settlement needs.",
              "**The single-operator contrast:** if one bank owned all 10 nodes in its own datacenter, there is no adversarial trust boundary: the threat is crashes and hardware faults. Drop BFT entirely: Raft (or a 5-node etcd/Spanner-style group) plus checksums, TLS, and authentication, tolerating f crashes with 2f+1: dramatically cheaper in nodes, latency, and messaging.",
              "Common wrong turn: running BFT or a blockchain for a single trusted operator: paying for Byzantine resilience against a threat that operator boundary already excludes.",
            ],
          },
        },
      ],
    },
  ],
}
