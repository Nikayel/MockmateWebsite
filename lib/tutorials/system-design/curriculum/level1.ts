/**
 * System Design — Level 1: Foundations & Mental Models.
 *
 * Authored by AGENT-2 from `docs/system-design-curriculum/content/sd-l1-m*.md` with lesson ids
 * verbatim from `docs/system-design-curriculum/curriculum-map.json` §L1. 21 lessons across 4
 * modules (sd-l1-m1..m4). Same lesson shape as level0.ts: `apply` and `practice` are both
 * required by `TutorialLesson<E>`; the player completes them together (one design write per
 * lesson), with `practice` authored as a harder real-world variant.
 */
import type { DesignLevel } from "@/lib/tutorials/types"

const networkStackTeach = `
## Five layers you reason with, two you argue about

The 7-layer OSI model is a reference diagram, not how real systems are built. In practice you reason
about a 5-layer stack, and the only two layers you will argue about in interviews are L4 and L7.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Peeling POST /orders down the stack",
  "frames": [
    {
      "note": "An HTTPS request is born at the top of the practical 5-layer stack: the app emits POST /orders with its Authorization header. Everything below is transport that has not been asked to work yet.",
      "rows": [
        {
          "label": "L7 HTTP",
          "cells": [
            {
              "text": "POST /orders",
              "state": "active"
            },
            {
              "text": "Auth: Bearer",
              "state": "active"
            }
          ]
        },
        {
          "label": "L6 TLS",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L4 TCP",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L3 IP",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L2 Link",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "TLS secures the byte stream: the HTTP bytes are sealed inside encrypted TLS records, with SNI naming the server. From this layer down, nothing can read the path or the headers.",
      "rows": [
        {
          "label": "L7 HTTP",
          "cells": [
            {
              "text": "POST /orders",
              "state": "dim"
            },
            {
              "text": "Auth: Bearer",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L6 TLS",
          "cells": [
            {
              "text": "TLS record",
              "state": "active"
            },
            {
              "text": "SNI",
              "state": "new"
            }
          ]
        },
        {
          "label": "L4 TCP",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L3 IP",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L2 Link",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "TCP addresses a specific process by port and slices the records into segments. The connection's whole identity is its 4-tuple: source IP and ephemeral port, destination IP and port 443.",
      "rows": [
        {
          "label": "L7 HTTP",
          "cells": [
            {
              "text": "POST /orders",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L6 TLS",
          "cells": [
            {
              "text": "TLS record",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L4 TCP",
          "cells": [
            {
              "text": "TCP seg",
              "state": "active"
            },
            {
              "text": "src :51823",
              "state": "new"
            },
            {
              "text": "dst :443",
              "state": "new"
            }
          ]
        },
        {
          "label": "L3 IP",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L2 Link",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "IP moves packets between hosts by address and decides routing hop by hop. It knows nothing about ports or requests; this is where the classic 1500-byte Ethernet MTU caps each packet.",
      "rows": [
        {
          "label": "L7 HTTP",
          "cells": [
            {
              "text": "POST /orders",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L6 TLS",
          "cells": [
            {
              "text": "TLS record",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L4 TCP",
          "cells": [
            {
              "text": "TCP seg",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L3 IP",
          "cells": [
            {
              "text": "IP pkt",
              "state": "active"
            },
            {
              "text": "1500B MTU",
              "state": "new"
            },
            {
              "text": "hop by hop",
              "state": "new"
            }
          ]
        },
        {
          "label": "L2 Link",
          "cells": [
            {
              "text": "idle",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "The link layer puts bytes on the wire: each packet rides in an Ethernet frame addressed by MAC to the next hop only. The peel is complete: HTTP inside TLS inside TCP inside IP inside Ethernet.",
      "rows": [
        {
          "label": "L7 HTTP",
          "cells": [
            {
              "text": "POST /orders",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L6 TLS",
          "cells": [
            {
              "text": "TLS record",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L4 TCP",
          "cells": [
            {
              "text": "TCP seg",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L3 IP",
          "cells": [
            {
              "text": "IP pkt",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L2 Link",
          "cells": [
            {
              "text": "eth frame",
              "state": "active"
            },
            {
              "text": "MAC addr",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "One frame carrying a TCP segment is lost mid-route. Which layer notices and retransmits?",
        "options": [
          "L2 Link resends the frame",
          "L3 IP re-routes and resends",
          "L4 TCP retransmits the segment",
          "L7 HTTP retries the whole POST"
        ]
      },
      "note": "TCP. Ethernet and IP are fire-and-forget with no memory of what they carried. TCP tracked the unacknowledged segment and resends it; that reliability is exactly what TCP adds at L4 and UDP declines to pay for.",
      "rows": [
        {
          "label": "L7 HTTP",
          "cells": [
            {
              "text": "POST /orders",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L6 TLS",
          "cells": [
            {
              "text": "TLS record",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L4 TCP",
          "cells": [
            {
              "text": "TCP seg",
              "state": "dropped"
            },
            {
              "text": "no ACK",
              "state": "active"
            },
            {
              "text": "resend seg",
              "state": "new"
            }
          ]
        },
        {
          "label": "L3 IP",
          "cells": [
            {
              "text": "IP pkt",
              "state": "dim"
            },
            {
              "text": "no memory",
              "state": "dim"
            }
          ]
        },
        {
          "label": "L2 Link",
          "cells": [
            {
              "text": "eth frame",
              "state": "dropped"
            },
            {
              "text": "no memory",
              "state": "dim"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Each layer has one job. When your design says 'the LB routes /checkout', you have quietly climbed to L7; say so, and name the cost."
}
\`\`\`

Top to bottom, the practical stack:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Layer",
    "Protocol",
    "What that layer knows about"
  ],
  "rows": [
    [
      "L7",
      "HTTP / gRPC",
      "app semantics: methods, headers, paths, request bodies"
    ],
    [
      "L6",
      "TLS",
      "encryption, identity, SNI; it sits between the app and transport"
    ],
    [
      "L4",
      "TCP / UDP",
      "ports, connections, reliability"
    ],
    [
      "L3",
      "IP",
      "addresses, routing, MTU"
    ],
    [
      "L2",
      "Link",
      "Ethernet, MAC, the wire"
    ]
  ],
  "highlightCols": [
    "Layer"
  ],
  "caption": "Read the right-hand column as a hard limit rather than a summary. IP has no idea a request exists and TCP has no idea what a path is, which is the entire reason a balancer that routes on /checkout has to be an L7 device."
}
\`\`\`

Each layer has one job. IP (L3) moves packets between hosts by address and decides routing hop by
hop; it knows nothing about ports or requests, and it is where MTU and fragmentation live (jumbo
frames, the classic 1500-byte Ethernet MTU). TCP and UDP (L4) address a specific process on a host
via a port number and, for TCP, add reliability. TLS secures the byte stream. HTTP (L7) carries the
application meaning: this is a \`POST /orders\`, this is \`Authorization: Bearer ...\`, this is a 404.

### L3 in practice: one address announced from many sites

IP routing has a property that surprises people the first time they meet it: an address is not a
place. A network can announce the same prefix from many sites at once, and every router on the
internet independently installs whichever announcement is closest to it. That is **anycast**, and it
is how CDNs, public resolvers, and DDoS scrubbers work. A CDN is a content delivery network: machines
spread around the world holding copies of your files close to users, and it gets
[a lesson of its own later in this level](/learn/system-design/foundations/sd-l1-cdn-caching-foundations).

Four labels in the trace below are worth spelling out before you read it. A **POP** (point of
presence) is one building full of your machines in one city. \`198.51.100.0/24\` names a block of 256
addresses, and the \`/24\` is what says so: the first 24 of the address's 32 bits are fixed, the last
8 are free. **BGP** is the protocol networks use to announce to each other which blocks of addresses
they can reach. And **AS path length** counts how many separate networks a packet crosses on the way,
so the smallest number is the closest route.

\`\`\`
# One prefix, 198.51.100.0/24, announced over BGP from three POPs.
POP Frankfurt   announce 198.51.100.0/24
POP Ashburn     announce 198.51.100.0/24
POP Singapore   announce 198.51.100.0/24

# A Berlin ISP's router now holds three routes to the SAME destination and keeps the shortest:
198.51.100.0/24  via Frankfurt   AS path length 2   <- installed
198.51.100.0/24  via Ashburn     AS path length 6
198.51.100.0/24  via Singapore   AS path length 9

# So an identical packet, to an identical IP, lands at a different site per sender:
Berlin user      -> 198.51.100.10 -> Frankfurt POP
Sao Paulo user   -> 198.51.100.10 -> Ashburn POP
Jakarta user     -> 198.51.100.10 -> Singapore POP
\`\`\`

Two consequences fall straight out of that table. Users reach their nearest site with no DNS trick
and no client logic, because the routing table did the steering. And traffic aimed at
\`198.51.100.10\` is spread the same way it was sourced: a 500 Gbps flood from hosts all over the
world never converges on one building, because each source's packets follow its own local shortest
path, so a given POP absorbs only the share sourced near it. Anycast divides a volumetric attack by
the number of sites before any filtering runs.

### L4 in practice: the handshake, and the state it costs

TCP is connection-oriented, which means both ends agree a connection exists before one byte of your
request moves. The agreement is the 3-way handshake:

\`\`\`
client -> server   SYN      seq=x               client proposes a starting sequence number
server -> client   SYN-ACK  seq=y, ack=x+1      server accepts, proposes its own, ALLOCATES STATE
client -> server   ACK      ack=y+1             established, and only now can the request be sent
\`\`\`

Notice which side pays first. On line two the server has already committed memory to a connection
that is only half open, and it holds that entry until the ACK arrives or a timeout of tens of seconds
expires. An attacker sending SYNs from forged source addresses simply never sends line three, so each
forged SYN rents a slot in the server's half-open queue for the price of one small packet. Enough of
them per second and the queue is full, legitimate handshakes are refused, and that is a SYN flood.

The defense is to stop holding the state at all. With **SYN cookies** the server allocates nothing on
the SYN. It derives the sequence number it sends back from the connection's own 4-tuple plus a secret
and a coarse clock, then forgets everything:

\`\`\`
# on SYN, compute rather than store:
y = hash(secret, src IP, src port, dst IP, dst port, coarse timestamp)
server -> client   SYN-ACK  seq=y
# server memory held for that connection: none

# server state after 1,000,000 forged SYNs: still none

# on ACK, recompute and verify:
client -> server   ACK  ack=y+1
server recomputes y from the same 4-tuple, sees ack-1 == y, and only now builds the socket
\`\`\`

A spoofed source never receives the SYN-ACK, so it can never produce \`y+1\`. This is also why a
completed handshake is worth something as a filter in its own right: finishing it proves the sender
can actually receive packets at the address it claimed, which no spoofer can fake.

### L4 versus L7: the decision that matters

An L4 load balancer (AWS NLB, IPVS, a hardware LB) forwards packets or TCP connections. It sees the
4-tuple and that is roughly all: it cannot read a URL path, a Host header, or a cookie, so it cannot
route \`/api\` to one pool and \`/images\` to another. It is cheap, extremely fast, and
protocol-agnostic (it will happily proxy a database connection). An L7 load balancer or reverse proxy
(Envoy, NGINX, AWS ALB, HAProxy in HTTP mode) terminates the connection, parses the request, and can
route on path, header, or method, do TLS termination, retries, and rate limiting. That power costs
CPU and adds latency.

A connection is identified by its 4-tuple: \`(source IP:source port, destination IP:destination
port)\`. This is why one client can hold many simultaneous connections to the same server (each uses
a different ephemeral source port) and why a NAT gateway can multiplex thousands of internal hosts
behind one public IP by rewriting ports. It is also why L4 load balancing has to keep a connection
pinned to the same backend: the 4-tuple is the only identity it has.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "A request for '/checkout' arrives carrying a session cookie. Sort each piece of information by which kind of load balancer can act on it.",
  "buckets": [
    "An L4 LB can act on it",
    "Only an L7 proxy can act on it"
  ],
  "items": [
    {
      "label": "The URL path '/checkout'",
      "bucket": "Only an L7 proxy can act on it",
      "feedback": "Paths live inside the HTTP request. An L4 LB forwards packets and connections without ever parsing HTTP."
    },
    {
      "label": "The destination port, 443",
      "bucket": "An L4 LB can act on it",
      "feedback": "Ports are part of the 4-tuple, which is exactly what L4 sees."
    },
    {
      "label": "The 'Host' header",
      "bucket": "Only an L7 proxy can act on it",
      "feedback": "Headers are HTTP content. Reading one means terminating the connection and parsing the request."
    },
    {
      "label": "The client's source IP",
      "bucket": "An L4 LB can act on it",
      "feedback": "The source IP is in the 4-tuple, visible without touching a single HTTP byte."
    },
    {
      "label": "A session cookie",
      "bucket": "Only an L7 proxy can act on it",
      "feedback": "Cookies ride in HTTP headers, invisible at L4. Cookie-based sticky sessions, meaning pinning one user to one server for the length of their visit, need an L7 proxy."
    }
  ]
}
\`\`\`

**Interview nuance:** interviewers probe whether you conflate an L4 LB with L7 routing. If you say
"the load balancer routes \`/checkout\` to the payments service," you have quietly assumed an L7
proxy. Say so, and note the cost: TLS termination and request parsing on every request.

**Interview nuance:** TLS does not have a clean OSI number (people say L5, L6, or "between 4 and 7").
Do not die on that hill. Say "TLS sits on top of TCP and below HTTP" and move on.

Recap: Reason in a practical 5-layer stack, remember IP routes packets and TCP/UDP address processes
by port, and know that L4 sees only the 4-tuple while L7 can read and route on request content.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "In your design write you say 'the load balancer sends /api to the API pool and /images to the static pool'. What have you just committed to?",
  "options": [
    {
      "label": "An L4 load balancer is enough; routing by path is a basic LB feature",
      "feedback": "Tempting because 'load balancer' sounds like one thing, but path-based routing requires parsing the request, and L4 sees only the 4-tuple, never a URL."
    },
    {
      "label": "An L7 proxy that parses every request",
      "correct": true,
      "feedback": "Right. Something had to read the URL to tell '/api' from '/images', and only an L7 proxy reads URLs. The honest version of the design names the bill that comes with it: the proxy terminates the connection, parses every request, and charges CPU and latency on each one."
    },
    {
      "label": "Nothing extra; DNS can do this split before traffic reaches any LB",
      "feedback": "DNS hands back an IP per hostname before any request exists. It never sees paths, so it cannot split '/api' from '/images'."
    }
  ],
  "reveal": "Whenever a design routes on path, header, or cookie, an L7 proxy is doing it. In your design write, label each load balancer L4 or L7 on purpose and say why."
}
\`\`\`
`.trim()

const dnsTeach = `
## DNS is your first routing and failover lever

DNS is not just a phone book. It is the first routing and failover lever a request touches, and its
main limitation, caching you do not control, is the single most misunderstood thing about it.

### The resolver chain

Your app calls the OS stub resolver, which asks a recursive resolver (your ISP's, or 8.8.8.8, or
1.1.1.1). If that recursive resolver has no cached answer it walks the hierarchy: a root server
returns the nameservers for \`.com\` (the TLD), the TLD returns the authoritative nameservers for
\`example.com\`, and the authoritative server (Route 53, NS1, Cloudflare) returns the actual A
record. Caching happens at every hop: the browser caches, the OS caches, the recursive resolver
caches, each keyed by **TTL** (time to live: how many seconds a saved answer may be handed out again
before somebody has to go ask for a fresh one). That is the whole point and the whole problem.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "DNS resolution: the cold walk vs a cache hit",
  "actors": [
    {
      "id": "stub",
      "label": "Browser / stub resolver"
    },
    {
      "id": "recursive",
      "label": "Recursive resolver"
    },
    {
      "id": "root",
      "label": "Root server"
    },
    {
      "id": "tld",
      "label": "'.com' TLD server"
    },
    {
      "id": "auth",
      "label": "Authoritative NS"
    }
  ],
  "toggles": [
    {
      "id": "cacheWarm",
      "label": "Cached answer (TTL live)",
      "description": "the recursive resolver still holds the record and its TTL has not expired"
    }
  ],
  "steps": [
    {
      "from": "stub",
      "to": "recursive",
      "label": "A? for 'example.com'",
      "kind": "request"
    },
    {
      "from": "recursive",
      "label": "no cached answer, walk it",
      "kind": "note",
      "when": "!cacheWarm"
    },
    {
      "from": "recursive",
      "to": "root",
      "label": "who serves '.com'?",
      "kind": "request",
      "when": "!cacheWarm",
      "predict": {
        "question": "The recursive resolver has no cached answer. Who does it ask first?",
        "options": [
          "The root servers",
          "The '.com' TLD servers",
          "example.com's authoritative server"
        ]
      }
    },
    {
      "from": "root",
      "to": "recursive",
      "label": "'.com' TLD nameservers",
      "kind": "response",
      "when": "!cacheWarm"
    },
    {
      "from": "recursive",
      "to": "tld",
      "label": "NS for 'example.com'?",
      "kind": "request",
      "when": "!cacheWarm"
    },
    {
      "from": "tld",
      "to": "recursive",
      "label": "authoritative nameservers",
      "kind": "response",
      "when": "!cacheWarm"
    },
    {
      "from": "recursive",
      "to": "auth",
      "label": "give me the A record",
      "kind": "request",
      "when": "!cacheWarm"
    },
    {
      "from": "auth",
      "to": "recursive",
      "label": "A record + TTL",
      "kind": "response",
      "when": "!cacheWarm"
    },
    {
      "from": "recursive",
      "label": "caches answer, keyed by TTL",
      "kind": "note",
      "when": "!cacheWarm"
    },
    {
      "from": "recursive",
      "label": "cache hit, TTL not expired",
      "kind": "note",
      "when": "cacheWarm"
    },
    {
      "from": "recursive",
      "to": "stub",
      "label": "A record",
      "kind": "response"
    }
  ],
  "caption": "Caching happens at every hop and is keyed by TTL: flip the toggle and the whole hierarchy walk disappears. That same caching is why a DNS failover is never instant."
}
\`\`\`

Record types you must know: **A** (name to IPv4), **AAAA** (name to IPv6), **CNAME** (alias one name
to another, cannot exist at the zone apex or alongside other records), **NS** (delegation), and
provider **ALIAS/ANAME** records, which behave like a CNAME but are legal at the apex because the
provider resolves them server-side and returns an A record. The **zone apex** is the bare domain
itself, \`example.com\` with nothing in front of it, as opposed to a subdomain like
\`www.example.com\`.

**Interview nuance:** "why can't I CNAME my apex to my load balancer?" is a real, common gotcha. (A
load balancer is the traffic cop that spreads incoming requests across many identical servers; it
gets [its own lesson later in this level](/learn/system-design/foundations/sd-l1-load-balancing).)
Answer: a CNAME is an exclusive alias, so a name holding one is allowed to hold nothing else, and the
apex is required to hold two records of its own: **SOA** (start of authority, the record naming which
nameserver is in charge of this zone) and **NS** (which nameservers answer for it). Those two rules
collide, so use ALIAS/ANAME.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You set a 60 second TTL on 'api.example.com'. The primary region dies and you repoint the record to a healthy IP. When does traffic actually stop hitting the dead IP?",
  "options": [
    {
      "label": "Within 60 seconds; that is what the TTL guarantees",
      "feedback": "Tempting because that is the contract on paper, but resolvers you do not control clamp or ignore TTLs, and clients that already resolved keep using the stale IP until their own caches expire."
    },
    {
      "label": "Within minutes, best effort, with some stragglers even later",
      "correct": true,
      "feedback": "Right. DNS failover is eventually consistent: misbehaving recursive resolvers, corporate caches, and already-resolved clients all outlive your TTL."
    },
    {
      "label": "Almost instantly; the authoritative server pushes the change out to resolvers",
      "feedback": "DNS has no push. Every cache in the chain waits out its own timer and re-queries; nothing you do invalidates them remotely."
    }
  ]
}
\`\`\`

### TTL: the core tradeoff

A short TTL (say 60s) means clients re-query often, so a failover or IP change propagates fast, at
the cost of far more DNS queries and dependence on your DNS provider's availability. A long TTL (say
3600s) is cheap and resilient but means an IP change takes up to an hour to be seen. The trap: even a
60s TTL does not give instant failover, because misbehaving recursive resolvers and corporate caches
ignore or clamp TTLs, and clients that already resolved keep using the stale IP until their cache
expires. So DNS failover is best-effort and eventually-consistent, on the order of minutes, not
milliseconds.

### Steering traffic with DNS

Authoritative providers return different answers based on the querier. **GeoDNS** returns the IP of
the nearest region by the resolver's location. **Latency-based routing** (Route 53) returns the
region with the lowest measured RTT to the user. **Weighted routing** splits traffic by percentage,
which is how you do blue-green and canary at the DNS layer. Crucially, pair these with **health
checks**: the authoritative server stops handing out a region's IP when its health check fails.
Without health checks, plain round-robin DNS will keep sending one in N users to a dead box.

The hard limit: DNS load balancing has no per-request awareness. It cannot see server load, cannot do
sticky sessions (pinning one user to one server for the length of their visit), cannot retry. It
steers at the granularity of "which IP do I hand back," resolved once and cached. So DNS gets a user
to the right region or the right LB, and a real L4/L7 load balancer takes over from there.

Recap: DNS resolves through a cached recursive-to-authoritative chain, TTL trades failover speed for
query load but never gives instant failover because of resolver caching, and GeoDNS/latency/weighted
routing plus health checks steer users to the nearest healthy region before a real LB takes over.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your design needs region failover within 5 seconds of a health check failing. Can DNS routing alone, Geo or latency or weighted plus health checks, deliver that?",
  "options": [
    {
      "label": "Yes; health checks pull the dead IP immediately",
      "feedback": "Health checks do fix what new resolutions receive, which is real and valuable, but the authoritative server only controls answers it is asked for. Everyone who already resolved keeps the cached answer until it expires, so new lookups heal fast while existing users stay pointed at the corpse."
    },
    {
      "label": "No; DNS steers new lookups in minutes",
      "correct": true,
      "feedback": "Right. Every resolver in the chain is holding a cached answer you cannot revoke, so the change lands on the order of minutes no matter what the health check saw. Seconds-level failover has to come from a layer that sees every request, which is the load balancer sitting below DNS. DNS gets users to the right region eventually; per-request health, retries, and instant failover belong to the L4/L7 layer that takes over after resolution."
    },
    {
      "label": "Yes, if you drop the TTL to 1 second",
      "feedback": "Tempting arithmetic, but very low TTLs get clamped by many resolvers, multiply your query load, and make you dependent on your DNS provider's uptime, while already-resolved clients still hold stale answers."
    }
  ],
  "reveal": "The division of labor to carry into your design write: DNS steers users to the nearest healthy region in minutes, best effort; a real load balancer handles per-request health and failover in milliseconds from there."
}
\`\`\`

**Sources:** [RFC 1034, DNS concepts and facilities](https://www.rfc-editor.org/rfc/rfc1034.html) · [RFC 8767, serving stale DNS answers](https://www.rfc-editor.org/rfc/rfc8767.html) · [Route 53 routing policies](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html)
`.trim()

const tcpUdpTeach = `
## Every avoidable round trip is a visible stall

The single most important latency fact in networking: setting up a TCP connection costs a round trip
before any application data flows, and if you also do TLS you pay more. On a fast intra-datacenter
link (RTT under 1ms) nobody notices. On a mobile user in Jakarta hitting a US server (RTT 200ms+),
every avoidable round trip is a visible stall.

### The handshake and slow start

The 3-way handshake: client sends SYN, server replies SYN-ACK, client sends ACK. Only after that ACK
can the client send the request. That is 1 RTT of pure setup. Layer TLS 1.3 on top and you add
roughly 1 more RTT (TLS 1.2 added 2). So a brand-new HTTPS connection is about 2 RTTs before the
first request byte, then more RTTs for the response. Over a 200ms link that is 400ms+ of overhead
spent on nothing but ceremony.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "TCP handshake cost vs a reused connection",
  "actors": [
    {
      "id": "client",
      "label": "Client (200ms RTT away)"
    },
    {
      "id": "server",
      "label": "Server"
    }
  ],
  "toggles": [
    {
      "id": "reuse",
      "label": "Connection reuse",
      "description": "keep-alive: the warm connection and its congestion window survive"
    }
  ],
  "steps": [
    {
      "from": "client",
      "label": "cold start: no connection",
      "kind": "note",
      "when": "!reuse"
    },
    {
      "from": "client",
      "to": "server",
      "label": "SYN",
      "kind": "request",
      "when": "!reuse"
    },
    {
      "from": "server",
      "to": "client",
      "label": "SYN-ACK",
      "kind": "response",
      "when": "!reuse"
    },
    {
      "from": "client",
      "to": "server",
      "label": "ACK",
      "kind": "request",
      "when": "!reuse",
      "state": {
        "rtts_spent": "1"
      }
    },
    {
      "from": "client",
      "label": "1 RTT of pure setup burned",
      "kind": "timer",
      "when": "!reuse"
    },
    {
      "from": "client",
      "label": "keep-alive: warm connection",
      "kind": "note",
      "when": "reuse",
      "state": {
        "rtts_spent": "0"
      }
    },
    {
      "from": "client",
      "to": "server",
      "label": "'GET /api/orders'",
      "kind": "request",
      "predict": {
        "question": "How many round trips passed before this first request byte left the client?",
        "options": [
          "0",
          "1",
          "2"
        ]
      }
    },
    {
      "from": "server",
      "to": "client",
      "label": "response, 2 RTTs total",
      "kind": "response",
      "when": "!reuse",
      "state": {
        "rtts_spent": "2"
      }
    },
    {
      "from": "server",
      "to": "client",
      "label": "response, 1 RTT total",
      "kind": "response",
      "when": "reuse",
      "state": {
        "rtts_spent": "1"
      }
    },
    {
      "from": "client",
      "label": "reuse saved 200ms of ceremony",
      "kind": "timer",
      "when": "reuse"
    }
  ],
  "caption": "On a 200ms link the handshake is a visible stall before any data flows. Reuse keeps the connection warm and keeps the opened congestion window, so you also skip slow start's ramp."
}
\`\`\`

TCP earns that cost by giving reliability: every byte has a sequence number, the receiver ACKs what
it got, and unacknowledged data is retransmitted, so the application sees an ordered, gap-free
stream. It also runs **congestion control**: a new connection starts in slow start with a small
congestion window and ramps up as ACKs return, probing for available bandwidth. This is why
throughput on a fresh connection is low at first and climbs, and why short-lived connections never
reach full speed: they die in slow start before the window opens up. Reusing a warmed connection
means you keep the opened window.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A mobile client 200ms away makes 30 sequential API calls, each on a brand new HTTPS connection. Every response is small. What dominates the total wait?",
  "options": [
    {
      "label": "Bandwidth; 30 responses is a lot of bytes to move",
      "feedback": "Tempting, but the responses are small. Bandwidth limits how fast bytes flow once they are flowing; it does nothing about the round trips you burn before any byte flows."
    },
    {
      "label": "Setup ceremony; about 2 RTTs per call",
      "correct": true,
      "feedback": "Right, and the arithmetic is worth doing out loud. TCP plus TLS 1.3 costs about 2 RTTs before the first request byte, so 30 calls at 200ms per RTT is roughly 12 seconds of pure handshake before you count a single millisecond of work. Each fresh connection also restarts slow start, so none of them ever reaches full speed either."
    },
    {
      "label": "Server processing time; 30 requests is a real load",
      "feedback": "The server is the usual suspect, which is what makes this tempting, but it could answer instantly and the user would still stare at many seconds of handshakes."
    }
  ]
}
\`\`\`

### The fixes for a chatty API

If each of 30 API calls opens a new connection, you pay the handshake and restart slow start 30
times. The fixes, none of which touch business logic:

- **Keep-alive and connection pooling**: reuse one warm connection for many requests, amortizing the
  handshake and keeping the congestion window open. HTTP keep-alive and client pools (a database
  connection pool is the same idea) do this.
- **HTTP/2 multiplexing**: many concurrent requests share one connection, so you pay one handshake
  and one slow start for all of them.
- **Move the endpoint closer**: an edge POP or CDN near the user shrinks the RTT itself, so every
  round trip is cheaper. A TLS terminator at a nearby POP means the expensive handshakes happen over
  a short hop, and the long-haul leg is a reused warm connection.

### When UDP is right

UDP is the other L4 protocol: connectionless, no handshake, no ordering, no retransmission, no
congestion control by default. You send a datagram and hope. That sounds worse, but it is exactly
right when late data is useless: real-time voice and video (a retransmitted audio packet arrives
after the moment it was needed, so drop it and move on), gaming, DNS (one small request/reply, a
handshake would double the cost), and high-volume telemetry where losing a few samples is fine. QUIC
(HTTP/3) is built on UDP precisely to escape TCP's handshake and head-of-line-blocking constraints
while rebuilding reliability itself.

### What you rebuild once you drop TCP

Dropping retransmission does not mean tolerating holes. It means paying for loss in advance instead
of after the fact, because a fix that costs a round trip is a fix that arrives too late. Three
mechanisms take over the job TCP was doing.

**Forward error correction (FEC)** ships redundant parity alongside the data so the receiver
reconstructs a missing packet from what already arrived:

\`\`\`
# 4 media packets plus 1 parity packet, where PARITY = P1 XOR P2 XOR P3 XOR P4
send:     P1  P2  P3  P4  PARITY
arrive:   P1  ..  P3  P4  PARITY               # P2 was dropped somewhere in the network
recover:  P2 = PARITY XOR P1 XOR P3 XOR P4     # rebuilt locally, zero round trips
\`\`\`

The bill is bandwidth: that group costs 25% more to carry and survives exactly one loss in five.
More parity per group buys tolerance of more loss for more bytes, so it is a dial you turn from the
loss rate you actually measure.

**Packet loss concealment (PLC)** covers what FEC could not. When a 20ms audio frame is simply gone,
the decoder synthesizes a replacement from the pitch and energy of its neighbors and plays that. It
is wrong, but it is wrong for 20ms and nobody hears a click. Video's equivalent is holding the last
good frame until the next keyframe lands.

**Congestion control moves into the application.** TCP would have backed off for you. UDP will
cheerfully let you keep pushing 3 Mbps into a 1 Mbps path and drown yourself, so the media stack runs
its own bandwidth estimator (WebRTC calls it GCC, google congestion control) over one-way delay
trends and loss reports, and hands the estimate to the encoder:

\`\`\`
receiver report: loss 0.4%, delay trend flat     -> estimate 2.5 Mbps -> encode 720p30
receiver report: loss 6.0%, delay trend rising   -> estimate 0.6 Mbps -> encode 360p15
\`\`\`

Adapting the bitrate is the only backpressure a UDP media path has. Without it, the response to
congestion is to send exactly as much as before, which is how a call collapses instead of degrading.

### One upload each, not N-1: the media relay

The other thing UDP hands you is a bare socket and no topology. Connect every participant directly to
every other participant, a full mesh, and each client uploads its own stream once per peer:

\`\`\`
mesh, N participants:   uploads per client = N - 1,   streams in flight = N * (N - 1)
  N = 3    ->  2 uploads per client,     6 streams
  N = 8    ->  7 uploads per client,    56 streams     # 7 x 1.5 Mbps = 10.5 Mbps up, from a laptop
  N = 50   -> 49 uploads per client,  2450 streams     # not a network problem any more, an encoder one
\`\`\`

Uplink is the scarce direction on nearly every consumer connection, so a mesh dies at single-digit N.
The fix is a relay in the middle. A **Selective Forwarding Unit (SFU)** is a server in a POP that each
client sends ONE stream to, and which forwards copies to everyone else:

\`\`\`
SFU, N participants:    uploads per client = 1,       server forwards N * (N - 1) copies
  N = 8    ->  1 upload per client (1.5 Mbps up),   SFU fans out   56 copies
  N = 50   ->  1 upload per client (1.5 Mbps up),   SFU fans out 2450 copies
\`\`\`

The cost did not vanish, it moved to a machine provisioned for it that you can scale horizontally. An
SFU forwards packets without decoding them, unlike an **MCU** (Multipoint Control Unit), which
re-encodes everything into one composite stream and adds latency doing it, so the extra hop stays
cheap: client to nearest POP is a short RTT, and POP to POP rides a backbone.

**Interview nuance:** at scale, watch **TIME_WAIT** and ephemeral-port exhaustion. A client that
opens and closes connections rapidly leaves each in TIME_WAIT (about 60s) holding an ephemeral port;
a single source IP has ~28k usable ports, so a busy proxy talking to one backend IP can run out and
start failing to connect. Connection reuse fixes this too. This is another reason pooling is not
optional at scale.

Recap: the TCP handshake costs a round trip (plus TLS) before data and starts slow in congestion
control, so reuse connections (keep-alive, pooling, HTTP/2) and move endpoints closer to cut RTTs;
reach for UDP when late data is worthless, budget for rebuilding loss handling (FEC, concealment) and
congestion control yourself, and watch TIME_WAIT/port exhaustion under churn.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your design has an internal proxy opening a fresh connection per request to one backend at thousands of requests per second, all inside a datacenter. What breaks first?",
  "options": [
    {
      "label": "Nothing; with sub-millisecond RTT, connections are effectively free",
      "feedback": "The tiny RTT does hide the handshake cost, which is why this feels safe, but every closed connection sits in TIME_WAIT for about 60 seconds holding an ephemeral port, and each fresh connection restarts slow start."
    },
    {
      "label": "The proxy runs out of ephemeral ports",
      "correct": true,
      "feedback": "Right. One source IP talking to one backend IP has a hard budget of roughly 28k ephemeral ports, and every closed connection holds one in TIME_WAIT for about 60 seconds, so churn at thousands per second burns the budget long before anything else complains. Throughput never leaves slow start either. Connection pooling fixes the ports, the handshakes, and the slow-start ramp in one move."
    },
    {
      "label": "The network link saturates from all the extra traffic",
      "feedback": "Handshake packets are tiny, so bandwidth is rarely the first casualty. Port exhaustion and per-connection slow start arrive long before the wire fills up."
    }
  ],
  "reveal": "Carry this into your design write: say where connections are pooled and kept warm, and where UDP or QUIC fits because late data is worthless. Pooling is not an optimization at scale; it is what keeps the system connecting at all."
}
\`\`\`
`.trim()

const tlsHttpsTeach = `
## Update your TLS mental model to 1.3

Most engineers carry stale TLS mental models from the 1.2 era. Update them: **TLS 1.3 is a 1-RTT
handshake**, and 0-RTT on resumption. That single fact changes the latency math for every HTTPS
design.

What the handshake does in one round trip: the client sends a \`ClientHello\` with its key share and
supported ciphers; the server responds with its key share, certificate, and \`Finished\`; the client
verifies and can send application data on its next flight. One RTT and you have a shared symmetric
key. The certificate lets the client verify server identity: the cert is signed by a Certificate
Authority (CA) the client trusts, forming a chain up to a root CA in the client's trust store. **SNI**
(Server Name Indication) is the client telling the server, in the clear, which hostname it wants, so
one IP hosting many tenants (a CDN, a shared LB) can present the right certificate.

**Interview nuance:** certificate expiry is one of the most common real-world outage causes (an
unrotated cert on a load balancer takes the whole site down at midnight). Always mention automated
rotation (ACME/Let's Encrypt, AWS ACM) as part of a TLS design.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "TLS 1.3 0-RTT lets a returning client send application data in its very first flight, saving a full round trip. Should you enable it for every endpoint, including 'POST /charge'?",
  "options": [
    {
      "label": "Yes; the early data is encrypted",
      "feedback": "Tempting because encryption feels like the whole story, so it reads as safe as any other TLS traffic. But replay is a different threat: an attacker who captures the encrypted flight can resend it verbatim, without ever decrypting a byte."
    },
    {
      "label": "No; 0-RTT early data is replayable",
      "correct": true,
      "feedback": "Right, so only idempotent requests may ride it, meaning requests that are safe to repeat: doing one twice leaves the same result as doing it once. A captured 'POST /charge' replayed five times is five charges, and nothing in the protocol stops that, because the saved round trip is exactly the exchange that would have proved freshness. Allow 0-RTT for GETs, or for writes guarded by an idempotency key (a unique id the client attaches so the server recognizes a repeat and does the work only once), and never for raw non-idempotent writes."
    },
    {
      "label": "No; 0-RTT only works on a first connection",
      "feedback": "Backwards, and the reason matters: 0-RTT only exists on resumption, after a first full handshake has already issued a session ticket. So trust is not the missing piece. The risk is that the saved round trip removes the replay protection."
    }
  ]
}
\`\`\`

### Cutting handshake cost

- **Session resumption**: after a first full handshake, the server issues a session ticket; a
  returning client presents it and skips the certificate exchange, dropping to a cheaper handshake.
- **0-RTT (early data)**: on resumption, TLS 1.3 lets the client send application data in its very
  first flight, before the handshake completes, saving a full round trip. The caveat that
  interviewers will push on: **0-RTT early data is replayable**. An attacker who captures it can
  resend it, so you must only allow 0-RTT for idempotent requests (GET, or writes guarded by an
  idempotency key). Never let a non-idempotent \`POST /charge\` ride on 0-RTT. Both ideas get a whole
  lesson later in this level: [idempotency and retries](/learn/system-design/foundations/sd-l1-idempotency-retries).
- **Connection reuse**: the cheapest handshake is the one you do not do. Keep connections warm so you
  handshake once and reuse.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Counting round trips before the first byte",
  "actors": [
    {
      "id": "client",
      "label": "Browser"
    },
    {
      "id": "server",
      "label": "Origin or edge"
    },
    {
      "id": "attacker",
      "label": "Attacker on the path"
    }
  ],
  "toggles": [
    {
      "id": "resume",
      "label": "Returning client with a session ticket",
      "description": "0-RTT early data is allowed"
    }
  ],
  "steps": [
    {
      "from": "client",
      "to": "server",
      "kind": "request",
      "label": "ClientHello + key share",
      "when": "!resume",
      "state": {
        "round trips so far": "0",
        "app data sent": "no"
      }
    },
    {
      "from": "server",
      "to": "client",
      "kind": "response",
      "label": "ServerHello, cert, Finished",
      "when": "!resume",
      "state": {
        "round trips so far": "1",
        "app data sent": "no"
      }
    },
    {
      "from": "client",
      "to": "server",
      "kind": "request",
      "label": "Finished, then GET /orders",
      "when": "!resume",
      "state": {
        "round trips so far": "1",
        "app data sent": "yes"
      },
      "predict": {
        "question": "The server has just sent its key share, certificate and Finished. When may the client send the actual GET?",
        "options": [
          "Only after one more round trip confirms the cipher, as in TLS 1.2",
          "In its very next flight: TLS 1.3 is a 1-RTT handshake",
          "It cannot until the CA is contacted to check the certificate"
        ]
      }
    },
    {
      "from": "server",
      "to": "client",
      "kind": "response",
      "label": "200, encrypted",
      "when": "!resume"
    },
    {
      "from": "client",
      "to": "server",
      "kind": "request",
      "label": "ClientHello + ticket + GET",
      "when": "resume",
      "state": {
        "round trips so far": "0",
        "app data sent": "yes, as early data"
      }
    },
    {
      "from": "server",
      "to": "client",
      "kind": "response",
      "label": "200, encrypted",
      "when": "resume"
    },
    {
      "from": "attacker",
      "to": "server",
      "kind": "request",
      "label": "replays the captured bytes",
      "when": "resume",
      "status": "error"
    },
    {
      "from": "server",
      "to": "attacker",
      "kind": "response",
      "label": "200: the request ran twice",
      "when": "resume",
      "status": "error",
      "state": {
        "round trips so far": "0",
        "app data sent": "twice"
      }
    }
  ],
  "caption": "Count the arrows before the first application byte: one round trip on a fresh connection, zero when a ticket carries early data. The last two steps are the price of that zero. Early data is replayable, so 0-RTT is only safe for a GET or for a write already guarded by an idempotency key."
}
\`\`\`

### Where do you terminate TLS?

Three common choices; the tradeoff is latency/operational-simplicity versus how far encryption
reaches:

- **Terminate at the edge/LB**: the ALB, CDN POP, or Envoy front proxy decrypts, and traffic behind
  it is plaintext (or re-encrypted). This offloads crypto from app servers, centralizes cert
  management, and lets the L7 proxy read requests for routing. The cost: the internal network sees
  plaintext, which is only acceptable if that network is trusted.
- **End-to-end / passthrough**: TLS is not terminated until the app, so even the LB cannot read the
  request (it must be an L4 LB). Maximum confidentiality, but you lose L7 routing and pay crypto on
  every app server.
- **Re-encrypt inside the mesh**: terminate at the edge for routing, then open a fresh TLS connection
  to the backend. A **service mesh** is a small proxy running right next to every service, taking over
  every connection in and out on that service's behalf, which is why it is the natural place to hang
  this second hop of encryption. That proxy family gets its own lesson later in this level:
  [reverse proxies and the API gateway](/learn/system-design/foundations/sd-l1-reverse-proxy-gateway).
  This is the common enterprise answer: edge features plus encrypted internal hops.

**mTLS** (mutual TLS) extends this: not only does the client verify the server, the server verifies
the client's certificate too. This gives cryptographic **service-to-service identity**, the backbone
of service meshes (Istio, Linkerd) and of zero-trust architectures, which assume the internal network
is already hostile so every caller proves who it is instead of being trusted for coming from inside.
That matters here because "is this caller really the orders service" cannot rely on network location.
Each service gets a short-lived cert from an internal CA, and the mesh rotates them automatically.

That identity has to be written down somewhere, and the somewhere is the certificate itself. The
convention meshes follow is **SPIFFE**: a URI naming the workload goes in the certificate's Subject
Alternative Name, and a certificate carrying one is called an **SVID**, a SPIFFE verifiable identity
document. It is an ordinary X.509 cert whose subject happens to be a service rather than a hostname:

\`\`\`
# what a settlement service presents on every outbound and inbound connection
Subject Alternative Name:  URI:spiffe://bank.example/ns/payments/sa/settlement
Not Before:                2026-08-14 09:00:00
Not After:                 2026-08-14 10:00:00     # one hour, then the issuer (SPIRE, the software
                                                   # that mints and rotates these certs) hands out a
                                                   # fresh one
\`\`\`

Two things follow from naming the workload in the cert rather than inferring it from an address.
Authorization policy can be written against that name ("only
\`spiffe://bank.example/ns/payments/sa/settlement\` may call ledger-write"), and every audit line can
be keyed by an identity that was cryptographically verified during the handshake, instead of by a
source IP that NAT, a restart, or a rescheduled pod can hand to something else an hour later.

Recap: TLS 1.3 is a 1-RTT handshake (0-RTT on resumption, but only for idempotent requests due to
replay), you cut cost with session resumption and connection reuse, you choose termination by trading
internal visibility for edge features, and mTLS gives services cryptographic identity for zero-trust,
carried as a SPIFFE URI inside each service's short-lived certificate.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Match each requirement from a design review to the TLS termination choice it points to.",
  "buckets": [
    "Terminate at the edge/LB",
    "End-to-end passthrough",
    "Re-encrypt inside the mesh"
  ],
  "items": [
    {
      "label": "Route on paths and headers; the internal network is trusted, so plaintext behind the LB is acceptable",
      "bucket": "Terminate at the edge/LB",
      "feedback": "Edge termination buys L7 routing and offloaded crypto, at the price of plaintext on the inside."
    },
    {
      "label": "Not even the load balancer may read requests; confidentiality beats everything",
      "bucket": "End-to-end passthrough",
      "feedback": "Passthrough forces an L4 LB and gives up L7 routing, retries, and rate limiting; that is the cost of maximum confidentiality."
    },
    {
      "label": "Want L7 routing at the edge and encrypted hops inside too",
      "bucket": "Re-encrypt inside the mesh",
      "feedback": "The common enterprise answer: decrypt for routing at the edge, then open a fresh TLS connection to each backend."
    },
    {
      "label": "Centralize certificate management and take crypto load off the app servers",
      "bucket": "Terminate at the edge/LB",
      "feedback": "One fleet of proxies holding the certs is far easier to rotate and monitor than certs scattered across every app server."
    }
  ],
  "reveal": "Termination is a dial between edge features and how far encryption reaches. In your design write, say where TLS terminates, how certs rotate automatically so an expired cert cannot take the site down, and whether internal hops use mTLS for service identity."
}
\`\`\`

**Sources:** [RFC 8446, TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446.html) · [RFC 5280, X.509 certificates](https://www.rfc-editor.org/rfc/rfc5280.html) · High Performance Browser Networking, ch. 4
`.trim()

const httpVersionsTeach = `
## The recurring villain: head-of-line blocking

Each HTTP version exists to fix a specific bottleneck of the previous one, and the recurring villain
is **head-of-line (HOL) blocking**: a stuck item stalls everything behind it. Knowing where HOL
blocking bites in each version is the whole lesson.

### HTTP/1.1

One request in flight per connection. You send a request, you wait for its full response, then you
send the next. Keep-alive lets you reuse the connection but not overlap requests (pipelining exists
on paper but is broken in practice). To get parallelism, browsers open about 6 connections per host,
which means 6 handshakes and 6 slow-start ramps, and everything past 6 queues. HOL blocking here is
at the request level: a slow response blocks its whole connection.

### HTTP/2

Multiplexing. Many requests become independent **streams** over a single TCP connection, interleaved
as frames, so you send all your requests at once and responses come back concurrently over one warm
connection. Add header compression (HPACK), since HTTP headers are hugely repetitive. This kills
application-level HOL blocking and the 6-connection tax. But there is a catch that interviewers love:
**TCP-level HOL blocking remains**. Because all streams ride one TCP connection, a single lost TCP
packet stalls TCP's ordered delivery, and every multiplexed stream waits for that retransmission,
even streams whose data already arrived. On a clean network you never notice; on a lossy one, H2 can
be worse than H1's separate connections.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Head-of-line blocking: H2 streams vs H1's ordered lane",
  "actors": [
    {
      "id": "client",
      "label": "Browser"
    },
    {
      "id": "server",
      "label": "Server"
    }
  ],
  "toggles": [
    {
      "id": "h1",
      "label": "HTTP/1.1 mode",
      "description": "one connection, one request in flight at a time"
    }
  ],
  "steps": [
    {
      "from": "client",
      "label": "H2: 3 streams, 1 connection",
      "kind": "note",
      "when": "!h1"
    },
    {
      "from": "client",
      "to": "server",
      "label": "stream 1: 'GET /report'",
      "kind": "request",
      "when": "!h1"
    },
    {
      "from": "client",
      "to": "server",
      "label": "stream 2: 'GET /styles.css'",
      "kind": "request",
      "when": "!h1"
    },
    {
      "from": "client",
      "to": "server",
      "label": "stream 3: 'GET /avatar.png'",
      "kind": "request",
      "when": "!h1"
    },
    {
      "from": "server",
      "to": "client",
      "label": "stream 2 done first",
      "kind": "response",
      "when": "!h1",
      "predict": {
        "question": "Stream 1's report is slow to build. Which response arrives first?",
        "options": [
          "stream 1: responses follow request order",
          "stream 2: each stream is independent"
        ]
      }
    },
    {
      "from": "server",
      "to": "client",
      "label": "stream 3 done",
      "kind": "response",
      "when": "!h1"
    },
    {
      "from": "server",
      "to": "client",
      "label": "stream 1 done, blocked nobody",
      "kind": "response",
      "when": "!h1"
    },
    {
      "from": "client",
      "label": "1 lost TCP packet stalls all 3",
      "kind": "note",
      "when": "!h1"
    },
    {
      "from": "client",
      "label": "H1: one request in flight",
      "kind": "note",
      "when": "h1"
    },
    {
      "from": "client",
      "to": "server",
      "label": "'GET /report' goes alone",
      "kind": "request",
      "when": "h1"
    },
    {
      "from": "server",
      "label": "slow report holds the lane",
      "kind": "timer",
      "when": "h1"
    },
    {
      "from": "server",
      "to": "client",
      "label": "report done, lane reopens",
      "kind": "response",
      "when": "h1"
    },
    {
      "from": "client",
      "to": "server",
      "label": "'GET /styles.css' finally",
      "kind": "request",
      "when": "h1"
    },
    {
      "from": "server",
      "to": "client",
      "label": "styles.css done, was queued",
      "kind": "response",
      "status": "late",
      "when": "h1"
    },
    {
      "from": "client",
      "to": "server",
      "label": "'GET /avatar.png' last",
      "kind": "request",
      "when": "h1"
    },
    {
      "from": "server",
      "to": "client",
      "label": "avatar done, queued behind",
      "kind": "response",
      "status": "late",
      "when": "h1"
    }
  ],
  "caption": "H2 interleaves streams over one warm connection so the slow report blocks nobody; in H1 mode everything queues behind it, which is why browsers opened about 6 connections per host. The note is the interview catch: all H2 streams ride one TCP connection, so a single lost packet stalls every stream."
}
\`\`\`

### HTTP/3 over QUIC

QUIC is a new transport built on **UDP** that reimplements reliability, ordering, and congestion
control per stream. Because each stream is independently reliable, a lost packet only stalls its own
stream, not the others: **QUIC removes TCP-level HOL blocking**. It also folds the transport and TLS
handshake together for a faster (often 1-RTT, 0-RTT on resumption) setup, and supports **connection
migration**: the connection is identified by a connection ID, not the 4-tuple, so a phone switching
from Wi-Fi to cellular (new IP) keeps the same connection instead of re-handshaking.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "H3 removes TCP-level HOL blocking, folds the handshakes together, and survives network switches. Where do you roll it out first?",
  "options": [
    {
      "label": "Everywhere at once",
      "feedback": "Tempting, because a better protocol sounds better on every link, but H3's wins come from loss and mobility. A stable low-loss datacenter link rarely triggers HOL blocking, some middleboxes throttle or block UDP, and QUIC's user-space stack can burn more CPU than kernel TCP."
    },
    {
      "label": "The mobile-facing edge",
      "correct": true,
      "feedback": "Right, because that is where loss and network switches actually happen. Per-stream recovery pays off exactly where packets get lost, and connection migration saves the Wi-Fi-to-cellular handoff that would otherwise cost a fresh handshake. Stable internal links already keep most of the benefit via warm H2 connections."
    },
    {
      "label": "The internal service-to-service links",
      "feedback": "Controlling both ends makes the rollout easy, which is the temptation, but internal links are where the benefit is smallest: stable paths rarely lose packets, nothing migrates between networks, and gRPC runs on HTTP/2 today anyway."
    }
  ]
}
\`\`\`

When does H3 actually win? On **lossy and mobile networks** and paths with **many short
connections**, where per-stream independence and connection migration matter most. On a stable,
low-loss, high-bandwidth link (two datacenters), H3's advantage over H2 is marginal, and UDP can even
be throttled or blocked by some middleboxes, and its user-space congestion control can burn more CPU
than kernel TCP. So H3 is a clear win at the mobile-facing edge, a weak case for stable internal
links.

**Interview nuance:** **gRPC runs on HTTP/2 today**. So internal service-to-service RPC is naturally
H2 (multiplexed streams, which gRPC needs for streaming). The common real topology: public edge on H2
and H3 (serve mobile users the H3 benefit, fall back to H2), internal RPC on H2/gRPC where the
network is stable and H3 adds little.

Recap: HOL blocking is the theme, H1 blocks per request and needs ~6 connections, H2 multiplexes over
one TCP connection but still suffers TCP-level HOL blocking on loss, H3/QUIC removes it with
per-stream reliability over UDP plus connection migration, so use H3 at the lossy/mobile edge and
keep stable internal RPC on H2/gRPC.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "File each statement under the HTTP version it describes.",
  "buckets": [
    "HTTP/1.1",
    "HTTP/2",
    "HTTP/3"
  ],
  "items": [
    {
      "label": "One slow response blocks its whole connection, so browsers open about 6 per host",
      "bucket": "HTTP/1.1",
      "feedback": "Request-level HOL blocking: one request in flight per connection, and parallelism means more connections, more handshakes, more slow starts."
    },
    {
      "label": "Streams share one TCP connection, and a single lost packet stalls all of them",
      "bucket": "HTTP/2",
      "feedback": "The interview catch: multiplexing killed request-level HOL blocking, but TCP's ordered delivery still makes every stream wait for one retransmission."
    },
    {
      "label": "A lost packet stalls only its own stream",
      "bucket": "HTTP/3",
      "feedback": "QUIC rebuilds reliability per stream over UDP, so the head-of-line problem finally dissolves at the transport level."
    },
    {
      "label": "The connection survives a phone switching from Wi-Fi to cellular",
      "bucket": "HTTP/3",
      "feedback": "QUIC identifies a connection by connection ID rather than the 4-tuple, so a new IP does not force a re-handshake."
    },
    {
      "label": "What gRPC runs on today",
      "bucket": "HTTP/2",
      "feedback": "gRPC needs multiplexed streams and gets them from H2, which is why internal RPC is naturally H2."
    }
  ],
  "reveal": "Each version pushed the head-of-line problem down one layer until QUIC dissolved it. The topology to carry into your design write: H3 with H2 fallback at the lossy mobile edge, H2/gRPC for stable internal RPC."
}
\`\`\`

**Sources:** [RFC 9113, HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html) · [RFC 9114, HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html) · [RFC 9000, QUIC transport](https://www.rfc-editor.org/rfc/rfc9000.html)
`.trim()

const requestLifecycleTeach = `
## What happens when you hit enter

This is the integrative map: "what happens when you type a URL and hit enter" for a signed-in user
loading a dynamic page. Every networking and caching layer across Level 1 appears as one hop in this
chain. The skill is naming every hop, the RTT it adds, the cache that can short-circuit it, and how
it can fail.

![End-to-end request lifecycle: browser resolves DNS out-of-band, opens TCP and TLS 1.3 to the CDN edge, then routes through load balancer and app server to cache or database](/images/learn/system-design/request-lifecycle-journey.jpg)

The path, hop by hop. Each stage below adds the next hop and says what it buys you:

\`\`\`csdiagram
{
  "type": "topology",
  "title": "One signed-in request, browser to database",
  "nodes": [
    { "id": "browser", "label": "Browser cache / service worker", "kind": "client" },
    { "id": "dns", "label": "DNS resolver", "kind": "external" },
    { "id": "cdn", "label": "CDN / anycast POP", "kind": "cdn" },
    { "id": "waf", "label": "WAF", "kind": "service" },
    { "id": "lb", "label": "Load balancer (L4)", "kind": "lb" },
    { "id": "gateway", "label": "Reverse proxy / API gateway (L7)", "kind": "lb" },
    { "id": "app", "label": "App server + auth", "kind": "service" },
    { "id": "redis", "label": "App cache (Redis)", "kind": "cache" },
    { "id": "db", "label": "Database", "kind": "db" },
    { "id": "downstream", "label": "Downstream services", "kind": "service" }
  ],
  "edges": [
    { "from": "browser", "to": "dns", "kind": "sync", "label": "resolve hostname" },
    { "from": "browser", "to": "cdn", "kind": "sync", "label": "TCP + TLS, ~2 RTT cold" },
    { "from": "cdn", "to": "waf", "kind": "sync", "label": "on cache miss only" },
    { "from": "waf", "to": "lb", "kind": "sync" },
    { "from": "lb", "to": "gateway", "kind": "sync" },
    { "from": "gateway", "to": "app", "kind": "sync", "label": "routing, rate limit" },
    { "from": "app", "to": "redis", "kind": "sync", "label": "hit: ~1 ms, done" },
    { "from": "app", "to": "db", "kind": "sync", "label": "miss: read DB, fill Redis" },
    { "from": "app", "to": "downstream", "kind": "sync", "label": "fan-out, own timeout" }
  ],
  "stages": [
    {
      "adds": ["browser"],
      "note": "Before any network at all. A fresh cached response ends the chain here at 0 RTT, the cheapest possible outcome."
    },
    {
      "adds": ["dns"],
      "note": "Resolve the hostname. Cached at browser, OS, and resolver, so usually 0 RTT; a cold miss adds a resolver walk."
    },
    {
      "adds": ["cdn"],
      "note": "Anycast routes to the nearest POP, which terminates TLS close to the user. Cacheable content returns from here without touching origin."
    },
    {
      "adds": ["waf", "lb", "gateway"],
      "note": "The edge tier: attack filtering, then L4 balancing, then L7 routing, auth offload, and rate limiting."
    },
    {
      "adds": ["app"],
      "note": "First hop doing real work. Validate the session or JWT, then run business logic."
    },
    {
      "adds": ["redis"],
      "note": "Check the cache before the database. This is the short-circuit that matters for a signed-in user, because the CDN could not cache their HTML."
    },
    {
      "adds": ["db", "downstream"],
      "note": "The authoritative read, plus any service fan-out. Every one of these is a network hop needing its own timeout."
    }
  ],
  "caption": "Two caches can end the request early: the browser at 0 RTT, and Redis at ~1 ms. Everything between them is setup cost you pay only when both miss."
}
\`\`\`

The response then travels back out: serialize (JSON or Protobuf), compress (gzip or brotli), set cache headers (\`Cache-Control\`, \`ETag\`) that decide what the browser and CDN may keep next time, CDN fills its cache on the way past, client renders.

Walk it:

1. **Browser cache / service worker**: before any network, the browser checks its own cache. A fresh
   cached response short-circuits the entire chain (0 RTT). This is the cheapest possible hit.
2. **DNS**: resolve the hostname. Cached at browser/OS/resolver, so usually 0 RTT; on a cold miss, a
   resolver walk adds one or more RTTs.
3. **TCP**: 3-way handshake, ~1 RTT. Reused/pooled connections skip this.
4. **TLS**: ~1 RTT for TLS 1.3 (0-RTT on resumption). So a cold HTTPS connection is roughly 2 RTTs
   before the first request byte.
5. **Edge: CDN/anycast POP**: anycast routes you to the nearest POP. For static or cacheable content,
   a **CDN hit returns here** without ever touching origin, the biggest short-circuit after the
   browser cache. A miss makes the POP fetch from origin (CDN fill) and cache it.
6. **WAF**: inspects for attacks (SQLi, XSS, bot patterns); can block before origin.
7. **Load balancer -> reverse proxy / API gateway**: L4 then L7; the gateway does routing, auth
   offload, rate limiting.
8. **App server**: now real work. **Auth** (validate the session/JWT). Then business logic.
9. **App cache (Redis/Memcached)**: before hitting the database, check the cache. A **hit** returns
   in ~1ms and skips the DB. A **miss** falls through to the database (cache-aside), then populates
   the cache.
10. **Database / downstream services**: the authoritative read/write, plus any **fan-out** to other
    microservices (one app split into many small separately deployed services). Fan-out means this
    one request triggers several more calls that must all come back before you can answer, each its
    own network hop with its own timeout. It is also what turns a rare slow call into a common one,
    which is the point of
    [latency and percentiles](/learn/system-design/foundations/sd-l1-latency-percentiles) later in
    this level.
11. **Response path**: serialize (JSON/Protobuf), compress (gzip/brotli), set **cache headers**
    (Cache-Control, ETag) that decide what the browser and CDN may cache next time, the CDN fills its
    cache on the way out, and the client renders.

### Hit versus miss is the whole game

On a warm path (browser cache fresh, or CDN hit, or Redis hit) most hops are skipped and you answer
in single-digit ms. On a full cold miss (cold DNS, new connection, CDN miss, Redis miss) you pay
every RTT plus the DB query, easily hundreds of ms.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A signed-in user loads their personalized dashboard and gets a fast warm-path response. Which caches are most likely doing the heavy lifting?",
  "options": [
    {
      "label": "The CDN; it caches whatever passes through it at the edge",
      "feedback": "Tempting because CDN and cache feel like synonyms, but the CDN cannot serve one user's personalized HTML to anyone else, so for a dashboard it mostly holds static assets."
    },
    {
      "label": "The browser cache and the app-tier Redis cache",
      "correct": true,
      "feedback": "Right. Personalized responses live in caches that know the user: the browser's own cache in front, and Redis behind the app server skipping the database."
    },
    {
      "label": "The DNS cache; skipping the resolver walk is the big win",
      "feedback": "A DNS cache saves one lookup's worth of RTT. The request still travels the entire chain and does full origin work, so it cannot explain a warm path by itself."
    }
  ]
}
\`\`\`

**Interview nuance:** for a **signed-in user on a dynamic page**, the CDN usually cannot cache the
personalized HTML, so the browser cache and the app-tier Redis cache do the heavy lifting, and the
CDN mostly accelerates static assets and terminates TLS near the user. Say this; it is the
distinction between caching a public marketing page and a logged-in dashboard.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Which layer does each job on this page load?",
  "buckets": [
    "Browser cache",
    "CDN POP",
    "Redis app cache"
  ],
  "items": [
    {
      "label": "Serves a fresh response with zero network traffic at all",
      "bucket": "Browser cache",
      "feedback": "The cheapest possible hit: the entire chain, DNS included, is short-circuited before a single packet leaves the device."
    },
    {
      "label": "Serves static assets and public pages from near the user",
      "bucket": "CDN POP",
      "feedback": "Shared, non-personalized content is the CDN's home turf: a hit returns at the edge without touching origin."
    },
    {
      "label": "Answers hot reads in about 1ms so the database is skipped",
      "bucket": "Redis app cache",
      "feedback": "The app server checks Redis before the database; a hit skips the authoritative store, a miss falls through and populates it."
    },
    {
      "label": "Terminates TLS close to the user even on pages it cannot cache",
      "bucket": "CDN POP",
      "feedback": "Easy to miss: even with nothing cacheable, the POP makes the expensive handshakes happen over a short hop instead of the long haul."
    }
  ]
}
\`\`\`

### One hot key, one expiry, a thousand misses

Step 9 hides a failure mode that only shows up under load. Cache-aside says: on a miss, read the
database, then populate the cache. That is fine while misses are spread out. It stops being fine the
moment a large share of live traffic wants the same key and that key expires at once.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Time",
    "Event (10,000 req/s on product:42, 300ms rebuild)",
    "Concurrent DB rebuilds"
  ],
  "rows": [
    [
      "t = 0.000s",
      "product:42 TTL expires; request 1 misses and starts the 300ms rebuild",
      "1"
    ],
    [
      "t = 0.001s",
      "Requests 2..11 miss before repopulation finishes and launch more rebuilds",
      "11"
    ],
    [
      "t = 0.002s",
      "Requests 12..21 miss and keep piling identical queries onto the DB",
      "21"
    ],
    [
      "t = 0.300s",
      "Rebuild 1 finishes and writes the key; the other 2,999 finish and write it again",
      "~3,000"
    ]
  ],
  "highlightCols": [
    "Concurrent DB rebuilds"
  ],
  "caption": "Without coalescing, one expired hot key at 10,000 req/s with a 300ms rebuild fans out into ~3,000 concurrent copies of the same database query."
}
\`\`\`

No individual request did anything wrong. The cache simply stopped answering for 300ms, and 300ms of
undiluted traffic reached a database that was sized for the miss rate rather than the request rate.
That is a **cache stampede**, also called a thundering herd, and it compounds: the pile-on slows the
database, the slower rebuild widens the window, and the window admits more of the pile-on.

**Request coalescing, also called single flight**, is the direct fix. Let exactly one caller per key
perform the rebuild and make the rest wait on its result, so concurrent misses collapse into one
query:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Time",
    "Event with single-flight coalescing",
    "DB queries in flight"
  ],
  "rows": [
    [
      "t = 0.000s",
      "Request 1 misses, takes the lock on product:42, and starts the rebuild",
      "1"
    ],
    [
      "t = 0.001s",
      "Requests 2..3,000 miss, see the lock already held, and wait on request 1",
      "1"
    ],
    [
      "t = 0.300s",
      "Request 1 writes the fresh key and releases the lock; the 2,999 waiters share the value",
      "1 (not 3,000)"
    ]
  ],
  "highlightCols": [
    "DB queries in flight"
  ],
  "caption": "Single flight collapses 3,000 concurrent cache misses during a 300ms rebuild into 1 database query."
}
\`\`\`

**Jittered TTLs** stop keys from dying in lockstep. A batch warmed together with an identical TTL
expires together, so write \`TTL = 300s + random(0..60s)\` instead and the expiries smear over a
minute rather than landing on one tick. This is the same trick as jitter on retries, applied to
expiry instead of to backoff.

**Stale-while-revalidate** removes the miss entirely for a bounded window: keep serving the expired
value while one background rebuild runs, and swap it when the rebuild lands. Readers see a fast
answer that is a few seconds old, which is a staleness you chose rather than a stall you did not.

Failure points and timeouts, per hop: DNS resolution timeout, TCP connect timeout, TLS handshake
failure (expired cert), LB/gateway 502/503/504 when a backend is down or slow, app-to-DB query
timeout, and downstream-service timeouts that need circuit breakers so one slow dependency does not
cascade. Every hop needs a bounded timeout and a fallback, or a single slow dependency stalls the
whole request.

Recap: a request walks browser cache -> DNS -> TCP -> TLS -> CDN/WAF/LB/gateway -> app -> auth -> app
cache -> DB/downstream and back through serialize/compress/cache-header/render, where each layer adds
an RTT and offers a cache that can short-circuit the rest, every hop needs its own timeout so one
slow dependency cannot stall the whole path, and a hot key needs single flight, jittered TTLs, or
stale-while-revalidate so its expiry does not deliver full traffic to the database.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Fully cold start: DNS uncached, new connection, CDN miss, Redis miss, and the user is 200ms from origin. Roughly how much time passes before the app server even begins real work?",
  "options": [
    {
      "label": "Almost none; the setup steps overlap with sending the request",
      "feedback": "Each stage needs the previous one's answer: you cannot handshake TCP before DNS returns an IP, or send HTTP before TLS finishes. Cold setup is strictly sequential."
    },
    {
      "label": "Around 2 to 3 RTTs, so 400 to 600ms",
      "correct": true,
      "feedback": "Right, and none of that is work: it is ceremony spent before the first request byte reaches origin. The DNS walk plus the TCP handshake plus TLS 1.3 is 2 or more round trips at 200ms each, and only then does the request start clearing the WAF, LB, gateway, and auth on its way to a Redis miss and the database."
    },
    {
      "label": "About one RTT; each of these layers is individually cheap",
      "feedback": "That is exactly the trap: each layer is cheap alone, but DNS, TCP, and TLS each bill their own round trip, and a cold miss makes you pay every one of them at once."
    }
  ],
  "reveal": "This chain is your design-write checklist: name every hop, the RTT it adds, the cache that can short-circuit it, and the timeout that bounds it. Showing where hits land and what happens when each hop fails is what turns a diagram into a system."
}
\`\`\`
`.trim()

const apiParadigmsTeach = `
## A paradigm is a bet about your consumer

An API paradigm is a bet about who the consumer is and what the traffic looks like. Pick it after you
know those two things, not before.

### REST

REST is resource-oriented over HTTP. You model nouns (\`/orders/123\`), lean on HTTP methods and
status codes, and get the entire HTTP ecosystem for free: caching via \`Cache-Control\` and \`ETag\`,
proxies, CDNs, browser tooling, and near-universal client support. That ubiquity is why REST is the
default for public developer APIs. The cost is chattiness. A mobile screen that needs a user, their
last five orders, and a loyalty balance may make three round trips, and REST tends to over-fetch (you
get the whole resource) or under-fetch (you need another call).

### gRPC

gRPC is contract-first RPC. You define services and messages in a Protobuf \`.proto\` file, generate
typed clients and servers in every language, and send compact binary frames over HTTP/2 with
multiplexing and bidirectional streaming. Inside your own fleet, where services call each other
through a mesh of small local proxies and the traffic is measured in **QPS** (queries per second: how
many requests arrive each second, the number you size in
[Level 0's read and write QPS lesson](/learn/system-design/interview-method/sd-l0-qps-read-write)),
this is the winner: a Protobuf payload is typically around 2 to 3 times smaller than the equivalent
JSON (much less on text-heavy payloads), parsing is faster, and the generated stubs make cross-service
calls feel like local function calls. The cost is that it is unfriendly to browsers (you need
grpc-web plus a proxy) and to casual \`curl\` debugging, and HTTP caches cannot see inside a binary
POST.

Those two claims, "2 to 3 times smaller" and "fewer round trips", are worth turning into numbers
before you repeat them in an interview. Drag the sliders and watch which one your traffic actually
cares about.

\`\`\`cswidget
{
  "type": "calc",
  "title": "What REST costs and what gRPC buys, in bytes and round trips",
  "predictPrompt": {
    "question": "A 20-field order message crosses between two of your own services 20,000 times a second. Moving that one hop from JSON to Protobuf saves roughly how much bandwidth per second?",
    "options": [
      "About 75 KB",
      "About 7.5 MB",
      "About 750 MB",
      "Nothing you could measure"
    ]
  },
  "workedExample": "At the initial values, a 20-field message costs about 580 bytes as JSON (every field carries its own name, quotes, and punctuation on every single message) and about 204 bytes as Protobuf (fields are tagged by number, so the names never travel). That is 2.8x smaller, and at 20,000 calls a second the difference is about 7.5 MB every second on one hop. The round-trip column is a separate saving: the mobile screen needs 3 REST calls at 25 ms each, so 75 ms of pure waiting, where one gRPC call would wait 25 ms. Now drag the fields slider down to 5 and watch the byte gap shrink toward nothing, then drag QPS up and watch it matter again.",
  "inputs": [
    {
      "kind": "slider",
      "id": "fields",
      "label": "Fields in the message",
      "min": 3,
      "max": 120,
      "step": 1,
      "initial": 20,
      "unit": "fields"
    },
    {
      "kind": "slider",
      "id": "qps",
      "label": "Calls per second on this hop",
      "min": 10,
      "max": 200000,
      "scale": "log",
      "initial": 20000,
      "unit": "QPS"
    },
    {
      "kind": "slider",
      "id": "hops",
      "label": "REST round trips the screen needs",
      "min": 1,
      "max": 6,
      "step": 1,
      "initial": 3,
      "unit": "calls"
    },
    {
      "kind": "slider",
      "id": "rtt_ms",
      "label": "Round-trip time per call",
      "min": 1,
      "max": 120,
      "step": 1,
      "initial": 25,
      "unit": "ms"
    }
  ],
  "outputs": [
    {
      "id": "json_bytes",
      "label": "One message as JSON (names on the wire)",
      "expr": "fields * 28 + 20",
      "format": "bytes"
    },
    {
      "id": "proto_bytes",
      "label": "One message as Protobuf (numbered tags)",
      "expr": "fields * 10 + 4",
      "format": "bytes"
    },
    {
      "id": "shrink",
      "label": "How many times smaller Protobuf is",
      "expr": "json_bytes / proto_bytes",
      "format": "number",
      "unit": "x"
    },
    {
      "id": "saved_per_sec",
      "label": "Bandwidth the switch saves",
      "expr": "(json_bytes - proto_bytes) * qps",
      "format": "bytes",
      "unit": "per second",
      "sparkline": {
        "over": "qps"
      }
    },
    {
      "id": "rest_wait_ms",
      "label": "Waiting for the REST calls, one after another",
      "expr": "hops * rtt_ms",
      "format": "number",
      "unit": "ms"
    },
    {
      "id": "wait_saved_ms",
      "label": "Waiting one gRPC call removes",
      "expr": "(hops - 1) * rtt_ms",
      "format": "number",
      "unit": "ms"
    }
  ],
  "caption": "Two different savings, and they matter to two different systems. Bytes per second is what an internal hop at high QPS feels, so that column is the argument for gRPC between your own services. Round trips are what a phone on a slow network feels, and a REST API cannot fix that by getting smaller. Notice that at 5 fields and 100 calls a second the byte column is worth nothing at all, which is why the paradigm follows the consumer rather than the benchmark."
}
\`\`\`

### GraphQL

GraphQL exposes a single typed schema and lets the client ask for exactly the fields it wants in one
request. That directly solves the over/under-fetching problem for clients with varied, evolving data
needs, which is why product teams with many screens and one flexible backend reach for it. The costs
are real: HTTP caching mostly stops working because everything is a POST to \`/graphql\`, you must
add explicit query-cost limiting and depth limiting to stop a client from asking for the whole graph,
and the resolver layer invites **N+1 database calls**: one query to fetch the list of 100 orders, then
one MORE query per order to fetch its customer, so 101 queries where a join would have been 1. The
fix is DataLoader-style batching, which collects the per-item lookups that happen in the same tick and
sends them as a single query.

There is a third guard next to cost and depth limits, and where you control the client it is the
strongest of the three: **persisted queries**, also called an allow list. The build extracts every
query the app can ever issue, registers it with the server, and ships the client an id instead of a
document.

\`\`\`
# build time: each query in the app is extracted and registered once
register "a3f19c" -> query ProductCard($id: ID!) { product(id: $id) { name price } }

# run time: the client sends the id, never a query document
POST /graphql   { "id": "a3f19c", "variables": { "id": "42" } }

# anything not on the list is refused before it is parsed, let alone planned
POST /graphql   { "query": "{ users { orders { items { product { reviews { author { orders ..." }
-> 400 Bad Request, query not in the allow list
\`\`\`

That is a different guarantee from the other two. Cost and depth limits ask "is this query too
expensive"; an allow list asks "is this query one of ours", so the server only ever runs a fixed,
reviewable set. It also stops you parsing and validating a document on every request and shrinks the
request itself, which mobile clients notice. The catch is the flip side of the same property: a
caller who can no longer invent a query is a caller you must control, so a public API open to
third-party developers cannot use this and is left with cost and depth limits.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your team is designing a public API for external developers in dozens of languages. A teammate pushes for gRPC because it is faster and more modern. What should drive the decision instead?",
  "options": [
    {
      "label": "Raw performance: gRPC's smaller payloads win, so use it",
      "feedback": "Tempting, and the payload savings are real, but a public API's consumers are browsers and 'curl'-level integrators you do not control. gRPC needs grpc-web plus a proxy for browsers and defeats HTTP caching, so speed is not the deciding axis here."
    },
    {
      "label": "Consumer shape: who calls it, and from where",
      "correct": true,
      "feedback": "Right. A paradigm is a bet about who the consumer is and what the traffic looks like. External developers in dozens of languages need near-universal client support, plain 'curl' debugging, and HTTP caching, which is the whole free ecosystem REST inherits and the exact set gRPC gives up. For a public developer API those outweigh binary-payload savings."
    },
    {
      "label": "Whatever the biggest tech companies use",
      "feedback": "Netflix, Uber, and Google run hybrids: REST or GraphQL at the edge and gRPC internally. Copying a logo without matching the consumer shape is how gRPC ends up on a browser-facing API."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "What you are deciding",
    "REST",
    "gRPC",
    "GraphQL"
  ],
  "rows": [
    [
      "The bet about the consumer",
      "you do not control the clients",
      "you own both ends of the call",
      "many screens, one flexible backend"
    ],
    [
      "On the wire",
      "JSON over HTTP",
      "Protobuf binary frames over HTTP/2, multiplexed",
      "JSON, usually one POST to /graphql"
    ],
    [
      "HTTP caching",
      "free: Cache-Control, ETag, proxies, CDNs",
      "none: a cache cannot see inside a binary POST",
      "mostly lost: everything is a POST to one URL"
    ],
    [
      "Debugging by hand",
      "curl, a browser address bar, an OpenAPI doc",
      "needs a generated stub or grpcurl",
      "one endpoint, but you must write a query"
    ],
    [
      "How much data comes back",
      "the whole resource: over-fetch or under-fetch",
      "exactly the declared message",
      "exactly the fields the client asked for"
    ],
    [
      "What it costs you",
      "chattiness: three round trips for one mobile screen",
      "browser support: grpc-web plus a proxy",
      "query-cost and depth limits, and N+1 resolvers without batching"
    ]
  ],
  "highlightCols": [
    "What you are deciding"
  ],
  "caption": "Read the last row first. Naming what a paradigm costs is the senior answer; naming what it optimizes is the junior one. The first row is what actually decides it, which is why the same system usually runs REST or GraphQL at the edge and gRPC between its own services."
}
\`\`\`

### The real answer is usually hybrid

Put REST or GraphQL at the edge where public or client-facing consumers live, and use gRPC between
your own services where you control both ends and care about latency and bytes. Netflix, Uber, and
Google all run this split.

Two more tools round out the picture. WebSocket and SSE handle server push (chat, live updates) where
request/response does not fit. Message queues (Kafka, SQS) handle asynchronous decoupling, where the
caller should not wait at all.

**Interview nuance:** interviewers probe whether you can name what each paradigm *costs*, not just
what it optimizes. "GraphQL is flexible" is a junior answer; "GraphQL trades HTTP caching and needs
query-cost limits" is a senior one.

Recap: match paradigm to consumer and traffic (REST public, gRPC internal, GraphQL flexible clients),
and expect the real answer to be a hybrid.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Match each consumer to the paradigm you would bet on.",
  "buckets": [
    "REST",
    "gRPC",
    "GraphQL"
  ],
  "items": [
    {
      "label": "Public developer API integrated from many languages",
      "bucket": "REST",
      "feedback": "Ubiquity, 'curl' debugging, HTTP caching, and OpenAPI docs matter most when you do not control the clients."
    },
    {
      "label": "Internal fraud-scoring calls at 20k QPS between services you own",
      "bucket": "gRPC",
      "feedback": "You own both ends, so Protobuf's compact frames, HTTP/2 multiplexing, and generated stubs pay off at high QPS."
    },
    {
      "label": "Mobile app whose screens each need different field combinations",
      "bucket": "GraphQL",
      "feedback": "Varied, evolving data needs across many screens is exactly the over/under-fetching problem GraphQL solves, provided you add cost limits and DataLoader-style batching."
    },
    {
      "label": "Partner endpoint that support engineers debug by pasting a URL",
      "bucket": "REST",
      "feedback": "Human-debuggable request/response over plain HTTP is REST's home turf; a binary POST cannot be inspected that way."
    }
  ],
  "reveal": "The pattern to carry into the design exercise: name the consumer and traffic shape first, then pick the paradigm, and expect a hybrid, with REST or GraphQL at the edge resolving into gRPC between your own services."
}
\`\`\`
`.trim()

const contractDesignTeach = `
## The contract is a schema, not a wiki page

A contract is the promise your API makes to its consumers about shape, names, types, and behavior.
The durable version of that promise is a machine-readable schema that is the single source of truth,
not prose in a wiki and not whatever the code happens to return today.

Schema-first means you write the schema before or alongside the code and generate everything else
from it: OpenAPI for REST, a Protobuf IDL for gRPC, or SDL for GraphQL. From that one artifact you
generate typed server stubs, client SDKs in every language, request validation, and reference docs.
The payoff is that the contract cannot silently drift from the implementation, because the
implementation is generated from (or validated against) the contract in CI.

### Disciplined naming and typing

- Resources are nouns, not verbs: \`POST /orders\`, not \`POST /createOrder\`. The HTTP method
  already carries the verb.
- Casing is consistent everywhere (pick \`snake_case\` or \`camelCase\` and never mix).
- Types are explicit, including nullability. A field is either always present or documented optional;
  "sometimes null, sometimes missing" is how clients break.
- Enums are closed sets with documented values, and unknown values are handled by tolerant readers
  rather than crashing.
- Units and formats are explicit: \`amount_cents\` not \`amount\`, ISO-8601 timestamps, currency
  codes.

### Design for evolution

You want additive, non-breaking change to be the default: adding an optional field or a new endpoint
must never break an existing consumer. The tolerant-reader pattern (ignore fields you do not
recognize, do not choke on extra data) is what makes that safe on the consumer side. In Protobuf you
never renumber or reuse a field tag; in GraphQL you deprecate a field rather than delete it; in REST
you add fields rather than repurpose them.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "A consumer team depends on your order API and follows the tolerant-reader pattern. Sort each schema change.",
  "buckets": [
    "Breaks consumers",
    "Safe to ship"
  ],
  "items": [
    {
      "label": "Rename 'amount_cents' to 'amount'",
      "bucket": "Breaks consumers",
      "feedback": "A rename is a removal plus an addition. Every reader of 'amount_cents' finds nothing there, tolerant or not."
    },
    {
      "label": "Add an optional 'discount_cents' field",
      "bucket": "Safe to ship",
      "feedback": "Tolerant readers ignore fields they do not recognize, so adding optional fields is the default safe move."
    },
    {
      "label": "A field that is sometimes null and sometimes missing entirely",
      "bucket": "Breaks consumers",
      "feedback": "The classic trap: clients must handle two different absence cases and one of them ships untested. Pick one representation and document it."
    },
    {
      "label": "Add a brand-new endpoint",
      "bucket": "Safe to ship",
      "feedback": "Existing consumers never call it, so it cannot break them."
    },
    {
      "label": "Change 'status' from a string to an object",
      "bucket": "Breaks consumers",
      "feedback": "A type change breaks every parser that expected a string, even a tolerant one. Add a new field instead of repurposing the old one."
    }
  ]
}
\`\`\`

### Enforcement: contract tests in CI

Enforcement is where teams actually get burned. Consumer-driven contract testing (Pact is the common
tool) captures each consumer's real expectations as a contract and replays them against the provider
in CI. If a provider is about to ship a change that violates a consumer's expectation, the build
fails *before* deploy, not at 2am in production. This is the single highest-leverage practice for
teams shipping independent services.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Schema first: one artifact, everything else generated from it",
  "stages": [
    {
      "label": "Schema",
      "note": "OpenAPI, a Protobuf IDL, or GraphQL SDL: the single source of truth"
    },
    {
      "label": "Generate",
      "note": "server stubs, client SDKs, request validation, reference docs"
    },
    {
      "label": "Consumer expectations",
      "note": "each consumer records the fields and behavior it actually relies on"
    },
    {
      "label": "Provider CI",
      "note": "every provider build replays those expectations against the new code"
    },
    {
      "label": "Deploy",
      "note": "a breaking change fails the build here, not at 2am in production"
    }
  ],
  "highlight": [
    "Provider CI"
  ],
  "caption": "The contract cannot drift from the implementation because the implementation is generated from it or validated against it. Coordination between the two teams is not a stage in this chain, which is the point: it does not scale past a handful of services."
}
\`\`\`

**Interview nuance:** when asked "how do you keep two teams' services compatible," the strong answer
is "schema as source of truth plus consumer-driven contract tests in CI," not "we coordinate
releases." Coordination does not scale past a handful of services.

"Does not scale" is worth turning into arithmetic, because the two approaches grow at different
speeds. Coordinated releases mean every pair of services has to agree before anyone ships, and pairs
grow as N x (N - 1) / 2. Contract tests grow as N: each consumer records the expectations it actually
relies on once, and every provider build replays them.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Services on the release train",
    "Pairs that must agree before anyone ships",
    "Contract-test suites CI replays",
    "What the humans do"
  ],
  "rows": [
    [
      "3",
      "3",
      "3",
      "one short thread; coordination genuinely works here"
    ],
    [
      "6",
      "15",
      "6",
      "a weekly release meeting starts to appear"
    ],
    [
      "12",
      "66",
      "12",
      "the meeting is now a job, and it blocks every deploy"
    ],
    [
      "25",
      "300",
      "25",
      "nobody holds 300 agreements in their head; breaks reach production"
    ],
    [
      "60",
      "1,770",
      "60",
      "coordination is not slow here, it is impossible"
    ]
  ],
  "highlightCols": [
    "Pairs that must agree before anyone ships"
  ],
  "caption": "Doubling the services from 6 to 12 barely doubles the CI work and more than quadruples the human agreements. That gap is the whole argument: contract tests move a cost that grows like N squared onto a machine, where it grows like N."
}
\`\`\`

Recap: make a machine-readable schema the source of truth, name and type it for tolerant additive
evolution, and enforce it with consumer-driven contract tests in CI.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two teams ship independent services that talk to each other, deploying many times a day. What actually keeps the provider from breaking the consumer?",
  "options": [
    {
      "label": "Coordinated releases: both teams deploy together",
      "feedback": "Tempting because it feels careful, but coordination does not scale past a handful of services, and in a distributed deploy the two sides are never upgraded at the same instant anyway."
    },
    {
      "label": "The consumer team reads the provider's code before each release",
      "feedback": "Cross-team code review is slow, optional, and misses behavioral expectations. The code is not the contract; the schema is."
    },
    {
      "label": "A shared schema plus contract tests in CI",
      "correct": true,
      "feedback": "Right. A machine-readable schema is the source of truth, so drift cannot happen silently: everything is generated from it or validated against it. Consumer-driven contract tests then replay each consumer's real expectations on every provider build, so a breaking change fails CI before deploy rather than at 2am."
    }
  ],
  "reveal": "Carry this into the design write: name the schema artifact (OpenAPI, Protobuf, or SDL), state that evolution is additive with tolerant readers, and name the CI enforcement that catches the breaks people miss."
}
\`\`\`
`.trim()

const versioningTeach = `
## The best versioning strategy is to rarely need it

Versioning exists to let you change an API without breaking the integrations already depending on it.
The core insight most engineers miss: the best versioning strategy is to need it as rarely as
possible. Most changes should be additive and never trigger a version bump at all.

### What breaks a client and what does not

Adding an optional field, adding an endpoint, adding an enum value that clients already ignore when
unknown: non-breaking. Removing a field, renaming a field, changing a type, tightening validation,
changing default behavior: breaking. If you design for additive change and your clients are tolerant
readers (they ignore unknown fields and do not assume the response is exhaustive), the large majority
of your evolution costs zero version bumps.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Your public API is at /v1 and your clients are tolerant readers. Sort each proposed change.",
  "buckets": [
    "Needs a /v2",
    "Additive, no bump"
  ],
  "items": [
    {
      "label": "Add an optional 'gift_message' field to orders",
      "bucket": "Additive, no bump",
      "feedback": "Tolerant readers ignore unknown fields, so optional additions are the bread and butter of bump-free evolution."
    },
    {
      "label": "Rename 'created' to 'created_at'",
      "bucket": "Needs a /v2",
      "feedback": "A rename removes the old name, so every client reading 'created' breaks. Better still: add the new field alongside and deprecate the old one, avoiding the bump entirely."
    },
    {
      "label": "Add a new refunds endpoint",
      "bucket": "Additive, no bump",
      "feedback": "New endpoints cannot break clients that never call them."
    },
    {
      "label": "Tighten validation to reject addresses you previously accepted",
      "bucket": "Needs a /v2",
      "feedback": "Tempting to treat as a bug fix, but requests that used to succeed now fail. Changing behavior under existing integrations is a true break."
    },
    {
      "label": "Add a new value to the status enum",
      "bucket": "Additive, no bump",
      "feedback": "Safe only because your clients handle unknown enum values as tolerant readers. If they switch exhaustively on the enum, this one bites, so state the assumption."
    }
  ]
}
\`\`\`

### When you genuinely must break

- **URL-path versioning** (\`/v1/orders\`, \`/v2/orders\`). Visible, trivial to route, trivial to
  test with \`curl\`, and easy for developers to reason about. This is the pragmatic default for
  public REST APIs (Stripe and Twilio both expose a visible version in the path).
- **Header or media-type versioning** (\`Accept: application/vnd.acme.v2+json\`). Purer from a REST
  standpoint because the resource URL is stable, but it is invisible in a browser address bar, harder
  to test casually, and easy for a proxy to strip or ignore. GitHub does this, with a dated
  \`X-GitHub-Api-Version\` header.
- **Caller-pinned versioning**, where the version is a value stored against the account rather than
  written into the request at all, usually a date, with a header that overrides it for one call. The
  next section works this one, because its consequences are less obvious than the first two.

Per-paradigm nuance: GraphQL avoids URL versions entirely and evolves field by field, marking old
fields \`@deprecated\` with a reason and adding new ones. gRPC follows Protobuf's field-number rules:
add new fields with new tags, never renumber, mark removed tags \`reserved\`, so old and new binaries
interoperate.

Compatibility runs two directions. **Backward** compatibility: a new server can still serve old
clients. **Forward** compatibility: an old client can tolerate data from a new server (this is
exactly what the tolerant-reader pattern buys you). You want both, because in a distributed deploy
the two sides are never upgraded at the same instant.

### One endpoint, two response shapes

Nothing requires the version to live in the path or in the request. It can be a property of the
caller: each account carries a dated version, set when it integrated, and every request runs against
that date unless a header says otherwise. Same URL, same deployment, two answers:

\`\`\`
# Account A integrated in 2016, so its stored version is 2016-07-06.
GET /v1/charges/ch_123
-> { "id": "ch_123", "amount": 2000, "refunded": true }

# Account B integrated last year, so its stored version is 2024-04-10.
GET /v1/charges/ch_123          # byte-for-byte the same request
-> { "id": "ch_123", "amount": 2000, "refunds": { "total_count": 1, "data": [ ... ] } }

# Either account can override for a single call without changing what it is pinned to:
GET /v1/charges/ch_123
Stripe-Version: 2024-04-10      # a per-request override header
-> the 2024 shape, this once
\`\`\`

The server does not hold two implementations. It holds one current model, plus a translation applied
on the way in and on the way out. Each dated version contributes one small shim, written on the day
of the break:

\`\`\`
# The 2017-08-15 release replaced a boolean with a list. Its shim is this, and nothing else.
down_convert_2016_07_06(charge):        # current internal model -> the older response shape
    charge.refunded = charge.refunds.total_count > 0
    remove charge.refunds

up_convert_2016_07_06(request):         # an older request shape -> current internal model
    if request has refund_amount:
        request.refunds = [{ amount: request.refund_amount }]
\`\`\`

Chain them and one implementation serves a decade. A caller pinned three breaks back is handled by
three functions, applied newest to oldest on the way out:

\`\`\`
request from a 2016-pinned account
  -> up_convert 2016_07_06 -> up_convert 2017_08_15 -> up_convert 2021_02_01   # now current model
  -> business logic runs ONCE, only ever against the current model
  -> down_convert 2021_02_01 -> down_convert 2017_08_15 -> down_convert 2016_07_06
  -> the exact response shape that account was coded against in 2016
\`\`\`

The bill is real: every dated version is a shim you keep and test forever, and the count only grows.
Price both sides before you pick one. Say the API takes two genuine breaks a year for ten years.
Under dated per-account versions that is 20 shims, each maybe 15 lines, so roughly 300 lines that are
written once and never edited again, plus a conversion chain at most 20 deep for your single oldest
account. Under URL versions the same decade is 20 forced migrations, and every one of them lands on
customers who did not schedule it: an integration nobody maintains any more does not migrate, it
breaks. Twenty small functions you own is the cheaper bill, which is why Stripe carries dated versions
rather than a \`/v20\`. What you buy is that an old caller costs a function rather than a fork or a
forced migration.

### Retiring a version is a sequenced migration

Deprecate (announce, document the replacement), warn (return \`Deprecation\` and \`Sunset\` headers,
log usage, email the top callers), then remove only after telemetry shows traffic has drained. A hard
cutover with no warning is how you generate an angry customer incident.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Retiring /v1 after a genuine break",
  "stages": [
    {
      "label": "Ship /v2",
      "note": "it runs beside /v1, so nothing breaks on the day it lands"
    },
    {
      "label": "Deprecate",
      "note": "announce it and document what replaces each changed field"
    },
    {
      "label": "Warn",
      "note": "return the Deprecation and Sunset headers on /v1, log callers, email the top ones"
    },
    {
      "label": "Watch traffic",
      "note": "the gate: remove nothing while telemetry still shows real /v1 callers"
    },
    {
      "label": "Remove /v1",
      "note": "the drained traffic graph decides this, not the calendar"
    }
  ],
  "highlight": [
    "Watch traffic"
  ],
  "caption": "The step teams skip is the fourth one. Announcing a removal date and cutting over on it is the same migration with the evidence removed, and it is how a version retirement turns into a customer incident."
}
\`\`\`

**Interview nuance:** the strongest signal is saying "I would design so most changes are additive and
never bump the version, and only cut /v2 for a true break," then describing the deprecate-warn-remove
sequence. Jumping straight to "put v1 in the URL" misses that versioning is a last resort.

Recap: prefer additive change with tolerant readers so you rarely version, use visible /v1 path
versioning for true public breaks, know that a version can instead be pinned to the caller and served
by a chain of transformers over one current model, and retire old versions with a deprecate then warn
then remove sequence.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You genuinely must break the public orders API. Which rollout avoids the angry-customer incident?",
  "options": [
    {
      "label": "Announce a date, then hard-cut the existing endpoint to the new behavior",
      "feedback": "Tempting because it is simple, but announcements get missed, and a cutover with no telemetry gate is exactly how the incident happens."
    },
    {
      "label": "Ship /v2, then deprecate, warn, and remove /v1",
      "correct": true,
      "feedback": "Right, and each of the three steps does distinct work. Deprecate announces /v2 and documents the replacement. Warn returns 'Deprecation' and 'Sunset' headers on /v1 and emails the top callers, because headers alone get ignored. Remove waits until telemetry shows /v1 traffic has drained. The old version dies when the data says nobody needs it, not when the calendar says so."
    },
    {
      "label": "Keep both versions forever so nothing ever breaks",
      "feedback": "Every live version multiplies test, support, and security surface. Versions need a retirement path or they accumulate without bound."
    }
  ],
  "reveal": "For the design exercise, lead with the posture: most changes should be additive and bump-free with tolerant readers on both sides, /v2 is a last resort for true breaks, and retirement is a sequenced deprecate, warn, remove migration."
}
\`\`\`
`.trim()

const idempotencyRetriesTeach = `
## The two-generals problem in every network call

The problem idempotency solves is the two generals nature of a network call. A client sends "submit
payment," the server processes it, and then the response is lost to a timeout or a dropped
connection. The client does not know whether the charge happened. If it retries naively, you
double-charge. If it gives up, you might drop a real payment. Idempotency lets the client retry
safely and get the *same* result every time.

Start with what HTTP already gives you. \`GET\`, \`PUT\`, and \`DELETE\` are idempotent by
definition: sending them twice leaves the server in the same state as sending them once (\`PUT\` sets
a value; setting it twice is the same value; \`DELETE\` twice still ends deleted). \`POST\` and
\`PATCH\` are not idempotent, because "create" or "add $50" applied twice does two things. Those are
exactly the methods that need explicit help.

### The idempotency key

The client generates a unique key (a UUID) for the logical operation and sends it, typically as an
\`Idempotency-Key\` header. The server, on first receipt, processes the request and stores the *full
response* keyed by that key with a TTL (24 hours is a common window). On any retry with the same key,
the server does not reprocess; it returns the stored response.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A server dedupes payments by storing a boolean 'seen this key' flag. The original request and its retry arrive at the same instant. What happens?",
  "options": [
    {
      "label": "The retry sees the flag and safely gets the same answer",
      "feedback": "That is what the flag was meant to do, but both requests can check the flag before either has set it, so neither sees it. And even without the race, a bare flag has no charge id or status to give back to the retry."
    },
    {
      "label": "Both requests can pass the flag check, both do the work, and you double-charge",
      "correct": true,
      "feedback": "Right. Check-then-set is a race. The fix is to claim the key with a unique-constraint insert (a unique DB row or 'SETNX') before doing any work, so one request wins and the other waits for the winner's stored response."
    },
    {
      "label": "The database serializes them automatically",
      "feedback": "Tempting, but two independent read-then-write sequences are not serialized unless you make them contend on something, which is exactly what the unique-constraint insert provides."
    }
  ]
}
\`\`\`

The subtle, commonly-missed detail: store the response, not just a boolean "seen it" flag. Two things
force this. First, the retry must get the actual result (the charge id, the status), not just "yes."
Second, concurrency: the original request and the retry can arrive at the same instant. You need a
way for the second one to either wait for the first to finish or detect an in-flight operation, so
they converge on one answer instead of both charging. In practice you insert the key into a store
with a unique constraint (a Redis \`SETNX\` or a unique DB row) before doing work; the loser of that
race waits and returns the winner's stored response.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "One lost response, with and without the key",
  "actors": [
    {
      "id": "client",
      "label": "Client"
    },
    {
      "id": "api",
      "label": "Payments API"
    },
    {
      "id": "keys",
      "label": "Idempotency store"
    },
    {
      "id": "psp",
      "label": "Card network"
    }
  ],
  "toggles": [
    {
      "id": "noKey",
      "label": "Client sends no Idempotency-Key",
      "description": "the retry is just another POST"
    }
  ],
  "steps": [
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "POST /charges + key K",
      "when": "!noKey"
    },
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "POST /charges, no key",
      "when": "noKey"
    },
    {
      "from": "api",
      "to": "keys",
      "kind": "request",
      "label": "INSERT K, unique index",
      "when": "!noKey",
      "state": {
        "charges made": "0",
        "key K": "claimed, in flight"
      }
    },
    {
      "from": "api",
      "to": "psp",
      "kind": "request",
      "label": "charge 50 dollars"
    },
    {
      "from": "psp",
      "to": "api",
      "kind": "response",
      "label": "ok, charge ch_1",
      "state": {
        "charges made": "1"
      }
    },
    {
      "from": "api",
      "to": "keys",
      "kind": "request",
      "label": "store the 201 under K",
      "when": "!noKey",
      "state": {
        "charges made": "1",
        "key K": "201 ch_1 stored"
      }
    },
    {
      "from": "api",
      "to": "client",
      "kind": "response",
      "label": "201 ch_1",
      "status": "lost"
    },
    {
      "from": "client",
      "kind": "timer",
      "label": "timeout, no answer",
      "status": "late",
      "predict": {
        "question": "The 201 never arrived. What does the client actually know about the charge?",
        "options": [
          "That it did not happen: no response came back",
          "Nothing: a lost request and a lost response look identical from here",
          "That it happened, since the card network would have rejected it otherwise"
        ]
      }
    },
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "retry, same key K",
      "when": "!noKey"
    },
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "retry, still no key",
      "when": "noKey"
    },
    {
      "from": "api",
      "to": "keys",
      "kind": "request",
      "label": "INSERT K: already exists",
      "when": "!noKey"
    },
    {
      "from": "keys",
      "to": "api",
      "kind": "response",
      "label": "stored 201 ch_1",
      "when": "!noKey"
    },
    {
      "from": "api",
      "to": "client",
      "kind": "response",
      "label": "201 ch_1, replayed",
      "when": "!noKey",
      "state": {
        "charges made": "1",
        "key K": "201 ch_1 stored"
      }
    },
    {
      "from": "api",
      "to": "psp",
      "kind": "request",
      "label": "charge 50 dollars again",
      "when": "noKey",
      "status": "error"
    },
    {
      "from": "psp",
      "to": "api",
      "kind": "response",
      "label": "ok, charge ch_2",
      "when": "noKey",
      "status": "error",
      "state": {
        "charges made": "2, customer billed twice"
      }
    },
    {
      "from": "api",
      "to": "client",
      "kind": "response",
      "label": "201 ch_2",
      "when": "noKey",
      "status": "error"
    }
  ],
  "caption": "The retry is not the bug: the client cannot tell a lost request from a lost response, so it has to retry. What the key buys is that the second POST is answered from the store and never reaches the card network. Watch the 'charges made' row with the toggle on."
}
\`\`\`

### From at-least-once to effectively-once

Networks and queues give you at-least-once delivery: a message can arrive more than once. Idempotency
(deduplication on a key) is what turns at-least-once into effectively-once processing. You cannot get
true exactly-once over an unreliable network; you get at-least-once plus idempotent handling, which
is behaviorally equivalent and is what payment systems actually do.

The same pattern extends beyond synchronous APIs. Webhooks should carry an event id so the receiver
can dedupe redelivered events, and message-queue consumers should dedupe on a key so a redelivered
Kafka or SQS message is processed once.

### Where the redelivery comes from

At-least-once is not something the network does to a queue. It is a consequence of where the consumer
records its progress. A Kafka partition is an append-only sequence with a number per record, nothing
is removed when it is read, and a consumer group stores one number back in the broker: the
**committed offset**, meaning "the next record I still need". A restarted consumer resumes from that
number and from nothing else, so when you commit it decides what a crash costs:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Commit order",
    "Execution sequence on offset 41",
    "Crash before the other step lands",
    "Delivery guarantee"
  ],
  "rows": [
    [
      "Option A: work, then commit",
      "Poll offset 41 -> charge card -> commit offset 42",
      "Committed offset stays 41; restart delivers record 41 again",
      "At-least-once (no loss; duplicates absorbed by dedup)"
    ],
    [
      "Option B: commit, then work",
      "Poll offset 41 -> commit offset 42 -> charge card",
      "Committed offset is already 42; record 41 is never replayed",
      "At-most-once (no duplicates; silent record loss)"
    ]
  ],
  "highlightCols": [
    "Delivery guarantee"
  ],
  "caption": "Where you commit the consumer offset decides which failure mode a crash produces: commit after work and dedupe on an event id so replays stay safe."
}
\`\`\`

No ordering gives you both, because the commit lands in the broker and the side effect lands in the
card processor, and no single write covers the two. So the choice is really which failure you can
absorb, and a handler that dedupes on an event id makes the duplicate free while nothing makes a
silent loss free. That is why "commit after the work" is the default in every consumer worth copying,
and why the dedup key is not optional once you pick it.

**Interview nuance:** interviewers push on the concurrency case. "Store a flag" is the answer that
fails; "store the response behind a unique-constraint insert so concurrent duplicates converge" is
the one that passes.

Recap: give mutating requests a client-generated idempotency key, store the full response behind a
unique constraint with a TTL, and return it on any retry so at-least-once delivery becomes
effectively-once and nobody double-charges; on a log-based queue the committed offset is the progress
marker, so commit after the work and let dedup absorb the replay.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A payments team says their API guarantees exactly-once charging over the public internet. If it really works, what are they actually running?",
  "options": [
    {
      "label": "True exactly-once delivery at the network layer",
      "feedback": "No protocol can promise that: the request, the response, or the ack can always be lost, which is the two-generals problem. Anyone claiming wire-level exactly-once is hiding a retry somewhere."
    },
    {
      "label": "At-least-once delivery plus idempotent handling keyed on an idempotency key",
      "correct": true,
      "feedback": "Right. Retries make delivery at-least-once, and dedupe on the key with a stored full response makes processing effectively-once. Behaviorally that is the exactly-once the customer experiences."
    },
    {
      "label": "At-most-once delivery: never retry, so nothing can duplicate",
      "feedback": "That trades double-charging for silently dropped payments whenever a response is lost. Giving up on retries is not safety, it is a different failure mode."
    }
  ],
  "reveal": "The design-exercise checklist: client-generated key on every mutating request, claim the key with a unique-constraint insert before doing work, store the full response with a TTL, return it on any retry, and dedupe webhooks and queue consumers with the same pattern."
}
\`\`\`
`.trim()

const paginationErrorsTeach = `
## Two boring details where APIs fall over at scale

Two boring-looking API details, pagination and error shape, are where APIs quietly fall over at
scale. Both have a correct answer.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A feed API serves page 5,000 with 'offset=100000&limit=20' on a table whose sort column is indexed. Compared with page 1, that query is:",
  "options": [
    {
      "label": "About the same speed, since the index lets the database jump straight to row 100,000",
      "feedback": "Tempting, but a B-tree index does not know row numbers. To honor the offset, the database walks and discards 100,000 rows first, on every request."
    },
    {
      "label": "Linearly slower, because the database scans and throws away everything before the offset",
      "correct": true,
      "feedback": "Right. Offset is O(n) in depth, and it gets worse: inserts at the top shift every row between page fetches, so users see duplicates or skipped items."
    },
    {
      "label": "Slower only because the sort column needs an index",
      "feedback": "The index already covers the ordering; offset still forces the scan-and-discard walk. The real fix is to seek by position with a cursor rather than count rows."
    }
  ]
}
\`\`\`

### Pagination: offset is the trap

The naive approach is offset/limit: \`?offset=100000&limit=20\`. Two problems. It is O(n) deep: to
return page 5,000 the database must scan and discard the first 100,000 rows, so deep pages get
linearly slower and hammer the DB. And it is unstable under inserts: if a new row is added at the top
between fetching page 1 and page 2, every item shifts down by one, so the user sees a duplicate or
skips a row. On a live feed this is constant.

The fix is cursor (keyset) pagination. Instead of "skip N rows," you say "give me rows after this
position." With an indexed ordering column:

\`\`\`
WHERE (created_at, id) < (:cursor_ts, :cursor_id)
ORDER BY created_at DESC, id DESC
LIMIT 20
\`\`\`

Because the DB seeks directly into the index rather than counting from the start, each page is O(1)
regardless of depth, and because the cursor points at a stable row identity, inserts at the top do
not shift the window. You return an opaque \`next_cursor\` (base64 of the last row's sort key) so the
client cannot fabricate positions and you can change the encoding later. Always enforce a server-side
max page size, and prefer a \`has_more\` boolean over an exact total count, because \`COUNT(*)\` on a
large table is itself an expensive scan.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Page 5,000: offset walks, cursor seeks",
  "frames": [
    {
      "note": "Two ways to ask for page 5000 of the feed. Offset says skip 100000 rows and give me 20; keyset says give me 20 rows after this exact position in the index.",
      "rows": [
        {
          "label": "the ask",
          "cells": [
            {
              "text": "page 5000",
              "state": "active"
            }
          ]
        },
        {
          "label": "offset/limit",
          "cells": [
            {
              "text": "offset=100000",
              "state": "new"
            },
            {
              "text": "limit=20",
              "state": "new"
            }
          ]
        },
        {
          "label": "cursor (keyset)",
          "cells": [
            {
              "text": "(created_at,id) < cursor",
              "state": "new"
            },
            {
              "text": "LIMIT 20",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "The sort column is indexed. How many rows does the database actually touch to serve offset=100000&limit=20?",
        "options": [
          "About 20: the index jumps straight to row 100,000",
          "100,020: it walks and discards 100,000 rows first",
          "Just the B-tree height: a handful of index pages"
        ]
      },
      "note": "A B-tree does not know row numbers. To honor the offset the database walks the index from the start, discarding 100000 rows to return 20. Every fetch of a deep page repeats the walk, and each page deeper is linearly slower.",
      "rows": [
        {
          "label": "index walk",
          "cells": [
            {
              "text": "rows 1-25k",
              "state": "dropped"
            },
            {
              "text": "25k-50k",
              "state": "dropped"
            },
            {
              "text": "50k-75k",
              "state": "dropped"
            },
            {
              "text": "75k-100k",
              "state": "dropped"
            },
            {
              "text": "20 returned",
              "state": "active"
            }
          ]
        },
        {
          "label": "offset/limit",
          "cells": [
            {
              "text": "offset=100000",
              "state": "active"
            },
            {
              "text": "limit=20",
              "state": "normal"
            }
          ]
        }
      ]
    },
    {
      "note": "Offset is also unstable: a new row lands at the top between fetches, every row shifts down, and the next offset page repeats a row the user already saw. On a live feed this happens constantly.",
      "rows": [
        {
          "label": "feed head",
          "cells": [
            {
              "text": "new row",
              "state": "new"
            },
            {
              "text": "was row 1",
              "state": "dim"
            },
            {
              "text": "was row 2",
              "state": "dim"
            }
          ]
        },
        {
          "label": "next offset page",
          "cells": [
            {
              "text": "dup: old row 20",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "The keyset query seeks the index directly: WHERE (created_at, id) < cursor lands on a stable row identity and reads 20 rows forward. No counting, 0 rows discarded, and inserts at the top cannot shift the window.",
      "rows": [
        {
          "label": "index seek",
          "cells": [
            {
              "text": "seek to cursor",
              "state": "active"
            },
            {
              "text": "read 20 fwd",
              "state": "new"
            }
          ]
        },
        {
          "label": "discarded",
          "cells": [
            {
              "text": "0 rows",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "First page or page 5000, the cursor query costs the same. Hand back an opaque next_cursor built from the last row's sort key, cap the page size server-side, and return has_more instead of an expensive COUNT(*).",
      "rows": [
        {
          "label": "offset p5000",
          "cells": [
            {
              "text": "100,020 rows walked",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "cursor p5000",
          "cells": [
            {
              "text": "20 rows read",
              "state": "active"
            }
          ]
        },
        {
          "label": "response",
          "cells": [
            {
              "text": "next_cursor",
              "state": "new"
            },
            {
              "text": "has_more",
              "state": "new"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Keyset pagination is O(1) and stable; offset is O(n) and shifts under inserts. Say it with the SQL."
}
\`\`\`

### Errors: machine-readable and precisely coded

Clients need machine-readable, consistent errors to retry correctly, and humans need enough detail to
debug. The standard shape is RFC 9457 Problem Details (the successor to RFC 7807): a JSON body with
\`type\` (a URI naming the error class), \`title\`, \`status\`, \`detail\`, and \`instance\`, plus a
correlation id so a support ticket maps to a specific log line.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your client library just got an error response. Which errors should it automatically retry with backoff?",
  "options": [
    {
      "label": "All of them, retrying is the safe default",
      "feedback": "It feels robust, but most 4xx mean the request itself is wrong. Retrying a 400 returns the same 400 forever while amplifying load on a possibly struggling service."
    },
    {
      "label": "5xx and 429 only, honoring 'Retry-After' when present",
      "correct": true,
      "feedback": "Right. Server faults and rate limits are transient, so back off and retry. Client-fault 4xx will fail identically on every attempt, so surface them to the caller instead."
    },
    {
      "label": "4xx only, since those responses come back quickly",
      "feedback": "Backwards: fast failure does not mean retryable. A 422 validation error answers instantly and fails on every retry no matter what."
    }
  ]
}
\`\`\`

Status codes must be used precisely, because they drive client retry logic:

- \`400\` malformed request, \`422\` well-formed but semantically invalid (validation).
- \`401\` not authenticated, \`403\` authenticated but not allowed, \`404\` not found.
- \`409\` conflict (for example a version clash or duplicate), \`429\` rate limited.
- \`5xx\` server error.

The critical distinction is retryable versus not. \`5xx\` and \`429\` are retryable (with backoff,
and honor \`Retry-After\` on \`429\`). \`4xx\` other than \`429\` are the client's fault and must not
be blindly retried, because retrying a \`400\` just wastes calls and can amplify load.

**Interview nuance:** two things separate strong answers. Saying "keyset pagination is O(1) and
stable, offset is O(n) and shifts under inserts" (with the SQL), and saying "structured errors so
clients can distinguish retryable 5xx/429 from non-retryable 4xx," plus the warning to never leak
stack traces to clients.

Recap: use opaque cursor/keyset pagination with a bounded page size for O(1) stable paging, and
return RFC 9457 structured errors with precise status codes so clients retry 5xx/429 but not other
4xx.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each API habit by how it behaves once the table is large and the traffic is real.",
  "buckets": [
    "Scales cleanly",
    "Trap at scale"
  ],
  "items": [
    {
      "label": "Offset/limit for arbitrarily deep pages",
      "bucket": "Trap at scale",
      "feedback": "O(n) in depth and unstable under inserts: both failure modes of the naive approach."
    },
    {
      "label": "An opaque 'next_cursor' built from the last row's sort key",
      "bucket": "Scales cleanly",
      "feedback": "Keyset paging seeks the index directly, O(1) at any depth, and the opaque encoding leaves you free to change it later."
    },
    {
      "label": "Returning an exact 'COUNT(*)' total with every page",
      "bucket": "Trap at scale",
      "feedback": "Feels helpful, but counting a large table is itself an expensive scan on every request. Prefer a 'has_more' boolean."
    },
    {
      "label": "A server-side maximum page size",
      "bucket": "Scales cleanly",
      "feedback": "Without a cap, one client asking for a million rows becomes your outage."
    },
    {
      "label": "Clients that blindly retry every 4xx",
      "bucket": "Trap at scale",
      "feedback": "Non-429 4xx fail identically on every attempt, so blind retries only multiply load."
    },
    {
      "label": "RFC 9457 error bodies with a correlation id",
      "bucket": "Scales cleanly",
      "feedback": "Machine-readable errors let clients branch on retryability, and the correlation id turns a support ticket into a specific log line."
    }
  ],
  "reveal": "For the design exercise, state both halves in one breath: cursor pagination with a bounded page size and 'has_more', plus structured errors whose status codes tell clients exactly what to retry."
}
\`\`\`
`.trim()

const realtimeCommsTeach = `
## "Real-time" is a menu, not a single choice

You pick from short-poll, long-poll, SSE, WebSocket, and webhooks by four axes: latency, connection
cost at your fan-out (how many people one update has to reach: 50 in a chat room, 5 million on a
live scoreboard), direction of data flow, and delivery guarantee. Getting this right is mostly
about not paying for a duplex, stateful connection when the workload is one-directional.

![Wire-pattern comparison of five real-time mechanisms: short-polling, long-polling, one-way SSE streams, full-duplex WebSockets, and server-to-server webhooks](/images/learn/system-design/realtime-comms-spectrum.svg)

**Short-polling**: the client re-requests every N seconds. Dead simple and fully stateless (any
server can answer any poll), so it plays nicely with load balancers. The cost is wasted requests
(most polls return nothing) and up to N seconds of latency. It fits low-urgency counters, like an
unread badge that can lag a few seconds.

**Long-polling**: the client makes a request and the server holds it open until there is data or a
timeout, then the client immediately re-requests. This gets you near-real-time latency over plain
HTTP that works through every proxy and firewall. The cost is that each waiting client ties up a
connection and a server-side handler, and you must handle timeouts and reconnects carefully. It is
the universal-compatibility fallback.

**Server-Sent Events (SSE)**: one long-lived HTTP response over which the server streams events
(\`text/event-stream\`). It is purpose-built for one-way server-to-client streaming: notifications,
live feeds, and streaming LLM tokens. It has automatic reconnection and a \`Last-Event-ID\` for
resume built into the browser \`EventSource\` API, and because it is plain HTTP it passes through
proxies and CDNs easily. Limits: there is no client-to-server channel (the client uses normal
requests for that), and on HTTP/1.1 browsers cap concurrent connections per domain (about 6), which
HTTP/2 multiplexing relieves.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Three HTTP-based delivery mechanisms so far. Match each workload to the cheapest one that fits.",
  "buckets": [
    "Short-poll",
    "Long-poll",
    "SSE"
  ],
  "items": [
    {
      "label": "An unread-count badge that can lag a few seconds",
      "bucket": "Short-poll",
      "feedback": "Low urgency tolerates the poll interval, and full statelessness keeps it trivially load-balanced."
    },
    {
      "label": "Near-real-time updates through old proxies that break streaming responses",
      "bucket": "Long-poll",
      "feedback": "Each held request completes as an ordinary HTTP response, which is why long-polling is the universal-compatibility fallback."
    },
    {
      "label": "Streaming LLM tokens to a browser as they generate",
      "bucket": "SSE",
      "feedback": "One-way server-to-client streaming with built-in reconnect and 'Last-Event-ID' resume: exactly what 'EventSource' was built for."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Short-polling against SSE, on the same message",
  "actors": [
    {
      "id": "browser",
      "label": "Browser"
    },
    {
      "id": "server",
      "label": "Server"
    }
  ],
  "toggles": [
    {
      "id": "useSse",
      "label": "Switch to SSE",
      "description": "The server holds one response open and pushes the moment an event exists."
    }
  ],
  "steps": [
    {
      "from": "browser",
      "to": "server",
      "label": "GET /messages?since=42",
      "kind": "request",
      "status": "ok",
      "when": "!useSse",
      "state": {
        "requests sent": "1",
        "messages delivered": "0"
      }
    },
    {
      "from": "server",
      "to": "browser",
      "label": "200 OK, nothing new",
      "kind": "response",
      "status": "ok",
      "when": "!useSse"
    },
    {
      "from": "browser",
      "label": "5 seconds pass",
      "kind": "timer",
      "status": "ok",
      "when": "!useSse"
    },
    {
      "from": "browser",
      "to": "server",
      "label": "GET /messages?since=42",
      "kind": "request",
      "status": "ok",
      "when": "!useSse",
      "state": {
        "requests sent": "2",
        "messages delivered": "0"
      }
    },
    {
      "from": "server",
      "to": "browser",
      "label": "200 OK, nothing new",
      "kind": "response",
      "status": "ok",
      "when": "!useSse"
    },
    {
      "from": "server",
      "label": "message lands 1s after poll",
      "kind": "note",
      "status": "ok",
      "when": "!useSse",
      "state": {
        "waiting on the server": "1 message"
      }
    },
    {
      "from": "browser",
      "label": "4 more seconds of nothing",
      "kind": "timer",
      "status": "late",
      "when": "!useSse"
    },
    {
      "from": "browser",
      "to": "server",
      "label": "GET /messages?since=42",
      "kind": "request",
      "status": "ok",
      "when": "!useSse",
      "state": {
        "requests sent": "3",
        "messages delivered": "0"
      },
      "predict": {
        "question": "The message landed one second after a poll came back empty, and this client polls every 5 seconds. How long does the user wait to see it?",
        "options": [
          "Almost no time: a poll is always in flight",
          "About 4 seconds, until the next scheduled poll",
          "A full 5 seconds, every time, by definition",
          "It depends on how fast the server responds"
        ]
      }
    },
    {
      "from": "server",
      "to": "browser",
      "label": "200 OK, one message at last",
      "kind": "response",
      "status": "late",
      "when": "!useSse",
      "state": {
        "requests sent": "3",
        "empty responses": "2",
        "delay the user felt": "about 4s"
      }
    },
    {
      "from": "browser",
      "to": "server",
      "label": "GET /stream (event-stream)",
      "kind": "request",
      "status": "ok",
      "when": "useSse",
      "state": {
        "requests sent": "1",
        "messages delivered": "0"
      }
    },
    {
      "from": "server",
      "to": "browser",
      "label": "200 OK, held open",
      "kind": "response",
      "status": "ok",
      "when": "useSse"
    },
    {
      "from": "server",
      "label": "message lands",
      "kind": "note",
      "status": "ok",
      "when": "useSse",
      "state": {
        "waiting on the server": "1 message"
      }
    },
    {
      "from": "server",
      "to": "browser",
      "label": "event pushed immediately",
      "kind": "event",
      "status": "ok",
      "when": "useSse",
      "state": {
        "requests sent": "1",
        "empty responses": "0",
        "delay the user felt": "milliseconds"
      }
    }
  ],
  "caption": "Polling faster does not remove the wait, it multiplies the empty requests: the average delay stays at half the interval however short you make it. SSE removes the wait instead of shrinking it, and it does so over plain HTTP, which is why a one-directional feed never needs a duplex connection to feel instant."
}
\`\`\`

### Full-duplex WebSockets and webhooks

**WebSocket**: after an HTTP upgrade you get a full-duplex TCP connection, so both sides can push at
low latency. This is the right tool for genuinely bidirectional, low-latency work: chat, presence,
collaborative editing, multiplayer. The costs are real: the connection is stateful, so scaling across
many server nodes needs sticky sessions or, better, a pub/sub backbone (Redis, NATS, Kafka) so a
message published on node A reaches a user connected to node B. You also own heartbeats (ping/pong)
and reconnect/replay logic yourself.

**Webhooks**: server-to-server HTTP callbacks. This is not browser delivery at all; it is how *your*
server notifies *another* server of an event (Stripe calling your endpoint on \`payment.succeeded\`).
Pair webhooks with retries, HMAC signing, and idempotency, because they will be redelivered.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You need a notifications feed: the server pushes to browsers with sub-second latency, and clients never send data back on that channel. Which mechanism?",
  "options": [
    {
      "label": "WebSocket, it is the real-time tool",
      "feedback": "The famous answer, and it would work, but you would pay for a stateful duplex connection used in one direction only: sticky sessions or a pub/sub backbone, heartbeats, and hand-rolled reconnect logic."
    },
    {
      "label": "SSE",
      "correct": true,
      "feedback": "Right. One-directional flow is exactly SSE's shape: plain HTTP that proxies and CDNs pass through, automatic reconnection with 'Last-Event-ID' resume, and none of the duplex tax."
    },
    {
      "label": "Webhooks",
      "feedback": "Webhooks are server-to-server callbacks. A browser has no public endpoint to receive them, so they cannot deliver to a user's open tab."
    },
    {
      "label": "Short-polling every 10 seconds",
      "feedback": "Simple and stateless, but latency is capped at the poll interval, which fails the sub-second requirement here."
    }
  ]
}
\`\`\`

### Choosing the cheapest mechanism

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "What the flow looks like",
    "Cheapest mechanism that fits",
    "What it costs you"
  ],
  "rows": [
    [
      "One way, low urgency",
      "Short-polling",
      "latency is capped at the poll interval, but every request is stateless and trivially balanced"
    ],
    [
      "One way, near real time",
      "SSE preferred, long-polling as the fallback",
      "one held HTTP response per client; long-polling exists for proxies that break streaming"
    ],
    [
      "Two way, low latency",
      "WebSocket",
      "a stateful duplex connection, so sticky sessions or a pub/sub backbone, plus heartbeats and reconnect logic you own"
    ],
    [
      "Server to server, async",
      "Webhooks",
      "retries, HMAC signing and idempotency, because they will be redelivered"
    ]
  ],
  "highlightCols": [
    "What the flow looks like"
  ],
  "caption": "Pick the row by direction and latency first, then read the cost column before you commit. Reaching for WebSocket on a one-directional feed buys the duplex tax and none of the benefit."
}
\`\`\`

**Interview nuance:** the classic trap is reaching for WebSocket for everything. If the data flow is
one-directional (a notifications feed, LLM tokens), SSE gives you the latency without the
stateful-connection and sticky-session tax. Being able to say that out loud is the signal.

Recap: choose by direction, latency, per-connection cost, and delivery guarantee: short-poll for lazy
counters, long-poll as the universal fallback, SSE for one-way streaming, WebSocket for true duplex,
and webhooks for server-to-server async.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your WebSocket chat now runs on 10 server nodes. A user connected to node A sends a message to a user connected to node B. What makes delivery work?",
  "options": [
    {
      "label": "Sticky sessions on the load balancer",
      "feedback": "Tempting because sticky sessions do matter for keeping one user's connection pinned to a node, but they say nothing about how a message crosses from node A to node B."
    },
    {
      "label": "A pub/sub backbone (Redis, NATS, Kafka) that every node subscribes to",
      "correct": true,
      "feedback": "Right. Node A publishes, node B is subscribed and pushes down its local socket. This is the price of stateful connections, and exactly the cost you skip when a one-way workload uses SSE instead."
    },
    {
      "label": "Nothing extra, HTTP load balancing already routes messages to the right node",
      "feedback": "Load balancers route incoming requests. A message bound for another user's open socket has to travel between nodes, which plain load balancing never does."
    }
  ],
  "reveal": "The menu to carry into the design write: choose by direction, latency, per-connection cost, and delivery guarantee. Short-poll for lazy counters, long-poll as the universal fallback, SSE for one-way streaming, WebSocket for true duplex plus its pub/sub scaling tax, and webhooks for server-to-server with retries, HMAC signing, and dedupe."
}
\`\`\`

**Sources:** [WHATWG Server-Sent Events spec](https://html.spec.whatwg.org/multipage/server-sent-events.html) · [RFC 6455, WebSocket protocol](https://www.rfc-editor.org/rfc/rfc6455.html) · [MDN, using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
`.trim()

const httpSemanticsTeach = `
## HTTP semantics: the quick answer

Use the method's semantics to decide what a client may repeat and what a cache may reuse. **Safe**
means the request asks for no application state change; **idempotent** means repeating the same
request has the same intended final effect; **cacheable** means the method and response rules permit
a cache to reuse the response. They overlap, but they are not synonyms: \`PUT\` is idempotent without
being safe, while a safe method is not automatically cacheable.

| Method | Safe? | Idempotent? | Cacheability to design for | Retry posture |
| --- | --- | --- | --- | --- |
| \`GET\`, \`HEAD\` | Yes | Yes | The normal cache path; use freshness and validators | Automatic retry is generally safe |
| \`PUT\`, \`DELETE\` | No | Yes | Responses are not cacheable | Retry the same request when the operation is intended to be idempotent |
| \`POST\` | No | No by default | Possible only with explicit response caching rules; most caches do not use it | Do not blindly retry; use an idempotency key or reconciliation |
| \`PATCH\` | No | Depends on the patch | Usually not the default cache path | Retry only after the operation is made demonstrably idempotent |

**Interview answer:** retry \`GET\`/safe reads, make \`PUT\` and \`DELETE\` retries conditional on their
documented semantics, and protect order/payment \`POST\` calls with an idempotency key. Cache a fresh
\`GET\` response with \`Cache-Control\`; revalidate it with \`ETag\` and \`If-None-Match\`; protect a
write with \`If-Match\` and return \`412 Precondition Failed\` on a stale version. For a deeper view of
the hop and cache where a request can stop, see [End-to-End Request Lifecycle](/learn/system-design/foundations/sd-l1-request-lifecycle).

### Decades of distributed-systems thinking, already encoded

HTTP already encodes decades of distributed-systems thinking about safety, idempotency, caching, and
concurrency. Using its semantics correctly gets you free caching and safe retries; ignoring them
silently loses data.

### Methods: safe and idempotent mean different things

Safe means the client asks for no state change: \`GET\`, \`HEAD\`, \`OPTIONS\`, and \`TRACE\`.
Logging and other incidental server-side effects may still occur. All safe methods are also
idempotent: repeating them has the same intended effect. \`PUT\` and \`DELETE\` are idempotent too,
but are not safe because they request a change. \`POST\` is neither safe nor idempotent by default, while \`PATCH\` depends on the
operation. This directly drives retry behavior: an intermediary or client can safely repeat an
idempotent request after a network blip, but should not blindly retry a non-idempotent \`POST\`.
Caching is a third axis: HTTP defines caching semantics for \`GET\`, \`HEAD\`, and \`POST\`, but most
implementations primarily cache \`GET\` and \`HEAD\`; a response still needs freshness and other
cache rules. See [idempotency and retries](/learn/system-design/foundations/sd-l1-idempotency-retries)
for the backoff and retry-budget policy around this semantic choice.

### A retry whose outcome is ambiguous

Imagine \`POST /v1/orders\` charges a card and creates an order. The server commits the order, then
the connection drops before the client receives \`201 Created\`. Retrying the POST can charge twice,
even though the client saw an error. Send an idempotency key such as
\`Idempotency-Key: checkout-8f2...\`; the server atomically reserves the key, rejects reuse with a
different payload, and returns the stored result for a completed replay. Concurrent retries must
not run the charge again; the payment provider also needs the same idempotency protection. If the
key is absent, reconcile by looking up the order or
payment before trying again. A retry policy still needs a timeout, backoff, jitter, and a bounded
budget; semantics make a retry safe, not magically successful.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "A network blip cuts the connection before the response arrives, so the client cannot tell whether the server did the work. Sort each call by whether the client can safely fire it again.",
  "buckets": [
    "Safe to auto-retry",
    "Do not blindly retry"
  ],
  "items": [
    {
      "label": "'GET' a document",
      "bucket": "Safe to auto-retry",
      "feedback": "Safe and idempotent: reading twice changes nothing, so clients and intermediaries retry it freely."
    },
    {
      "label": "'PUT' the full updated document",
      "bucket": "Safe to auto-retry",
      "feedback": "It writes, but replaying the same full body lands the same final state. Idempotent does not mean read-only."
    },
    {
      "label": "'DELETE' a document",
      "bucket": "Safe to auto-retry",
      "feedback": "Tempting to treat destructive as unrepeatable, but deleting twice still ends with the document gone. Same final state, so retry is safe."
    },
    {
      "label": "'POST' to create an order",
      "bucket": "Do not blindly retry",
      "feedback": "Each replay can create another order. This is exactly the gap idempotency keys exist to close."
    },
    {
      "label": "'PATCH' that appends an entry to a list",
      "bucket": "Do not blindly retry",
      "feedback": "An append applied twice appends twice, so this 'PATCH' is not idempotent and a blind retry duplicates data."
    }
  ]
}
\`\`\`

Status families are a contract with the client:

- \`2xx\` success: \`200\` OK, \`201\` Created (return a \`Location\` header pointing at the new
  resource), \`204\` No Content.
- \`3xx\`: redirects and, importantly, \`304 Not Modified\` for conditional requests.
- \`4xx\` client error: \`400\`, \`401\`, \`403\`, \`404\`, \`409\` conflict, \`422\` unprocessable,
  \`429\` rate limited. Do not retry these blindly.
- \`5xx\` server error: \`500\`, \`503\`. Retry with backoff.

### Read caching: Cache-Control plus a validator

On a \`GET\` you send \`Cache-Control\` (\`max-age\` for private/browser caches, \`s-maxage\` for
shared/CDN caches, \`no-store\` for sensitive data) plus a validator: an \`ETag\` (an opaque version
hash) or \`Last-Modified\` timestamp. The validator enables the conditional GET: the client sends
\`If-None-Match: <etag>\` (or \`If-Modified-Since\`), and if nothing changed the server returns
\`304 Not Modified\` with no body. That saves bandwidth and origin rendering while keeping the client
current.

### Optimistic concurrency: ETag + If-Match

The same \`ETag\` gives you optimistic concurrency control, which prevents the lost-update problem.
Two editors both \`GET\` a document (ETag \`v5\`). Editor A saves with \`If-Match: v5\`; the server
sees the current version is still \`v5\`, applies the write, and the ETag becomes \`v6\`. Editor B
then saves with \`If-Match: v5\`; the server sees the current version is now \`v6\`, refuses, and
returns \`412 Precondition Failed\`. B is forced to re-read and merge instead of silently clobbering
A's change. This is far cheaper than pessimistic locking and is exactly how you avoid last-write-wins
data loss.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Two editors, one document: ETag and If-Match",
  "actors": [
    {
      "id": "a",
      "label": "Editor A"
    },
    {
      "id": "api",
      "label": "Document API"
    },
    {
      "id": "b",
      "label": "Editor B"
    }
  ],
  "toggles": [
    {
      "id": "noPrecondition",
      "label": "Editor B omits If-Match",
      "description": "B saves with no precondition, so the server has nothing to check."
    }
  ],
  "steps": [
    {
      "from": "a",
      "to": "api",
      "label": "GET /doc",
      "kind": "request",
      "status": "ok",
      "state": {
        "stored version": "v5"
      }
    },
    {
      "from": "api",
      "to": "a",
      "label": "200 OK, ETag v5",
      "kind": "response",
      "status": "ok"
    },
    {
      "from": "b",
      "to": "api",
      "label": "GET /doc",
      "kind": "request",
      "status": "ok"
    },
    {
      "from": "api",
      "to": "b",
      "label": "200 OK, ETag v5",
      "kind": "response",
      "status": "ok",
      "state": {
        "stored version": "v5",
        "A holds": "v5",
        "B holds": "v5"
      }
    },
    {
      "from": "a",
      "to": "api",
      "label": "PUT If-Match v5",
      "kind": "request",
      "status": "ok"
    },
    {
      "from": "api",
      "to": "a",
      "label": "200 OK, now at v6",
      "kind": "response",
      "status": "ok",
      "state": {
        "stored version": "v6",
        "B holds": "v5"
      }
    },
    {
      "from": "b",
      "to": "api",
      "label": "PUT If-Match v5",
      "kind": "request",
      "status": "ok",
      "when": "!noPrecondition"
    },
    {
      "from": "api",
      "to": "b",
      "label": "412 Precondition Failed",
      "kind": "response",
      "status": "error",
      "when": "!noPrecondition",
      "state": {
        "stored version": "v6",
        "A's edit": "intact"
      },
      "predict": {
        "question": "B's write carries 'If-Match: v5', but the stored version moved to v6 a moment ago. What does the server send back?",
        "options": [
          "200 OK, and the server merges the two edits",
          "412 Precondition Failed, so B must re-read and merge",
          "409 Conflict, carrying A's version in the body",
          "204 No Content, because there is nothing new to store"
        ]
      }
    },
    {
      "from": "api",
      "label": "B re-reads v6 and merges",
      "kind": "note",
      "status": "ok",
      "when": "!noPrecondition"
    },
    {
      "from": "b",
      "to": "api",
      "label": "PUT with no If-Match",
      "kind": "request",
      "status": "ok",
      "when": "noPrecondition"
    },
    {
      "from": "api",
      "to": "b",
      "label": "200 OK, now at v7",
      "kind": "response",
      "status": "ok",
      "when": "noPrecondition",
      "state": {
        "stored version": "v7",
        "A's edit": "overwritten"
      }
    },
    {
      "from": "api",
      "label": "A's edit is gone, no error anywhere",
      "kind": "note",
      "status": "error",
      "when": "noPrecondition"
    }
  ],
  "caption": "Version checking is opt-in. Flip the toggle and every status code still reads 200, which is exactly what makes a lost update so expensive: nothing in the logs, the dashboards, or either editor's screen says a change was destroyed."
}
\`\`\`

### When rejecting is the wrong answer

\`If-Match\` works by refusing. That is right when conflicts are rare and wrong when they are the
normal case. Two people typing in the same paragraph mint a new version per keystroke, so a
whole-document check refuses nearly every save:

\`\`\`
document v5 = "Hello world"
A types "," after "Hello"    -> PUT If-Match: v5  -> accepted, the document becomes v6
B types "!" at the end       -> PUT If-Match: v5  -> 412 Precondition Failed
# Nothing about B's edit was incompatible with A's. The version check cannot tell.
\`\`\`

Look at what was thrown away. One insert was at offset 5 and the other at offset 11, so both could
have survived, but a validator compares whole documents and has no way to see that. Once contention
is per keystroke, the answer is to stop exchanging documents and start exchanging operations, then
merge them instead of rejecting them. Two protocol families do this.

**Operational Transformation (OT)** keeps a server that orders operations and rewrites each incoming
operation against the ones already applied:

\`\`\`
both clients start from "Hello world"
A sends  insert(",", pos=5)
B sends  insert("!", pos=11)       # a position computed against the text B could see

server applies A first:            "Hello, world"   # everything past pos 5 shifted right by one
server TRANSFORMS B against A:     insert("!", pos=11) becomes insert("!", pos=12)
server applies the transformed op: "Hello, world!"
# both edits survive, and every client converges on the same string
\`\`\`

The transformation step is the whole idea: an operation's position is meaningful only against the
document state it was written for, so an operation that arrives late gets adjusted for whatever
landed before it.

**CRDTs** reach the same place without a central sequencer. Each character carries an immutable
identifier that sorts between its neighbors, so a position never depends on a count some other edit
can shift:

\`\`\`
"Hello world" as identified characters:  H(0.1) e(0.2) l(0.3) l(0.4) o(0.5) _(0.6) w(0.7) ...
A inserts "," with id 0.55    # between "o" and the space
B inserts "!" with id 0.95    # after the last character
merge = take the union of both sets, sort by id -> "Hello, world!"
# the ids decide the order, so the two replicas can merge in either order and still agree
\`\`\`

Because merging is commutative, replicas that saw the operations in different orders still converge,
which is what lets a CRDT work offline and peer to peer. The price is metadata: every character
carries an id, and a deleted character leaves a tombstone so a concurrent insert beside it still
lands in the right place.

Either way, the unit of exchange is now a keystroke-sized operation rather than a document, so these
protocols ride a persistent connection (typically a WebSocket) instead of one PUT per save.

Content negotiation completes the picture: honor \`Accept\` and \`Accept-Language\`, and set
\`Vary: Accept, Accept-Encoding\` on responses so a shared cache does not serve a JSON body to a
client that asked for XML, or a Brotli body to a client that cannot decode it.

**Interview nuance:** the two high-signal moves are (1) tying method idempotency to retry safety, and
(2) describing ETag + If-Match -> 412 as optimistic concurrency to prevent lost updates. Saying
"return 200 and last-write-wins" is the wrong turn interviewers listen for.

Recap: use safe/idempotent method semantics to drive retry and caching, add Cache-Control plus ETag
for cheap conditional GETs (304), use ETag + If-Match -> 412 for optimistic concurrency that prevents
lost updates, and know that once contention is per keystroke the merge-based families (OT and CRDTs)
replace the version check rather than tuning it.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two editors both fetch a document at version 'v5'. Editor A saves a change; moments later Editor B saves an edit still based on 'v5'. Your API returns '200 OK' to both and applies each write as it arrives. What happened to A's change?",
  "options": [
    {
      "label": "Nothing bad, the server merged both edits",
      "feedback": "Tempting, but plain HTTP has no merge step. The server simply stored whichever body arrived last."
    },
    {
      "label": "B's write silently overwrote it: a lost update",
      "correct": true,
      "feedback": "Right. Last-write-wins destroyed A's edit with no error anywhere. ETag plus 'If-Match' turns this silent loss into an explicit '412 Precondition Failed' that forces B to re-read and merge."
    },
    {
      "label": "The server rejected B because the version had moved on",
      "feedback": "Only if B sent 'If-Match: v5' and the server checked it. Version checking is opt-in; an API that answers '200' to everything checked nothing."
    }
  ],
  "reveal": "This bug is the whole lesson in one scene: method semantics decide what is retryable and cacheable, 'Cache-Control' plus an ETag makes reads cheap via '304 Not Modified', and the same ETag with 'If-Match' gives optimistic concurrency. In the design exercise, have every read return an ETag, require 'If-Match' on every update, and name '412' as the conflict signal."
}
\`\`\`

**Sources:** [RFC 9110, HTTP semantics](https://www.rfc-editor.org/rfc/rfc9110.html) · [RFC 9111, HTTP caching](https://www.rfc-editor.org/rfc/rfc9111.html) · [MDN, Cache-Control header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)
`.trim()

const serializationCompressionTeach = `
## A CPU-versus-bytes trade, decided by your bottleneck

Serialization and compression are a CPU-versus-bytes trade, and the right answer depends entirely on
where your bottleneck is: bandwidth (mobile, cross-region, metered) or CPU (very high QPS internal
traffic). You also have to keep schemas evolvable when producers and consumers deploy independently.

### Serialization formats

- **JSON**: human-readable, self-describing, universal, debuggable in a browser. But verbose (field
  names repeat on every object) and comparatively slow to parse. It is the correct default for public
  APIs where developer ergonomics and debuggability beat raw efficiency.
- **Protobuf**: compact binary driven by an IDL, fast to encode/decode, with generated types. Fields
  are tagged by number, not name, so payloads are small. Ideal for internal high-QPS RPC (it pairs
  with gRPC).
- **Avro**: the schema is registered centrally or travels with the data (in the file header), which
  makes it strong for data pipelines and Kafka, where a schema registry lets producers and consumers
  evolve independently.
- **Thrift**: RPC plus serialization from one IDL, similar niche to Protobuf, common in older
  Facebook-lineage stacks.

### Compression, negotiated via Accept-Encoding

- **gzip**: universal and cheap, the safe default.
- **Brotli**: better ratio than gzip, especially on text over HTTPS to browsers.
- **zstd**: excellent ratio and speed with tunable levels, great for internal transfer where you
  control both ends.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your API serves two payloads: a 200-byte JSON health status and a 4 MB JPEG. A teammate proposes turning on gzip for every response. What is the actual effect?",
  "options": [
    {
      "label": "Both shrink, so it is a pure win",
      "feedback": "Tempting, because compression usually helps, but these two payloads are precisely the cases where it does not."
    },
    {
      "label": "The JSON shrinks meaningfully, the JPEG barely changes",
      "feedback": "Half right: JPEG is already compressed, so gzip just burns CPU. But 200 bytes has almost nothing to squeeze either; the CPU and framing overhead can exceed the bytes saved."
    },
    {
      "label": "Neither payload is worth compressing",
      "correct": true,
      "feedback": "Right. Tiny payloads cost more CPU and latency than the bytes they save, and already-compressed media does not shrink again. Set a size threshold and skip media types that are already compressed."
    }
  ]
}
\`\`\`

The tradeoff to state explicitly: compression and binary encoding cut bytes but add CPU, and
aggressive compression can add tail latency on large responses (the compressor has to run before the
first byte goes out). So set a payload-size threshold below which you do not compress (compressing a
200-byte response is a net loss), and do not double-compress already-compressed data (images, video).

\`\`\`cswidget
{
  "type": "calc",
  "title": "Does compressing this response actually buy anything",
  "predictPrompt": {
    "question": "A 200-byte JSON health response goes out 5,000 times a second, and gzip shrinks that text about 4x. How many TCP segments does compressing it save?",
    "options": [
      "About three quarters of them",
      "Roughly one in four",
      "None: it fits in a single segment either way",
      "It depends on the client"
    ]
  },
  "workedExample": "At the initial values, a 200-byte JSON body compressed about 4x, the wire body is 50 bytes. A TCP segment carries about 1460 bytes, so both the 200-byte and the 50-byte version travel in exactly one segment: segments saved is 0, and the response arrives after the same number of round trips it always did. Meanwhile the compressor runs on all 5,000 requests per second, roughly 0.022 ms each, which is about 0.11 of a CPU core burned to change nothing. Now drag the payload up toward a megabyte and watch segments saved climb, then switch the content to an already-compressed JPEG and watch it collapse back to zero.",
  "inputs": [
    {
      "kind": "slider",
      "id": "payload_bytes",
      "label": "Uncompressed response size",
      "min": 100,
      "max": 5000000,
      "scale": "log",
      "initial": 200,
      "unit": "bytes"
    },
    {
      "kind": "select",
      "id": "ratio",
      "label": "What the body actually is",
      "options": [
        {
          "label": "JSON or HTML text (about 4x)",
          "value": 4
        },
        {
          "label": "Repetitive log lines (about 8x)",
          "value": 8
        },
        {
          "label": "Already-compressed JPEG, MP4 or ZIP (about 1x)",
          "value": 1
        }
      ],
      "initial": 0
    },
    {
      "kind": "slider",
      "id": "qps",
      "label": "Requests per second",
      "min": 10,
      "max": 100000,
      "scale": "log",
      "initial": 5000,
      "unit": "QPS"
    }
  ],
  "outputs": [
    {
      "id": "wire_bytes",
      "label": "Bytes actually put on the wire",
      "expr": "payload_bytes / ratio",
      "format": "bytes"
    },
    {
      "id": "segments_raw",
      "label": "TCP segments uncompressed (about 1460 bytes each)",
      "expr": "ceil(payload_bytes / 1460)",
      "format": "number"
    },
    {
      "id": "segments_saved",
      "label": "TCP segments the compression saves",
      "expr": "segments_raw - ceil(wire_bytes / 1460)",
      "format": "number",
      "sparkline": {
        "over": "payload_bytes"
      }
    },
    {
      "id": "cores_burned",
      "label": "CPU cores spent compressing",
      "expr": "(0.02 + payload_bytes / 100000) * qps / 1000",
      "format": "number",
      "unit": "cores"
    },
    {
      "id": "bandwidth_saved",
      "label": "Bandwidth saved every second",
      "expr": "(payload_bytes - wire_bytes) * qps",
      "format": "bytes",
      "unit": "per second"
    }
  ],
  "caption": "Compression pays in segments and in bandwidth, not in percentages. Below one segment there is no round trip to remove, so the percentage saved looks great and the user feels nothing, while the CPU column keeps climbing with traffic."
}
\`\`\`

### Schema evolution: the part people forget

Protobuf, Avro, and Thrift all support forward and backward compatibility if you follow the rules:
add only optional/new fields, and never reuse or renumber a field tag (mark removed tags
\`reserved\`). That is what lets a new producer and an old consumer coexist during a rolling deploy.
JSON has no built-in schema, so it relies on the tolerant-reader discipline: consumers ignore unknown
fields and tolerate missing optional ones.

A rule is worth what enforces it, and on a stream the enforcement point is a **schema registry**.
Every schema is registered before anything writes with it, each topic carries a compatibility mode,
and a registration that would violate that mode is refused. The modes are named for the direction
they protect: BACKWARD means a new schema can still read data written by the old one, FORWARD is the
reverse, FULL demands both. Under BACKWARD specifically, a field may be removed only if it was
optional or carried a default value, and a field may be added only if it carries a default, which is
why dropping the bare \`total_cents: long\` below is refused while the \`currency\` addition with a
default is accepted.

\`\`\`
# topic "orders" is set to BACKWARD
POST /subjects/orders-value/versions
  fields: [ id: string, total_cents: long ]
-> 200 OK, registered as version 4

# now try to drop a field that has no default
POST /subjects/orders-value/versions
  fields: [ id: string ]
-> 409 Conflict, incompatible with version 4 under BACKWARD

# adding a field WITH A DEFAULT is fine: an old record just supplies the default
POST /subjects/orders-value/versions
  fields: [ id: string, total_cents: long, currency: string = "USD" ]
-> 200 OK, registered as version 5
\`\`\`

The check runs at registration time, which is the entire value: the break is refused in a deploy
pipeline instead of being discovered when a consumer crashes on a message that is already durable in
the log and about to be replayed.

At read time the message carries no field names at all, only the id of the schema it was written
with:

\`\`\`
on the wire:   [magic byte][schema id = 5][encoded body]

consumer is still running READER schema v4
1. read schema id 5 out of the message
2. fetch WRITER schema v5 from the registry (once, then cached)
3. resolve writer v5 against reader v4: "currency" is unknown to the reader, so it is skipped
   -> the consumer decodes the fields it knows about and keeps running
\`\`\`

That resolution step, writer schema against reader schema, is what lets producers and consumers
deploy on their own schedules. The consumer is not inferring anything from field names, it is being
told exactly what the bytes were written as.

Putting it together with content negotiation: a public API defaults to JSON, honors
\`Accept-Encoding\` to pick Brotli for browsers, and sets \`Vary: Accept-Encoding\` so a shared cache
does not hand a Brotli body to a client that only speaks gzip. An internal mesh uses Protobuf with
zstd because both ends are controlled and CPU/bytes dominate.

**Interview nuance:** the trap is "Protobuf everywhere because it is faster." On a public browser API
the network savings are usually tiny relative to the developer and debugging cost, and you lose
\`curl\`-ability. The senior move is to locate the bottleneck first (bandwidth vs CPU) and choose per
surface.

Recap: choose format and codec by bottleneck (JSON+Brotli for public/bandwidth, Protobuf+zstd for
internal/CPU), never compress tiny or already-compressed payloads, keep schemas evolvable by adding
optional fields and never reusing field tags, and put a registry with a per-topic compatibility mode
in front of a stream so a breaking schema is refused at registration rather than at 3am.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Mid rolling deploy, half your fleet runs new code and half runs old. A teammate deleted a Protobuf field last month and today reuses its tag number, 7, for a new field with a different type and meaning. What do the old consumers do with new messages?",
  "options": [
    {
      "label": "Fail loudly with a schema mismatch error",
      "feedback": "Tempting, but Protobuf has no runtime schema handshake to catch this. Tags are just numbers on the wire, so nothing detects the reuse."
    },
    {
      "label": "Ignore field 7 because they do not recognize the new name",
      "feedback": "Field names never travel on the wire; only tag numbers do. Old consumers still recognize tag 7 and read it as the deleted field."
    },
    {
      "label": "Silently decode the new data as the old field, corrupting values",
      "correct": true,
      "feedback": "Right. The wire carries only tag numbers, so old readers interpret the new field's bytes as the old one. That is why removed tags get marked 'reserved' and evolution means adding optional fields only."
    }
  ],
  "reveal": "Pulling the lesson together: choose format and codec by bottleneck (JSON plus Brotli where developers and browser bandwidth matter, Protobuf plus zstd on internal high-QPS paths), skip compressing tiny or already-compressed payloads, and protect rolling deploys by adding only optional fields and never reusing a tag. The design exercise asks you to defend exactly these choices, surface by surface."
}
\`\`\`
`.trim()

const loadBalancingTeach = `
## Scale out, not up, and notice when a node dies

A load balancer is the primitive that lets you scale out instead of up. Once one machine cannot serve
your traffic, you run N identical machines and put a load balancer in front to spread requests across
them. Everything else in this lesson is about doing that spreading correctly and about noticing when
one of those N machines is dead.

![Load balancer routing requests across healthy stateless servers while draining an unhealthy node](/images/learn/system-design/load-balancer-traffic.jpg)

### The layer

An **L4 (transport) load balancer** works at the TCP/UDP level. It sees IP addresses and ports, not
HTTP. It picks a backend, forwards packets, and stays out of the way. Because it never parses the
request body or terminates TLS, it is extremely fast and cheap per connection, and it is
content-blind: it cannot route \`/api/*\` to one pool and \`/images/*\` to another. AWS NLB and IPVS
are L4. An **L7 (application) load balancer** terminates the connection, reads the HTTP request, and
can route on host, path, header, or cookie. It usually terminates TLS, can retry failed requests,
inject headers, and do sticky routing. AWS ALB, Nginx, Envoy, and HAProxy in HTTP mode are L7. The
cost is CPU and latency: it does real work per request. Rule of thumb: use L7 when you need
HTTP-aware routing, TLS termination, or per-request features, and L4 when you need raw throughput or
non-HTTP protocols.

**Interview nuance:** Interviewers love to ask "L4 or L7 and why," then probe TLS. The clean answer:
L7 terminates TLS at the edge so backends speak plain HTTP inside the trusted network (or re-encrypt
for zero-trust); L4 passes TLS straight through, so the backend does the handshake and the LB never
sees plaintext.

Where TLS ends is the whole difference, and every other row follows from it:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Property", "L4 (transport)", "L7 (application)"],
  "rows": [
    ["TLS", "passes straight through; the LB never sees plaintext", "terminates at the edge"],
    ["Can see", "IP and port only", "host, path, headers, cookies, body"],
    ["Route /api/* to its own pool", "no", "yes"],
    ["Retries, sticky sessions, header injection", "no", "yes"],
    ["Cost per request", "minimal; it forwards packets", "real CPU; it parses every request"],
    ["Protocols", "any TCP or UDP", "HTTP and HTTPS"],
    ["Examples", "AWS NLB, IPVS", "AWS ALB, Nginx, Envoy, HAProxy"]
  ],
  "highlightCols": ["Property"],
  "caption": "Read the first row and the rest is derivable. Every L7 capability follows from decrypting at the edge, and every L4 limitation follows from not decrypting. Answer the TLS question and the L4-or-L7 answer falls out of it."
}
\`\`\`

### Choosing a layer in practice

One question settles most cases: does anything about where the request goes depend on what is inside
it? If yes, the balancer has to read the request, and that means L7. If no, take L4 and keep the CPU.
Three concrete shapes:

- **Multi-tenant SaaS routing on the \`Host\` header to per-tenant pools: L7.** The tenant is in the
  request, so the balancer cannot pick a backend without decrypting and parsing. It terminates TLS at
  the edge to do that, which also means certificate rotation happens in one place instead of on every
  backend.
- **A Postgres connection pool, a UDP game protocol, or an MQTT broker: L4.** There is no HTTP to
  parse and the payload is not the balancer's business. TLS passes straight through, the backend does
  the handshake, and the balancer never holds a private key.
- **HTTP traffic that a compliance rule says no intermediary may decrypt: L4 passthrough anyway.**
  The requirement is about who is allowed to read the bytes, and that is the exact row the layer
  choice turns on. You give up path routing to keep the guarantee.

Production frequently refuses the either/or and runs both: a content-blind L4 tier at the edge
absorbing connections in front of an L7 fleet that does the routing. That two-tier stack is the
subject of
[a dedicated lesson on running a two-tier edge: connection handling and TLS termination at scale](/learn/system-design/scaling-compute/sd-l4-lb-l4-l7).
Here, pick the single layer the requirement forces and say what it costs you.

### The algorithm

**Round robin** rotates evenly and is fine when every request costs about the same. **Least
connections** sends the next request to the backend with the fewest in-flight connections, which is
the right default when request durations vary a lot (some calls take 2 ms, some take 2 s), because it
naturally avoids piling long requests onto one node. **Weighted** variants let a bigger box take more
traffic. **Consistent hashing** pins a given key (user id, cache key) to the same backend so you get
cache affinity with minimal reshuffling when the pool changes.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Round robin vs least connections",
  "actors": [
    {
      "id": "client",
      "label": "Client"
    },
    {
      "id": "lb",
      "label": "Load balancer"
    },
    {
      "id": "s1",
      "label": "Server 1"
    },
    {
      "id": "s2",
      "label": "Server 2"
    }
  ],
  "toggles": [
    {
      "id": "leastConn",
      "label": "Least connections",
      "description": "Send each new request to the server with the fewest in-flight connections instead of rotating round robin."
    }
  ],
  "steps": [
    {
      "from": "client",
      "to": "lb",
      "label": "request A (a 2 s search)",
      "kind": "request",
      "status": "ok"
    },
    {
      "from": "lb",
      "to": "s1",
      "label": "send A to server 1",
      "kind": "request",
      "status": "ok",
      "state": {
        "s1 in-flight": "1",
        "s2 in-flight": "0"
      }
    },
    {
      "from": "client",
      "to": "lb",
      "label": "request B (a 2 ms read)",
      "kind": "request",
      "status": "ok"
    },
    {
      "from": "lb",
      "to": "s2",
      "label": "next in rotation: server 2",
      "kind": "request",
      "status": "ok",
      "state": {
        "s1 in-flight": "1",
        "s2 in-flight": "1"
      }
    },
    {
      "from": "s2",
      "to": "lb",
      "label": "B done in 2 ms",
      "kind": "response",
      "status": "ok",
      "state": {
        "s1 in-flight": "1",
        "s2 in-flight": "0"
      }
    },
    {
      "from": "client",
      "to": "lb",
      "label": "request C arrives",
      "kind": "request",
      "status": "ok",
      "predict": {
        "question": "Server 1 is still mid-search with A. Which server gets request C?",
        "options": [
          "Server 1: round robin says it is next in rotation",
          "Server 2: least connections sees it is idle"
        ]
      }
    },
    {
      "from": "lb",
      "to": "s1",
      "label": "rotation says server 1 again",
      "kind": "request",
      "status": "ok",
      "when": "!leastConn",
      "state": {
        "s1 in-flight": "2",
        "s2 in-flight": "0"
      }
    },
    {
      "from": "s1",
      "to": "lb",
      "label": "A finally done after 2 s",
      "kind": "response",
      "status": "late",
      "when": "!leastConn",
      "state": {
        "s1 in-flight": "1",
        "s2 in-flight": "0"
      }
    },
    {
      "from": "s1",
      "to": "lb",
      "label": "C late: queued behind A",
      "kind": "response",
      "status": "late",
      "when": "!leastConn",
      "state": {
        "s1 in-flight": "0",
        "s2 in-flight": "0"
      }
    },
    {
      "from": "lb",
      "to": "s2",
      "label": "fewest in-flight: server 2",
      "kind": "request",
      "status": "ok",
      "when": "leastConn",
      "state": {
        "s1 in-flight": "1",
        "s2 in-flight": "1"
      }
    },
    {
      "from": "s2",
      "to": "lb",
      "label": "C done in 2 ms",
      "kind": "response",
      "status": "ok",
      "when": "leastConn",
      "state": {
        "s1 in-flight": "1",
        "s2 in-flight": "0"
      }
    },
    {
      "from": "lb",
      "label": "long A never piled onto C",
      "kind": "note",
      "status": "ok",
      "when": "leastConn"
    }
  ],
  "caption": "Round robin rotates evenly, so a node still busy with a 2 s search gets its turn anyway and fast requests queue behind it. Least connections tracks in-flight work and steers request C to the idle server 2."
}
\`\`\`

### Failure detection and draining

**Active health checks** have the LB probe each backend on a schedule (\`GET /healthz\` every few
seconds); miss a threshold of probes and the node is marked down and pulled from rotation. **Passive
health checks** watch real traffic: if a backend returns errors or times out, eject it. You want
both. When you deploy, you do not want to kill in-flight requests, so you use **connection
draining**: the LB stops sending new requests to a node, waits for existing ones to finish (up to a
timeout), then removes it. Pair that with graceful shutdown in the app (stop accepting, finish work,
exit).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You keep login sessions in each app server's memory and enable sticky sessions so the LB pins every user to one node. That node dies. What happens to its pinned users?",
  "options": [
    {
      "label": "The LB re-pins them to a healthy node and they continue seamlessly",
      "feedback": "The LB does re-route their traffic, but the sessions lived only in the dead node's memory. Re-pinning cannot recover state that no longer exists."
    },
    {
      "label": "They are all logged out and lose their in-flight state",
      "correct": true,
      "feedback": "Right. Stickiness let state hide on one machine, so that machine's death takes every pinned user down with it. Stateless services with sessions in Redis let any node serve any user."
    },
    {
      "label": "Nothing visible, health checks catch the node before users notice",
      "feedback": "Tempting, health checks do pull the node from rotation quickly, but they only stop new traffic. They cannot resurrect session data that died with the node."
    }
  ]
}
\`\`\`

Two traps. First, prefer **stateless** services so any node can serve any request; sticky sessions
(pinning a user to one node) are a crutch that breaks when that node dies and complicates deploys.
Push session state to Redis instead. Second, the load balancer itself is a **single point of
failure**. One LB in front of ten app servers just moves the SPOF up a layer. Run it redundant:
active-active pairs, or an anycast VIP fronting multiple LBs, with health-checked failover.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "A balancer tier with no single point of failure",
  "reveal": "all",
  "nodes": [
    {
      "id": "vip",
      "label": "Anycast VIP fronting redundant LBs",
      "kind": "lb"
    },
    {
      "id": "lb",
      "label": "L7 load balancer (TLS terminate, path routing, least-connections)",
      "kind": "lb"
    },
    {
      "id": "app1",
      "label": "app-1 (stateless)",
      "kind": "service"
    },
    {
      "id": "app2",
      "label": "app-2 (stateless)",
      "kind": "service"
    },
    {
      "id": "app3",
      "label": "app-3 (stateless)",
      "kind": "service"
    },
    {
      "id": "redis",
      "label": "Redis (session state)",
      "kind": "cache"
    }
  ],
  "edges": [
    {
      "from": "vip",
      "to": "lb",
      "kind": "sync",
      "label": "health-checked failover"
    },
    {
      "from": "lb",
      "to": "app1",
      "kind": "sync"
    },
    {
      "from": "lb",
      "to": "app2",
      "kind": "sync"
    },
    {
      "from": "lb",
      "to": "app3",
      "kind": "sync"
    },
    {
      "from": "app1",
      "to": "redis",
      "kind": "sync"
    },
    {
      "from": "app2",
      "to": "redis",
      "kind": "sync"
    },
    {
      "from": "app3",
      "to": "redis",
      "kind": "sync"
    }
  ],
  "caption": "The balancer probes GET /healthz every 3s and drains connections on deploy, so a dead node leaves rotation without killing in-flight requests. Sessions live in Redis rather than in an app node's memory, which is what lets any node serve any user and makes stickiness unnecessary."
}
\`\`\`

### Interview follow-ups

**"What is the difference between a load balancer and a reverse proxy?"** They overlap, and the
framing differs. A reverse proxy is defined by fronting backends and doing work on their behalf: TLS,
caching, compression, buffering slow clients. Load balancing is one feature such a proxy may have.
Every L7 load balancer is a reverse proxy, because it terminates the client connection and opens its
own to the backend. An L4 balancer usually is not: it forwards or NATs packets without parsing the
request, though a proxying L4 mode (HAProxy in TCP mode, an NLB terminating TLS) does terminate the
TCP connection. The proxy side of that is
[reverse proxies and the API gateway](/learn/system-design/foundations/sd-l1-reverse-proxy-gateway).

**"Why not just use DNS round robin?"** Because DNS hands out an address at resolution time and then
has no idea what happens next. Resolvers and clients cache records past the TTL, so a dead node keeps
receiving traffic until those caches expire, and the protocol has no health check to pull it. DNS is a
useful coarse first hop that steers a client toward a region or a balancer tier, not a replacement for
one.

**"What does your health check actually check?"** Readiness, not just liveness. A probe that only
proves the process is running keeps a node in rotation after its database pool is exhausted, so
\`/healthz\` should touch the dependencies the request path needs. The counterweight is that a check
which fails whenever a shared downstream is slow can pull an entire healthy fleet out of rotation at
once, so keep the check cheap and scoped to what this node itself requires to serve.

**"How do you balance across regions rather than instances?"** That is a different tool at a
different layer. An anycast VIP or a DNS-based global traffic manager picks the region, and the
balancer inside that region picks the instance. Saying "the load balancer handles it" without naming
which of the two you mean is the answer interviewers probe.

Recap: Pick L4 for raw speed or L7 for HTTP-aware routing and TLS, use least-connections when
durations vary, combine active and passive health checks with connection draining, keep services
stateless, and never leave the LB itself un-replicated.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You are picking the balancer tier for a new system. Sort each requirement by the layer it forces you toward.",
  "buckets": [
    "L4 load balancer",
    "L7 load balancer"
  ],
  "items": [
    {
      "label": "Terminate TLS at the edge and route '/api' and '/images' to different pools",
      "bucket": "L7 load balancer",
      "feedback": "Path routing and TLS termination require reading the HTTP request, which only L7 does."
    },
    {
      "label": "Raw packet throughput for a non-HTTP game protocol",
      "bucket": "L4 load balancer",
      "feedback": "L4 forwards TCP/UDP without parsing anything, so it is the fast, cheap, content-blind choice, and the only one that handles non-HTTP traffic."
    },
    {
      "label": "Transparently retry a failed request and inject a tracing header",
      "bucket": "L7 load balancer",
      "feedback": "Per-request features mean the balancer must understand and buffer requests, which is L7 work that costs CPU per request."
    },
    {
      "label": "Pass TLS straight through so the backend does the handshake and the balancer never sees plaintext",
      "bucket": "L4 load balancer",
      "feedback": "Tempting to call TLS an L7 topic, but passthrough is the L4 mode: the encrypted stream flows to the backend untouched."
    }
  ],
  "reveal": "Layer choice is the first decision in the design exercise. After it: least-connections when request durations vary, active plus passive health checks with connection draining on deploys, stateless nodes with session state in Redis, and a redundant balancer tier, because one LB in front of ten servers just moves the single point of failure up a layer."
}
\`\`\`
`.trim()

const reverseProxyGatewayTeach = `
## Cross-cutting concerns live once, at the door

As soon as you have more than a couple of services, you face a question: where do the concerns that
*every* request needs (TLS, auth, rate limiting, routing) actually live? The wrong answer is "in
every service," because then you reimplement auth twelve times and update it twelve times. The edge
tier exists to handle cross-cutting concerns once, in front of everything.

### Reverse proxy, then API gateway

The **reverse proxy** sits in front of your backends and forwards client requests to them. Its jobs
are infrastructural: TLS termination, request routing, connection buffering (absorbing slow clients
so backends are not tied up), response compression (gzip/brotli), and static asset serving. Nginx and
Envoy are the canonical examples. A reverse proxy is content-aware (L7) but does not know about
*your* business or *your* users.

An **API gateway** is a reverse proxy that also owns application-edge policy. On top of routing and
TLS it does: **authentication and authorization** (validate the JWT or session, reject anonymous
calls before they reach a service), **rate limiting and quotas** (each API key gets a bucket of
tokens that refills at its allowed rate, a request spends one token, and a request arriving at an
empty bucket is refused), **request and response transformation** (rewrite headers, translate
protocols), and sometimes
**aggregation** (fan one client call out to several services and merge). Kong, AWS API Gateway,
Apigee, and Envoy-plus-control-plane are typical. The value is that a request is authenticated,
rate-limited, and validated once at the door, so internal services can trust it and stay focused on
business logic.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Your gateway authenticates every request before it reaches a service. A teammate now wants to move more logic to the edge since everything flows through it anyway. Sort each concern into where it belongs.",
  "buckets": [
    "Gateway work",
    "Service work"
  ],
  "items": [
    {
      "label": "Validate the JWT and reject anonymous calls",
      "bucket": "Gateway work",
      "feedback": "Token validation is cross-cutting and request-shaped: every request needs the identical treatment, so do it once at the door."
    },
    {
      "label": "Decide whether this user may edit this specific document",
      "bucket": "Service work",
      "feedback": "Tempting to bundle with auth at the edge, but fine-grained authorization needs domain data (owners, roles, sharing state) that the gateway should not own."
    },
    {
      "label": "Enforce per-API-key rate limits",
      "bucket": "Gateway work",
      "feedback": "Quota enforcement is generic edge policy with the same shape for every service behind it."
    },
    {
      "label": "Apply pricing and discount rules to an order",
      "bucket": "Service work",
      "feedback": "Pricing is pure business logic. Parking it at the gateway is the first step toward a gateway that every team must coordinate on."
    },
    {
      "label": "Check that an order total matches its line items",
      "bucket": "Service work",
      "feedback": "Domain validation depends on business meaning, not request shape, so it lives in the owning service."
    }
  ]
}
\`\`\`

**Interview nuance:** The classic follow-up is "what belongs at the gateway versus in the service."
The line: put *cross-cutting, request-shaped* concerns at the gateway (authn, coarse authz, rate
limits, TLS, routing, WAF). Keep *business* concerns in the service (domain validation, fine-grained
authorization like "can this user edit this specific document," pricing rules). Auth token
*validation* is edge work; deciding *what this user may do to this resource* is service work.

### Where you set the limit is the whole trade-off

"Rate limiting" sounds like a switch you turn on. It is a number, and picking it wrong fails in both
directions, so put real traffic behind it. Suppose each API key is allowed 60 requests a second with
a bucket that can save up to 120 tokens while the key is idle:

\`\`\`
partner sending a steady 45/s all day        -> 0 refused; the limit is invisible to them
partner idle 3s, then 150 calls at once      -> 120 admitted instantly from saved tokens,
                                                the other 30 admitted over the next half second
runaway script at 4,000/s                    -> 60 admitted, 3,940 refused per second, and each
                                                refusal costs one counter lookup at the door
                                                instead of a database query in a service
\`\`\`

Now move the number and watch both failure modes. Set it to 12 and your best paying partner gets
refused every afternoon, which is an outage you caused and they report. Set it to 4,000 and the
runaway's traffic reaches your services anyway, which is the exact thing the gateway existed to
prevent. The bucket depth matters just as much as the rate: with no saved tokens, that honest partner
who batches 150 calls together gets 90 of them refused for being bursty rather than for being
abusive. Return \`429\` with a \`Retry-After\` header so a well-behaved client backs off instead of
hammering, and expect the interviewer to ask which algorithm counts the requests, which
[Level 4's rate-limiting algorithms lesson](/learn/system-design/scaling-compute/sd-l4-rate-limit-algorithms)
answers properly.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You must set one per-API-key limit for a public search API. Measured over a week: a typical key peaks at 12 requests per second, your busiest legitimate partner peaks at 45, and one runaway script hit 4,000. Where do you set it?",
  "options": [
    {
      "label": "12 per second, which is where the typical key already peaks",
      "feedback": "A limit tuned to the typical caller is an outage for the top of the distribution. Your busiest legitimate partner peaks at 45, so this refuses their traffic every day, and they experience it as your API being broken."
    },
    {
      "label": "60 per second, just above the busiest real caller",
      "correct": true,
      "feedback": "Right. The limit's job is to stop the runaway, not to police your best customer. At 60 the runaway is refused 3,940 times a second for the price of one counter lookup each, while every legitimate key never discovers the limit exists. Pair it with a bucket deep enough to absorb an honest burst (say 120 saved tokens) so a client that batches calls is not punished for arriving in a clump, and return 429 with Retry-After so it backs off instead of retrying immediately."
    },
    {
      "label": "4,000 per second, above anything ever seen",
      "feedback": "A ceiling nothing can reach is not a limit. The runaway's 4,000 requests a second all pass through to your services, which is the load the gateway was put there to absorb."
    }
  ],
  "reveal": "Say the number out loud in your design write, and say what it is derived from: measured peak of the busiest legitimate caller, plus headroom, plus a burst allowance. A rate limit with no measurement behind it is either a customer incident or decoration."
}
\`\`\`

### BFFs and the mesh

The **BFF (backend-for-frontend)** pattern is a gateway variant: instead of one general gateway, you
run a thin per-client gateway. The web app talks to a web BFF, the mobile app to a mobile BFF. Each
BFF aggregates and shapes exactly the payload its client wants, so the mobile client is not forced to
over-fetch a web-sized response. BFFs prevent one generic API from being pulled in incompatible
directions by different clients.

For internal, service-to-service concerns, a **service mesh** (Istio, Linkerd) is often the better
tool than the gateway. Each service gets a proxy: a per-pod sidecar (Envoy for Istio's sidecar mode,
its own Rust micro-proxy for Linkerd), or, in Istio's ambient mode, a shared per-node proxy with no
sidecar at all. Either way, that proxy handles mTLS between services, retries, timeouts, circuit
breaking (when a dependency starts failing, stop calling it for a while and fail fast instead of
piling up on it, which
[resilience primitives](/learn/system-design/foundations/sd-l1-resilience-primitives) works through
later in this level), and traffic-shifting, controlled centrally without changing app code. Mental
model: the **gateway is north-south** (client to system), the **mesh is east-west** (service to
service). Add a **WAF** and **DDoS protection** at the very edge, in front of the gateway, to filter
malicious traffic before it costs you anything.

The failure mode to avoid: the gateway becoming a **logic monolith**. It is tempting to keep adding
"just one more" business rule to the gateway until it holds pricing logic, feature flags, and
per-endpoint special cases, at which point it is a distributed monolith that every team must
coordinate on and a single bottleneck all traffic squeezes through. Keep the gateway thin and
generic; push business logic down into services.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Where each edge concern lives",
  "reveal": "all",
  "nodes": [
    {
      "id": "internet",
      "label": "Internet (all client traffic)",
      "kind": "client"
    },
    {
      "id": "waf",
      "label": "WAF / DDoS (filter junk before it costs you)",
      "kind": "lb"
    },
    {
      "id": "gateway",
      "label": "API gateway (TLS, authn, rate limit, routing)",
      "kind": "lb"
    },
    {
      "id": "svcA",
      "label": "svcA (business logic, fine-grained authz)",
      "kind": "service"
    },
    {
      "id": "svcB",
      "label": "svcB (business logic, fine-grained authz)",
      "kind": "service"
    },
    {
      "id": "svcC",
      "label": "svcC (business logic, fine-grained authz)",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "internet",
      "to": "waf",
      "kind": "sync"
    },
    {
      "from": "waf",
      "to": "gateway",
      "kind": "sync",
      "label": "filtered traffic only"
    },
    {
      "from": "gateway",
      "to": "svcA",
      "kind": "sync"
    },
    {
      "from": "gateway",
      "to": "svcB",
      "kind": "sync"
    },
    {
      "from": "gateway",
      "to": "svcC",
      "kind": "sync"
    },
    {
      "from": "svcB",
      "to": "svcC",
      "kind": "sync",
      "label": "sidecar mTLS, retries, timeouts"
    }
  ],
  "groups": [
    {
      "id": "northsouth",
      "label": "North-south: client to system",
      "nodes": [
        "waf",
        "gateway"
      ]
    },
    {
      "id": "eastwest",
      "label": "East-west: service mesh sidecars",
      "nodes": [
        "svcA",
        "svcB",
        "svcC"
      ]
    }
  ],
  "caption": "Every request is authenticated, rate-limited and routed once at the door, so services stay focused on business logic. Push a pricing rule into the gateway and you have started building the distributed monolith every team must coordinate on."
}
\`\`\`

Recap: Push TLS, authn, rate limiting, and routing to a thin API gateway (north-south), handle
service-to-service mTLS and retries in a mesh (east-west), use BFFs to shape per-client payloads,
front it all with a WAF, and never let the gateway swell into a business-logic monolith.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A teammate proposes adding discount pricing rules to the API gateway, arguing that every request already flows through it, so it is the natural home. If the team keeps saying yes to ideas like this, where does the architecture end up?",
  "options": [
    {
      "label": "A well-organized shared layer, since the gateway exists to hold shared logic",
      "feedback": "Tempting, the gateway does hold shared concerns, but only cross-cutting, request-shaped ones like TLS, authn, and rate limits. Business rules are not request-shaped."
    },
    {
      "label": "A distributed monolith at the gateway",
      "correct": true,
      "feedback": "Right. Each business rule parked at the gateway couples another team to the gateway's release cycle, so it turns into one bottleneck every team must coordinate on while all traffic still squeezes through it. Every gateway deploy then carries the blast radius of all of them at once. Keep it thin and generic; push domain logic down into the services that own it."
    },
    {
      "label": "No harm, the service mesh will absorb the extra logic",
      "feedback": "The mesh handles east-west plumbing like mTLS, retries, and timeouts between services. It is not a home for business rules either."
    }
  ],
  "reveal": "The edge tier in one line: WAF and DDoS filtering out front, a thin gateway doing TLS, authn, rate limiting, and routing (north-south), a mesh for service-to-service mTLS and retries (east-west), BFFs shaping per-client payloads, and all business logic down in the services. That layering is exactly what the design exercise asks you to draw and defend."
}
\`\`\`
`.trim()

const cdnCachingFoundationsTeach = `
## The highest-leverage tool, and the nastiest bugs

Caching is the highest-leverage performance tool you have: it turns a 50 ms database query into a
sub-millisecond memory hit and takes load off the systems that are hardest to scale. It is also the
source of the nastiest correctness bugs, because a cache is a copy of the truth that can silently go
stale. Phil Karlton's line ("there are only two hard things in computer science: cache invalidation
and naming things") is a joke that ships incidents.

Think of caching as a **stack of layers**, each catching what the layer above missed:

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Cache layers a read falls through",
  "stages": [
    {
      "label": "Browser cache",
      "note": "private, per user"
    },
    {
      "label": "CDN / edge POP",
      "note": "shared, geographic"
    },
    {
      "label": "Reverse proxy / gateway cache",
      "note": "shared, in front of your services"
    },
    {
      "label": "App in-memory cache",
      "note": "local, per instance"
    },
    {
      "label": "Distributed cache",
      "note": "Redis or Memcached, shared"
    },
    {
      "label": "Database buffer pool",
      "note": "pages in RAM"
    }
  ],
  "caption": "Each layer only sees what the one above it missed, so the further down a read travels the more it costs. A product page image should be answered by the browser or the CDN; reaching the buffer pool for it means every layer above failed."
}
\`\`\`

The closer to the user a request is served, the cheaper and faster it is, so you try to satisfy reads
as high up as possible. A product page image should be served from the browser or CDN, never from
your database.

### Write/read policies

- **Cache-aside (lazy loading)** is the default. The app checks the cache; on a miss it reads the DB,
  writes the value into the cache, and returns it. Simple and resilient (a cache outage just means
  slower reads), but the first read after a write is a miss, and you must invalidate on writes or
  serve stale data.
- **Read-through** is cache-aside where the cache library, not your code, loads from the DB on a
  miss. Same semantics, less boilerplate.
- **Write-through** writes to the cache and the DB together on every write, so the cache is always
  fresh, at the cost of write latency and caching data that may never be read.
- **Write-behind (write-back)** writes to the cache immediately and flushes to the DB asynchronously.
  Fast writes, but you risk data loss if the cache dies before the flush.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Four policies just went by. Match each observed behavior to the policy that produces it.",
  "buckets": [
    "Cache-aside",
    "Write-through",
    "Write-behind"
  ],
  "items": [
    {
      "label": "A cache outage means slower reads, not wrong answers",
      "bucket": "Cache-aside",
      "feedback": "The app falls back to the database on every miss, so losing the cache degrades speed, never correctness."
    },
    {
      "label": "Writes pay extra latency, but reads never see stale data",
      "bucket": "Write-through",
      "feedback": "Writing cache and database together keeps them in lockstep, and you pay for it on every write, even for data nobody reads."
    },
    {
      "label": "Writes are fast, but a cache crash can lose acknowledged data",
      "bucket": "Write-behind",
      "feedback": "The database is updated asynchronously, so data that looked committed can vanish if the cache dies before the flush."
    },
    {
      "label": "The first read after a write misses unless you invalidate",
      "bucket": "Cache-aside",
      "feedback": "Tempting to expect the cache to stay current on its own, but lazy loading only fills entries on reads, so a write leaves a gap until the next miss."
    }
  ]
}
\`\`\`

### Invalidation, the hard part

Three strategies, usually combined. **TTL** expires entries after N seconds; simple and self-healing,
but you serve stale data for up to the TTL, so you tune TTL against how stale you can tolerate.
**Explicit purge** deletes or updates the entry when the underlying data changes; precise but
requires the write path to know every cache key it affects. **Event-driven** invalidation publishes a
change event (via Kafka or a CDC stream) that fan-out invalidates caches; this scales to many caches
but is more machinery. A powerful pattern is **stale-while-revalidate**: serve the stale value
immediately while asynchronously refreshing it, which hides refresh latency and keeps you serving
during a backend blip. Guard hot keys against a **cache stampede** (thundering herd): when a popular
key expires and a thousand requests all miss and hit the DB at once, use request coalescing
(single-flight), a short lock, or jittered TTLs so they do not all expire together.

\`\`\`cswidget
{
  "type": "cache-sim",
  "title": "TTL and hit ratio: the invalidation trade you just read",
  "predictPrompt": {
    "question": "The stream is skewed: about half of all requests go to one hot product key. If you cut the TTL from 40 ticks down to 5, what happens?",
    "options": [
      "Hit ratio barely moves; TTL only affects how stale entries are, not whether they hit",
      "Hit ratio drops and the origin absorbs far more rebuilds, especially for the hot key",
      "Hit ratio rises because fresher entries are more likely to be requested again"
    ]
  },
  "workedExample": "Start with 12 distinct keys against an 8-slot LRU, a 40-tick TTL, and a 6-tick database rebuild on every miss. The hot key takes about half of all traffic, so once it is warm it keeps getting re-read long before its TTL runs out, and the hit ratio settles high. Shrink the TTL and you are trading staleness for misses: every expiry sends a request through the 6-tick rebuild, so the origin sees more traffic as the TTL falls. Now flip the stampede toggle: the TTL is forced below the rebuild time, so while the hot key is still rebuilding, more requests for it keep missing and pile extra rebuilds onto the database at once. That pile-up is the thundering herd from the paragraph above, and request coalescing caps the concurrent rebuilds for one key at a single flight.",
  "seed": "cdn-invalidation-l1",
  "keys": 12,
  "ticks": 240,
  "capacity": 8,
  "ttl": 40,
  "rebuildTicks": 6,
  "caption": "TTL against staleness tolerance is the tuning knob the prose describes; the stampede toggle is why single-flight and jittered TTLs exist."
}
\`\`\`

### The CDN

The CDN is the caching layer nearest the user: a network of **anycast POPs** worldwide that cache
your static (and cacheable dynamic) content near users, cutting latency and offloading your origin.
Key knobs: the **cache key** (usually URL plus a chosen subset of headers/query params; include too
much and hit rate collapses, include user-specific fields and you leak data), **Cache-Control**
headers (\`max-age\`, \`s-maxage\` for shared caches, \`immutable\` for content that never changes),
and **cache busting**. The clean way to invalidate a CDN asset is not to purge, it is to **version
the URL**: ship \`app.9f3a1c.js\` (a content fingerprint) with a one-year \`immutable\` TTL, and when
the file changes the filename changes, so clients fetch the new URL and the old one just ages out.
Purge APIs exist for emergencies, but fingerprinting avoids the need.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You put the CDN in front of everything, and 'GET /account', each user's own dashboard, gets cached with 's-maxage=300' like any other page. What is the failure?",
  "options": [
    {
      "label": "Dashboards go stale for up to five minutes",
      "feedback": "Tempting, staleness is the usual caching worry, but a shared cache holding per-user content has a far worse failure mode than being out of date."
    },
    {
      "label": "The CDN serves Alice's account page to Bob",
      "correct": true,
      "feedback": "Right. A shared cache stores one copy per cache key, so the first user's personalized response becomes everyone's response. Authenticated pages need 'Cache-Control: private, no-store' at shared layers."
    },
    {
      "label": "The hit rate collapses because every user becomes a separate cache key",
      "feedback": "That only happens if something per-user, like 'Vary: Cookie', is in the key. Here nothing user-specific keys the entry, which is exactly why users receive each other's pages."
    }
  ]
}
\`\`\`

**Interview nuance:** The correctness landmine is caching **personalized or authenticated**
responses. Never let a shared cache (CDN or proxy) store a response that contains one user's data, or
you will serve Alice's account page to Bob. Mark those \`Cache-Control: private, no-store\`, and be
careful with the \`Vary\` header: \`Vary: Cookie\` technically keys per user but destroys hit rate,
so the right move is usually to not cache authenticated responses at the shared layer at all and
cache only truly public assets.

Recap: Cache as high up the browser-CDN-proxy-app-Redis-DB stack as you can, default to cache-aside,
invalidate with a mix of TTL, explicit purge, and events plus stale-while-revalidate, version CDN
URLs instead of purging, defend hot keys against stampedes, and never let a shared cache store
authenticated responses.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your logo file shipped with a rendering bug. It is cached at the CDN under '/static/logo.png' with a one-year 'max-age'. What is the cleanest fix?",
  "options": [
    {
      "label": "Call the CDN purge API for that path",
      "feedback": "It works in an emergency, but purges are per-provider, easy to miss a layer with, and do nothing about copies already sitting in browser caches for a year."
    },
    {
      "label": "Drop the TTL to sixty seconds going forward",
      "feedback": "New headers only apply to future fetches. Every cache already holding the old file keeps serving it until the original year runs out."
    },
    {
      "label": "Ship the fixed file at a new fingerprinted URL and reference that",
      "correct": true,
      "feedback": "Right. Content-fingerprinted names like 'logo.8c2f91.png' with long 'immutable' TTLs make invalidation unnecessary: change the content, change the URL, and the stale copy ages out unreferenced."
    }
  ],
  "reveal": "The caching story to carry into the design exercise: serve each read as high in the browser-CDN-proxy-app-Redis stack as you can, default to cache-aside, invalidate with TTLs plus purges plus events and stale-while-revalidate, defend hot keys from stampedes with single-flight and jittered TTLs, version CDN URLs instead of purging, and never let a shared cache store an authenticated response."
}
\`\`\`
`.trim()

const latencyPercentilesTeach = `
## Three numbers, one law, and a lying average

Three numbers describe how a system behaves under load, and confusing them is the fastest way to
sound junior. **Latency** is how long one request takes. **Throughput** is how many requests complete
per second (QPS). **Concurrency** is how many requests are in flight at once. They are not
independent, and the glue between them is Little's Law.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "100 requests hit your service: 99 finish in 10 ms and one takes 2000 ms. Your dashboard shows only the average latency. What does it report, and what should you conclude?",
  "options": [
    {
      "label": "About 10 ms, and the system is healthy",
      "feedback": "That is the median, not the mean. A single 2000 ms outlier drags the average far above the typical request."
    },
    {
      "label": "About 30 ms, and 30 ms means the system is healthy",
      "feedback": "The arithmetic is right, and that is exactly the trap: the average looks fine while 1 in 100 users just waited two full seconds."
    },
    {
      "label": "About 30 ms, but that average is hiding a 2-second experience for 1 percent of users",
      "correct": true,
      "feedback": "Right. (99 x 10 + 2000) / 100 is about 30 ms, yet what users feel lives in the tail. That is why you report percentiles like 'p99' instead of means."
    }
  ]
}
\`\`\`

### Averages lie

Imagine 100 requests, 99 at 10ms and one at 2000ms. The mean is 30ms, which sounds healthy, but 1% of
your users just waited two seconds. The number that matters is a **percentile**: p50 (median) is the
typical request, p99 is the request that only 1 in 100 users beats, and p99.9 is the tail your
biggest, most active users hit constantly. Report p50, p95, p99, and p99.9, and treat **p99 as the
user number**, because a heavy user who makes 100 requests per page load will almost certainly hit
your p99 on every single page.

Percentiles are not evenly spaced. The gap from p50 to p90 is usually small, and then the curve turns
almost vertical:

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Reading", "Latency", "Multiple of median", "Who feels it"],
  "rows": [
    ["p50 (median)", "10 ms", "1x", "The typical request. This is what makes a dashboard look healthy."],
    ["p90", "15 ms", "1.5x", "Still flat. Nine in ten users cannot tell this from the median."],
    ["p99", "200 ms", "20x", "The cliff. A user making 100 requests per page hits this on nearly every page load."],
    ["p99.9", "2 s", "200x", "Rare per request, constant for your largest and most active accounts."],
    ["mean", "30 ms", "3x", "Nobody. No real request took 30 ms."]
  ],
  "highlightCols": ["Multiple of median"],
  "caption": "The tail is not a slightly worse average, it is a different order of magnitude. The mean row is the point of the lesson: it sits between p50 and p99 and describes neither."
}
\`\`\`

That shape is why an SLO is written against a percentile and a threshold together ("p99 under 300 ms")
rather than against an average. An average can improve while the tail gets worse.

### The signal, the target, and the budget

Three terms get used interchangeably in conversation and mean different things on a design.

An **SLI**, a service level indicator, is something you measure: a ratio of good events to valid
events that your telemetry already produces. An **SLO**, a service level objective, is a target
written against an SLI over a stated window. An **error budget** is what falls out of the SLO by
subtraction, the failure the target explicitly permits.

\`\`\`
SLI:            share of /orders requests that return non-5xx AND finish within 300ms,
                measured over a rolling 28-day window

SLO:            that SLI >= 99.9%

error budget:   100% - 99.9% = 0.1% of requests in the window may miss
                at 3,000 QPS the window holds 3,000 x 86,400 x 28 = 7,257,600,000 requests
                0.1% of that is 7,257,600 requests you are allowed to fail or run slow
\`\`\`

The budget is what turns a target into something you can act on. Spend it evenly across the 28 days
and the system is behaving as designed. Spend a third of it in one afternoon and that is an incident
worth paging for, whether or not a human noticed.

That is as far as this lesson takes the hierarchy, and it is deliberately the orientation. Where an
SLA differs from an SLO, why the measurement point changes the number, and what a rolling window does
that a calendar month does not all belong to
[SLI vs SLO vs SLA, defined and compared](/learn/system-design/reliability-ops/sd-l7-sli-slo-sla).
What matters here is that the target is written against a percentile, which is why the next section
is about what makes that percentile harder to hold as a system grows.

### Fan-out makes the tail common

Tail latency gets worse, not better, as you scale, because of **fan-out**. If one API request fans
out to 20 backend calls and you must wait for all of them, your response is as slow as the slowest of
the 20. Even if each backend has a clean 1% chance of a slow (p99) response, the probability that at
least one of 20 is slow is 1 minus 0.99^20, roughly 18%. So a backend p99 becomes a frontend p82.
Fan-out turns rare tails into common ones, which is why Google's "tail at scale" work pushes
techniques like hedged requests (send a duplicate after the p95 mark, take the first to answer).

\`\`\`cswidget
{
  "type": "calc",
  "title": "Fan-out tail explorer",
  "predictPrompt": {
    "question": "Each of 20 backends misses its p99 (runs slow) only 1% of the time. What fraction of user requests hit at least one slow backend call?",
    "options": [
      "About 1%",
      "About 5%",
      "About 18%",
      "Nearly half"
    ]
  },
  "workedExample": "At the initial values, a 0.01 miss probability across 20 backends, the chance every call dodges its tail is 0.99 to the 20th power, about 81.8%, so about 18.2% of requests hit at least one slow call: your per-service p99 is a p82 experience for the user. Drag the fan-out toward 50 and watch the sparkline; the slow fraction climbs to nearly 40%.",
  "inputs": [
    {
      "kind": "slider",
      "id": "p_slow",
      "label": "Per-service p99 miss probability",
      "min": 0.001,
      "max": 0.05,
      "scale": "log",
      "initial": 0.01
    },
    {
      "kind": "slider",
      "id": "n_services",
      "label": "Backend calls per request (fan-out)",
      "min": 1,
      "max": 50,
      "scale": "linear",
      "step": 1,
      "initial": 20
    }
  ],
  "outputs": [
    {
      "id": "all_fast",
      "label": "Chance every call is fast (your effective percentile)",
      "expr": "pow(1 - p_slow, n_services)",
      "format": "percent"
    },
    {
      "id": "any_slow",
      "label": "Requests hitting at least one slow call",
      "expr": "1 - all_fast",
      "format": "percent",
      "sparkline": {
        "over": "n_services"
      }
    }
  ],
  "caption": "Fan-out turns a rare per-service tail into the common case: the user experiences the slowest of N calls."
}
\`\`\`

### Little's Law

\`L = arrival_rate x latency\`, where L is the average number of requests concurrently in the system.
If you serve 2000 QPS and each request takes 50ms (0.05s), then on average \`2000 x 0.05 = 100\`
requests are in flight, so you need at least 100 units of concurrency (threads, connections, or async
slots). Turn it around: if you have a fixed pool of 200 workers and latency creeps to 200ms, your
ceiling is \`200 / 0.2 = 1000 QPS\`, no matter how much traffic arrives. Little's Law is how you size
pools and how you spot that rising latency is silently capping throughput.

**Interview nuance:** When asked "how many threads/connections do you need," reach for Little's Law
out loud. \`concurrency = QPS x latency\` is a one-line answer that signals you can size a system
rather than guess.

### Utilization is bought with latency

Little's Law says how much concurrency the work demands. It does not say what happens when requests
arrive faster than servers free up, and that is where most of the tail actually comes from. Queueing
theory supplies the shape: as utilization (rho, the fraction of capacity in use) approaches 1, average
time in the system scales like \`1 / (1 - rho)\`.

\`\`\`
service time is 50ms in every row; only the utilization changes
rho = 0.50   ->  1 / (1 - 0.50) =   2x  ->  ~100ms
rho = 0.70   ->  1 / (1 - 0.70) = 3.3x  ->  ~165ms
rho = 0.90   ->  1 / (1 - 0.90) =  10x  ->  ~500ms
rho = 0.95   ->  1 / (1 - 0.95) =  20x  ->  ~1.0s
rho = 0.99   ->  1 / (1 - 0.99) = 100x  ->  ~5.0s
\`\`\`

Nothing in that table got slower at doing the work. The box answering in 5s at 99% utilization is the
same box that answered in 100ms at 50%, and the entire difference is time spent queueing. Two things
follow. The last few points of utilization are the most expensive capacity you will ever buy. And a
fleet provisioned to run near 70% is not wasting the other 30%, it is buying the headroom that keeps
p99 off the cliff when a burst arrives.

### The measurement trap: coordinated omission

Many load testers send the next request only after the previous one returns. When the server stalls,
the tester stalls with it and simply fails to send the requests that would have piled up, so those
never get timed. The result badly understates the tail. Fix it by measuring against intended send
time (record when a request *should* have started), or use tools like \`wrk2\` or HdrHistogram that
correct for it. Always aggregate with histograms, not by averaging per-node p99s, because you cannot
average percentiles.

Recap: Averages hide the tail, p99 is the number users feel and fan-out makes it common, an SLO is a
target written against a measured SLI and its leftover is your error budget, and Little's Law
(L = arrival_rate x latency) sizes your concurrency while 1/(1 - rho) says why you leave headroom
instead of running the fleet hot.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You run a fixed pool of 200 workers and normally serve 2000 QPS at 50 ms per request. A slow dependency pushes latency to 200 ms while arrivals stay at 2000 QPS. What happens?",
  "options": [
    {
      "label": "Nothing structural, every request is just slower",
      "feedback": "Tempting, but concurrency is finite. Little's Law says in-flight work equals arrival rate times latency, and that product now exceeds your 200 workers."
    },
    {
      "label": "Throughput caps near 1000 QPS and the excess queues or fails",
      "correct": true,
      "feedback": "Right. 200 workers divided by 0.2 seconds is a 1000 QPS ceiling, half your traffic. Rising latency silently converts into falling throughput once the pool saturates."
    },
    {
      "label": "Throughput rises because more requests are in flight at once",
      "feedback": "More requests in flight is higher concurrency, not higher throughput. The pool is fixed at 200, so extra arrivals wait in queues or get shed."
    }
  ],
  "reveal": "The lesson in three moves for the design exercise: quote 'p50', 'p99', and 'p99.9' instead of averages because fan-out turns rare tails into the common case, size pools with Little's Law (concurrency equals QPS times latency), and trust only measurements that dodge coordinated omission by timing from intended send time and aggregating with histograms."
}
\`\`\`

**Sources:** [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/) · [Prometheus histogram best practices](https://prometheus.io/docs/practices/histograms/) · [Brendan Gregg, the USE Method](https://www.brendangregg.com/usemethod.html)
`.trim()

const resiliencePrimitivesTeach = `
## How one slow dependency becomes an outage

A distributed system fails one dependency at a time, and the way one failure becomes an outage is
almost always the caller mishandling a slow or broken downstream. The client-side call policy is your
primary defense, and it has four moving parts: timeouts, retries, circuit breakers, and isolation.

Those four are not interchangeable, and an interviewer will ask which one you are reaching for and
why. Each answers a different failure mode, and this lesson takes them in that order.

| Primitive | Failure mode it counters | Reach for it when |
| --- | --- | --- |
| Timeout with a propagated deadline | A stalled downstream holds your threads until the pool drains | Every network call, without exception, because the client default is often infinite |
| Retry with backoff, jitter, and a budget | A transient blip fails a call that would have succeeded moments later | The error is transient and the call is idempotent or carries an idempotency key |
| Circuit breaker | A dependency that is genuinely down still charges every caller a full timeout | Failures are sustained rather than transient, so trying again is pure waste |
| Bulkhead | One slow dependency drains the shared pool every other dependency needs | Several dependencies share one thread pool or connection pool |

They compose in that order rather than compete. The timeout turns a hang into a fast failure, the
breaker stops you paying for that failure over and over, and the bulkhead confines whatever is still
failing to one compartment. Retries are the only one of the four that adds load, which is why they
are the only one that needs a budget. Whatever the caller does next, degrade rather than error: a
cached value, a default, or a partial response beats a 500 the user cannot act on.

### Timeouts

Every network call must have one. The default in most HTTP clients is infinite or 30+ seconds, which
is a trap: when a downstream stalls, your threads (or async slots) block waiting, the pool drains,
and you stop serving healthy requests too. This is the classic cascading failure. Set the timeout
from the downstream's SLO (for example, if it promises p99 of 50ms, time out at maybe 150ms), and
**propagate a deadline** down the call chain. If the top-level request has a 300ms budget and 200ms
is already spent, the next hop should be told it has 100ms left, not handed a fresh 150ms. gRPC
deadlines and context propagation do this for you; without it, downstreams do work for a client that
already gave up.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A popular service hiccups for two seconds and comes back up. Thousands of clients had a request fail, and every client retries the instant its call errors, with no delay. What happens to the recovering service?",
  "options": [
    {
      "label": "It recovers normally; the retries simply succeed on the second attempt",
      "feedback": "Tempting, because each individual retry looks harmless and usually would succeed. But every client retrying at the same instant multiplies load at the exact moment the service is weakest."
    },
    {
      "label": "It gets hit by a synchronized wave of retries and may be knocked right back down",
      "correct": true,
      "feedback": "Right. This is a retry storm: lockstep retries multiply load onto a recovering service and can keep it down. That is why retries need exponential backoff, jitter to break the synchronization, and a retry budget."
    },
    {
      "label": "Retries have no effect on the service either way",
      "feedback": "Retries are real requests. Each one adds load, and thousands arriving in lockstep can double or triple traffic at the worst possible moment."
    }
  ]
}
\`\`\`

### Retries

A retry can turn a transient blip into a success, but only under two conditions. First, the operation
must be **idempotent or the error safely retryable** (a timeout on a non-idempotent POST might have
already charged the card). Use idempotency keys so a retried write dedupes. Second, retries must have
**exponential backoff with jitter**. Without backoff, thousands of clients retry in lockstep the
instant a service hiccups, creating a synchronized thundering herd that keeps the service down (a
"retry storm"). Backoff spreads them out; jitter (randomizing the delay) breaks the synchronization.
Cap the total with a **retry budget**: allow retries only up to, say, 10% of request volume, so a
policy of 3 attempts per request cannot multiply your offered load 3x and turn a partial outage into
a total one.

That is the whole of what this lesson claims about retries, and it is deliberately the introduction.
Level 7's [Timeouts, Retries, Backoff & Jitter](/learn/system-design/reliability-ops/sd-l7-timeouts-retries)
owns the depth: connect versus request timeouts set
from a real p99, the exact full-jitter formula, the budget enforced as a live ratio rather than a rule
of thumb, and what happens to that 3x when more than one layer in a call chain retries independently.

### Circuit breaker

When a downstream is genuinely down, retrying at all is waste that adds load. A circuit breaker
tracks the recent failure rate and has three states. **Closed:** calls flow normally. When failures
cross a threshold (for example 50% of the last 20 calls), it trips to **Open:** calls fail fast
immediately without touching the network, giving the downstream room to recover and freeing your
threads. After a cool-down it goes **Half-open:** it lets a trickle of trial calls through, and if
they succeed it closes, if they fail it re-opens. This converts a slow, thread-eating failure into a
fast, cheap one.

**Interview nuance:** a breaker trips on what its **failure predicate** counts, and that predicate is
a configuration choice rather than a law. A predicate that counts HTTP 5xx responses is blind to a
dependency that never answers at all, because a timeout is not a 5xx: the failure counter stays clean,
the dashboard truthfully reports zero trips, and the one mechanism that would have failed fast never
engages. Name the conditions your breaker treats as failures, and check that timeouts are among them.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Circuit breaker: Closed, Open, Half-open",
  "actors": [
    {
      "id": "client",
      "label": "Client"
    },
    {
      "id": "breaker",
      "label": "Circuit breaker"
    },
    {
      "id": "dependency",
      "label": "Dependency"
    }
  ],
  "toggles": [
    {
      "id": "depDown",
      "label": "Dependency goes down",
      "description": "Errors climb toward the 50% of the last 20 calls threshold and the breaker trips Open."
    },
    {
      "id": "probeFails",
      "label": "Half-open trial fails",
      "description": "Use with the dependency down: the first half-open trial call fails, so the breaker re-opens for another cool-down."
    }
  ],
  "steps": [
    {
      "from": "client",
      "to": "breaker",
      "label": "call (breaker closed)",
      "kind": "request",
      "status": "ok",
      "state": {
        "breaker": "closed",
        "failures": "0 of last 20"
      }
    },
    {
      "from": "breaker",
      "to": "dependency",
      "label": "pass through",
      "kind": "request",
      "status": "ok"
    },
    {
      "from": "dependency",
      "to": "breaker",
      "label": "200 OK",
      "kind": "response",
      "status": "ok"
    },
    {
      "from": "breaker",
      "to": "client",
      "label": "response returned",
      "kind": "response",
      "status": "ok"
    },
    {
      "from": "client",
      "to": "breaker",
      "label": "call as dep degrades",
      "kind": "request",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "breaker",
      "to": "dependency",
      "label": "pass through (still closed)",
      "kind": "request",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "dependency",
      "to": "breaker",
      "label": "timeout",
      "kind": "response",
      "status": "error",
      "when": "depDown",
      "state": {
        "breaker": "closed",
        "failures": "1 of last 20"
      }
    },
    {
      "from": "breaker",
      "to": "client",
      "label": "error surfaced",
      "kind": "response",
      "status": "error",
      "when": "depDown"
    },
    {
      "from": "client",
      "to": "breaker",
      "label": "more calls keep failing",
      "kind": "request",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "breaker",
      "to": "dependency",
      "label": "pass through",
      "kind": "request",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "dependency",
      "to": "breaker",
      "label": "timeout again",
      "kind": "response",
      "status": "error",
      "when": "depDown",
      "state": {
        "breaker": "closed",
        "failures": "10 of last 20 (50%)"
      }
    },
    {
      "from": "breaker",
      "label": "failures hit 50%: OPEN",
      "kind": "note",
      "status": "error",
      "when": "depDown",
      "state": {
        "breaker": "open"
      },
      "predict": {
        "question": "The breaker just tripped to Open. What happens to the very next client call?",
        "options": [
          "It fails fast at the breaker without touching the network",
          "The breaker forwards it so the dependency gets another chance",
          "It waits at the breaker until the cool-down ends"
        ]
      }
    },
    {
      "from": "client",
      "to": "breaker",
      "label": "call while open",
      "kind": "request",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "breaker",
      "to": "client",
      "label": "fail fast, no network call",
      "kind": "response",
      "status": "error",
      "when": "depDown",
      "state": {
        "breaker": "open"
      }
    },
    {
      "from": "breaker",
      "label": "cool-down elapses: half-open",
      "kind": "timer",
      "status": "ok",
      "when": "depDown",
      "state": {
        "breaker": "half-open"
      }
    },
    {
      "from": "breaker",
      "to": "dependency",
      "label": "trial call (half-open)",
      "kind": "request",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "dependency",
      "to": "breaker",
      "label": "trial call fails",
      "kind": "response",
      "status": "error",
      "when": "probeFails"
    },
    {
      "from": "breaker",
      "label": "re-opens: fail fast again",
      "kind": "note",
      "status": "error",
      "when": "probeFails",
      "state": {
        "breaker": "open"
      }
    },
    {
      "from": "breaker",
      "label": "second cool-down: half-open",
      "kind": "timer",
      "status": "ok",
      "when": "probeFails",
      "state": {
        "breaker": "half-open"
      }
    },
    {
      "from": "breaker",
      "to": "dependency",
      "label": "another trial call",
      "kind": "request",
      "status": "ok",
      "when": "probeFails"
    },
    {
      "from": "dependency",
      "to": "breaker",
      "label": "trial succeeds",
      "kind": "response",
      "status": "ok",
      "when": "depDown"
    },
    {
      "from": "breaker",
      "label": "trial ok: breaker CLOSES",
      "kind": "note",
      "status": "ok",
      "when": "depDown",
      "state": {
        "breaker": "closed"
      }
    }
  ],
  "caption": "Closed lets calls flow. When failures cross the threshold (50% of the last 20 calls) it trips Open and fails fast without touching the network. After a cool-down, Half-open lets a trial call through: success closes it, failure re-opens it."
}
\`\`\`

### Isolation and fallback

**Bulkheads** give each dependency its own bounded connection pool or thread pool, so one slow
dependency drowns only its own bulkhead instead of every thread in the process (the pattern
Netflix's Hystrix popularized; Hystrix is now in maintenance mode, and resilience4j or a service
mesh's outlier detection is the live equivalent). When a call fails fast, **degrade gracefully**:
serve a cached value, a default, or a partial response rather than an error.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You have just met four primitives in quick succession. Match each situation to the one that addresses it.",
  "buckets": [
    "Timeout with a propagated deadline",
    "Circuit breaker",
    "Bulkhead"
  ],
  "items": [
    {
      "label": "A downstream stalls and your threads sit blocked waiting on it indefinitely",
      "bucket": "Timeout with a propagated deadline",
      "feedback": "A timeout frees the waiting thread, and the propagated deadline stops downstreams from doing work for a caller that already gave up."
    },
    {
      "label": "A dependency is clearly down, yet every request still pays a full timeout before failing",
      "bucket": "Circuit breaker",
      "feedback": "An open breaker fails fast without touching the network, freeing your threads instantly and giving the dependency room to recover."
    },
    {
      "label": "One slow dependency drains the shared connection pool that every other dependency uses",
      "bucket": "Bulkhead",
      "feedback": "Bulkheads give each dependency its own bounded pool, so a stall drowns only its own compartment instead of the whole process."
    },
    {
      "label": "A request arrives at the next hop with only 40ms of its 300ms budget left",
      "bucket": "Timeout with a propagated deadline",
      "feedback": "Deadline propagation tells the next hop it has 40ms, so it fails fast instead of spending a fresh full timeout on work that will be discarded."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Breaker state",
    "What a call does",
    "It leaves for",
    "When"
  ],
  "rows": [
    [
      "Closed",
      "passes straight through to the dependency",
      "Open",
      "failures cross the threshold, say 50 percent of the last 20 calls"
    ],
    [
      "Open",
      "fails fast without touching the network, so no thread waits",
      "Half-open",
      "the cool-down timer expires"
    ],
    [
      "Half-open",
      "lets a trickle of trial calls through, everything else still fails fast",
      "Closed on a successful trial, back to Open on a failed one",
      "the trial call returns"
    ]
  ],
  "highlightCols": [
    "It leaves for"
  ],
  "caption": "Half-open is a probe, not a recovery. One good trial closes the breaker and one bad trial sends it straight back to Open for another cool-down, so a dependency that is still broken never gets full traffic handed back to it."
}
\`\`\`

Recap: Give every call a propagated deadline, retry only idempotent errors with backoff, jitter, and
a budget, trip a circuit breaker to fail fast when a dependency is down, and isolate with bulkheads
so one slow dependency cannot drain the whole caller.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your team adds aggressive retries to every call but skips timeouts, jitter, and idempotency keys 'for now'. The payment downstream slows during a deploy. What is the most likely outcome?",
  "options": [
    {
      "label": "Reliability improves, since each retry is another chance to succeed",
      "feedback": "Tempting, and true for a single transient blip. But under a real slowdown, unguarded retries amplify load onto the struggling service, and retrying a non-idempotent payment can duplicate the charge."
    },
    {
      "label": "Threads pile up and some customers pay twice",
      "correct": true,
      "feedback": "Right, and each missing primitive causes one part of it. Without timeouts the thread pool drains behind calls that never return. Without backoff, jitter, and a retry budget, the retries pile amplified load onto an already struggling payment service. Without idempotency keys, a retried charge executes a second time. The primitives only work as a set."
    },
    {
      "label": "Nothing changes until the downstream fully crashes",
      "feedback": "A slow dependency is often worse than a dead one: calls do not fail, they hang, quietly eating threads while the pool drains and healthy requests starve."
    }
  ],
  "reveal": "Carry this into the design exercise: for the flaky dependency, state the timeout and propagated deadline first, then which errors you retry and with what backoff, jitter, and budget, then the breaker thresholds, and finally the bulkhead and the fallback you serve when calls fail fast."
}
\`\`\`
`.trim()

const backpressureSheddingTeach = `
## What happens when traffic exceeds capacity

Every system has a maximum sustainable throughput. The question is what happens when arriving traffic
exceeds it. The wrong answer is "queue it all and hope," because that quietly trades a latency
problem for a crash. The right answer is a deliberate overload strategy built from backpressure,
bounded queues, and load shedding.

**Backpressure** is the signal a full downstream buffer sends upstream so producers slow down, which
stops work being created faster than it can be finished. **Load shedding** is the deliberate
rejection of some of that work, usually a fast 429 or 503 at the front door, so the requests you do
accept still finish inside their deadline. Backpressure slows the source and shedding drops work
outright, and you need both because an unbounded queue only hides the overload until latency and
memory collapse together.

### Backpressure and the unbounded-queue trap

**Backpressure** is the signal that flows upstream telling producers to slow down. In a well-designed
pipeline, a full downstream buffer stops the upstream from producing, all the way back to the source.
TCP flow control does this at the socket level; reactive stream libraries (Reactive Streams, gRPC
flow control) do it at the application level; a bounded queue does it implicitly, because a producer
that cannot enqueue must block or drop. The enemy of backpressure is the **unbounded queue**. It
looks like it is absorbing the spike, but it is really accumulating latency (a request that waits 30
seconds in a queue is useless, the user left) and memory, until the process runs out of heap and
OOM-crashes, taking down everything including the in-flight work that was fine. Bound every queue.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Two identical services have the same average service time. One runs at 70% utilization, the other at 99%. How do their average latencies compare?",
  "options": [
    {
      "label": "About 40% higher at 99%, roughly in line with the extra load",
      "feedback": "Tempting, because it assumes latency grows linearly with load. Queueing does not work that way: wait time scales like '1 / (1 - rho)', which blows up as utilization approaches 100%."
    },
    {
      "label": "Dramatically higher at 99%, tens of times worse, because wait time explodes near saturation",
      "correct": true,
      "feedback": "Right. With time in system scaling like '1 / (1 - rho)', 70% utilization costs roughly 3x the service time while 99% costs about 100x. The last few points of utilization are bought with unbounded latency."
    },
    {
      "label": "Essentially identical, since neither service is over 100% capacity",
      "feedback": "Under 100% the queue does not grow forever, but arrivals are bursty, so requests still queue, and the closer you run to saturation, the longer each one waits."
    }
  ]
}
\`\`\`

### Why you cannot run hot

As utilization (rho) approaches 100%, queue length and wait time do not rise linearly, they explode.
A rough mental model comes from M/M/1 queues, the simplest queueing model there is (random arrivals,
one server, one line): average time in system scales like \`1 / (1 - rho)\`. At 50%
utilization latency is roughly 2x the service time; at 90% it is 10x; at 99% it is 100x. This is why
you provision to run at 60 to 70% and treat the last 30% as headroom for spikes, not capacity to
sell. A system run at 95% "efficient" utilization has a brutal tail.

**Interview nuance:** If asked "why not just run at 100% utilization, isn't that efficient," answer
with the 1/(1-rho) intuition. Utilization is bought with latency, and near saturation the price is
unbounded.

### Load shedding: reject early, on purpose

**Load shedding (admission control)** is the deliberate choice to reject some work so the rest
survives. When you are over capacity, it is far better to reject early with a **429** or **503** at
the edge than to accept a request, let it sit in a queue, and time it out after doing partial work.
Rejecting early is cheap and preserves latency for accepted requests; queue-and-timeout burns
capacity on work nobody will use (this is "goodput" collapsing even as "throughput" stays busy). Shed
at the front door, before you have invested resources.

Do it with real tools: **concurrency limits** (cap in-flight requests, the most robust knob because
it directly bounds Little's Law's L), **token-bucket rate limiters** (smooth bursts to a sustainable
rate), and **adaptive concurrency** (algorithms like Netflix's that watch latency and dynamically
lower the limit as latency rises, no hand-tuned magic number). Pair shedding with **prioritization**:
shed low-value traffic first (batch, retries, free tier) so critical traffic (checkout, paying users,
health of the system) survives. And **drop stale work**: if a request has already exceeded its
deadline while queued, discard it instead of processing it, because the caller has already given up.

\`\`\`cswidget
{
  "type": "rate-limiter",
  "title": "Admission control at the front door",
  "predictPrompt": {
    "question": "A burst of 16 requests hits the admission gate while the token bucket holds its full 10 tokens. What does the gate do?",
    "options": [
      "Spends its saved tokens: admits most of the burst instantly and sheds the rest with immediate 429s, no queue involved",
      "Queues all 16 and drains them as tokens refill, so nothing is rejected",
      "Rejects the whole burst, because a burst larger than the refill rate is over capacity"
    ]
  },
  "workedExample": "The gate opens as a token bucket with capacity 10 refilling 1 token per tick, the same long-run budget as 10 requests per 10-tick window. The steady stream (40 requests over 60 ticks) never outruns the refill, so everything passes: the gate only bites when demand spikes. Toggle the burst: 16 requests slam tick 30, and the bucket spends its saved tokens plus refill to admit 12 while shedding 4 instantly with cheap 429s at the door, no queue involved. Flip to fixed window for contrast: its counter resets on the tick-30 boundary, so its worst 10-tick span swells to 17 against the stated limit of 10.",
  "algorithms": [
    "token-bucket",
    "fixed-window"
  ],
  "limit": 10,
  "windowSize": 10,
  "seed": "admission-gate-l1",
  "requests": 40,
  "horizon": 60,
  "burstAt": 30,
  "burstSize": 16,
  "caption": "Reject early is a real mechanism: every red request is a cheap 429 at admission, capacity the bounded queue and the workers never had to spend."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The two places overload is shed",
  "reveal": "all",
  "nodes": [
    {
      "id": "arrivals",
      "label": "Arrivals",
      "kind": "client"
    },
    {
      "id": "admit",
      "label": "Admission control (in-flight cap, token bucket)",
      "kind": "lb"
    },
    {
      "id": "rejected",
      "label": "Rejected at the door: 429 / 503 with a retry hint",
      "kind": "external"
    },
    {
      "id": "queue",
      "label": "Bounded queue",
      "kind": "queue"
    },
    {
      "id": "dropped",
      "label": "Dropped from the queue: stale or past its deadline",
      "kind": "external"
    },
    {
      "id": "workers",
      "label": "Workers",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "arrivals",
      "to": "admit",
      "kind": "sync"
    },
    {
      "from": "admit",
      "to": "queue",
      "kind": "sync",
      "label": "accept"
    },
    {
      "from": "admit",
      "to": "rejected",
      "kind": "sync",
      "label": "reject"
    },
    {
      "from": "queue",
      "to": "workers",
      "kind": "sync"
    },
    {
      "from": "queue",
      "to": "dropped",
      "kind": "sync",
      "label": "deadline expired"
    }
  ],
  "caption": "Both discards are deliberate. A request rejected at admission costs one cheap response and no capacity, and a queued request whose caller has already given up is dropped rather than served, because processing it burns goodput while throughput still looks busy. Remove the bound on the queue and neither control fires: the overload hides in the buffer until latency and heap collapse together."
}
\`\`\`

Recap: Bound every queue and let backpressure propagate, run below saturation because latency
explodes as utilization nears 100%, and when overloaded reject early with 429/503, prioritize
critical traffic, and drop stale requests instead of letting an unbounded queue hide the overload
until an OOM.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Your ingestion service is in the middle of a spike. Decide the fate of each request.",
  "buckets": [
    "Accept and process",
    "Reject at admission with 429",
    "Drop from the queue"
  ],
  "items": [
    {
      "label": "A critical write that arrives while you are under the in-flight cap",
      "bucket": "Accept and process",
      "feedback": "Within capacity, work flows normally. Overload controls should be invisible until you actually need them."
    },
    {
      "label": "A free-tier batch upload that arrives while you are over the cap",
      "bucket": "Reject at admission with 429",
      "feedback": "Reject early, before investing any resources, and shed low-value traffic first so critical traffic survives."
    },
    {
      "label": "A queued request whose deadline expired while it waited",
      "bucket": "Drop from the queue",
      "feedback": "The caller has already given up. Processing it burns capacity on work nobody will use, which is exactly how goodput collapses while throughput looks busy."
    },
    {
      "label": "A request over the cap that you could park in an unbounded buffer instead",
      "bucket": "Reject at admission with 429",
      "feedback": "Tempting to queue and hope, but the unbounded buffer silently accumulates latency and heap until an OOM takes down everything. A fast 429 with a retry hint is kinder."
    }
  ],
  "reveal": "In the design exercise, make these choices explicit: name the bound on every queue, the admission limit and exactly what gets a '429', the utilization you provision for and why, and which traffic classes you shed first when the spike hits."
}
\`\`\`
`.trim()

const concurrencyModelsTeach = `
## One question decides it: CPU-bound or IO-bound?

How a server maps incoming connections onto CPU work is one of the oldest and most consequential
design choices, and it is entirely governed by one question: is the workload CPU-bound or IO-bound?

**The short answer.** CPU-bound work wants a thread or worker pool sized to the number of cores,
because nothing is waiting and the only win available is keeping every core busy without
oversubscribing it. IO-bound work wants an event loop, because those requests spend nearly all their
wall-clock time waiting on the network, and an event loop lets a waiting connection cost one file
descriptor instead of a whole thread. Thread-per-request is the simpler model to write and stays a
fine choice right up until its threads are mostly parked on IO. The rest of this lesson is why that
split holds and exactly where each model breaks.

### Thread-per-request

Classic Apache prefork, Tomcat's default, most synchronous frameworks: a thread (or process) per
in-flight request. Its great virtue is simplicity: you write straight-line blocking code
(\`result = db.query(...)\`), the OS scheduler handles switching, and stack traces are clean. The
cost is that each thread reserves a stack up front, and how much depends on the runtime: on Linux,
glibc follows the process stack limit (\`RLIMIT_STACK\`, commonly 8MB), while a JVM picks its own
smaller default (1MB via \`-Xss\`). At 8MB, 10,000 threads reserve roughly 80GB of address space
before doing any work, and the scheduler pays context-switch overhead that grows with thread count.
The killer is **blocking IO**: when a thread waits on a slow database or a downstream API, it is
parked doing nothing but still consuming a thread. If your workload is 90% waiting on IO, your
threads sit idle while CPU is nearly free, and you exhaust the thread pool (and memory) long before
the CPU saturates. That is why a thread-per-request box can fall over at a few thousand concurrent
connections while showing 10% CPU.

### Event loop

Node.js, Nginx, Netty, Redis, Python asyncio (Go's runtime is a hybrid): one thread (or one per core)
multiplexes thousands of sockets using an OS readiness API, **epoll** on Linux or **kqueue** on
BSD/macOS, which lets the kernel say "these 50 of your 10,000 sockets have data ready" in one cheap
call. Idle connections cost only a file descriptor and a little kernel memory, not a thread, so a
single event-loop process holds hundreds of thousands of mostly-idle connections. This is precisely
what IO-bound fan-out needs: an API gateway waiting on 20 backends per request spends almost all its
time waiting, and the event loop turns that waiting into near-free multiplexing.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A Node.js server holds 5,000 open connections on one event loop. One request starts a synchronous image transcode that takes 800ms of pure CPU. What do the other 4,999 connections experience?",
  "options": [
    {
      "label": "Nothing unusual; the loop keeps serving them while the transcode runs",
      "feedback": "Tempting, because the event loop feels concurrent. But it is one thread: while the transcode holds the CPU, no other callback can run at all."
    },
    {
      "label": "They all freeze for the full 800ms, because the single loop thread is busy computing",
      "correct": true,
      "feedback": "Right. The loop's concurrency comes from waiting cheaply, not from computing in parallel. One CPU-bound task serializes every connection behind it, which is why CPU work belongs in a worker pool."
    },
    {
      "label": "Only connections hitting the same endpoint stall; the rest are unaffected",
      "feedback": "The loop does not partition work by endpoint. Every callback shares the one thread, so one long task blocks all of them equally."
    }
  ]
}
\`\`\`

But the event loop has one absolute rule: **never block the loop**. Because one thread drives
everything, any single long operation (a synchronous CPU task, a blocking file read, a
\`JSON.parse\` of a 50MB payload) freezes every other connection until it finishes. A CPU-heavy image
transcode on the event loop serializes the whole server behind it. The fix is to offload CPU work to
a **worker pool** sized to the number of cores, keeping the loop free to do IO.

**Interview nuance:** The crisp rule is "event loops are for waiting, thread/worker pools are for
computing." CPU-bound work does not benefit from an event loop because there is nothing to wait on;
you are limited by cores, so you want exactly one busy worker per core, not async.

### C10k and the OS limits

The **C10k / C10M problem** names the challenge of holding 10,000 (or 10 million) concurrent
connections. It is unsolvable with one blocking thread per connection and requires non-blocking IO
plus tuned OS limits:

- **File descriptors:** every socket is an fd, and the default \`ulimit -n\` is often 1024. Raise
  \`nofile\` (and system-wide \`fs.file-max\`) to hundreds of thousands.
- **Ephemeral ports:** a single source IP connecting to one destination IP:port is limited to roughly
  28,000 outbound connections, so a proxy fanning out to one backend runs out of ports. Fix with
  connection pooling and spreading across multiple destination IPs/ports.
- **Memory per thread:** every thread reserves a stack (8MB by default on glibc, 1MB in a JVM), so
  thousands of threads reserve tens of GB. That is a real cost, though blocking IO is what actually
  caps thread-per-request; event loops sidestep both by not having a thread per connection.

\`\`\`cswidget
{
  "type": "calc",
  "title": "What 10,000 connections cost each model",
  "predictPrompt": {
    "question": "A thread-per-request server holds 10,000 concurrent connections, and 90 percent of each request is spent waiting on a slow database. At the glibc default 8 MB stack, how much address space do those thread stacks reserve?",
    "options": [
      "About 80 MB",
      "About 800 MB",
      "About 8 GB",
      "About 78 GB"
    ]
  },
  "workedExample": "At the initial values, 10,000 concurrent connections on a glibc default 8 MB stack, thread-per-request reserves about 78 GB of address space before a single query runs. Because 90 percent of each request is spent waiting on IO, only about 1,000 of those threads have CPU work to do at any moment: the other 9,000 are parked doing nothing and still holding a stack. The same 10,000 sockets cost an event loop about 98 MB, because there an idle connection is a file descriptor and a small buffer rather than a thread. Now drag the IO wait down toward 0 and watch the parked threads vanish: that is the CPU-bound case, where one busy worker per core beats an event loop and this comparison stops mattering.",
  "inputs": [
    {
      "kind": "slider",
      "id": "connections",
      "label": "Concurrent connections",
      "min": 100,
      "max": 500000,
      "scale": "log",
      "initial": 10000,
      "unit": "connections"
    },
    {
      "kind": "select",
      "id": "stack_mb",
      "label": "Stack reserved per thread",
      "options": [
        {
          "label": "glibc default, follows RLIMIT_STACK (8 MB)",
          "value": 8
        },
        {
          "label": "JVM default (1 MB via -Xss)",
          "value": 1
        },
        {
          "label": "Tuned down deliberately (0.5 MB)",
          "value": 0.5
        }
      ],
      "initial": 0
    },
    {
      "kind": "slider",
      "id": "io_wait_pct",
      "label": "Share of each request spent waiting on IO",
      "min": 0,
      "max": 99,
      "scale": "linear",
      "step": 1,
      "initial": 90,
      "unit": "percent"
    }
  ],
  "outputs": [
    {
      "id": "thread_stacks_gb",
      "label": "Address space reserved for thread stacks",
      "expr": "connections * stack_mb / 1024",
      "format": "number",
      "unit": "GB",
      "sparkline": {
        "over": "connections"
      }
    },
    {
      "id": "cpu_busy_threads",
      "label": "Threads with CPU work to do right now",
      "expr": "connections * (100 - io_wait_pct) / 100",
      "format": "number",
      "unit": "threads"
    },
    {
      "id": "parked_threads",
      "label": "Threads parked on IO, holding a stack, doing nothing",
      "expr": "connections - cpu_busy_threads",
      "format": "number",
      "unit": "threads"
    },
    {
      "id": "eventloop_mb",
      "label": "What the same sockets cost an event loop (about 10 KB each)",
      "expr": "connections * 10 / 1024",
      "format": "number",
      "unit": "MB"
    }
  ],
  "caption": "The parked column is the whole argument. Those threads are not slow, they are asleep, and they are why a thread-per-request box falls over at a few thousand connections while the CPU graph reads 10 percent. Nothing here helps a CPU-bound workload: with the IO wait at 0 the parked column empties and you are back to wanting one busy worker per core."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Model",
    "What holds one in-flight request",
    "What idling costs",
    "Where it stops"
  ],
  "rows": [
    [
      "Thread-per-request",
      "a thread, blocked inside the IO call",
      "a reserved stack (8MB on glibc, 1MB in a JVM) plus a scheduler slot, all of it idle while it waits",
      "a few thousand connections, because blocking IO caps it before memory does"
    ],
    [
      "Event loop",
      "a file descriptor registered with epoll or kqueue, on one thread",
      "a descriptor and a little kernel state, no stack",
      "around 100k idle sockets, and one blocking call freezes every one of them"
    ],
    [
      "Event loop plus worker pool",
      "the loop for the waiting, a pool worker for the computing",
      "the same as the event loop, plus N worker threads sized to the core count",
      "the core count for CPU work, which is the ceiling async cannot move"
    ]
  ],
  "highlightCols": [
    "Model"
  ],
  "caption": "Event loops are for waiting, thread and worker pools are for computing. The third row is the one people skip: a JSON.parse of a 50MB payload or an image transcode left on the loop serializes the whole server behind it, so CPU work is offloaded rather than made async."
}
\`\`\`

Recap: CPU-bound work wants a worker pool sized to cores, IO-bound fan-out wants an event loop
multiplexing many connections via epoll/kqueue, never block the loop with CPU or blocking IO, and
past ~10k connections you must raise fd limits, pool connections around the ephemeral-port ceiling,
and stop paying a thread and its stack per connection.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Pick the concurrency model each workload wants.",
  "buckets": [
    "Worker pool sized to cores",
    "Event loop"
  ],
  "items": [
    {
      "label": "Video transcoding service where each request needs 500ms of CPU",
      "bucket": "Worker pool sized to cores",
      "feedback": "Pure compute has nothing to wait on, so async buys nothing. You want exactly one busy worker per core with a bounded queue in front."
    },
    {
      "label": "API gateway that fans out to 20 backends and mostly waits on the network",
      "bucket": "Event loop",
      "feedback": "The work is almost entirely waiting, so multiplex thousands of in-flight requests on a few threads via 'epoll' instead of parking a thread, stack reservation and all, per blocking call."
    },
    {
      "label": "Chat server holding 100,000 mostly idle WebSocket connections",
      "bucket": "Event loop",
      "feedback": "Idle connections should cost a file descriptor, not a thread. This is the C10k shape, and at this scale you also raise 'nofile' and 'fs.file-max'."
    },
    {
      "label": "Endpoint that gzips a large report on every request",
      "bucket": "Worker pool sized to cores",
      "feedback": "Tempting to leave on the async server since it looks like just a library call, but synchronous compression is CPU work that would freeze the loop. Offload it to workers."
    }
  ],
  "reveal": "In the design exercise, lead with the CPU-bound vs IO-bound call for each workload, then name the model, say why the other model fails for it, and list the OS limits (fd count, ephemeral ports, per-thread memory) you would tune past 10k connections."
}
\`\`\`
`.trim()

export const systemDesignLevel1: DesignLevel = {
  id: 1,
  slug: "foundations",
  title: "Level 1: Foundations & Mental Models",
  tagline: "The networking, API-contract, and performance fundamentals every later design assumes.",
  estimatedHours: 9,
  modules: [
    {
      id: "sd-l1-m1",
      title: "Networking & the Request Lifecycle",
      description:
        "Trace a request from the address bar to a database row and back, naming every hop (DNS, TCP, TLS, CDN, LB, proxy, app, cache, database), the latency each adds, and where each can fail.",
      lessons: [
        {
          id: "sd-l1-network-stack",
          title: "The Network Stack (OSI / TCP-IP)",
          summary:
            "Reason in the practical 5-layer stack and know that L4 sees only the 4-tuple while L7 can read and route on request content.",
          estimatedMinutes: 20,
          difficulty: "easy",
          skills: ["networking", "osi"],
          teach: {
            markdown: networkStackTeach,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l1-network-stack-apply",
            prompt:
              "Explain the layers a browser request traverses from app code down to the wire, and label which component (LB, proxy, TLS terminator, app) operates at which layer.",
            thinkAbout: [
              "What is the practical 5-layer view versus the OSI reference?",
              "Why is the L4-vs-L7 distinction the one that actually matters for LBs and proxies?",
              "What does the 4-tuple identify about a connection?",
            ],
            modelAnswerOutline: [
              "Assume a browser calling `https://api.example.com/orders`, reasoned in the practical 5-layer stack (link / IP / transport / TLS / HTTP) rather than strict OSI, which is a teaching reference.",
              "**Top down from app code:** the app emits an HTTP request at L7 (method, path, headers, body); it is serialized into a TLS record (encryption and identity), handed to TCP at L4 which segments it and adds sequence numbers and the destination port (443), wrapped in an IP packet at L3 with source and destination addresses, and framed at L2 (Ethernet) onto the wire. Each layer only understands its own header; a router at L3 never reads the HTTP path.",
              "**Components mapped to layers:** an L4 load balancer (NLB, IPVS) operates on TCP, sees the 4-tuple `(client IP:port, VIP:443)`, and forwards the connection to a backend pinned by that tuple, reading nothing above TCP. A TLS terminator (edge box, ALB, Envoy) operates at the TLS layer: it decrypts, which is what unlocks L7. A reverse proxy or L7 LB (Envoy, NGINX, ALB) operates at L7: with TLS terminated it reads `Host` and path, routes `/orders` to the orders pool, and applies per-route retries and rate limits. The app server also lives at L7.",
              "**The key tradeoff:** L4 is fast, cheap, and protocol-agnostic but blind to content, so it cannot do path or header routing. L7 can route on anything but must terminate TLS and parse every request, costing CPU and latency. A common real topology is L4 at the very edge (raw throughput, DDoS absorption) fronting an L7 proxy fleet.",
              "**Why the 4-tuple matters:** it is the connection's identity. It lets one client hold many connections to one server (different ephemeral source ports), lets NAT multiplex hosts behind one IP by rewriting ports, and forces L4 LBs to pin flows to backends.",
              "Common wrong turn: claiming a network (L4) load balancer routes by URL or cookie. It cannot see them; that requires an L7 proxy that has terminated TLS.",
            ],
          },
          practice: {
            id: "sd-l1-network-stack-practice",
            prompt:
              "Design the edge layering for Cloudflare-style traffic where the front tier must absorb a 500 Gbps volumetric DDoS attack yet still route /api/* and /static/* to different origin pools. Explain which tier operates at L4 versus L7, and why you cannot do the whole job at a single layer.",
            thinkAbout: [
              "Why does DDoS absorption want the cheapest, most stateless filtering possible?",
              "What does completing a TCP+TLS handshake prove about the traffic that survives tier 1?",
              "Why would terminating TLS on raw attack traffic defeat the purpose?",
            ],
            modelAnswerOutline: [
              "Split the edge into two tiers because the requirements pull in opposite directions: DDoS absorption wants the cheapest, most stateless, protocol-agnostic filtering, and path routing requires reading L7, which is expensive per request.",
              "**Tier 1 is L3/L4.** Anycast advertises the same IPs from every POP so a volumetric flood spreads geographically across dozens of sites instead of concentrating on one. At each POP, L4 scrubbing (XDP/eBPF or hardware) drops spoofed SYN floods and malformed packets by inspecting only IP and TCP headers, with SYN-cookie defense so no per-connection state is held for half-open floods. This tier must stay at L4: at 500 Gbps you cannot afford to terminate TLS and parse HTTP on attack traffic, and most volumetric attacks are not even valid HTTP.",
              "**Tier 2 is L7,** reached only by traffic that survived tier 1 and completed a TCP+TLS handshake (which already filters most spoofed sources, since a spoofer cannot complete the handshake). Envoy or NGINX terminates TLS, reads Host and path, and routes `/api/*` to the origin API pool and `/static/*` to the cache/object-store pool. L7 rate limiting, WAF rules, and bot scoring also run here because they need request content.",
              "**Why not one layer:** an L4 tier is blind to `/api` vs `/static`, so it physically cannot route by path. An L7-only edge would have to terminate TLS on the entire flood, and TLS handshakes are the expensive part, so a volumetric attack would exhaust CPU long before you filtered it. Layering lets cheap stateless work shed the bulk while expensive stateful work sees only legitimate-looking, handshake-completing traffic.",
              "Common wrong turn: trying to do WAF/path routing at L4 (impossible, it cannot see the path) or terminating TLS on raw attack traffic (burns the CPU you are trying to protect).",
            ],
          },
        },
        {
          id: "sd-l1-dns",
          title: "DNS Resolution & Traffic Steering",
          summary:
            "Use the cached resolver chain, TTL tradeoffs, and GeoDNS/latency/weighted routing with health checks to steer users to the nearest healthy region.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["dns", "routing", "failover"],
          teach: {
            markdown: dnsTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-dns-apply",
            prompt:
              "Design the DNS setup for a globally deployed API: specify record types, TTLs, and how you steer users to the nearest healthy region.",
            thinkAbout: [
              "What is the resolver chain and where does caching happen at each hop?",
              "What does TTL trade off, and why is failover not instant?",
              "How does GeoDNS or latency-based routing steer traffic?",
            ],
            modelAnswerOutline: [
              "Assume `api.example.com` served from three regions (us-east, eu-west, ap-south), each fronted by a regional load balancer with a stable IP or hostname. Goal: send each user to the nearest healthy region with fast-enough failover.",
              "**Records:** at the apex `example.com` use an ALIAS/ANAME (not a CNAME, which is illegal at the apex) pointing at the CDN or LB. For `api.example.com` use latency-based routing on Route 53 (or GeoDNS if data residency matters more than raw latency), one record set per region, each an ALIAS to that region's ALB and each attached to a **health check** probing a real `/healthz` endpoint. Publish both A and AAAA so IPv6 clients get a native answer.",
              "**TTL: 60s on the API records.** Short enough that a failover propagates in roughly a minute for well-behaved resolvers; accept the higher query volume because the authoritative provider is built for it. Not 5s (marginal benefit, resolver noise, some resolvers clamp it) and not 3600s (an hour to fail away from a dead region is unacceptable for an API).",
              "**Steering and failover:** latency-based routing returns the region with the lowest RTT to the user's recursive resolver. When a region's health check fails, the authoritative server stops returning its IP, so new resolutions flow to the next-nearest healthy region. Existing clients keep using the dead IP until their cache expires (up to the TTL plus resolver misbehavior), so the regional LB and client retries must fail fast so a stuck user recovers on the next request.",
              "**The tradeoff stated out loud:** DNS failover is eventually-consistent and best-effort, minutes not milliseconds, because you do not control downstream caches. For true instant failover within a region, rely on the L4/L7 LB and health checks, not DNS. DNS gets the user to the right region; the LB handles per-request routing and instant backend failover.",
              "Common wrong turn: assuming a 60s TTL means 60s guaranteed failover. Resolvers cache and clamp; treat DNS failover as a coarse, minutes-scale lever and put the fast failover in the LB.",
            ],
            rubric: [
              {
                name: "Record types and apex handling",
                weak: "Uses a CNAME at the zone apex or omits concrete DNS record types for the API and regional load balancers.",
                adequate:
                  "Specifies A or ALIAS records pointing to regional endpoints, without addressing IPv6 or apex restrictions.",
                strong:
                  "Uses ALIAS or ANAME at the apex, regional ALIAS records for the API subdomain, and publishes both A and AAAA records.",
              },
              {
                name: "TTL and failover reality",
                weak: "Picks an extreme TTL like 1 hour or claims a 60-second TTL guarantees instant zero-error failover.",
                adequate:
                  "Chooses a short TTL near 60 seconds, yet glosses over resolver caching and clamping behavior.",
                strong:
                  "Sets ~60s TTLs, explains resolver caching makes DNS failover minutes-scale, and relies on LBs for instant intra-region failover.",
              },
              {
                name: "Global steering and health checks",
                weak: "Returns static IPs or round-robin DNS with no geographic awareness and no automated health probes.",
                adequate:
                  "Picks latency-based routing or GeoDNS, without tying each region's record set to a real `/healthz` check.",
                strong:
                  "Combines latency-based routing or GeoDNS with active `/healthz` probes that withdraw unhealthy regions automatically.",
              },
            ],
          },
          practice: {
            id: "sd-l1-dns-practice",
            prompt:
              "Design the DNS and traffic-steering cutover for a Netflix-scale blue-green deploy where you must shift 5% of global traffic to a new stack, watch error rates, and roll back within 2 minutes if p99 errors spike. Specify records, TTLs, and exactly what 'roll back in 2 minutes' depends on.",
            thinkAbout: [
              "Can DNS weight changes alone honor a 2-minute rollback SLO, given resolver caching?",
              "Where does the fast, deterministic traffic-shift lever actually live?",
              "How do you keep the green fleet's error signal isolated and readable?",
            ],
            modelAnswerOutline: [
              "Use weighted DNS routing as the coarse traffic split and lean on load-balancer-level shifting for the fast, precise control, because DNS alone cannot hit a 2-minute rollback reliably.",
              "**Setup:** two record sets for `api.example.com`, blue (current, weight 95) and green (new, weight 5), each an ALIAS to its own regional LB fleet with health checks. TTL deliberately low, 30 to 60s, so a weight change propagates quickly. Roll out the 5% by setting green's weight, then watch green's p99 error rate and latency on its own dashboards (isolated because green is a distinct fleet).",
              "**The catch, said explicitly:** 'roll back in 2 minutes' cannot depend purely on DNS, because even at a 30s TTL some resolvers cache longer and clients that already resolved green keep hitting it. The real fast lever is at the LB/app tier: put the blue-green split behind a single L7 proxy (Envoy) that shifts weights instantly via config push, so DNS just points everyone at the proxy and rollback is a proxy config change taking effect in seconds. (Alternative: a feature flag / router at the app edge.) DNS weighting becomes the coarse regional dial; proxy weighting is the instant one.",
              "**Rollback sequence:** alert fires on green p99 error spike; automation flips the proxy weight for green to 0 (seconds), and separately sets green's DNS weight to 0 (minutes, to drain cached clients). Green fleet stays warm until traffic drains so the canary can be retried.",
              "**Tradeoff:** a pure DNS canary is simple but its rollback is bounded below by TTL plus resolver misbehavior, so it is minutes-scale and unreliable for a 2-minute SLO. Fronting with an L7 proxy gives second-scale, deterministic shifting at the cost of an extra hop.",
              "Common wrong turn: promising a 2-minute rollback from DNS weight changes alone; resolver caching makes that unsafe. Put the fast shift in the proxy, use DNS for the coarse split.",
            ],
          },
        },
        {
          id: "sd-l1-tcp-udp",
          title: "TCP & UDP Fundamentals",
          summary:
            "Why a new TCP connection costs a round trip before any data moves, and how keep-alive, multiplexing and closer endpoints buy those round trips back.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["tcp", "udp", "latency"],
          teach: {
            markdown: tcpUdpTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-tcp-udp-apply",
            prompt:
              "Explain why a chatty API over new connections is slow on a high-latency link, and list three ways to fix it without changing business logic.",
            thinkAbout: [
              "What does the 3-way handshake cost before any data flows?",
              "How does connection reuse amortize that cost?",
              "When is UDP the right choice despite losing reliability?",
            ],
            modelAnswerOutline: [
              "Assume a mobile client on a 200ms RTT link calling an API that makes 30 small sequential requests, each opening a fresh HTTPS connection.",
              "**Why it is slow:** each new connection pays a TCP 3-way handshake (1 RTT = 200ms) plus a TLS 1.3 handshake (~1 more RTT = 200ms) before the first request byte, then at least 1 RTT for the response. Roughly 600ms per call of overhead doing no work, times 30 calls if serialized: seconds of pure ceremony. On top of that, every fresh connection restarts TCP slow start with a tiny congestion window, so even the data transfer is throttled and never reaches full throughput before the short connection closes.",
              "**Fix 1, keep-alive plus connection pooling:** reuse one warm connection for all 30 requests. Pay the handshake once and keep the congestion window that slow start opened, so later requests are both handshake-free and full-speed. Almost every HTTP client and database driver does this via a pool; the fix is often just enabling and sizing it.",
              "**Fix 2, HTTP/2 multiplexing:** one TCP+TLS connection carries all 30 requests concurrently as independent streams. One handshake, one slow start, and the requests do not even serialize, so wall-clock time collapses toward a single round trip's worth of latency.",
              "**Fix 3, move the endpoint closer (edge POP / CDN):** terminate TLS at a POP near the user so the expensive handshakes traverse a 20ms hop instead of 200ms, and let the POP hold a warm, pooled long-haul connection to origin. Every remaining round trip is simply cheaper.",
              "**Tradeoff and the UDP scope:** pooling and H2 add a little client/proxy complexity and connection-management state, but the latency win on high-RTT links is enormous. If the data were loss-tolerant and latency-critical (voice/video/telemetry), consider UDP, accepting no retransmission because late data is useless there; not the case for a transactional API.",
              "Common wrong turn: opening a new connection per request, which multiplies handshake and slow-start cost by the request count and can exhaust ephemeral ports (TIME_WAIT) on a busy client.",
            ],
          },
          practice: {
            id: "sd-l1-tcp-udp-practice",
            prompt:
              "Design the transport strategy for Zoom-scale live video where 1 million concurrent participants need sub-150ms glass-to-glass latency, plus a separate reliable control channel for join/leave and chat. Choose TCP vs UDP for each path and justify, and explain how you handle packet loss on the media path.",
            thinkAbout: [
              "Why does retransmission fundamentally conflict with a 150ms glass-to-glass budget?",
              "Which data in this system cannot tolerate loss, and what transport does it deserve?",
              "Without TCP, where do loss handling and congestion control come from on the media path?",
            ],
            modelAnswerOutline: [
              "Split media and control onto different transports because they have opposite requirements.",
              "**Media path: UDP** (typically SRTP over UDP, or a QUIC/WebRTC data path). Glass-to-glass under 150ms is impossible with retransmission: a lost packet, retransmitted, arrives 1+ RTT late, after the moment it was meant to be played, so it is useless. TCP would also stall the entire stream on any single loss (head-of-line blocking) while retransmitting, causing the freeze-then-catch-up artifact.",
              "**Loss handling without retransmission:** forward error correction (send redundant parity so the receiver reconstructs a lost packet without asking), packet loss concealment (interpolate a missing audio frame), and adaptive bitrate that lowers resolution when the network degrades. Congestion control happens at the app layer (WebRTC/GCC bandwidth estimation) since UDP gives none for free.",
              "**Control path: TCP** (or a reliable QUIC stream). Join, leave, mute state, chat, and roster updates must be delivered in order and not lost; a dropped 'user left' event corrupts UI state. Latency here is human-scale, so TCP's reliability and ordering are worth the handshake and retransmit cost. Keep this connection warm and pooled per client.",
              "**Scale:** 1M concurrent participants means no peer mesh; route media through Selective Forwarding Units (SFUs) in regional POPs near users, so each client has one short-RTT UDP path to its nearest SFU and the SFU fans out. Keeping per-hop RTT low is the only way to stay under 150ms once encode/decode and jitter-buffer time are subtracted.",
              "**Tradeoff:** UDP forces rebuilding loss handling (FEC, concealment, app-layer congestion control), real complexity, but it is the only way to hit the latency target. TCP for control is the easy, correct default because its data cannot tolerate loss and can tolerate latency.",
              "Common wrong turn: running media over TCP for 'reliability.' Its head-of-line blocking and retransmits guarantee missing the latency budget; reliability is the wrong goal for live media.",
            ],
          },
        },
        {
          id: "sd-l1-tls-https",
          title: "TLS / HTTPS & the Secure Handshake",
          summary:
            "TLS 1.3 is a 1-RTT handshake; cut cost with resumption and reuse, choose the termination point deliberately, and use mTLS for service identity.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["tls", "security", "mtls"],
          teach: {
            markdown: tlsHttpsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-tls-https-apply",
            prompt:
              "Design TLS termination for a multi-region service: decide where you terminate, how you cut handshake latency, and how services authenticate each other.",
            thinkAbout: [
              "Where do you terminate TLS and what is the latency vs security tradeoff?",
              "How do session resumption and 0-RTT cut handshake cost, and what is the replay caveat?",
              "Why use mTLS between services?",
            ],
            modelAnswerOutline: [
              "Assume a multi-region service behind a CDN, with regional L7 proxies (Envoy/ALB) in front of app fleets, and internal service-to-service calls within each region.",
              "**Termination: at the regional edge proxy** (and optionally at the CDN POP for static content). This offloads TLS crypto from app servers, centralizes certificate management, and lets the L7 proxy read the request for path/header routing, which an L4 passthrough could not do. Behind the edge, re-encrypt to backends rather than sending plaintext, because 'internal network is trusted' is a weak assumption in a multi-tenant cloud VPC. Terminate at edge for features and offload, re-encrypt inward for confidentiality.",
              "**The explicit tradeoff:** full end-to-end passthrough would hide requests even from your own LB but costs L7 routing and puts crypto on every app server; edge-terminate-plus-reencrypt is the pragmatic middle.",
              "**Cutting handshake latency:** (1) TLS 1.3 everywhere, so a fresh handshake is 1 RTT, not 1.2's two. (2) Session resumption with tickets so returning clients skip the certificate exchange. (3) Terminate at a nearby POP so full handshakes happen over a short RTT, and keep warm pooled connections from POP to origin so the long-haul leg rarely re-handshakes. (4) Enable 0-RTT only for idempotent GETs, never mutations: 0-RTT early data is replayable, so a captured `POST /charge` could be resent.",
              "**Automate cert rotation** (ACM/ACME): an expired cert on the edge is a classic total outage.",
              "**Service-to-service auth: mTLS** via a service mesh (Istio/Linkerd) or SPIFFE identities. Each service presents a short-lived cert from an internal CA and both sides verify, so 'is this really the orders service' is answered cryptographically, not by IP allowlist. That is the zero-trust posture: network location grants nothing; identity is the cert.",
              "Common wrong turn: treating the handshake as free (it is 1 RTT plus crypto, worth optimizing), forgetting cert rotation (the top outage cause), or enabling 0-RTT on non-idempotent endpoints.",
            ],
            rubric: [
              {
                name: "Termination boundary and tradeoff",
                weak: "Terminates TLS blindly or skips explaining what edge termination gains and exposes inside the VPC.",
                adequate:
                  "Terminates TLS at the regional edge proxy for L7 routing, without stating whether internal traffic re-encrypts.",
                strong:
                  "Terminates at the regional edge proxy for L7 routing and offload, re-encrypts inward, and notes automated cert rotation.",
              },
              {
                name: "Handshake latency levers",
                weak: "Treats TLS handshakes as free or enables 0-RTT early data on state-changing POST endpoints.",
                adequate:
                  "Names TLS 1.3 and session resumption, but omits POP proximity, pooled origin links, or the 0-RTT replay risk.",
                strong:
                  "Uses TLS 1.3, session resumption, nearby edge POPs with warm origin pools, and restricts 0-RTT strictly to idempotent GETs.",
              },
              {
                name: "Service-to-service identity",
                weak: "Relies on private VPC IP allowlists alone to authenticate internal calls between microservices.",
                adequate:
                  "Proposes mutual TLS between services without explaining how certificates are issued or rotated.",
                strong:
                  "Adopts mTLS with short-lived SPIFFE or mesh-managed certs so both sides verify cryptographic identity on every call.",
              },
            ],
          },
          practice: {
            id: "sd-l1-tls-https-practice",
            prompt:
              "Design the TLS and identity architecture for a bank's payment microservices where a compliance rule forbids plaintext on any wire, even inside the VPC, and every service call must be cryptographically attributable to a specific service identity for audit. Explain termination, key rotation, and how you keep the added crypto from blowing the latency budget.",
            thinkAbout: [
              "Where does plaintext exist in an edge-terminate design, and why does that violate the rule here?",
              "How do short-lived, auto-rotated certificates change the blast radius of a leaked key?",
              "Which crypto cost dominates (handshakes or steady-state), and what amortizes it?",
            ],
            modelAnswerOutline: [
              "The 'no plaintext anywhere' and 'every call attributable' rules push to end-to-end mTLS with a service mesh, not edge-terminate-and-trust-the-network.",
              "**Encryption on every wire:** do not terminate to plaintext behind the edge. The public edge terminates the client's TLS (or passes through), and every internal hop runs its own mTLS connection, so no packet is ever plaintext on any wire. A sidecar proxy sits next to each service and handles the TLS so app code stays simple, whether that is Istio sidecar mode (Envoy sidecars) or Linkerd (its own Rust micro-proxy); plaintext only exists inside the loopback between app and its own sidecar, which never touches a wire.",
              "**Attributable identity:** mTLS with SPIFFE/SPIRE-issued identities. Each service gets an X.509 SVID encoding its identity (e.g. `spiffe://bank/payments/settlement`). Both sides verify certs on every connection, so every call is provably from a named service, and the mesh emits audit logs keyed by that identity. Authorization policies ('only settlement may call ledger-write') are enforced on identity, not IP.",
              "**Key rotation:** short-lived certs, on the order of hours, auto-rotated by SPIRE. Short lifetimes shrink the blast radius of a leaked key and remove the manual-rotation outage risk; the mesh rotates transparently, so no midnight cert-expiry outage.",
              "**Keeping latency in budget:** (1) TLS 1.3 for 1-RTT handshakes; (2) aggressive connection reuse/pooling between sidecars so the handshake amortizes over thousands of requests (steady state is symmetric-key encryption, cheap and often hardware-accelerated AES-NI); (3) session resumption for reconnects; (4) shallow call graphs so handshake RTTs do not stack. Do not enable 0-RTT: these are payment mutations, and 0-RTT's replay risk is unacceptable for a charge.",
              "**Tradeoff:** full mesh mTLS is operationally heavy (CA, sidecars, rotation infra) and adds a small per-connection cost, but it is the only way to satisfy 'encrypted everywhere, attributable everywhere.' The latency hit is contained because reuse makes handshakes rare and symmetric crypto is cheap.",
              "Common wrong turn: edge-terminating to plaintext internally 'because the VPC is private,' which violates the compliance rule, or using long-lived certs that become a rotation-outage and leak-blast-radius problem.",
            ],
          },
        },
        {
          id: "sd-l1-http-versions",
          title: "HTTP/1.1 vs 2 vs 3 (QUIC)",
          summary:
            "Where head-of-line blocking actually lives in HTTP/1.1, HTTP/2 and HTTP/3, and why H3 belongs at the mobile edge while H2 and gRPC stay internal.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["http", "quic", "protocols"],
          teach: {
            markdown: httpVersionsTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-http-versions-apply",
            prompt:
              "Choose the HTTP version(s) for a public API plus its internal microservices and justify each with its failure and latency profile.",
            thinkAbout: [
              "Where does head-of-line blocking bite in H1, H2, and H3?",
              "When does HTTP/3 over QUIC actually win?",
              "What protocol does gRPC use today?",
            ],
            modelAnswerOutline: [
              "Assume a public API serving mostly mobile and browser clients over the open internet, and a fleet of internal microservices on a low-loss datacenter network.",
              "**Public edge: HTTP/3 (QUIC) with HTTP/2 fallback.** Public clients are on mobile and lossy links, exactly where H3 wins. Per-stream reliability means one lost packet stalls only its own stream, avoiding the TCP-level HOL blocking that hurts H2 on lossy networks. QUIC's connection migration keeps a user's connection alive across a Wi-Fi-to-cellular switch instead of forcing a fresh handshake, and its combined transport+TLS handshake shaves a round trip. Keep H2 as a fallback because some networks and middleboxes block or throttle UDP, and older clients need it.",
              "**Latency and failure profile of the edge choice:** faster handshake, no cross-stream stalls on loss; if UDP is blocked, fall back cleanly to H2 over TCP.",
              "**Internal microservices: HTTP/2, via gRPC.** gRPC runs on H2 today, and internal RPC benefits from H2's multiplexed streams and streaming support with contract-first Protobuf. The internal network is stable and low-loss, so H2's one weakness, TCP-level HOL blocking under packet loss, rarely triggers; H3 would add operational complexity and user-space congestion-control CPU cost for little benefit.",
              "**Why not H1 anywhere new:** one request per connection forces ~6 connections per host (6 handshakes, 6 slow starts) and blocks per request; H2 multiplexing strictly dominates it on the same TCP transport.",
              "**The committed tradeoff:** H3 at the edge buys mobile/lossy-network resilience and connection migration at the cost of UDP-middlebox risk (mitigated by H2 fallback); H2/gRPC internally buys mature multiplexed RPC on a network where H3's loss-resilience advantage does not pay for itself.",
              "Common wrong turn: rolling H3 everywhere including stable internal links, where it adds CPU and operational cost for a benefit (loss resilience, migration) that a low-loss datacenter never needs.",
            ],
          },
          practice: {
            id: "sd-l1-http-versions-practice",
            prompt:
              "Choose and justify the HTTP protocol strategy for a mobile game backend where players on flaky 4G in moving vehicles need low-latency state sync, plus a companion web dashboard and internal matchmaking services. Explain the failure mode you are optimizing against on the mobile path and where you would not use HTTP/3.",
            thinkAbout: [
              "What happens to a TCP connection when a moving vehicle's IP changes between towers?",
              "Which state updates tolerate loss, and is even QUIC's reliability unwanted for them?",
              "Where does H3 earn nothing, and what should those links use instead?",
            ],
            modelAnswerOutline: [
              "The dominant constraint is players on flaky, mobile 4G in moving vehicles, the textbook case for HTTP/3, so the mobile path drives the decision.",
              "**Mobile game clients: HTTP/3 over QUIC**, optimizing against two failure modes. First, packet loss: on 4G, loss is frequent, and under H2 a single lost TCP packet head-of-line-blocks every multiplexed stream until retransmission, so one dropped packet stalls unrelated state updates. QUIC's per-stream reliability confines the stall to the affected stream. Second, network changes: a moving vehicle hands off between cell towers and Wi-Fi, changing IP; under TCP that breaks the 4-tuple and forces a full reconnect and re-handshake mid-game. QUIC's connection migration keeps the same connection ID across the IP change, so the session survives. The faster QUIC handshake also helps on reconnects. Keep H2 fallback for networks that block UDP.",
              "**For the truly latency-critical, loss-tolerant real-time state** (position updates), additionally consider a raw UDP or WebRTC data channel, since even QUIC's reliability is unwanted for data that is stale on arrival; for reliable game events QUIC is the sweet spot.",
              "**Companion web dashboard: H2 with H3 where available.** Not latency-critical or mobile-hostile, so H2 multiplexing over one connection is plenty; H3 is a nice-to-have.",
              "**Internal matchmaking and game services: H2/gRPC.** Contract-first Protobuf RPC on a stable, low-loss datacenter network. Exactly where NOT to use H3: the loss-resilience and migration benefits do not apply on a clean internal link, and H3's user-space congestion control just adds CPU and operational complexity.",
              "**Tradeoff:** H3 on mobile buys survival of loss and network handoffs at the cost of UDP-middlebox risk (mitigated by fallback); H2/gRPC internally is the boring correct choice where H3 earns nothing.",
              "Common wrong turn: forcing H3 on internal services for consistency, paying its cost with none of its mobile-network benefit, or running reliable game events over plain UDP and then reinventing retransmission badly.",
            ],
          },
        },
        {
          id: "sd-l1-request-lifecycle",
          title: "End-to-End Request Lifecycle",
          summary:
            "Name every hop from browser cache to database and back, the RTT each adds, the cache that can short-circuit it, and the timeout that bounds it.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["request-lifecycle", "caching"],
          teach: {
            markdown: requestLifecycleTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-request-lifecycle-apply",
            prompt:
              "Trace a request from browser to database and back for a signed-in user hitting a dynamic page, naming every hop and the cache at each layer.",
            thinkAbout: [
              "What RTTs are added at each step from DNS through TLS to first byte?",
              "Where can a cache short-circuit the path, and what changes on a hit vs miss?",
              "What are the failure points and timeouts at each hop?",
            ],
            modelAnswerOutline: [
              "Assume a signed-in user loading their dashboard at `https://app.example.com/dashboard`, dynamic and personalized, served from a CDN-fronted, multi-tier backend.",
              "**1-4, getting connected:** browser cache / service worker first (0 RTT; personalized HTML usually not cacheable here, but static assets and prior API responses may be; a fresh hit ends the chain). DNS: usually cached (0 RTT), cold miss adds a resolver walk; failure mode is a resolution timeout. TCP: ~1 RTT handshake, skipped on a pooled connection; failure is a connect timeout. TLS 1.3: ~1 RTT (0-RTT on resumption), so cold is ~2 RTTs before the first request byte; failure is an expired cert.",
              "**5-7, the edge:** CDN/anycast POP routes to the nearest POP and terminates TLS near the user. For this dynamic personalized page the CDN cannot cache the HTML, so it proxies to origin while still caching the page's static assets: the key point for a signed-in user. WAF inspects and can block early. LB (L4) then reverse proxy / API gateway (L7) do routing, rate limiting, auth offload; failure is 502/503/504 when backends are unhealthy.",
              "**8-10, the app tier:** app server validates the session token/JWT (failure: 401), then checks the app cache (Redis) before the DB. Hit: ~1ms, skip the DB. Miss: query the DB, then populate Redis (cache-aside). This cache is the real short-circuit for a logged-in user. The database plus downstream services are the authoritative read and fan-out, each hop with its own timeout and ideally a circuit breaker.",
              "**11, the response path:** serialize (JSON), compress (brotli), set Cache-Control/ETag so the browser can revalidate cheaply next time, CDN fills static assets, client renders.",
              "**Hit vs miss:** a warm path (reused connection plus Redis hit) answers in single-digit ms; a cold path (new connection, Redis miss, DB plus fan-out) is hundreds of ms.",
              "Common wrong turn: assuming the CDN caches the signed-in HTML. It generally cannot; the browser cache and Redis do the caching, and the CDN's job is TLS termination near the user and static-asset acceleration. Also: forgetting per-hop timeouts, so one slow downstream stalls the whole request.",
            ],
            rubric: [
              {
                name: "End-to-end hop sequence",
                weak: "Skips major connection setup or edge hops such as DNS, TLS handshake, WAF, or L4 and L7 load balancing.",
                adequate:
                  "Walks browser through DNS, TCP, TLS, edge, app, and DB, but omits the return path or rough RTT costs.",
                strong:
                  "Traces every hop from browser through DNS, TCP, TLS 1.3, edge, app, cache, and DB, noting RTTs and response compression.",
              },
              {
                name: "Per-layer caching boundaries",
                weak: "Assumes the CDN caches personalized HTML for signed-in users or treats caching as a single generic layer.",
                adequate:
                  "Names browser, CDN, and Redis caches, without clarifying which assets each layer can safely hold.",
                strong:
                  "Distinguishes browser and CDN caching of static assets from Redis app caching as the real short-circuit for signed-in HTML.",
              },
              {
                name: "Failure modes and timeouts",
                weak: "Describes only the healthy request path with no failure points, error codes, or hop timeouts.",
                adequate:
                  "Mentions one failure such as a database error, without addressing timeouts or upstream gateway errors.",
                strong:
                  "Calls out concrete failure points per hop, including DNS or connect timeouts, expired certs, 502/504s, and bounded downstream calls.",
              },
            ],
          },
          practice: {
            id: "sd-l1-request-lifecycle-practice",
            prompt:
              "Trace and optimize the request lifecycle for an Amazon-style product page under a Black Friday spike (200k RPS, 60% signed-in) where p99 must stay under 300ms. Name each hop's cache, say what you cache versus what you cannot, and identify the two hops most likely to be your bottleneck.",
            thinkAbout: [
              "How do you split the page between shared cacheable data and per-user data?",
              "What does a hot doorbuster product do to a single cache key, and how do you defend?",
              "Which hop absorbs the connection-setup flood at 200k RPS?",
            ],
            modelAnswerOutline: [
              "Assume a product detail page: mostly-shared product data (title, images, price, description) plus a personalized strip (cart, recommendations, 'buy again'). Split the page by cacheability; that split is what makes 200k RPS at p99 under 300ms possible.",
              "**Browser cache / CDN:** shared product data and all static assets cached aggressively at the CDN with a short TTL plus stale-while-revalidate, so the vast majority of product-data reads never reach origin. At 200k RPS the CDN absorbing the shared load is the only way to survive. Edge-cache the product HTML fragment or serve a cacheable shell and hydrate the personalized parts client-side.",
              "**Personalized strip (60% signed-in):** cannot be CDN-cached (per-user). Fetched via a separate API call and served from an app-tier Redis cache keyed per user, with the cart in Redis and recommendations precomputed offline and cached. Redis hit ~1ms; the DB only on miss.",
              "**Database:** authoritative product and inventory data behind Redis (cache-aside) and read replicas; writes (inventory decrement) go to the primary.",
              "**Bottleneck 1: the database on cache misses / hot keys.** A doorbuster product is a single cache key every request wants; a miss or expiry causes a thundering herd. Defend with request coalescing (single-flight so one miss repopulates while others wait), jittered TTLs, and pre-warming hot products. Inventory decrement is a write hot spot: atomic Redis counters or a dedicated inventory service, not a row lock.",
              "**Bottleneck 2: TLS/connection setup at the edge.** 200k RPS of new mobile connections is a handshake flood: keep connections warm/pooled, terminate TLS at the POP with session resumption, and use H2/H3 multiplexing so one connection carries many requests.",
              "**Holding p99 under 300ms:** shared data from the edge, Redis with herd protection for personalized data, aggressive connection reuse, per-hop timeouts with circuit breakers so a slow recommendations service degrades to a generic strip instead of stalling the page, and graceful degradation (show the product even if recs are slow).",
              "Common wrong turn: trying to cache the whole personalized page at the CDN (impossible for signed-in users) instead of splitting cacheable shared data from per-user data, or ignoring the hot-key thundering herd a single doorbuster creates.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l1-m2",
      title: "API Design & Contracts",
      description:
        "Choose the right API paradigm, design schema-first contracts that evolve without breaking clients, make mutations safe to retry, and use HTTP semantics, pagination, real-time delivery, and serialization like production systems do.",
      lessons: [
        {
          id: "sd-l1-api-paradigms",
          title: "REST vs gRPC vs GraphQL",
          summary:
            "Match the paradigm to the consumer and traffic shape (REST public, gRPC internal, GraphQL flexible clients) and name what each choice costs.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["api-design", "grpc", "graphql"],
          teach: {
            markdown: apiParadigmsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-api-paradigms-apply",
            prompt:
              "Recommend the API style for (a) a public developer API, (b) internal service-to-service calls, and (c) a mobile client with varied data needs, and defend each.",
            thinkAbout: [
              "What does each paradigm optimize, and what does it cost?",
              "Why is a hybrid (REST/GraphQL edge, gRPC internal) the common real answer?",
              "Where do WebSocket/SSE and queues fit for push and async?",
            ],
            modelAnswerOutline: [
              "Assumptions: a company with external developers, dozens of internal microservices, and a mobile app with many screens.",
              "**(a) Public developer API: REST.** External developers already know REST, want `curl`-debuggable endpoints, and benefit from HTTP caching, standard status codes, and OpenAPI-generated docs and SDKs. The chattiness cost is acceptable because you cannot dictate client behavior and ubiquity matters more than bytes. Version it (`/v1`) and document with OpenAPI.",
              "**(b) Internal service-to-service: gRPC.** You own both ends, so contract-first Protobuf gives typed generated clients, compact binary frames over HTTP/2, and streaming. At high internal QPS the payload reduction (roughly 2 to 3x on mixed payloads) and faster parsing directly cut CPU and tail latency, and the shared `.proto` becomes the enforced contract. Browser-unfriendliness does not matter here.",
              "**(c) Mobile client with varied data needs: GraphQL at the edge** (often via a BFF). Mobile screens need different field combinations and mobile networks punish extra round trips, so letting the client fetch exactly what a screen needs in one request removes over/under-fetching. Add persisted queries plus query-depth and cost limits so a bad client cannot ask for the entire graph, and DataLoader batching to avoid N+1.",
              "**The unifying point:** these coexist. GraphQL or REST at the edge resolves down into gRPC calls between services. For push (a live order-status screen) add SSE or WebSocket; for async work (the confirmation email) drop an event on Kafka rather than block the request.",
              "Common wrong turn: choosing GraphQL or gRPC because they sound modern, before establishing the consumer and traffic shape. gRPC on a public browser API or GraphQL with no cost limiting both cause real production pain.",
            ],
            rubric: [
              {
                name: "Consumer-to-paradigm fit",
                weak: "Forces one style across all three consumers or picks gRPC for external browsers without justification.",
                adequate:
                  "Matches REST to public, gRPC to internal, and GraphQL to mobile, with thin one-line justifications.",
                strong:
                  "Defends REST for public ubiquity, gRPC for typed low-overhead internal RPC, and GraphQL BFFs for varied mobile screens.",
              },
              {
                name: "Named costs and guardrails",
                weak: "Lists only benefits of each paradigm while ignoring over-fetching, binary debugging, or GraphQL query abuse.",
                adequate:
                  "Notes one tradeoff such as GraphQL caching limits, without naming concrete operational mitigations.",
                strong:
                  "States each paradigm's cost and pairs GraphQL with persisted queries, depth or cost caps, and DataLoader batching.",
              },
              {
                name: "Hybrid coexistence and async",
                weak: "Treats the three choices as isolated silos with no account of how edge APIs talk to internal services.",
                adequate:
                  "Notes that edge APIs call internal gRPC services, while omitting where push or async events fit.",
                strong:
                  "Shows REST or GraphQL at the edge resolving to internal gRPC, plus SSE/WebSockets for push and queues for async work.",
              },
            ],
          },
          practice: {
            id: "sd-l1-api-paradigms-practice",
            prompt:
              "Design the API surface for Stripe-scale infrastructure: a public payments API used by millions of external developers, plus the internal fraud, ledger, and notification services behind it that must handle tens of thousands of charge requests per second. Choose paradigms per layer and justify against caching, debuggability, latency, and contract enforcement.",
            thinkAbout: [
              "What do millions of external developers need that internal services do not?",
              "A charge fans out to several services at once. Which of those calls should not block the request at all?",
              "Why does GraphQL buy nothing for a small, stable set of payment resources?",
            ],
            modelAnswerOutline: [
              "Assumptions: external developers integrate over the internet with mixed languages; internally a charge fans out to fraud scoring, ledger writes, and notifications at 10k to 50k QPS.",
              "**Public layer: REST with JSON.** Developers need to `curl` a charge, read predictable status codes, and paste examples into any language. Stripe does exactly this and pairs it with Idempotency-Key support so retries are safe. Version with a date-based scheme, keep evolution additive, document with OpenAPI and auto-generate SDKs.",
              "**Internal layer: gRPC** between the API service and fraud, ledger, and notification services. At 10k+ QPS the Protobuf payload savings and HTTP/2 multiplexing cut both bytes and CPU, and generated stubs make the fan-out ergonomic. The `.proto` files are the enforced cross-team contract, and Protobuf field-number rules keep them evolvable. Fraud scoring can use a streaming RPC if signals arrive incrementally.",
              "**Async layer:** the charge request should not block on sending a receipt email or updating analytics. Publish `charge.succeeded` to Kafka; the notification service consumes independently, decoupling latency and letting each side scale and fail on its own.",
              "**Why not GraphQL here:** the public payments API is a small, stable set of resources (charges, refunds, customers), not a screen-driven UI with varied field needs, so GraphQL's flexibility buys nothing while costing HTTP caching and cost-limiting complexity.",
              "Common wrong turn: forcing one paradigm everywhere. REST internally would waste bytes and CPU at this QPS; gRPC publicly would break `curl` and browser developers. The layered split is what makes it work.",
            ],
          },
        },
        {
          id: "sd-l1-contract-design",
          title: "Contract & Schema-First Design",
          summary:
            "Make a machine-readable schema the source of truth, design for tolerant additive evolution, and enforce compatibility with consumer-driven contract tests in CI.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["api-design", "contracts", "schema"],
          teach: {
            markdown: contractDesignTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-contract-design-apply",
            prompt:
              "Design the contract for a 'create order' endpoint: resource naming, request/response schema, required vs optional fields, and how a client discovers it.",
            thinkAbout: [
              "What is the source of truth for the contract, and how is it enforced?",
              "How do you design for additive, non-breaking evolution?",
              "How do consumer-driven contract tests catch breakage in CI?",
            ],
            modelAnswerOutline: [
              "Assumptions: a REST API consumed by a web app and a mobile app maintained by other teams.",
              "**Source of truth:** an OpenAPI 3 document, checked into the repo, from which the server stub, client SDKs, and docs are generated. CI validates that the running service conforms to it.",
              "**Resource and method:** `POST /v1/orders`. Noun resource, POST to create, returns 201 Created with a `Location: /v1/orders/{id}` header and the created resource body.",
              "**Request schema (JSON, snake_case):** `customer_id` (required), `currency` (required, ISO-4217), `line_items` (required, at least 1, each with sku and quantity), `idempotency_key` (optional but recommended), `note` (optional). Response includes a server-generated `id`, `status` (enum: pending|confirmed|failed), `amount_cents` (integer, explicit units), and `created_at` (ISO-8601). Required vs optional is explicit in the schema, and unknown fields sent by clients are ignored (tolerant reader).",
              "**Discovery:** the client discovers the contract from published OpenAPI docs plus a generated SDK, not by reading source. A sandbox base URL lets them integrate before going live.",
              "**Evolution:** all future change is additive. Adding `discount_cents` later is safe because existing clients ignore unknown fields; never rename `amount_cents` or change `status` from a string to an object. Removing or renaming a field forces a version bump.",
              "**Enforcement:** consumer-driven contract tests (Pact). The web and mobile teams publish the fields and shapes they actually depend on, and provider CI replays those and fails the build if a change would break them.",
              "Common wrong turn: an ad-hoc contract that renames or removes fields between releases, or 'optional' fields that are sometimes missing and sometimes null, both of which break consumers silently.",
            ],
          },
          practice: {
            id: "sd-l1-contract-design-practice",
            prompt:
              "Design the contract governance for a company with 200 microservices owned by 40 teams, where the payments team's PaymentIntent message is consumed by 15 other services. Explain how you prevent one team's schema change from breaking the other 14 consumers, and how the contract stays the source of truth at that scale.",
            thinkAbout: [
              "Where do the schemas live so no team can drift from the wire contract?",
              "What mechanically blocks a breaking change before merge, without a meeting?",
              "How does a field ever actually get removed at this scale?",
            ],
            modelAnswerOutline: [
              "Assumptions: gRPC internally with Protobuf, services deploy independently many times a day, no shared release train.",
              "**Single source of truth:** all `.proto` files live in a central schema repository (a proto monorepo or schema registry). Nobody hand-writes message types; every service generates its stubs from the published protos, so the wire contract and the code cannot drift.",
              "**Compatibility enforcement in CI:** a schema linter (Buf is the standard) runs on every proto change and rejects breaking changes automatically, enforcing the Protobuf rules that matter: never reuse or renumber a field tag, never change a field's type, mark removed fields `reserved`. Additive change (new optional fields, new RPCs) passes; a breaking change fails the PR before merge.",
              "**Consumer awareness:** the schema registry tracks which of the 15 services consume PaymentIntent. A proposed change surfaces the consumer list on the PR so the payments team knows the blast radius. For behavioral (not just structural) expectations, consumer-driven contract tests capture what each of the 14 consumers actually reads, and the provider build replays them.",
              "**Evolution discipline:** to change semantics, add `payment_intent_v2` fields alongside the old ones and migrate consumers one at a time, deprecating the old field with a documented sunset rather than deleting it. Removal happens only after telemetry shows zero readers.",
              "At 200 services, coordination-by-meeting does not scale. The system holds because the schema is centralized, breaking changes are mechanically blocked in CI, and evolution is additive-first with per-consumer contract tests.",
              "Common wrong turn: letting each team keep its own copy of the proto, or relying on release coordination. Both guarantee some consumer breaks the first time two teams deploy out of sync.",
            ],
          },
        },
        {
          id: "sd-l1-versioning",
          title: "Versioning & Backward Compatibility",
          summary:
            "Why the best API versioning strategy is rarely needing one, and how to retire a version with deprecate, warn, remove when you truly must break it.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["versioning", "compatibility"],
          teach: {
            markdown: versioningTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-versioning-apply",
            prompt:
              "Design a versioning strategy that lets you ship a breaking change to a public API without breaking existing integrations.",
            thinkAbout: [
              "URL-path vs header/media-type versioning, and which is the visible default?",
              "How do additive changes and tolerant readers avoid version bumps?",
              "How do you sequence a migration: deprecate, warn, remove?",
            ],
            modelAnswerOutline: [
              "Assumptions: a public REST API with thousands of external integrations you do not control and cannot force to upgrade.",
              "**Default posture: minimize versioning.** Design every response as additive-friendly and require tolerant readers in your own SDKs, so adding fields, endpoints, or enum values never breaks anyone and never needs a new version. Version bumps are reserved for true breaks: removing or renaming a field, changing a type, or changing default behavior.",
              "**Mechanism: URL-path versioning** (`/v1`, `/v2`) as the visible default, because external developers can see it, route it, and `curl` it without ceremony. Offer header/media-type versioning only if a client base specifically needs stable URLs. `/v1` and `/v2` run side by side; `/v2` is a new deployment or routing target, not a mutation of `/v1`.",
              "**Shipping the break:** stand up `/v2` with the new shape while `/v1` keeps working unchanged. New integrations use `/v2`; existing ones keep running on `/v1`.",
              "**Migration sequence:** (1) Deprecate: announce `/v2`, publish a migration guide and diff, update SDKs. (2) Warn: return `Deprecation: true` and a `Sunset: <date>` header on `/v1`, log per-caller usage, proactively email the highest-volume `/v1` callers. (3) Remove: only after telemetry shows `/v1` traffic has drained to near zero past the sunset date, and even then return a clear 410 Gone rather than a silent failure.",
              "**Compatibility both ways:** the `/v1` server must still serve old clients (backward), and old clients must tolerate any additive data (forward, via tolerant readers).",
              "Common wrong turn: having no versioning story from day one, then discovering a design flaw you cannot fix without breaking everyone, or hard-removing `/v1` on a date with no warning headers and no drain, which turns a routine change into an outage for paying customers.",
            ],
          },
          practice: {
            id: "sd-l1-versioning-practice",
            prompt:
              "Design a versioning model that lets you evolve a payments API for a decade while every integration written on day one still works (as Stripe has done since 2011, shipping changes constantly without ever breaking its API). Explain the mechanism and how new behavior reaches new callers without a /v2.",
            thinkAbout: [
              "What does pinning a version per account (rather than per URL) change about migration pressure?",
              "How can one canonical implementation serve a decade of historical response shapes?",
              "Why do coarse /v1-/v2 URL versions fail at a ten-year horizon?",
            ],
            modelAnswerOutline: [
              "Assumptions: hundreds of thousands of live integrations, many never touched after launch, that must not break, yet the product must keep evolving.",
              "**Mechanism: date-based, per-account pinned versions** (Stripe's real model). Each account is pinned to the API version current when it integrated, e.g. `2020-08-27`. Every request runs against that pinned behavior unless explicitly overridden with a `Stripe-Version` header. A business that integrated in 2013 keeps getting exactly the responses it was coded against, forever.",
              "**How new behavior ships:** each breaking change becomes a new dated version. The backend keeps a chain of request and response transformers, one per dated version, translating between the internal current model and each historical shape. A request from an old pinned account is up-converted to the current internal model, processed once, and the response is down-converted back through the transformer chain to that account's dated shape. One canonical implementation plus a stack of small, tested shims, not N forked codebases.",
              "**Upgrading:** a caller opts in by changing their pinned version in the dashboard or sending the header, after reading the changelog for that date. No forced /v2 migration and no sunset, because old versions cost only a thin transformer, not a parallel service.",
              "**Why not /v1, /v2:** coarse URL versions force periodic painful migrations and tempt you to sunset old versions. Fine-grained dated versions plus transformers let evolution be continuous and backward compatibility be effectively permanent.",
              "Common wrong turn: forking the whole service per version (unmaintainable at decade scale) or relying on tolerant readers alone, which handles additive change but not the genuine behavioral breaks a payments API accumulates over ten years. The transformer chain is what makes 'never break, always evolve' simultaneously true.",
            ],
          },
        },
        {
          id: "sd-l1-idempotency-retries",
          title: "Idempotency & Safe Retries",
          summary:
            "Why exactly-once delivery is a lie over a network, and what a client-generated idempotency key buys you instead when a retry lands twice.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["idempotency", "retries", "payments"],
          teach: {
            markdown: idempotencyRetriesTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-idempotency-retries-apply",
            prompt:
              "Make a 'submit payment' POST safe to retry after a client timeout, and specify the server behavior on the duplicate.",
            thinkAbout: [
              "Which HTTP methods are idempotent by definition, and which need explicit handling?",
              "What does the server store so concurrent duplicates get the same answer?",
              "How does at-least-once become effectively-once?",
            ],
            modelAnswerOutline: [
              "Assumptions: a `POST /v1/payments` that charges a card, called by clients over flaky networks that will retry on timeout. POST is not idempotent, so a naive retry after a lost response double-charges; 'charge a card' is inherently a create.",
              "**Design:** the client generates a UUID per logical payment and sends it as `Idempotency-Key: <uuid>`, reusing the *same* key on every retry of that payment.",
              "**Server behavior, step 1:** on receipt, atomically insert the key into a store with a unique constraint (a unique DB row, or Redis `SET key NX` with a 24h TTL). This is the concurrency gate.",
              "**Step 2:** if the insert wins (first time), process the charge, persist the full response (status, `payment_id`, amount) against the key, and return it.",
              "**Step 3:** if the insert loses (duplicate, whether a retry or a concurrent twin), do not charge again. Wait for the in-flight original to finish if needed, then return the *stored response*, so both callers get the identical `payment_id` and status. Storing the full response, not a boolean, is what makes this correct: the retry needs the real result, and two simultaneous requests must converge on one charge.",
              "**Edge cases:** if the same key arrives with a *different* request body, return 422 (key reuse for a different operation). Give the stored record a TTL so keys do not accumulate forever.",
              "**Delivery semantics:** the network is at-least-once. The idempotency key deduplicates, turning at-least-once into effectively-once processing, the practical stand-in for exactly-once, which is unachievable over an unreliable link. Extend the same keys to webhooks (event id dedupe) and queue consumers.",
              "Common wrong turn: retrying without an idempotency key (double charge), or storing only a 'seen' flag so concurrent duplicates either both charge or the retry gets no usable result.",
            ],
            rubric: [
              {
                name: "Client key lifecycle",
                weak: "Allows raw POST retries without a key or generates a fresh key on every retry attempt.",
                adequate:
                  "Has the client send a UUID Idempotency-Key header, without specifying reuse across retries of one payment.",
                strong:
                  "Generates one UUID per logical payment, sends it in Idempotency-Key, and reuses that exact key on every retry.",
              },
              {
                name: "Atomic concurrency and replay",
                weak: "Uses a non-atomic check-then-insert or stores only a seen boolean so retries get no usable payment result.",
                adequate:
                  "Uses a unique key constraint to stop double charges, but leaves concurrent in-flight duplicates ambiguous.",
                strong:
                  "Gates execution with an atomic unique insert or SET NX, persists the full response, and replays it to duplicates.",
              },
              {
                name: "Edge cases and delivery semantics",
                weak: "Ignores payload mismatch on key reuse, omits key expiry, or claims the network gives exactly-once delivery.",
                adequate:
                  "Sets a TTL on stored keys or mentions at-least-once delivery, without handling mismatched request bodies.",
                strong:
                  "Returns 422 on key reuse with a different payload, bounds storage with a TTL, and frames dedupe as effectively-once.",
              },
            ],
          },
          practice: {
            id: "sd-l1-idempotency-retries-practice",
            prompt:
              "Design idempotency for an event-driven order pipeline where a checkout publishes an order.placed event to Kafka, and three consumers (charge the card, decrement inventory, send confirmation) each process it. Kafka guarantees at-least-once delivery, so every consumer will occasionally see the same event twice. Make the whole pipeline effectively-once without a distributed transaction.",
            thinkAbout: [
              "Why must idempotency live in each consumer rather than in one global transaction?",
              "How does the transactional-inbox pattern make 'already handled?' and 'the effect' atomic?",
              "When is it safe to commit the Kafka offset?",
            ],
            modelAnswerOutline: [
              "Assumptions: Kafka at-least-once delivery, consumers can crash and reprocess after rebalance, no two-phase commit across the card processor, inventory DB, and email provider.",
              "**Core idea:** idempotency is per consumer, keyed on the event id (or a deterministic derivative), because effectively-once must hold independently for each side effect. There is no global transaction; each consumer makes its own action idempotent.",
              "**Charge consumer:** use the `order_id` (or event id) as the `Idempotency-Key` to the payment API. Redelivery of order.placed reuses the same key, so the card is charged once even if the event is processed twice. This reuses the exact synchronous idempotency mechanism.",
              "**Inventory consumer:** record processed event ids. Insert `(event_id, order_id)` into a `processed_events` table with a unique constraint inside the *same* DB transaction that decrements stock. On redelivery the insert violates the constraint, the transaction aborts, and inventory is not double-decremented. This is the transactional-inbox pattern: 'did I already handle this' and 'the effect' are atomic.",
              "**Email consumer:** dedupe on event id before sending, and lean on the provider's own idempotency (SendGrid/SES message keys) so a redelivery does not send a second confirmation.",
              "**Offset commits:** each consumer commits its Kafka offset only after its idempotent write succeeds, so a crash before commit causes a safe reprocess (absorbed by dedup) rather than a lost event.",
              "**Why no distributed transaction:** a 2PC across a card processor, a database, and an email API is unavailable and slow. Independent per-consumer idempotency plus at-least-once delivery gives effectively-once end to end without coupling the three systems.",
              "Common wrong turn: trying to make the pipeline exactly-once with a global transaction, or deduping in only one consumer and letting the others double-act, so inventory drifts or customers get two emails.",
            ],
          },
        },
        {
          id: "sd-l1-pagination-errors",
          title: "Pagination & Error Modeling",
          summary:
            "Why a deep 'offset=100000' query gets slower every page, and what cursor pagination and RFC 9457 errors give a client that has to retry safely.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["pagination", "errors", "api-design"],
          teach: {
            markdown: paginationErrorsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-pagination-errors-apply",
            prompt:
              "Design a feed/list endpoint that stays fast at page 10,000 and is stable while new items are inserted, and define the error response shape for validation, auth, conflict, rate-limit, and server errors.",
            thinkAbout: [
              "Why does offset pagination degrade and become unstable under inserts?",
              "What does a cursor/keyset page look like, and why is it O(1)?",
              "What structured error body and status codes let clients retry correctly?",
            ],
            modelAnswerOutline: [
              "Assumptions: a `GET /v1/feed` returning items newest-first, with new items inserted continuously.",
              "**Reject offset:** `offset=200000` forces the DB to scan and discard 200k rows (O(n), slow at depth) and shifts every item when new rows are inserted at the top (duplicates and skips).",
              "**Request:** `GET /v1/feed?limit=20&cursor=<opaque>`. Query: `WHERE (created_at, id) < (:cursor_ts, :cursor_id) ORDER BY created_at DESC, id DESC LIMIT :limit + 1`, with a composite index on `(created_at, id)`. Fetch limit + 1 to compute `has_more` without a count.",
              "**Response:** `{ items, next_cursor, has_more }`. The cursor is base64 of the last row's `(created_at, id)` so clients cannot forge positions and the encoding can evolve. Enforce a server max limit (say 100) and prefer `has_more` over `COUNT(*)`, which is an expensive scan.",
              "**Why O(1) and stable:** the index seek jumps straight to the cursor position instead of counting from row zero, and the cursor pins a real row identity, so inserts above it do not move the window.",
              "**Error shape (RFC 9457 Problem Details):** JSON with `type` (URI naming the error class), `title`, `status`, `detail`, `instance`, plus a `correlation_id` so a support ticket maps to a log line. Example: type `.../errors/validation`, title 'Invalid request', status 422, detail 'limit must be <= 100'.",
              "**Status codes:** 422 validation, 401 unauthenticated, 403 forbidden, 409 conflict, 429 rate limit (with Retry-After), 5xx server error. Clients retry 5xx and 429 with backoff and never blindly retry other 4xx. Never leak stack traces.",
              "Common wrong turn: offset pagination on a large table (slow deep pages, unstable under inserts) and dumping raw exceptions or returning 200 with an error body, which breaks both retry logic and security.",
            ],
            rubric: [
              {
                name: "Keyset cursor mechanics",
                weak: "Uses OFFSET pagination or fails to show how cursor queries avoid scanning skipped rows.",
                adequate:
                  "Switches to cursor pagination on created_at, without a tie-breaker id, index, or opaque encoding.",
                strong:
                  "Uses an opaque base64 cursor over (created_at, id), a matching composite index, and LIMIT + 1 for has_more without COUNT(*).",
              },
              {
                name: "Insert stability and depth",
                weak: "Never explains why deep offset degrades to O(n) or why new rows shift pages and cause duplicates.",
                adequate:
                  "Notes that cursor pagination stays fast at page 10,000, without addressing stability during concurrent inserts.",
                strong:
                  "Shows index seek keeps page 10,000 O(1) while pinning a row identity prevents duplicates and skips under inserts.",
              },
              {
                name: "Error contract and retry codes",
                weak: "Returns HTTP 200 with an error flag, exposes raw stack traces, or omits status codes for the named error types.",
                adequate:
                  "Maps 401, 403, 409, 422, 429, and 5xx codes, yet omits a consistent RFC 9457 body or retry guidance.",
                strong:
                  "Defines an RFC 9457 JSON body with correlation_id, maps all five error classes accurately, and limits retries to 5xx and 429.",
              },
            ],
          },
          practice: {
            id: "sd-l1-pagination-errors-practice",
            prompt:
              "Design pagination and error handling for the Twitter/X home timeline at 500M tweets per day, where users scroll infinitely, new tweets stream in constantly, and the timeline is ranked (not strictly chronological). Explain how the cursor survives ranking and inserts, and how you keep p99 fast at deep scroll.",
            thinkAbout: [
              "What does the cursor point into when the feed is ranked rather than time-ordered?",
              "Where do new tweets go so they do not disrupt a user's downward scroll?",
              "What store serves page 500 in O(1) instead of re-querying the tweet database?",
            ],
            modelAnswerOutline: [
              "Assumptions: hundreds of millions of daily tweets, infinite scroll, a ranked (not purely time-ordered) timeline, and a fan-out-on-write timeline cache per user.",
              "**Pagination: keyset cursor, never offset.** Offset at deep scroll on this volume would be catastrophically slow and would shift wildly as new tweets arrive. The timeline is materialized per user (fan-out-on-write) into a cache like Redis, so the 'list' is a precomputed, ordered set of tweet ids.",
              "**Cursor design for a ranked feed:** the cursor is opaque and encodes the position in the materialized ranked list, not a raw `created_at`. Because ranking can reorder items, the cursor pins a stable snapshot boundary: where the last page ended in the already-materialized list, so continued scrolling reads forward from that point rather than re-ranking from scratch.",
              "**Inserts:** new tweets go to the head of the materialized list; since the cursor points into the middle/tail, they do not disrupt the downward scroll. They appear on pull-to-refresh at the top instead. This is the standard 'stable pagination over a snapshot, refresh brings new items at the top' model.",
              "**p99 at depth:** serve pages from the per-user materialized Redis list (O(1) range reads by index/score), not by querying the tweet store with a deep scan. Deep scroll is just reading further into an in-memory ordered set. Cap page size and total scroll depth (older items fall out of the hot cache and are served from a colder store or cut off).",
              "**Errors:** RFC 9457 Problem Details with a correlation id, precise codes (429 with Retry-After for aggressive scrolling is common), and clients retry only 5xx/429. At this scale rate limiting is first-class, so client-side 429 handling is essential.",
              "Common wrong turn: offset pagination or re-ranking the entire timeline on every page (unstable and slow), or querying the source-of-truth tweet DB per page instead of a precomputed per-user timeline cache, which blows p99 at deep scroll.",
            ],
          },
        },
        {
          id: "sd-l1-realtime-comms",
          title: "Real-Time: WebSocket, SSE, Long-Poll, Short-Poll, Webhooks",
          summary:
            "Choose by direction, latency, per-connection cost, and delivery guarantee: SSE for one-way streaming, WebSocket for true duplex, webhooks for server-to-server.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["real-time", "api-design", "networking"],
          teach: {
            markdown: realtimeCommsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-realtime-comms-apply",
            prompt:
              "Choose a real-time delivery mechanism for three features (a chat app, a notifications bell, and streaming LLM tokens back to a browser) and justify each choice against short-poll, long-poll, SSE, WebSocket, and webhooks.",
            thinkAbout: [
              "Is the data flow one-directional server-to-client, or does the client also need to push at low latency?",
              "What does each open connection cost at your fan-out, and how does that interact with load balancers and proxies?",
              "What delivery guarantee does the feature need, and who reconnects and replays missed messages?",
            ],
            modelAnswerOutline: [
              "Assumptions: browser clients, a stateless service tier behind an L7 load balancer, millions of concurrent users at peak.",
              "**Chat app -> WebSocket.** Chat is genuinely bidirectional and latency-sensitive: users both send and receive constantly, and typing/presence indicators push both ways. Accept the costs: the connection is stateful, so scale it with a pub/sub backbone (Redis or NATS) rather than sticky sessions alone, so a message from a user on node A reaches a recipient on node B. Add heartbeats and client reconnect with replay of missed messages (each message carries a sequence id).",
              "**Notifications bell -> SSE, with long-poll fallback.** The flow is one-directional server-to-client; the client never pushes over this channel. SSE gives near-real-time delivery, automatic reconnection, and `Last-Event-ID` resume, all over plain HTTP that traverses proxies and CDNs. WebSocket would be over-engineering: the stateful-connection tax for no bidirectional benefit. Long-poll is the fallback for old clients or hostile proxies.",
              "**Streaming LLM tokens -> SSE.** Token streaming is strictly one-way, incremental, and resumable: exactly SSE's sweet spot, proxy-friendly with no duplex channel needed. This is why most LLM chat UIs stream over SSE. The user's prompt is a normal POST; the token stream comes back as SSE.",
              "**Delivery and reconnect:** for the bell and LLM stream, SSE auto-reconnect plus event ids handle resume. For chat, you own reconnect and replay via sequence ids and the pub/sub backbone.",
              "Common wrong turn: using WebSocket for the bell and the LLM stream. Both are one-directional, so SSE delivers the same latency without sticky sessions, per-connection state, and custom reconnect logic.",
            ],
            rubric: [
              {
                name: "Direction-to-protocol mapping",
                weak: "Defaults to WebSockets for all three features or uses short-polling for chat and LLM streaming.",
                adequate:
                  "Picks WebSocket for chat and SSE for the bell or LLM tokens, without justifying why webhooks and polling lose.",
                strong:
                  "Matches WebSocket to duplex chat, SSE to one-way bell and LLM token streams, and explains why polling and webhooks do not fit.",
              },
              {
                name: "Connection state and scaling",
                weak: "Ignores the per-connection state cost of WebSockets or assumes sticky sessions alone scale multi-node chat.",
                adequate:
                  "Notes WebSockets are stateful and SSE traverses HTTP proxies, without explaining cross-node message routing.",
                strong:
                  "Scales stateful WebSocket servers with a pub/sub backbone like Redis or NATS while noting SSE's plain-HTTP proxy friendliness.",
              },
              {
                name: "Reconnect and replay guarantees",
                weak: "Assumes long-lived connections never drop and omits any reconnect or missed-event recovery path.",
                adequate:
                  "Mentions client reconnection, without naming Last-Event-ID for SSE or sequence-based replay for chat.",
                strong:
                  "Covers SSE auto-reconnect with Last-Event-ID resume, plus WebSocket heartbeats and sequence-id catch-up after disconnects.",
              },
            ],
          },
          practice: {
            id: "sd-l1-realtime-comms-practice",
            prompt:
              "Design the real-time delivery for a live-sports scoreboard that pushes score updates to 5 million concurrent viewers during a World Cup final, where the update is one-way (server to client), viewers join and leave in huge waves, and a few seconds of staleness is acceptable but a server meltdown is not. Choose the mechanism and explain how you fan out to 5M connections.",
            thinkAbout: [
              "Why does one-way flow at 5M connections rule out the stateful duplex option?",
              "How does publish-once-broadcast-many keep origin load at O(events) instead of O(viewers)?",
              "What absorbs the reconnect stampede after a goal?",
            ],
            modelAnswerOutline: [
              "Assumptions: 5M concurrent browsers, strictly one-directional score pushes, seconds of staleness tolerable, massive join/leave waves at kickoff and goals.",
              "**Mechanism: SSE, not WebSocket.** The flow is purely server-to-client, so SSE gives streaming updates with auto-reconnect and `Last-Event-ID` resume over plain HTTP, avoiding the stateful-duplex, sticky-session, and heartbeat costs of WebSocket at 5M connections. Because a few seconds of staleness is fine, you need cheap resilient fan-out, not per-viewer low latency.",
              "**Fan-out architecture:** viewers do not connect to origin. They connect through a large fleet of edge/proxy nodes (or a CDN that supports streaming), each holding a share of the connections; at ~50k per node that is ~100 nodes. A score-update event is published once to a pub/sub backbone (Redis Cluster, NATS, or Kafka), and every edge node subscribes and broadcasts the same event down its held SSE connections. One publish fans out to millions of reads, so origin does O(events), not O(viewers).",
              "**Join/leave waves:** SSE connections are cheap (a file descriptor plus a little memory on an event-loop server), so a goal-triggered reconnect stampede is absorbed by the horizontally scaled edge fleet, with jittered client reconnect to avoid a thundering herd. `Last-Event-ID` lets a reconnecting viewer resume without a gap.",
              "**Meltdown protection:** rate-limit and shed at the edge (429/503 with Retry-After) so a reconnect storm cannot take down origin, and cache the latest score so a cold viewer gets current state immediately on connect.",
              "Common wrong turn: WebSocket for a one-way scoreboard, paying the stateful-connection and sticky-session tax on 5M connections for a duplex channel nobody uses, or fanning out per-viewer from origin instead of publish-once-broadcast-many across an edge fleet.",
            ],
          },
        },
        {
          id: "sd-l1-http-semantics",
          title: "HTTP Semantics: Methods, Status Codes & Caching Headers",
          summary:
            "Use safe/idempotent method semantics to drive retries and caching, conditional GETs with ETag for cheap 304s, and ETag + If-Match for optimistic concurrency.",
          seoDescription:
            "Compare safe and idempotent HTTP methods, retry POST with idempotency keys, and use Cache-Control and ETags to prevent stale reads and lost updates.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["http", "api-design", "caching", "concurrency"],
          teach: {
            markdown: httpSemanticsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-http-semantics-apply",
            prompt:
              "Design the HTTP semantics for a document API: choose methods and status codes for read, create, update, and delete, and explain how you would use ETag, If-None-Match, and If-Match to cache reads and prevent lost updates.",
            thinkAbout: [
              "Which methods are safe, which are idempotent, and why does that distinction drive retry behavior?",
              "How do Cache-Control, ETag, and Last-Modified turn a GET into a cheap conditional request?",
              "How does ETag plus If-Match give you optimistic concurrency, and what status code signals a conflict?",
            ],
            modelAnswerOutline: [
              "Assumptions: a JSON document API behind a CDN and shared caches, with clients that retry on failure and multiple editors per document.",
              "**Read:** `GET /v1/docs/{id}` -> 200 with the document and an ETag; HEAD for metadata only. Both safe and idempotent, so caches and clients can auto-retry them. **Create:** `POST /v1/docs` -> 201 Created with a `Location: /v1/docs/{id}` header and the body; POST is not idempotent, so no auto-retry (add an idempotency key if duplicates are costly). **Update:** `PUT /v1/docs/{id}` -> 200/204; idempotent, safe to retry. **Delete:** `DELETE /v1/docs/{id}` -> 204; idempotent (deleting twice still ends deleted), retry-safe.",
              "**Errors:** 404 missing, 409/412 conflict, 422 validation, 429 rate limit, 5xx server.",
              "**Read caching:** on GET return `Cache-Control: max-age=60` (or `s-maxage` for the CDN, `no-store` for private docs) plus an ETag. The client later sends `If-None-Match: <etag>`; if unchanged the server returns 304 Not Modified with no body, saving bandwidth and origin work while keeping the client current.",
              "**Optimistic concurrency (prevent lost updates):** each GET returns the current ETag. An update must send `If-Match: <etag>`. If the document's current version still matches, the write applies and the ETag advances; if another editor already changed it, the server returns 412 Precondition Failed, forcing the client to re-read and merge instead of overwriting. Two editors on the same doc cannot silently clobber each other.",
              "**Negotiation:** honor `Accept`/`Accept-Language` and set `Vary: Accept, Accept-Encoding` so shared caches never serve the wrong representation or encoding.",
              "Common wrong turn: returning 200 for everything and doing last-write-wins updates, which silently loses concurrent edits and defeats caching, plus auto-retrying non-idempotent POST.",
            ],
          },
          practice: {
            id: "sd-l1-http-semantics-practice",
            prompt:
              "Design the HTTP concurrency and caching model for Google Docs-style collaborative editing where dozens of users edit the same document simultaneously, edits must not be lost, and reads should be cheap. Explain where simple ETag + If-Match optimistic concurrency is sufficient and where it breaks down, and what you would use instead.",
            thinkAbout: [
              "What contention level does optimistic concurrency assume, and does the document body meet it?",
              "Which writes on this product are actually low-contention and ETag-friendly?",
              "What protocol family merges concurrent edits instead of rejecting them?",
            ],
            modelAnswerOutline: [
              "Assumptions: many concurrent editors per document, sub-second edit frequency, no acceptable data loss, and a desire to keep read traffic cheap.",
              "**Where ETag + If-Match works:** coarse-grained, low-frequency writes (document metadata: title, sharing settings, folder). Each GET returns an ETag; a metadata PUT sends If-Match, and a stale write gets 412 Precondition Failed and re-reads. Contention is rare, so 412 retries are cheap, and lost updates are prevented without locking.",
              "**Where it breaks down:** the document *body* under dozens of sub-second edits. If-Match would 412 almost every keystroke, because the version advances constantly. Optimistic concurrency assumes low write contention; collaborative body editing is the opposite. Reject it here.",
              "**What to use instead:** a real-time collaboration protocol, either Operational Transformation (OT, what Google Docs historically used) or CRDTs. Edits are fine-grained operations (insert char at position, delete range) that are transformed or merged so concurrent operations converge to the same document without a whole-document version check. These flow over a WebSocket, with the server ordering and rebroadcasting operations to all editors. Operations are merged, not clobbered; nothing is lost.",
              "**Caching reads:** the shareable published/read-only view is cached aggressively at the CDN with `s-maxage` plus an ETag and fingerprinted URLs, so viewers (not editors) hit cache. Live editors do not use HTTP read caching; they read the live OT/CRDT stream.",
              "**The hybrid model:** ETag + If-Match optimistic concurrency for coarse metadata, OT/CRDT over WebSocket for the hot collaborative body, and CDN + ETag caching for read-only viewers.",
              "Common wrong turn: forcing whole-document If-Match optimistic concurrency onto high-frequency collaborative editing, which produces constant 412s and a broken editor, or using last-write-wins and losing edits.",
            ],
          },
        },
        {
          id: "sd-l1-serialization-compression",
          title: "Serialization, Content Negotiation & Compression",
          summary:
            "How to pick a wire format and a compression codec from your actual bottleneck, and why gzipping a 200-byte health check costs more than it saves.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["serialization", "api-design", "performance", "schema-evolution"],
          teach: {
            markdown: serializationCompressionTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-serialization-compression-apply",
            prompt:
              "Choose a serialization format and compression scheme for a high-fan-out internal API and for a public mobile API, and justify each against JSON, Protobuf, Avro, Thrift, and gzip, Brotli, zstd on the size, CPU, and schema-evolution axes.",
            thinkAbout: [
              "Where is the bottleneck: bandwidth (mobile, cross-region) or CPU (very high QPS)?",
              "How does each format handle schema evolution when producers and consumers deploy independently?",
              "How do you pick a compression codec via Accept-Encoding without paying tail latency on large payloads?",
            ],
            modelAnswerOutline: [
              "Assumptions: two surfaces, a chatty internal service mesh at very high QPS, and a public API serving mobile clients on slow, metered networks.",
              "**Internal high-fan-out API -> Protobuf with zstd.** You own both ends and the bottleneck is CPU and bytes at high QPS, so a compact binary format matters. Protobuf is small (tag-numbered fields, no repeated field names), fast to encode/decode, and IDL-driven so it pairs with gRPC and generated stubs. zstd adds strong compression at low CPU with tunable levels. Schema evolution via Protobuf rules: add optional fields, never renumber or reuse tags, mark removed tags `reserved`, so rolling deploys with mixed versions interoperate. (Avro would be the choice specifically for Kafka pipelines, where a schema registry shines.)",
              "**Public mobile API -> JSON with Brotli, plus `Vary: Accept-Encoding`.** The bottleneck is bandwidth and the consumers are external, so debuggability and ubiquity matter. JSON is universal and `curl`-able; Brotli beats gzip on text over HTTPS to browsers and mobile clients, negotiated via Accept-Encoding. `Vary: Accept-Encoding` keeps a shared cache from serving a Brotli body to a gzip-only client. Schema evolution relies on tolerant readers and additive-only changes.",
              "**Compression discipline on both:** a size threshold (roughly 1KB) below which compression is skipped, because compressing tiny payloads is a net CPU loss, and never re-compress already-compressed assets (images). For very large responses watch tail latency, since the compressor runs before the first byte.",
              "Common wrong turn: forcing Protobuf onto the public browser/mobile API for 'speed,' paying a large developer and debugging cost and losing `curl`-ability for byte savings the network barely needed, or compressing 200-byte responses and adding CPU for no gain.",
            ],
          },
          practice: {
            id: "sd-l1-serialization-compression-practice",
            prompt:
              "Design the serialization and schema-evolution strategy for a Kafka-based event platform at LinkedIn scale, where thousands of producers emit events consumed by hundreds of independently-deployed consumers, producers and consumers upgrade on their own schedules, and a bad schema change must never break downstream consumers. Choose the format and the governance.",
            thinkAbout: [
              "What lets a consumer decode an event written by a producer it has never coordinated with?",
              "Where is the enforcement point that blocks a breaking schema change before any event is produced?",
              "Why does raw JSON on Kafka fail this requirement even though it is flexible?",
            ],
            modelAnswerOutline: [
              "Assumptions: thousands of producers, hundreds of consumers, fully independent deploys, events durable in Kafka for days, zero tolerance for a schema change silently breaking a consumer.",
              "**Format: Avro with a central Schema Registry** (essentially LinkedIn's own design; Confluent Schema Registry is the productized version). Avro's schema-on-read model and registry integration fit streaming: each message carries a small schema id, the consumer fetches the writer schema from the registry, and Avro resolves it against the consumer's reader schema. Producers and consumers do not deploy in lockstep.",
              "**Why not JSON:** at this volume JSON's verbosity wastes storage and bandwidth across billions of events, and it has no enforced schema, so a bad producer change is discovered only when a consumer crashes. **Why Avro over Protobuf:** the registry-plus-schema-resolution model is the standard, well-tooled fit for Kafka; Protobuf also works but Avro is the canonical choice in this ecosystem.",
              "**Governance (the real protection):** the Schema Registry enforces a compatibility mode per topic, typically BACKWARD (new schema can read old data) or FULL. On registration, a proposed schema is checked against the existing one and rejected if it would break compatibility (removing a field a consumer needs, changing a type). The bad change is blocked at publish time, before any event is produced. Allowed evolution is additive: add fields with defaults, never change or reuse a field's identity.",
              "**Operational:** consumers use tolerant resolution (unknown fields ignored, new data has defaults), and the registry's version history plus per-topic compatibility gives an auditable contract across teams.",
              "Common wrong turn: raw JSON on Kafka with no registry (no enforcement, breakage found in production), or forcing global lockstep upgrades of thousands of producers and consumers, impossible at this scale. Registry-enforced Avro compatibility is what lets everyone deploy independently and safely.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l1-m3",
      title: "Edge, Proxies & Caching Foundations",
      description:
        "Design the front half of any system: redundant load balancing over a stateless tier, an API gateway that owns cross-cutting concerns, and a full browser-to-database caching stack with a defensible invalidation strategy.",
      lessons: [
        {
          id: "sd-l1-load-balancing",
          title: "Load Balancing: L4 vs L7 & Health Checks",
          summary:
            "Pick L4 for raw speed or L7 for HTTP-aware routing and TLS, use least-connections for variable durations, and combine health checks with connection draining.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["load-balancing", "health-checks"],
          teach: {
            markdown: loadBalancingTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-load-balancing-apply",
            prompt:
              "Place and configure load balancing for a stateless API tier and explain how a dead instance is detected and drained.",
            thinkAbout: [
              "What does L4 vs L7 change about routing, TLS, and content awareness?",
              "Which algorithm fits variable request durations?",
              "How are active vs passive health checks and connection draining used?",
            ],
            modelAnswerOutline: [
              "Assume a stateless HTTP/JSON API tier of about 12 instances behind one virtual IP, serving a mix of fast reads and slower search calls, with rolling deploys several times a day.",
              "**L7 load balancer** (Envoy or an AWS ALB): chosen for TLS termination at the edge, path-based routing (`/v1/search` may go to a differently sized pool than `/v1/read`), and per-request retries on idempotent GETs. TLS terminates at the LB; inside the VPC either speak plain HTTP on a trusted network or re-encrypt for zero-trust. For a non-HTTP protocol or millions of PPS with minimal latency, drop to an L4 NLB instead, accepting no path routing.",
              "**Algorithm: least connections, not round robin**, precisely because request durations vary: a 2-second search must not get round-robined onto a node already busy with three other searches while a neighbor sits idle. Least-connections tracks in-flight work and steers around hot nodes.",
              "**Failure detection:** active health checks probe `GET /healthz` every 3 seconds; after 3 consecutive failures the node is removed from rotation and must pass 2 checks to return. `/healthz` checks real readiness (DB pool reachable), not just process-up. Passive checks eject a node returning 5xx or timing out on live traffic immediately rather than waiting for the next probe.",
              "**Deploys: connection draining.** The LB stops routing new requests to the target, waits up to 30 seconds for in-flight requests to complete, then removes it; the app cooperates with graceful shutdown (stop accepting, drain, exit). This gives zero-downtime rolling deploys.",
              "**Statelessness and LB redundancy:** any node serves any request, so no sticky sessions; session state lives in Redis. The LB itself is redundant (active-active ALB across AZs, or anycast VIP over multiple Envoys) so it is not the new single point of failure.",
              "Common wrong turn: turning on sticky sessions 'to be safe,' which reintroduces state and breaks graceful failover, or leaving a single LB as an un-replicated SPOF.",
            ],
          },
          practice: {
            id: "sd-l1-load-balancing-practice",
            prompt:
              "Design the load-balancing tier for Stripe's payments API at roughly 100k requests per second, global, where mis-routing a request during a deploy can double-charge a customer. Explain how you route, health-check, and deploy without dropping or duplicating a single in-flight payment.",
            thinkAbout: [
              "Which layer actually guarantees no double charge: the load balancer or the application?",
              "When is it safe for the LB to auto-retry a payment request?",
              "How do you deploy so in-flight charges complete and a bad canary is contained?",
            ],
            modelAnswerOutline: [
              "Assumptions: global traffic, strict correctness (no dropped or duplicated charges), p99 latency budget in the low hundreds of ms, and frequent deploys.",
              "**Global entry:** anycast so clients hit the nearest point of presence, terminating TLS at regional L7 load balancers (Envoy). Anycast plus health-checked withdrawal means a failing region is pulled from BGP and traffic shifts to the next-closest region without client changes. Within a region, active-active Envoy behind a shared VIP so no single LB is a SPOF.",
              "**Routing:** L7 on path and API version. For the payment-execution path use least connections because charge calls have variable latency (some hit slow card networks).",
              "**The key insight: do NOT rely on the LB to prevent duplicates.** Duplication is solved at the application layer with idempotency keys: every charge carries a client-supplied key and the service dedupes on it, so even if the LB retries or a request lands twice during failover, the customer is charged once. The LB is for availability; idempotency is for correctness. Only enable automatic LB retries on requests carrying an idempotency key.",
              "**Health checks:** active `GET /healthz` every 2 to 3 seconds with a low failure threshold, plus passive ejection on 5xx or timeout, so a node processing payments incorrectly is removed fast.",
              "**Deploys:** connection draining with a generous timeout so in-flight charges complete, plus graceful shutdown. Deploy region by region (or canary a small weighted slice via weighted routing) and watch error and latency SLOs before widening; a misbehaving canary's weight goes back to zero instantly.",
              "Common wrong turn: trusting the load balancer to guarantee exactly-once delivery. Networks retry and LBs fail over; only application-level idempotency makes double-charging impossible, and the LB design just has to avoid dropping in-flight work via draining.",
            ],
          },
        },
        {
          id: "sd-l1-reverse-proxy-gateway",
          title: "Reverse Proxy, API Gateway & the Edge",
          summary:
            "Push cross-cutting concerns (TLS, authn, rate limits, routing) to a thin gateway, shape per-client payloads with BFFs, and keep business logic in the services.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["gateway", "edge", "proxy"],
          teach: {
            markdown: reverseProxyGatewayTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l1-reverse-proxy-gateway-apply",
            prompt:
              "Design the edge tier for a microservices backend: list the responsibilities you push to the gateway and why.",
            thinkAbout: [
              "Which cross-cutting concerns belong at the gateway vs in the service?",
              "What is the BFF pattern for, and when does a service mesh handle internal concerns?",
              "How do you keep the gateway from becoming a logic monolith?",
            ],
            modelAnswerOutline: [
              "Assume roughly 20 backend microservices, web and mobile clients, and a requirement that every service can trust that inbound requests are already authenticated and rate-limited.",
              "**At the very front: a WAF and DDoS layer** (Cloudflare or AWS WAF/Shield) to drop obvious attacks and volumetric floods before they consume gateway or service capacity.",
              "**The API gateway** (Kong or Envoy with a control plane) owns the cross-cutting, request-shaped concerns: TLS termination so backends speak plain HTTP inside the VPC (or mTLS via the mesh); authentication (validate the JWT or session and reject anonymous requests at the door, so no service reimplements this); coarse authorization (enforce scopes and roles in the token); rate limiting and quotas (per-API-key token buckets); routing (host and path to the right service, versioning); observability (assign a request/trace id, emit consistent access logs).",
              "**Business logic stays out of the gateway.** Fine-grained authorization ('can THIS user edit THIS document'), domain validation, and pricing stay in the owning service, because they depend on domain state the gateway does not have and would otherwise turn the gateway into a distributed monolith every team must coordinate on.",
              "**BFFs for clients:** a web BFF and a mobile BFF that each aggregate and shape payloads for their client, so mobile is not forced to over-fetch a web-shaped response and each client evolves independently.",
              "**Service mesh for east-west:** sidecar proxies (Istio or Linkerd) handle mTLS, retries, timeouts, and circuit breaking between services, centrally configured without app changes. That keeps the north-south gateway thin.",
              "**The anti-bloat rule:** only cross-cutting, non-domain policy lives at the gateway; anything needing business state goes to a service. If someone proposes adding pricing rules to the gateway, that is the signal to stop.",
              "Common wrong turn: duplicating auth in every service (unmaintainable) or, at the other extreme, cramming business logic into the gateway until it is a bottleneck and a shared point of contention.",
            ],
          },
          practice: {
            id: "sd-l1-reverse-proxy-gateway-practice",
            prompt:
              "Design the edge tier for Netflix-style traffic where the mobile app, TV app, and web app each need different payload shapes, one gateway pool handles hundreds of thousands of requests per second, and a bad gateway deploy must not black out every client at once. Explain your gateway topology and how you avoid a single global point of failure and a logic monolith.",
            thinkAbout: [
              "Why does one generic gateway get pulled in incompatible directions by three client types?",
              "What blast-radius isolation do per-client BFFs buy during a bad deploy?",
              "Which concerns still belong in a shared thin edge in front of the BFFs?",
            ],
            modelAnswerOutline: [
              "Assumptions: three very different client types (constrained mobile, big-screen TV, rich web), extreme scale, and a hard requirement that no single deploy or region can take down all clients.",
              "**Per-client BFFs, not one god-gateway.** Each client (mobile, TV, web) gets its own BFF, so the TV app can request large, image-heavy aggregated payloads while the mobile BFF returns lean responses tuned for cellular. One generic gateway would be pulled in three incompatible directions and every client change would risk the others. It also gives blast-radius isolation: a bad mobile-BFF deploy degrades mobile only, not TV or web.",
              "**Shared edge, isolated logic.** In front of the BFFs, a thin common edge does the universal cross-cutting work: WAF/DDoS, TLS termination, authentication, coarse rate limiting, and routing to the right BFF. Universal concerns live once at this edge; client-specific aggregation lives in each BFF; business logic stays down in the domain services. That three-way split prevents any layer from becoming a monolith.",
              "**No single global SPOF:** the edge runs active-active across multiple regions behind anycast, so a failing region is withdrawn and traffic shifts to the next-closest one. Within a region the gateway/BFF pools are horizontally scaled and health-checked.",
              "**Safe deploys:** roll gateway and BFF changes as canaries: shift a small weighted slice of traffic, watch error and latency SLOs, widen only if healthy, roll back by dropping the weight to zero. Because BFFs are separate pools, a bad canary is contained to one client type and one region, never a global blackout.",
              "**East-west** (BFF to domain services) goes through a service mesh for mTLS, retries, and circuit breaking, keeping resilience policy out of BFF code.",
              "Common wrong turn: a single monolithic gateway serving all clients and holding client-specific logic: it becomes both a global SPOF and a coordination bottleneck, and one bad deploy blacks out every device at once.",
            ],
          },
        },
        {
          id: "sd-l1-cdn-caching-foundations",
          title: "CDN & Caching Across Layers",
          summary:
            "How high up the browser, CDN, app and Redis stack a cache should sit, and why a shared CDN cache must never hold one signed-in user's page.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["cdn", "caching", "invalidation"],
          teach: {
            markdown: cdnCachingFoundationsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-cdn-caching-foundations-apply",
            prompt:
              "Design the caching layers for a read-heavy product page and state your invalidation strategy at each layer, including the CDN.",
            thinkAbout: [
              "What are the cache layers from browser to DB buffer?",
              "Which write policy (cache-aside, write-through, write-back) fits, and how do you invalidate?",
              "How do you invalidate a stale CDN asset?",
            ],
            modelAnswerOutline: [
              "Assume an e-commerce product page: mostly public content, read-to-write ratio around 1000:1, prices and stock change occasionally, and the page must never show one user's data to another.",
              "**Split public from personalized.** Public parts (product details, images, marketing copy) render as a cacheable shell; personalized bits (cart badge, recommendations, 'your price') load client-side or via a non-cached fragment, so shared caches only ever hold public data.",
              "**Browser cache:** static assets served with `Cache-Control: max-age=31536000, immutable` and fingerprinted filenames; the HTML shell gets a short TTL (60s) or is revalidated. **CDN:** caches images and the public product HTML with `s-maxage`; the cache key is URL plus product id, explicitly excluding cookies and user query params so no personalized variant is ever cached. Hit rate here should be very high at 1000:1.",
              "**App in-memory cache:** hot product objects per instance for a few seconds to absorb bursts with zero network hop. **Redis (distributed):** the shared product-object cache using cache-aside: on miss, read the DB, populate Redis, return. **DB buffer pool:** PostgreSQL keeps hot pages in RAM as the last line.",
              "**Write policy: cache-aside**, because it is simple, survives a Redis outage (degrades to slower DB reads), and fits a read-heavy workload where write-through would waste effort caching rarely-read writes.",
              "**Invalidation:** Redis and app cache use a short TTL plus explicit purge on price/stock change: the write path publishes a product-updated event (Kafka) that deletes the affected keys, so a price change propagates in seconds rather than waiting out the TTL. Add stale-while-revalidate on the product object and jittered TTLs to prevent a stampede when a hot product expires.",
              "**CDN invalidation:** images and versioned assets by URL fingerprinting (`hero.9f3a.jpg`, a new image is a new URL); for the public HTML, a short `s-maxage` and, on a price change, a targeted purge API call for that product's URL as a backstop.",
              "Common wrong turn: caching the whole page including the personalized cart/price at the CDN, which leaks one user's data to another, or a long TTL with no purge path so a price change is invisible for an hour.",
            ],
            rubric: [
              {
                name: "Full stack and private split",
                weak: "Caches signed-in personalized HTML at the CDN or covers only Redis while ignoring browser and edge caches.",
                adequate:
                  "Lists browser, CDN, Redis, and DB buffer layers, without clearly isolating personalized fragments from shared caches.",
                strong:
                  "Separates public product shell from personalized fragments across browser, CDN, in-memory, Redis, and DB buffer layers.",
              },
              {
                name: "Write policy and Redis invalidation",
                weak: "Relies solely on long TTLs so price updates stay stale, or picks write-through without weighing its cost.",
                adequate:
                  "Uses cache-aside on Redis with TTLs, without pairing explicit event-driven purge or stampede protection.",
                strong:
                  "Commits to cache-aside with short jittered TTLs, event-driven key purge on price updates, and stale-while-revalidate.",
              },
              {
                name: "CDN cache key and asset invalidation",
                weak: "Leaves cookies inside the CDN cache key or relies on manual global purges to update static images.",
                adequate:
                  "Mentions CDN purging or URL versioning, without explaining cache-key hygiene for shared product HTML.",
                strong:
                  "Uses fingerprinted URLs with immutable max-age for static assets, cookie-free CDN keys, and targeted URL purges for HTML.",
              },
            ],
          },
          practice: {
            id: "sd-l1-cdn-caching-foundations-practice",
            prompt:
              "Design the caching and invalidation strategy for a news homepage like the BBC during a breaking-news event, where a single URL gets 500k requests per second globally and an editor's correction to the headline must reach every reader within about 10 seconds without melting the origin. Explain your CDN strategy, invalidation, and stampede protection.",
            thinkAbout: [
              "What fraction of 500k RPS can the origin afford to see, and what keeps the rest at the edge?",
              "Why is TTL expiry alone not enough for a 10-second correction target?",
              "What stops thousands of edge misses from stampeding the origin when the entry expires?",
            ],
            modelAnswerOutline: [
              "Assumptions: one extremely hot public URL, global readership, 500k RPS, editor-updated content, a hard freshness target of ~10 seconds for corrections. The content is public, which is what makes aggressive edge caching possible.",
              "**Serve almost everything from the CDN edge.** Cache the homepage HTML at the CDN with a short `s-maxage` (5 to 10s) so the edge answers the vast majority of requests and the origin sees at most a trickle. Static assets are fingerprinted and immutable with a one-year TTL.",
              "**Stale-while-revalidate is the core trick:** the edge keeps serving the slightly old page instantly while refetching in the background. Readers never wait on the origin, and the origin is hit only for occasional revalidation, not per request. This is what keeps a 500k RPS spike from melting the origin.",
              "**Fast corrections via targeted purge:** when an editor fixes the headline, the CMS fires a purge/invalidate for that one URL to the CDN. Combined with the short TTL, the correction reaches all POPs within the freshness window. Do not rely on TTL expiry alone; 10 seconds is tight, and the explicit purge guarantees it.",
              "**Stampede protection at the edge:** rely on the CDN's origin shielding / request coalescing: a designated shield POP talks to the origin, and concurrent misses for the same key collapse into one origin fetch (single-flight) while the rest wait or serve stale. Add small TTL jitter so POPs do not expire in lockstep.",
              "**Origin resilience:** the origin sits behind its own cache (Redis/Varnish) so even revalidation requests rarely hit the database, and the CDN TTL can be raised during an incident to shed origin load.",
              "Common wrong turn: a long TTL with no purge (corrections invisible for minutes) or a very short TTL with no request coalescing (every expiry stampedes the origin at 500k RPS and takes it down).",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l1-m4",
      title: "Performance & Resilience Fundamentals",
      description:
        "Reason about latency the way users experience it (tails, not averages), size systems with Little's Law, design timeouts/retries/breakers, protect against overload, and pick the right concurrency model.",
      lessons: [
        {
          id: "sd-l1-latency-percentiles",
          title: "Latency, Throughput, Percentiles & Little's Law",
          summary:
            "Averages hide the tail: target p99, understand how fan-out amplifies it, and size concurrency with Little's Law (L = arrival rate x latency).",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["latency", "percentiles", "littles-law"],
          teach: {
            markdown: latencyPercentilesTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-latency-percentiles-apply",
            prompt:
              "Define the SLIs/SLOs for an API endpoint and explain why you target p99 latency rather than the mean, using Little's Law to relate concurrency, throughput, and latency.",
            thinkAbout: [
              "Why does tail latency dominate when one request fans out to many services?",
              "How does Little's Law (L = arrival rate x latency) bound concurrency?",
              "What is coordinated omission and why does it distort measured latency?",
            ],
            modelAnswerOutline: [
              "Assumptions: a read-heavy JSON API (a product-detail endpoint) serving 3000 QPS at peak, fronting a service that fans out to a catalog store, a pricing service, and an inventory service.",
              "**SLIs vs SLOs:** SLIs are the measured signals: latency distribution (p50/p95/p99/p99.9), availability (fraction of requests returning non-5xx within the latency budget), error rate. SLOs are the targets: 'p99 under 200ms and success rate >= 99.9%, over a rolling 28-day window,' with an error budget (0.1% of requests may miss; burning it too fast pages someone).",
              "**Why p99, not the mean:** the mean hides the tail users actually feel. A page fanning out to 3 backends returns only when the slowest returns, so a backend p99 shows up far more often than 1 in 100 at page level (1 minus 0.99^3, about 3% of pages). Users with many items on screen hit p99 on nearly every load: the tail is the experience, not the outlier.",
              "**Little's Law sizes the system:** at 3000 QPS and 50ms latency, average concurrency is 3000 x 0.05 = 150 in-flight requests, so thread pools and downstream connection pools must comfortably exceed 150 or requests queue and latency spikes. If a downstream slows to 150ms, concurrency demand triples to 450; a pool capped at 200 bounds throughput at 200 / 0.15 = 1333 QPS and everything above queues.",
              "**Guard measurement against coordinated omission:** a closed-loop load test that waits for each response stops sending during a stall and never records the requests that should have piled up, understating the tail. Measure against intended send time, aggregate with HdrHistogram, and never average per-host p99s.",
              "Common wrong turn: quoting average latency ('we're at 30ms average, we're fine') while p99 is 800ms and fan-out is making that 800ms the common case.",
            ],
          },
          practice: {
            id: "sd-l1-latency-percentiles-practice",
            prompt:
              "Read the incident timeline below and say what is happening to the Storefront product page: name what is actually limiting it, show the Little's Law arithmetic behind that answer, and say which suspects in the timeline the evidence rules out.",
            thinkAbout: [
              "At 4,000 pages/sec and PricingSvc's new mean, how many concurrent PricingSvc calls does Little's Law demand, and how many can exist at once?",
              "Turn the law around: what throughput ceiling does a fixed pool impose once latency changes?",
              "Which signals stayed flat, and what does each flat signal eliminate?",
              "Why would a probe that sends one request at a time and waits for it report a different number from production traffic?",
            ],
            modelAnswerOutline: [
              "What the evidence points at: the page is spending its time waiting to start the PricingSvc call, not waiting on PricingSvc. The 09:47 trace splits a 3.4s page into 2.4s inside the Storefront handler before the request left the box and 180ms of actual PricingSvc time, so the seconds are being added before the network is touched.",
              "**Little's Law on the fleet:** one blocking PricingSvc call per page at 4,000 pages/sec and a 96ms mean gives L = 4000 x 0.096 = 384 calls in flight on average. The fleet holds 25 x 12 = 300 pooled connections to PricingSvc, so demand of 384 sits above a hard supply of 300. Run the same law on the old numbers and 4000 x 0.014 = 56 against 300 is why the pool was invisible before 09:20.",
              "**Turn it around for the ceiling:** 300 connections / 0.096s is about 3,125 pages/sec of PricingSvc work against 4,000 arriving. Roughly 875 pages/sec more arrive than can hold a connection, the surplus waits for one to free up, and the wait compounds through the peak window. That queue is the 3.1s p99 and the 610ms p50, not PricingSvc's own 210ms.",
              "**Ruled out by the flat signals:** Storefront CPU flat at 28% and GC pause p99 flat at 4ms say the process is waiting rather than working, which also accounts for the silent autoscaler, since it scales on CPU and CPU is not the exhausted resource. PricingSvc's error rate flat at 0.02% says it is slower, not failing. RecsSvc and ReviewsSvc p99 unchanged rule out a host-wide or network-wide degradation.",
              "**Ruled out by experiment:** the 09:12 template deploy was rolled back at 09:41 and the p99 stayed at 3.0 to 3.2s, so it is not what is sustaining this. AdsSvc errors at 6.2% are real but sit off the blocking path behind a 30ms deadline the page renders without, so they cannot contribute seconds.",
              "**Why the canary is green:** it sends one request at a time against an instance carrying no production traffic, so it never competes for a pooled connection and measures service time only. Its 240ms is roughly the honest new service time; the missing 2.4s is queueing that a closed-loop single-request probe is structurally unable to see, the same blind spot as coordinated omission in a load test.",
              "Where this goes next: size the pool against 384 plus headroom, or hold each connection for less time with a tighter PricingSvc deadline, and alarm on connection-pool wait rather than CPU. Both moves fall straight out of L = arrival rate x latency.",
            ],
            supplied: {
              label: "Incident timeline: Storefront p99",
              body: `**The service.** Storefront renders the product page. Each page makes one blocking call to PricingSvc for the price block, plus non-blocking calls to RecsSvc, ReviewsSvc and AdsSvc. Page SLO is p99 under 300ms.

**The fleet during the window.** 25 Storefront instances, each holding a fixed pool of 12 HTTP connections to PricingSvc, so 300 across the fleet. Peak traffic 4,000 pages/sec. AdsSvc is called with a 30ms deadline and the page renders without it when it misses.

**Timeline, all times UTC:**

- 09:12 A Storefront deploy ships a product-image template change.
- 09:20 PricingSvc mean response time moves from 14ms to 96ms and its p99 from 38ms to 210ms. PricingSvc error rate stays at 0.02%.
- 09:26 Page p99 alert fires. Page p99 240ms to 3.1s, page p50 95ms to 610ms.
- 09:28 AdsSvc error rate rises from 0.4% to 6.2%.
- 09:31 Storefront host CPU flat at 28%, unchanged since 08:00. GC pause p99 flat at 4ms. No instance restarts and no OOM kills.
- 09:33 RecsSvc and ReviewsSvc p99 unchanged at 45ms and 60ms.
- 09:35 The autoscaler has added no instances. It is configured to scale on CPU.
- 09:41 The 09:12 deploy is rolled back. Page p99 stays between 3.0s and 3.2s.
- 09:47 A sampled trace of a 3.4s page shows 2.4s elapsed inside the Storefront handler before the PricingSvc request left the box, then 180ms of PricingSvc time.
- 09:52 The synthetic canary, which sends one page request at a time and waits for each response before sending the next, runs against a dedicated Storefront instance that takes no production traffic. It reports p99 240ms and mean 210ms for the same window, and its dashboard is green.
`,
            },
            rubric: [
              {
                name: "What is actually limiting the page",
                weak: "Stops at PricingSvc having slowed down and treats a 3.1s page as the direct consequence of a 96ms downstream mean.",
                adequate:
                  "Names the PricingSvc connection pool as the limit but never ties 300 connections to an arrival rate or a latency figure.",
                strong:
                  "Names the 300-connection PricingSvc pool as the exhausted resource and uses the 09:47 trace, 2.4s before the call left the box, to place the wait inside Storefront.",
              },
              {
                name: "Little's Law arithmetic",
                weak: "Quotes L = arrival rate x latency as a formula without putting the timeline's 4,000 pages/sec or 96ms mean into it.",
                adequate:
                  "Computes a concurrency demand near 384 but never sets it against the 300 connections the fleet actually holds.",
                strong:
                  "Computes 4000 x 0.096 = 384 demanded against 300 available, then turns the law around to a ceiling near 3,125 pages/sec against 4,000 arriving.",
              },
              {
                name: "Hypotheses eliminated",
                weak: "Leaves the 09:12 deploy and the AdsSvc errors standing as live possibilities beside whatever answer it settles on.",
                adequate:
                  "Drops the deploy because it was rolled back, but makes no use of the flat CPU, GC or RecsSvc readings to eliminate anything else.",
                strong:
                  "Eliminates the rolled-back deploy, the non-blocking AdsSvc path behind its 30ms deadline, and CPU or GC exhaustion on the flat 28% and 4ms readings, citing the evidence for each.",
              },
              {
                name: "Reading the green canary",
                weak: "Treats the canary's 240ms as noise to ignore, or as proof that the production page metric is broken.",
                adequate:
                  "Notes that the canary disagrees with production traffic without saying what about how it sends requests makes it disagree.",
                strong:
                  "Ties the green canary to sending one request at a time against an instance with no production traffic, so it measures service time and cannot observe the queueing worth 2.4s.",
              },
            ],
          },
        },
        {
          id: "sd-l1-resilience-primitives",
          title: "Cascading Failure & Resilience Primitives",
          summary:
            "Propagated deadlines on every call, retries gated by idempotency with backoff-jitter-budget, circuit breakers to fail fast, and bulkheads to contain the blast.",
          seoDescription:
            "A timeout counters a stalled downstream, a retry a transient blip, a circuit breaker a dependency that is truly down, a bulkhead a pool draining the rest.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["resilience", "retries", "circuit-breaker"],
          teach: {
            markdown: resiliencePrimitivesTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-resilience-primitives-apply",
            prompt:
              "Design the client-side call policy for a flaky downstream dependency so a slow dependency cannot take down the caller.",
            thinkAbout: [
              "Why does every network call need a timeout and a propagated deadline?",
              "When is a retry safe, and why do you need jitter and a retry budget?",
              "What do the circuit-breaker states do?",
            ],
            modelAnswerOutline: [
              "Assumptions: a service calling a downstream pricing API that promises p99 of 40ms but occasionally stalls or returns 503s during deploys; a 250ms end-to-end budget and a bounded thread pool.",
              "**Timeouts and deadlines:** per-call timeout derived from the downstream SLO, roughly 120ms (a few multiples of its p99, not its worst case). Critically, propagate a deadline (gRPC deadline or context header): if 200ms of the 250ms budget is already gone, the pricing call gets 50ms and fails fast instead of doing work that will be discarded. This keeps the thread pool from filling with requests waiting on a downstream that already blew the budget, which is how a slow dependency cascades into your own outage.",
              "**Retries:** only on idempotent, retryable errors: connection failures, 503s, timeouts on safe reads. Writes carry an idempotency key so a retry dedupes rather than double-charges. Exponential backoff with full jitter (base 20ms, doubling, randomized) so clients do not resynchronize into a thundering herd on recovery. Cap at a retry budget of ~10% of traffic, so a broad failure cannot triple outbound load: at most 1 to 2 retries per request, never unbounded.",
              "**Circuit breaker:** closed normally; if failures exceed ~50% over a rolling window of 20 calls it opens and fails fast (serving a fallback) for a cool-down of a few seconds, then half-open to test with a few trial calls before closing. This stops hammering a downed dependency and frees threads instantly.",
              "**Isolation and fallback:** the pricing dependency gets its own bulkhead (a bounded pool), so a stall exhausts only its pool, not the whole process. On failure, degrade: serve a slightly stale cached price or a default rather than failing the user's request.",
              "Common wrong turn: adding retries with no backoff, no jitter, no idempotency, and no budget, which turns a brief downstream hiccup into a self-inflicted retry storm that keeps the dependency down.",
            ],
          },
          practice: {
            id: "sd-l1-resilience-primitives-practice",
            prompt:
              "Read the incident timeline below and say what is keeping LedgerSvc degraded. The trigger cleared inside a minute and the incident ran for 47 more, so account for that gap, explain why the breaker never opened, and say which suspects in the timeline the evidence rules out.",
            thinkAbout: [
              "1,400 authorizations/sec were arriving and RiskSvc saw 4,200 requests/sec. What multiplies one number into the other?",
              "RiskSvc stopped returning 503s at 14:03:05. What is generating load after that moment?",
              "The breaker reports 0 opens. What does its failure predicate count, and what is LedgerSvc receiving after 14:03:05?",
              "Adding LedgerSvc pods made it worse and draining traffic fixed it. Which hypotheses do those two results eliminate?",
            ],
            modelAnswerOutline: [
              "What the evidence points at: a retry storm that now feeds itself. The 40 seconds of 503s from the two bad RiskSvc pods was the trigger and it cleared at 14:03:05. What runs for the next 47 minutes is LedgerSvc's own retry traffic, so the incident no longer needs the thing that started it.",
              "**The amplification arithmetic:** 1,400 authorizations/sec at up to 3 attempts each is 4,200 requests/sec, which is exactly the offered load the timeline reports from 14:03 onward, against RiskSvc's sustainable 2,000 requests/sec. Load above capacity holds queue wait above LedgerSvc's 2.5s per-attempt timeout, every attempt times out, every timeout is retried, and the retries are the load. The system has settled into a second, degraded equilibrium at the same real arrival rate.",
              "**Why the policy makes that equilibrium stable:** a fixed 100ms delay with no jitter keeps retries synchronized into waves rather than spreading them, and with no cap on the share of traffic that may be retried there is nothing bounding amplification below 3x, so offered load never decays on its own.",
              "**Why the breaker never fired:** its predicate counts an HTTP 5xx as a failure, and RiskSvc returns zero 5xx from 14:03:05 onward. LedgerSvc is failing on timeouts, which that predicate does not count, so the failure counter stays clean, the 0 opens on the dashboard is truthful, and the one mechanism that would have failed fast and shed the retry load never engages.",
              "**Ruled out:** the 14:05 ADD COLUMN, since ledger query p99 is flat at 12ms and the migration finished in 0.4s; the network, on 0% loss and RTT flat at 0.9ms; LedgerSvc capacity, on CPU flat at 24% plus the 14:09 scale-up that moved success from 61% to 52%, which is backwards for an under-provisioned caller and forwards for one whose extra pods add offered load; a double-charge or dedupe defect, since dedupe hits at 3.4x normal with no double charges are the idempotency keys working, and are also direct confirmation that retries are firing; and the RiskSvc deploy as an ongoing cause, since its 503s stopped at 14:03:05.",
              "**Why the drain worked where pods did not:** 9 RiskSvc pods carry roughly 3,000 requests/sec, still under 4,200, which is why success stalls at 74%. Cutting LedgerSvc traffic to 20% for 90 seconds put offered load under capacity once, the queue emptied, attempts stopped timing out, the multiplier collapsed back toward 1x, and 1,400 requests/sec fits in 6 pods again. Leaving this state needs load below capacity, not more capacity.",
              "Where this goes next: exponential backoff with full jitter in place of the fixed 100ms, a retry budget capping retries near 10% of request volume, a breaker predicate that counts timeouts as failures, and a propagated deadline so an authorization with no budget left never launches attempt 3.",
            ],
            supplied: {
              label: "Incident timeline: LedgerSvc authorizations",
              body: `**The services.** LedgerSvc authorizes card charges. Every authorization makes one blocking call to RiskSvc for a risk score. Charges carry client-supplied idempotency keys and LedgerSvc dedupes on them.

**LedgerSvc client policy for RiskSvc during the window.** Per-attempt timeout 2.5s. Up to 3 attempts per authorization. Fixed 100ms delay between attempts, no jitter. No cap on the share of traffic that may be retried. An attempt is made again on both 5xx responses and timeouts. The circuit breaker trips at 50% failures over the last 20 calls and counts an HTTP 5xx as a failure.

**Capacity.** RiskSvc sustains about 2,000 requests/sec across its 6 pods. Normal offered load is 1,400 requests/sec.

**Timeline, all times UTC:**

- 14:02:10 A RiskSvc deploy rolls out. Two of the 6 pods start with a bad config and return 503 to every request.
- 14:02:50 The two pods are replaced. RiskSvc returns zero 503s from 14:03:05 onward and keeps returning zero for the rest of the incident.
- 14:03 Offered load at RiskSvc reaches 4,200 requests/sec and stays between 4,100 and 4,300 for the next 47 minutes.
- 14:04 RiskSvc queue wait p99 passes 2.5s. LedgerSvc authorization success rate falls from 99.4% to 61%, and LedgerSvc p99 pins at 2.5s.
- 14:05 A DBA runs a schema migration on the ledger database. It is an ADD COLUMN and completes in 0.4s.
- 14:06 Ledger database query p99 flat at 12ms, connection count unchanged. Inter-AZ packet loss 0%, network RTT flat at 0.9ms.
- 14:07 LedgerSvc host CPU flat at 24%. Idempotency-key dedupe hits run at 3.4x their normal rate. No double charges are recorded.
- 14:09 The autoscaler adds 40% more LedgerSvc pods. Success rate falls from 61% to 52%.
- 14:22 RiskSvc pod count is raised from 6 to 9. Success rate recovers to 74% and stops there.
- 14:38 The RiskSvc breaker inside LedgerSvc is reported closed for the whole incident, with 0 opens on its dashboard.
- 14:51 Operators drain LedgerSvc traffic to 20% for 90 seconds, then restore it. Success rate returns to 99.3% and holds, with RiskSvc back at 6 pods.
`,
            },
            rubric: [
              {
                name: "Trigger versus sustaining load",
                weak: "Attributes all 47 minutes to the bad RiskSvc deploy, with no account of why the incident outlived the 503s that stopped at 14:03:05.",
                adequate:
                  "Separates the trigger from what followed but characterises the aftermath only as overload, without naming what generates it.",
                strong:
                  "States that the two bad pods were only the trigger and that LedgerSvc's own retry traffic holds the degraded state once RiskSvc stops returning 503s.",
              },
              {
                name: "Amplification arithmetic",
                weak: "Never reconciles the 1,400 authorizations/sec arriving with the 4,200 requests/sec RiskSvc is receiving.",
                adequate:
                  "Notes that retries add load without deriving 3x from the 3-attempt policy or setting it against the 2,000 requests/sec capacity.",
                strong:
                  "Derives 1,400 x 3 attempts = 4,200 requests/sec against 2,000 requests/sec of capacity, and closes the loop from queue wait past the 2.5s timeout back into more attempts.",
              },
              {
                name: "Why the breaker stayed closed",
                weak: "Says nothing about the breaker, or reads the reported 0 opens as a monitoring defect rather than a policy outcome.",
                adequate:
                  "Observes that the breaker never opened but does not connect that to what its failure predicate is counting.",
                strong:
                  "Ties the 0 opens to a predicate counting only HTTP 5xx while every failure after 14:03:05 is a timeout, so no fail-fast path ever engages.",
              },
              {
                name: "Hypotheses eliminated",
                weak: "Leaves the 14:05 schema migration or the network standing as untested possibilities beside its own answer.",
                adequate:
                  "Dismisses the migration and the network but never turns the 14:09 scale-up result against the under-provisioned-caller hypothesis.",
                strong:
                  "Eliminates the ADD COLUMN on its flat 12ms query p99, the network on 0% loss, and caller capacity on 24% CPU plus a scale-up that moved success from 61% to 52%.",
              },
              {
                name: "How the system leaves the bad state",
                weak: "Offers only more capacity, the move the 14:22 increase to 9 pods already made before success stalled at 74%.",
                adequate:
                  "Notes that the 14:51 drain restored service without saying why removing load succeeded where three extra RiskSvc pods did not.",
                strong:
                  "Reads the drain as forcing load under capacity long enough to empty the queue and collapse the retry multiplier, and names jitter and a retry budget as what prevents a repeat.",
              },
            ],
          },
        },
        {
          id: "sd-l1-backpressure-shedding",
          title: "Backpressure, Flow Control & Load Shedding",
          summary:
            "Bound every queue, run below saturation (latency explodes near 100% utilization), and reject early with 429/503 while prioritizing critical traffic.",
          seoDescription:
            "Backpressure is the signal a full buffer sends upstream so producers slow down; load shedding is the deliberate rejection at the door, a fast 429 or 503.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["backpressure", "load-shedding", "overload"],
          teach: {
            markdown: backpressureSheddingTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-backpressure-shedding-apply",
            prompt:
              "Design overload protection for an ingestion endpoint that receives more traffic than it can process.",
            thinkAbout: [
              "How do bounded queues and backpressure prevent memory blowup?",
              "Why reject early (429/503) rather than queue-and-hope?",
              "What does queueing theory say about latency near 100% utilization?",
            ],
            modelAnswerOutline: [
              "Assumptions: an HTTP ingestion endpoint for event/telemetry writes, downstream of which events are validated and written to Kafka then a datastore. Sustainable capacity ~20,000 events/sec per instance; spikes hit 60,000.",
              "**Bound everything.** The intake buffer between the HTTP handler and the Kafka producer is a bounded queue (say 10,000 slots). When it fills, that is backpressure: the handler cannot enqueue, so it stops accepting new work rather than growing the queue. An unbounded queue would appear to absorb the 60k spike while silently accumulating multi-second latency and heap until the process crashes and drops everything, including the 20k it could have served.",
              "**Admission control at the front door:** a concurrency limiter and a token-bucket rate limiter at the edge. The concurrency limit directly bounds in-flight work (Little's Law: at 20k/sec sustainable and 5ms of processing, L = 100, so cap in-flight near that). When over the limit, reject immediately with 429 plus a `Retry-After` header (the client backs off, ideally into a durable client-side buffer). Rejecting early is cheap and keeps p99 healthy for the accepted 20k; accepting all 60k into a queue would collapse goodput as everything times out after wasting CPU.",
              "**Run below saturation:** target ~70% utilization, because wait time scales like 1/(1 - rho): fine at 70%, catastrophic at 99%. The headroom absorbs bursts without the tail exploding.",
              "**Prioritize and drop stale:** shed free-tier or low-priority events first so paying/critical streams survive, and drop any event that has sat past its deadline in the buffer rather than writing it, because it is stale and the producer has moved on.",
              "**Scale-out seam:** shedding buys survival now; horizontally, add instances behind the LB, and since ingestion is naturally async, let clients buffer and retry into a durable queue so a spike is absorbed over time rather than dropped.",
              "Common wrong turn: an unbounded in-memory queue that 'handles' the spike right up until the OOM, plus accepting-then-timing-out instead of rejecting at admission.",
            ],
          },
          practice: {
            id: "sd-l1-backpressure-shedding-practice",
            prompt:
              "Design overload protection for Cloudflare's edge accepting a sudden 10x legitimate traffic surge (a flash sale plus a viral event) across thousands of edge nodes, where dropping paying customers' checkout traffic is unacceptable but best-effort analytics traffic is expendable. Specify how you decide what to shed.",
            thinkAbout: [
              "Why does a uniform global rate limit fail this requirement?",
              "How do per-class budgets (bulkheads by priority) keep cheap traffic from starving critical traffic?",
              "What can the edge serve instead of an error when it sheds?",
            ],
            modelAnswerOutline: [
              "Assumptions: a global edge fleet, a 10x surge exceeding origin capacity, and traffic classes: checkout/payment (must survive), authenticated app traffic (should survive), analytics/prefetch/bot traffic (expendable).",
              "**Load shedding must be priority-aware, not uniform.** A dumb global rate limit would drop 90% of everything including checkouts. Classify requests at the edge (by route, auth state, customer tier, a cost/priority header) and shed from the bottom up: expendable analytics and prefetch first, then anonymous browsing, protecting checkout and authenticated traffic to the last.",
              "**Bulkhead by priority:** each class gets its own token bucket / concurrency budget, so a flood of cheap traffic cannot starve the expensive-but-critical class.",
              "**Shed at the edge, before origin:** rejecting a 429 at the nearest PoP is nearly free and protects scarce origin capacity. The edge tracks origin health via backpressure signals (rising latency, 503s, connection limits), and adaptive concurrency lowers admitted load automatically as origin latency climbs, rather than relying on a static hand-set limit that is wrong at 10x.",
              "**Graceful behavior for shed traffic:** serve stale-but-cached content from the edge cache where possible (a slightly old product page beats an error), return 429 with Retry-After for the truly rejectable, queue nothing unboundedly. For write-ish analytics, accept-and-async or simply drop, since it is best-effort.",
              "**Origin protection:** run origins below saturation and let the edge soak the burst via caching, so the 1/(1-rho) latency cliff never hits the origin.",
              "Common wrong turn: a single global rate limit applied uniformly, which sheds checkout and analytics at the same rate and loses revenue to protect telemetry.",
            ],
          },
        },
        {
          id: "sd-l1-concurrency-models",
          title: "Server Concurrency: Thread-per-Request vs Event Loop, C10k",
          summary:
            "CPU-bound work wants a core-sized worker pool; IO-bound fan-out wants an event loop that you never block; past 10k connections, tune fds, ports, and memory.",
          seoDescription:
            "CPU-bound work wants a worker pool sized to cores; IO-bound work wants an event loop, where a waiting connection costs one file descriptor, not a thread.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["concurrency", "performance", "operating-systems"],
          teach: {
            markdown: concurrencyModelsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l1-concurrency-models-apply",
            prompt:
              "Explain how you would choose between a thread-per-request server and an event-loop server for two workloads (a CPU-heavy image transcoder and an IO-heavy API gateway fanning out to 20 backends), and describe the C10k limits each model runs into.",
            thinkAbout: [
              "Is the workload CPU-bound or IO-bound, and how does that change which model wins?",
              "Why does blocking IO cap a thread-per-request server long before CPU saturates?",
              "Which OS limits (file descriptors, ephemeral ports, memory per thread) surface at 10k or more connections?",
            ],
            modelAnswerOutline: [
              "The deciding axis is CPU-bound vs IO-bound. Image transcoding is CPU-bound: each request pins a core for hundreds of milliseconds with nothing to wait on. The API gateway is IO-bound: each request fans out to 20 backends and spends almost all its wall-clock time waiting on the network, using near-zero CPU.",
              "**Image transcoder -> thread/process worker pool sized to cores.** The work is compute, so the only thing that matters is keeping every core busy without oversubscription: roughly N workers for N cores plus a bounded queue in front. An event loop would be actively wrong: a single transcode blocks the loop and serializes every other request. If an event runtime handles the HTTP layer, offload the transcode itself to worker threads or a separate service.",
              "**API gateway -> event-loop / async runtime with connection pooling.** Thread-per-request fails here specifically: with 20 blocking downstream calls per request, each request parks threads doing nothing but waiting. At a few thousand concurrent requests the thread pool and memory (a reserved stack each, 8MB by default on glibc) are exhausted while CPU sits near idle: blocking IO caps the server long before compute does. An event loop multiplexes thousands of waiting connections on a few threads via epoll, so idle connections cost only an fd.",
              "**C10k / OS limits to tune:** raise the file-descriptor limit (`ulimit -n`, `fs.file-max`) from the 1024 default to hundreds of thousands, since every connection is an fd. Watch ephemeral ports: the gateway opening connections to a single backend IP:port caps near 28,000, so pool and reuse connections and spread across multiple backend endpoints. Per-thread stacks add up too (8MB by default on glibc, 1MB in a JVM), though blocking IO rather than stack memory is what actually makes thread-per-request infeasible at 10k+; the event loop avoids both.",
              "Common wrong turn: putting a blocking DB call or a CPU-heavy transform directly on the event loop, which serializes every request behind it and destroys throughput: the mirror image of running CPU work on an async model that gives no benefit.",
            ],
          },
          practice: {
            id: "sd-l1-concurrency-models-practice",
            prompt:
              "Explain the concurrency architecture you would choose for Discord's real-time gateway holding several million idle-but-connected WebSocket clients per cluster, where most connections sit silent and occasionally receive a pushed message, and contrast it with the model you would use for the media/voice transcoding tier. Name the OS-level limits and how you get past them.",
            thinkAbout: [
              "What does a million mostly-idle connections cost per connection under each model?",
              "Why are the gateway and the voice tier deliberately separate services?",
              "Which kernel knobs and sharding moves get you past single-box limits?",
            ],
            modelAnswerOutline: [
              "Assumptions: millions of persistent WebSocket connections that are mostly idle (heartbeats plus occasional pushed events), and a separate voice/media tier doing CPU-heavy audio transcoding and mixing.",
              "**Gateway (millions of idle sockets) -> event-loop / async, unambiguously.** This is the C10M problem: connections are almost entirely idle, so the cost that matters is per-connection memory and the ability to wait cheaply. Thread-per-connection is dead on arrival: at glibc's default 8MB stack, a million threads reserve 8TB of address space, and even a JVM's 1MB default is a terabyte. An event-driven runtime built on epoll (Discord famously uses Elixir/BEAM, whose lightweight processes are effectively userspace green threads over an async core; Go, Netty, or Node is analogous) holds each connection as a few KB of userspace state, and epoll surfaces only the handful of active sockets per tick. The workload is 99.9% waiting, exactly what async multiplexing is for.",
              "**Media/voice tier -> worker pool sized to cores (or GPUs).** Transcoding and mixing are CPU-bound, so this tier wants one busy worker per core, a bounded intake queue, and horizontal scale-out, not async. These are deliberately separate services precisely because their concurrency models are opposite.",
              "**OS limits and fixes:** raise `nofile` to millions and `fs.file-max` system-wide (every WebSocket is an fd); shard connections across many gateway nodes so no single box holds all millions; tune kernel socket buffers and `somaxconn` for accept bursts; on any node making outbound connections, pool them and spread across destination IPs to dodge the ~28k ephemeral-port ceiling per source/destination pair. Heartbeat/keepalive tuning matters too: at millions of connections even a cheap per-connection timer adds up.",
              "Common wrong turn: trying to hold millions of WebSockets with a thread-per-connection server (instant memory death), or conversely running voice transcoding on the same event loop and freezing every connected client behind one CPU-bound mixing job.",
            ],
          },
        },
      ],
    },
  ],
}
