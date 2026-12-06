/**
 * System Design — Level 0: Interview & Communication Method.
 *
 * Fully authored: 15 lessons across 4 modules (sd-l0-m1..m4), compiled from
 * `docs/system-design-curriculum/content/sd-l0-m*.md` with ids verbatim from
 * `docs/system-design-curriculum/curriculum-map.json`.
 *
 * Each lesson carries both `apply` and `practice` because `TutorialLesson<E>` requires both. The
 * System-Design player renders the Read + Design (apply) spine and completes `apply` and `practice`
 * together (system design has one design write per lesson); `practice` is authored as a harder
 * variant so the content contract stays honest and future-renderable. See
 * `components/tutorials/SystemDesignLessonPlayer.tsx`.
 */
import type { DesignLevel } from "@/lib/tutorials/types"

const clarifyScopeTeach = `
## Turn a one-line prompt into a scoped problem

"Design Twitter." Four seconds in, and you already have everything you need to lose the round: a
prompt so broad that any two engineers would build two different systems. The strongest candidates do
not start drawing. They start **scoping**: turning a vague ask into a small, agreed problem they can
actually finish in the time on the clock.

Scoping has three moves, and it should take three to five sharp questions, not fifteen.

### 1. Separate the product ask from the system ask

"Twitter" is a product with search, ads, direct messages, trends, and a home timeline. You are not
designing all of it. Confirm the **one slice** the interviewer cares about ("Let us focus on posting
a tweet and loading a home timeline, and treat search and ads as out of scope") and get a nod before
you go further. Naming what you are *not* building is how you protect your time budget.

### 2. Pin down actors, scale, and the read/write mix

Three facts change the architecture more than anything else you will ask:

- **Actors and use cases:** who uses this, and what are the two or three things they do?
- **Scale:** roughly how many daily active users? This sets whether you need one database or a
  sharded fleet (many databases, each holding one slice of the data, which
  [Level 3 covers properly](/learn/system-design/scaling-data/sd-l3-partitioning-strategies)).
- **Read/write ratio:** a feed is read-heavy (you load far more than you post), which pushes you
  toward caching (keeping a ready copy of hot data somewhere fast so you skip the slow trip to the
  database) and fan-out on write (copying each new post into every follower's timeline the moment it
  is posted, so reads stay cheap). A logging system is the opposite. Both levers get a whole lesson
  later: [caching in Level 1](/learn/system-design/foundations/sd-l1-cdn-caching-foundations) and
  [fan-out in Level 3](/learn/system-design/scaling-data/sd-l3-denorm-fanout).

You are not gathering trivia. Each answer eliminates whole branches of the design tree.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You get three to five questions for 'Design Twitter'. Sort these candidates: which answers eliminate whole branches of the design tree, and which just burn the clock?",
  "buckets": [
    "Eliminates design branches",
    "Burns the clock"
  ],
  "items": [
    {
      "label": "Roughly how many daily active users are we designing for?",
      "bucket": "Eliminates design branches",
      "feedback": "Scale decides one database versus a sharded fleet. Whole branches fall away with one answer."
    },
    {
      "label": "Is the workload read-heavy or write-heavy?",
      "bucket": "Eliminates design branches",
      "feedback": "The read/write mix decides whether you reach for caches and fan-out or for write batching. Few answers move the design more."
    },
    {
      "label": "Which cloud provider does the company prefer?",
      "bucket": "Burns the clock",
      "feedback": "Tempting because it sounds practical, but the architecture has the same shape on any provider. Nothing is eliminated."
    },
    {
      "label": "Should search and ads be out of scope?",
      "bucket": "Eliminates design branches",
      "feedback": "Naming what you are not building is how you protect the time budget. A yes here shrinks the problem to something finishable."
    },
    {
      "label": "What language will the services be written in?",
      "bucket": "Burns the clock",
      "feedback": "Feels like an engineering question, but no design branch in this round depends on the implementation language."
    }
  ]
}
\`\`\`

### 3. Restate, then commit

Play the interviewer back their own problem in one sentence ("So: a home-timeline service for tens of
millions of daily users, read-heavy, eventual consistency is fine for the feed"). Eventual consistency
means a new post may take a few seconds to reach everybody's timeline, and saying so out loud tells the
interviewer you will not pay for instant agreement the product does not need;
[Level 5 makes it precise](/learn/system-design/distributed-core/sd-l5-consistency-spectrum). If they
agree, you have a shared contract and you move. If they correct you, you just avoided designing the
wrong system.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You ask 'How many users should I design for?' and the interviewer shrugs: 'You tell me.' What is the strongest response?",
  "options": [
    {
      "label": "Ask a narrower follow-up, above or below a million users",
      "feedback": "Tempting, because a yes-or-no question feels easier to answer than an open one. But you are still waiting for an oracle to hand you a number, and the clock runs at the same speed either way."
    },
    {
      "label": "Propose a number and ask for a nod",
      "correct": true,
      "feedback": "Right. Say it out loud: 'I will assume 100 million DAU and a 100 to 1 read to write ratio, is that reasonable?' A proposed assumption gets a yes or a correction in seconds, which is the collaborator move rather than the oracle move, and it signals seniority."
    },
    {
      "label": "Skip scale and start on the data model",
      "feedback": "Tempting because it feels like progress, but scale decides one database versus a sharded fleet. Sizing later usually means redesigning later, and the redesign lands in the minutes you least have to spare."
    }
  ]
}
\`\`\`

The three moves are not three questions. Watch what each one removes from the problem, and
notice that the round ends with a restatement rather than with a list of answers.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Three moves from a vague prompt to a finishable problem",
  "frames": [
    {
      "note": "Design Twitter. Four seconds in, every feature is still in play, which means any two engineers in the room would build two different systems. Nothing on the board is agreed.",
      "rows": [
        {
          "label": "Still in play",
          "cells": [
            {
              "text": "Home timeline"
            },
            {
              "text": "Search"
            },
            {
              "text": "Ads"
            },
            {
              "text": "Direct messages"
            },
            {
              "text": "Trends"
            },
            {
              "text": "Notifications"
            }
          ]
        },
        {
          "label": "Agreed out loud",
          "cells": [
            {
              "text": "Nothing yet",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "Move one separates the product ask from the system ask. Confirm the one slice, and say what you are not building. Naming the exclusions out loud is how you protect the time budget.",
      "rows": [
        {
          "label": "Still in play",
          "cells": [
            {
              "text": "Home timeline",
              "state": "active"
            },
            {
              "text": "Search",
              "state": "dropped"
            },
            {
              "text": "Ads",
              "state": "dropped"
            },
            {
              "text": "Direct messages",
              "state": "dropped"
            },
            {
              "text": "Trends",
              "state": "dropped"
            },
            {
              "text": "Notifications",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "Agreed out loud",
          "cells": [
            {
              "text": "Post a tweet, load a timeline",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Move two pins actors, scale, and the read/write mix. Tens of millions of users closes the single-database branch, and a 100 to 1 read/write mix opens the caching and fan-out branch. Two answers, two branches settled.",
      "rows": [
        {
          "label": "Still in play",
          "cells": [
            {
              "text": "Home timeline",
              "state": "active"
            }
          ]
        },
        {
          "label": "Agreed out loud",
          "cells": [
            {
              "text": "Post a tweet, load a timeline",
              "state": "dim"
            },
            {
              "text": "Tens of millions of DAU",
              "state": "new"
            },
            {
              "text": "Read heavy, about 100 to 1",
              "state": "new"
            }
          ]
        },
        {
          "label": "Branches now closed",
          "cells": [
            {
              "text": "One database is out, shard it",
              "state": "new"
            },
            {
              "text": "Caching and fan-out are in",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "Three questions in. The slice, the scale and the read/write mix are all agreed, and you still have budget left. What is the last move before you draw?",
        "options": [
          "Spend the remaining questions, the budget is there",
          "Restate the whole scope in one sentence",
          "Start drawing the load balancer",
          "Name the database you plan to use"
        ]
      },
      "note": "Move three plays the problem back in one sentence and takes the nod. An unspent question is not a reason to keep asking. The restatement is the shared contract, which is what makes a correction here cost seconds instead of the round.",
      "rows": [
        {
          "label": "Still in play",
          "cells": [
            {
              "text": "Home timeline",
              "state": "dim"
            }
          ]
        },
        {
          "label": "Agreed out loud",
          "cells": [
            {
              "text": "Post a tweet, load a timeline",
              "state": "dim"
            },
            {
              "text": "Tens of millions of DAU",
              "state": "dim"
            },
            {
              "text": "Read heavy, about 100 to 1",
              "state": "dim"
            },
            {
              "text": "Eventual consistency is fine",
              "state": "new"
            }
          ]
        },
        {
          "label": "Branches now closed",
          "cells": [
            {
              "text": "One database is out, shard it",
              "state": "dim"
            },
            {
              "text": "Caching and fan-out are in",
              "state": "dim"
            }
          ]
        },
        {
          "label": "Restated in one sentence",
          "cells": [
            {
              "text": "They nodded. It is a contract now.",
              "state": "active"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Every move removes something: move one removes features, move two removes architectures, and move three removes the risk that you and the interviewer are picturing different systems. A question that removes nothing has spent clock you do not get back."
}
\`\`\`

### The mindset that makes this work

Treat the interviewer as a **collaborator, not an oracle.** You are allowed to propose an assumption
("I will assume 100 million DAU and a 100:1 read/write ratio, is that reasonable?") instead of asking
an open question and waiting. Proposing assumptions is faster, and it signals seniority.

The two failure modes to avoid: **interrogating** the interviewer with a dozen questions until the
clock is gone, and **jumping to boxes and arrows** before anyone has agreed on what the system is.
Three to five questions, a restated scope, then draw.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The interviewer says 'design a photo-sharing app' and goes quiet. What is the strongest opening move?",
  "options": [
    {
      "label": "Start drawing the load balancer and the service tier",
      "feedback": "Tempting, because momentum feels like progress. But you are now designing a system nobody agreed to, which is the jumping-to-boxes failure mode this lesson names. A full whiteboard of the wrong system is worth less than an empty one."
    },
    {
      "label": "Ask a dozen clarifying questions until everything is pinned down",
      "feedback": "Half right: clarifying matters. But interrogation is the other failure mode, and the bar here is three to five sharp questions, not a checklist recital. A dozen questions leaves no clock for the design they were supposed to unblock."
    },
    {
      "label": "Propose scoped assumptions, get a nod, then draw",
      "correct": true,
      "feedback": "Right. Name the users, the scale, and the read/write mix as proposals rather than open questions, take the nod, and restate the scope in one sentence. That restatement is your shared contract, and it costs seconds instead of minutes."
    }
  ],
  "reveal": "In your design write below, open exactly this way: propose the scale and consistency assumptions, restate the scope in one sentence, and only then name components."
}
\`\`\`
`.trim()

const functionalRequirementsTeach = `
## The top three capabilities, phrased so they map to code

A functional requirement is a statement of what a user can do, phrased so concretely that it maps to
code. The template is "users should be able to X." The discipline is ruthless prioritization: pick the
three capabilities that define the primary journey and defer the rest out loud. Three is not a magic
number, but it is the practical ceiling for what you can design well in a 30-to-45-minute interview,
and stating exactly three signals that you understand the product's core rather than trying to boil
the ocean.

### Why three and not fifteen

Every functional requirement you accept becomes an endpoint, a data path, and a chunk of your time
budget. An unbounded feature list guarantees an incomplete design: you will draw ten half-boxes and
finish none. Interviewers read a long list as an inability to prioritize, which is the opposite of the
signal you want. The best candidates say "There are dozens of features in this product. The three that
define the core loop are these, and I am deferring the rest deliberately."

### Nouns become entities, verbs become endpoints

The mechanical trick that makes this phase pay off later: pull the nouns and verbs out of your
requirements. The nouns become your core entities (the data model), and the verbs become your endpoints
(the API). For a photo app, "users can post a photo" gives you the noun Photo and the verb post, which
becomes \`POST /photos\`. This is why functional requirements are not throwaway; they are the seed of
the entire design. If you phrase them well, your data model and API almost write themselves.

Consider a photo-sharing app like Instagram. The dozens of possible features include stories, reels,
DMs, explore, shopping, and comments. But the core loop is:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Requirement",
    "Nouns (entities)",
    "Verb (endpoint)"
  ],
  "rows": [
    [
      "Users can post a photo",
      "Photo, User",
      "POST /photos"
    ],
    [
      "Users can follow other users",
      "Follow",
      "POST /follows"
    ],
    [
      "Users can view a feed of photos from people they follow",
      "Feed, Photo",
      "GET /feed"
    ]
  ],
  "highlightCols": [
    "Nouns (entities)",
    "Verb (endpoint)"
  ],
  "caption": "Three requirements, three nouns, three endpoints. The nouns become the data model and the verbs become the API, which is why well-phrased requirements are the seed of the whole design."
}
\`\`\`

Three requirements, three nouns, three endpoints. Everything else (search, notifications, likes,
stories) is a variation or an add-on that assumes these three exist. Post, follow, feed is the
irreducible core. Deferring the rest is safe precisely because they do not change the shape of the
core system: adding likes later is a new table and endpoint, not a redesign.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort these statements for a photo-sharing app: which are functional requirements, and which are implementation details leaking in too early?",
  "buckets": [
    "Functional requirement",
    "Implementation detail"
  ],
  "items": [
    {
      "label": "Users can post a photo with a caption",
      "bucket": "Functional requirement",
      "feedback": "A user capability: it hands you the noun Photo and the verb post, which becomes 'POST /photos'."
    },
    {
      "label": "The system stores photos in S3",
      "bucket": "Implementation detail",
      "feedback": "Tempting because it sounds concrete and technical, but where the bytes live is a design decision you make after scoping and estimating, not a requirement."
    },
    {
      "label": "Users can follow other users",
      "bucket": "Functional requirement",
      "feedback": "A capability that seeds the Follow entity. Without the graph, a feed has no meaning."
    },
    {
      "label": "The feed is precomputed into a Redis cache",
      "bucket": "Implementation detail",
      "feedback": "That is a fan-out strategy, a choice your estimates should drive later. Committing to it now is premature."
    },
    {
      "label": "Users can view a feed of photos from people they follow",
      "bucket": "Functional requirement",
      "feedback": "The consumption capability, and the one that will force the fan-out decision when you design the read path."
    }
  ]
}
\`\`\`

**Interview nuance:** Phrase requirements as user capabilities, not system features. "The system stores
photos in S3" is not a functional requirement, it is an implementation detail leaking in too early.
"Users can post a photo" is the requirement; where the bytes live is a design decision you make later.
Keeping the requirement at the user-capability level keeps you from prematurely committing to a design
before you have scoped and estimated.

One more nuance: when you defer, say why it is safe. "I am deferring likes and comments because they
are additive: they do not change the post, follow, or feed data paths, so we can bolt them on without
redesigning." That sentence shows you understand the architecture well enough to know what is core
versus peripheral.

Watch how twelve competing product ideas collapse into three contracts and seed the API and schema in
three quick passes:

\`\`\`cswidget
{
  "type": "steps",
  "title": "Pruning 12 Product Features to 3 Core Loop Contracts",
  "frames": [
    {
      "note": "A photo-sharing prompt arrives with twelve plausible features. Trying to design all of them in a 30-to-45-minute round guarantees half-drawn boxes and zero depth.",
      "rows": [
        {
          "label": "Candidate features",
          "cells": [
            { "text": "Post a photo" },
            { "text": "Follow users" },
            { "text": "View home feed" },
            { "text": "Stories" },
            { "text": "Reels" },
            { "text": "Direct messages" },
            { "text": "Explore tab" },
            { "text": "Shopping" },
            { "text": "Comments" },
            { "text": "Likes" },
            { "text": "Live video" },
            { "text": "Full-text search" }
          ]
        },
        {
          "label": "Committed scope",
          "cells": [
            { "text": "Unbounded (12 features)", "state": "dim" }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "Before pruning the board, which criterion decides what stays in the top three?",
        "options": [
          "Keep the features that require the most complex distributed infrastructure",
          "Keep the three user capabilities that define the irreducible core loop",
          "Keep every feature mentioned in the app's navigation bar",
          "Keep only features that can share a single database table"
        ]
      },
      "note": "Nine additive features are deferred out loud with a reason: likes, comments, stories, and search can bolt onto the core loop later without redesigning it. Three 'users can X' contracts remain.",
      "rows": [
        {
          "label": "Core loop kept",
          "cells": [
            { "text": "Users can post a photo", "state": "active" },
            { "text": "Users can follow other users", "state": "active" },
            { "text": "Users can view a home feed", "state": "active" }
          ]
        },
        {
          "label": "Deferred (additive)",
          "cells": [
            { "text": "Stories", "state": "dropped" },
            { "text": "Reels", "state": "dropped" },
            { "text": "Direct messages", "state": "dropped" },
            { "text": "Explore tab", "state": "dropped" },
            { "text": "Shopping", "state": "dropped" },
            { "text": "Comments", "state": "dropped" },
            { "text": "Likes", "state": "dropped" },
            { "text": "Live video", "state": "dropped" },
            { "text": "Full-text search", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "note": "Once phrased as concrete user capabilities, nouns drop straight into your entities and verbs drop straight into your API endpoints. The requirements now seed the entire design.",
      "rows": [
        {
          "label": "Core contracts",
          "cells": [
            { "text": "Post a photo", "state": "dim" },
            { "text": "Follow other users", "state": "dim" },
            { "text": "View a home feed", "state": "dim" }
          ]
        },
        {
          "label": "Entities (nouns)",
          "cells": [
            { "text": "Photo", "state": "new" },
            { "text": "User", "state": "new" },
            { "text": "Follow", "state": "new" },
            { "text": "Feed", "state": "new" }
          ]
        },
        {
          "label": "Endpoints (verbs)",
          "cells": [
            { "text": "POST /photos", "state": "active" },
            { "text": "POST /follows", "state": "active" },
            { "text": "GET /feed", "state": "active" }
          ]
        }
      ]
    }
  ],
  "caption": "Ruthless pruning turns a sprawling product into three user-capability statements whose nouns and verbs directly seed your schema and API."
}
\`\`\`

Recap: State exactly the three user capabilities that define the core loop as "users can X," extract
nouns as entities and verbs as endpoints, and defer everything else out loud with a reason it is safe.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your three requirements for a video site are: users can upload a video, users can subscribe to a channel, users can view a feed of new videos. What should fall out of them almost mechanically?",
  "options": [
    {
      "label": "Three entities (Video, Subscription, Feed) and one endpoint per verb",
      "correct": true,
      "feedback": "Right. Nouns become entities and verbs become endpoints: upload becomes 'POST /videos', subscribe becomes 'POST /subscriptions', view feed becomes 'GET /feed'. Well-phrased requirements seed the whole design."
    },
    {
      "label": "A fully normalized schema with every column and index",
      "feedback": "Tempting, it feels rigorous. But enumerating columns now burns time without revealing systems thinking. At this stage you only need the nouns and their shape."
    },
    {
      "label": "Nothing yet; requirements are throwaway context and the real design starts with boxes",
      "feedback": "This is the trap the lesson closes: requirements phrased as 'users can X' are the seed of the data model and the API, not throwaway prose."
    }
  ],
  "reveal": "In your design write below, state exactly three 'users can X' requirements, pull the nouns into entities and the verbs into endpoints, and defer the rest with one sentence on why deferral is safe."
}
\`\`\`
`.trim()

const nonfunctionalRequirementsTeach = `
## NFRs are where the architecture is decided

Functional requirements say what the system does; non-functional requirements (NFRs) say how well it
must do it, and they are where most of the architecture is actually decided. The trap is that NFRs are
easy to fake. "The system should be scalable and reliable" is filler: it is true of every system and
changes no decision. A real NFR is quantified and testable. Compare "the feed should be fast" with
"p99 feed load latency under 200ms." Only the second one tells you whether you need a cache, and only
the second one can be verified against a dashboard. Two pieces of shorthand show up in almost every
NFR you will ever write, so unpack them once here. **p99** means line every response time up slowest
to fastest and take the one that 99 percent of requests beat, so it describes the experience of your
unluckiest users rather than your typical one, and
[Level 1 makes percentiles precise](/learn/system-design/foundations/sd-l1-latency-percentiles).
**QPS** means queries per second, how many requests arrive each second, and it gets
[a whole lesson later in this level](/learn/system-design/interview-method/sd-l0-qps-read-write).

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort these candidate NFRs: which could you put on a dashboard and alert on, and which are filler that changes no decision?",
  "buckets": [
    "Testable, drives a decision",
    "Filler"
  ],
  "items": [
    {
      "label": "p99 feed load latency under 200ms",
      "bucket": "Testable, drives a decision",
      "feedback": "A percentile with a number: it tells you whether you need a cache, and a Grafana panel can verify it."
    },
    {
      "label": "The system should be scalable and reliable",
      "bucket": "Filler",
      "feedback": "True of every system ever built, so it changes nothing. This is the classic faked NFR."
    },
    {
      "label": "Average latency should stay low",
      "bucket": "Filler",
      "feedback": "Tempting because it mentions a metric, but 'low' is not a number, and averages hide the tail latency users actually feel. The next paragraph explains why percentiles win."
    },
    {
      "label": "99.99% availability on the read path",
      "bucket": "Testable, drives a decision",
      "feedback": "A specific count of nines: about 52 minutes of downtime a year, which forces the multi-region conversation."
    },
    {
      "label": "Sustain 50k peak QPS at 100M DAU",
      "bucket": "Testable, drives a decision",
      "feedback": "Concrete scale you can load-test against, and the number that forces sharding."
    }
  ]
}
\`\`\`

The rule: every NFR must be a number you could put on a Grafana panel and alert on. That means
percentiles, not averages (p99, not "average latency"), because tail latency is what users feel and
averages hide it. It means specific availability targets (99.99%, which is about 52 minutes of downtime
per year, versus 99.9% which is about 8.8 hours) because the extra nine changes whether you need
multi-region failover. It means concrete scale (100M DAU, 50k peak QPS) because that is what forces
sharding.

The nines are also where an availability promise quietly stops being yours alone. Your service
sits on a path of other services, and the request only succeeds if every one of them does.

\`\`\`cswidget
{
  "type": "calc",
  "title": "What a chain of dependencies does to your availability promise",
  "predictPrompt": {
    "question": "Five services sit on one request path, each promising 99.99% availability. What can you honestly promise the user?",
    "options": [
      "99.99%, the number every service promises",
      "About 99.95%",
      "99.999%, five services help each other",
      "It depends which one fails"
    ]
  },
  "workedExample": "At four nines apiece, one service is allowed about 52 minutes of downtime a year. Put five of them in series on the same request path and the availabilities multiply rather than hold: 0.9999 to the fifth power is 99.95%, which is about 4.4 hours a year, five times the budget you thought you had. Drag the path out to ten services and the honest promise falls to 99.9%, about 8.8 hours, which is the three-nines number from the paragraph above.",
  "inputs": [
    {
      "kind": "slider",
      "id": "nines",
      "label": "Nines each service promises",
      "min": 2,
      "max": 5,
      "scale": "linear",
      "step": 1,
      "initial": 4,
      "unit": "nines"
    },
    {
      "kind": "slider",
      "id": "services",
      "label": "Services on the request path",
      "min": 1,
      "max": 12,
      "scale": "linear",
      "step": 1,
      "initial": 5,
      "unit": "services"
    }
  ],
  "outputs": [
    {
      "id": "single_uptime",
      "label": "Availability of one service",
      "expr": "1 - pow(10, -nines)",
      "format": "percent"
    },
    {
      "id": "single_downtime",
      "label": "Downtime budget per service, per year",
      "expr": "(1 - single_uptime) * 31536000",
      "format": "duration"
    },
    {
      "id": "chain_uptime",
      "label": "Availability the user actually gets",
      "expr": "pow(single_uptime, services)",
      "format": "percent"
    },
    {
      "id": "chain_downtime",
      "label": "Downtime the user actually sees, per year",
      "expr": "(1 - chain_uptime) * 31536000",
      "format": "duration",
      "sparkline": {
        "over": "services"
      }
    }
  ],
  "caption": "Availability multiplies down a serial path, it does not hold. Every extra hop on the critical path is a tax on the number you promise, which is why the lever an availability NFR forces is redundancy and graceful degradation rather than more nines painted on each box."
}
\`\`\`

### The categories worth walking every time

Five categories, and each one names a **lever**: the change to the design that a number in that
category forces. The lever names are the working vocabulary of the rest of this course, so here each
one gets a plain-words meaning and a link to the lesson that teaches it properly. Read them once, then
use them like any other word.

- **Scalability:** target DAU (daily active users) and peak QPS. Lever: **horizontal sharding**
  (splitting the data across many machines so each one holds a slice, taught in
  [Level 3](/learn/system-design/scaling-data/sd-l3-partitioning-strategies)) plus **stateless
  services behind a load balancer** (app servers that keep nothing of their own on disk, so a traffic
  cop out front can hand a request to whichever one is free, taught in
  [Level 1](/learn/system-design/foundations/sd-l1-load-balancing)).
- **Latency:** p99 targets, split by read and write path. Lever: **caching** (a ready copy of hot
  data in memory so a read skips the database) and a **CDN**, short for content delivery network
  (rented machines spread around the world holding copies of your files close to each visitor), both
  taught in [Level 1](/learn/system-design/foundations/sd-l1-cdn-caching-foundations), plus
  **asynchronous processing** for writes (handing the slow part to a background worker so the user's
  request can return right away, taught in
  [Level 6](/learn/system-design/event-driven/sd-l6-queue-pubsub-log)).
- **Availability:** the number of nines in the target above, where each extra nine means ten times
  less downtime a year
  ([Level 7](/learn/system-design/reliability-ops/sd-l7-availability-nines)). Lever:
  **replication** (keeping full copies of the data on other machines, taught in
  [Level 3](/learn/system-design/scaling-data/sd-l3-read-replicas)), running in more than one region,
  and removing every **single point of failure**, meaning any one box whose death takes the whole
  system down.
- **Durability:** can you ever lose committed data? Lever: how many copies each write must land on, a
  **write-ahead log** (the database appends every change to a journal file before applying it, so a
  crash loses nothing, taught in
  [Level 2](/learn/system-design/data-storage/sd-l2-physical-storage-wal)), and **quorum writes** (a
  majority of the copies must confirm before the write counts as done, taught in
  [Level 5](/learn/system-design/distributed-core/sd-l5-quorums-tunable)).
- **Consistency:** strong (every reader sees the newest write immediately) or eventual (copies may
  disagree for a few seconds, then catch up), and where. Lever: your **CAP/PACELC stance**. CAP says
  that when the network splits your servers into groups that cannot reach each other, you get exactly
  two options and must pick one: keep answering with data that may be stale (**AP**), or refuse to
  answer rather than risk being wrong (**CP**). PACELC adds the ordinary case: even with no split at
  all, you are trading latency against consistency every time you read a copy instead of the original.
  Both are made precise in Level 5
  ([CAP](/learn/system-design/distributed-core/sd-l5-cap-correct),
  [PACELC](/learn/system-design/distributed-core/sd-l5-pacelc)).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "For the feed you promise both strong consistency and 99.99% availability. Then a network partition splits your replicas. What are your options?",
  "options": [
    {
      "label": "Keep both; that is what replication is for",
      "feedback": "Tempting, because replication does solve durability and read scaling. But during a partition the replicas cannot reach each other, and holding both promises at once is the single thing replication cannot buy you."
    },
    {
      "label": "Pick one, serve stale data or refuse the read",
      "correct": true,
      "feedback": "Right. Serving reads from a replica that cannot sync risks stale data, and refusing those reads sacrifices availability. There is no third door. For a feed, a few seconds of staleness beats an error page, which is the AP stance the next paragraph defends."
    },
    {
      "label": "Buy hardware so partitions never happen",
      "feedback": "Better networks lower the rate of partitions and never reach zero, so this is a when rather than an if. A design that assumes partitions never happen has no answer at all when the interviewer forces the choice."
    }
  ]
}
\`\`\`

### Take a consistency stance out loud

The consistency stance is the one interviewers probe hardest. For a feed, take an explicit position:
"I favor availability over strong consistency. If a follower sees a new tweet a few seconds late, that
is fine; if the feed is unavailable, that is not. So per PACELC, I choose AP during a partition and,
even without a partition, I trade consistency for latency by serving from replicas and caches." In
plain words that sentence says: when the network splits I keep serving, from whatever copy I can reach,
even if it is a few seconds behind, and I make that same choice on a normal day too because a fast
slightly-old feed beats a slow perfectly-fresh one. That is a defensible stance with a reason, which is
what scores. Saying "it should be consistent and available"
fails, because CAP says you cannot have both under a partition and the interviewer will make you pick.

Split read-path and write-path SLAs, because they are genuinely different systems. The read path
(loading a feed) must be fast and is cacheable, so p99 under 200ms is reasonable. The write path
(posting a tweet) must be durable and ordered but can be slower, so "the write is acknowledged in under
500ms and the tweet is durably stored" is the goal, with fan-out happening asynchronously afterward.
Conflating them leads you to either make writes too slow or reads not durable enough.

### Two levers you only need when a wrong write is expensive

A feed's levers are caches and async fan-out, because its worst failure is a few seconds of staleness.
Systems where an incorrect or duplicated write is expensive reach for two different levers, and both
are worth having in hand before you meet one.

**An idempotency key is what makes a retry safe.** A client that sends a write and then times out
knows nothing useful: the request may have committed and only the response was lost. It has to retry,
and on a bare endpoint the retry runs the write a second time. The fix is a key the client generates
once, before the first attempt, and sends on every attempt, plus a server that records the result
under that key:

\`\`\`
POST /orders   Idempotency-Key: k-42   { sku: "A1", qty: 1 }
  server: no record for k-42 -> create order_9f3, save (k-42 -> order_9f3), reply 201 order_9f3
  ... reply lost in the network, client sees a timeout ...

POST /orders   Idempotency-Key: k-42   { sku: "A1", qty: 1 }      (the client retries)
  server: record exists for k-42 -> do not create anything, reply 201 order_9f3
\`\`\`

One order exists, and the client still gets an answer instead of an error. The safety comes from the
key being the client's and being generated before the first attempt: that is what makes the second
request recognizable as the same request rather than a new one. A server-generated id cannot do this,
because the client never received it.

**Active-passive keeps one writer; active-active gives that up.** "Multi-region" is two different
designs. In **active-active**, every region accepts writes locally, which is what makes it fast
everywhere and what lets it survive losing a region with no failover step. It also means two regions
can accept conflicting writes to the same row at the same instant, and neither region is wrong:

\`\`\`
t0   stock for sku A1 = 1, replicated to both regions
t1   region US accepts  "reserve 1 of A1"  -> US now says stock 0, order U-70 confirmed
t1   region EU accepts  "reserve 1 of A1"  -> EU now says stock 0, order E-31 confirmed
t2   the regions replicate to each other and disagree: two confirmed orders for one unit,
     both committed locally, and no authority that can say which one happened first
\`\`\`

In **active-passive**, one region owns every write and the other is a warm standby replicating from
it. There is exactly one authority for ordering, so the conflict above cannot happen, and that single
source of truth is what a strong-consistency promise is built on. You pay for it at failover:
promoting the standby takes seconds to minutes during which writes fail, and any replication lag at
the moment of failure is data somebody has to reconcile by hand.

**The extra nine has a price, and the price is the decision.** Going from 99.9% to 99.99% buys back
about eight hours a year, from roughly 8.8 hours of downtime down to roughly 52 minutes. Active-passive
is usually what you buy it with, and a warm standby is a second copy of the serving tier, plus its
share of storage, plus the cross-region replication traffic, so budget roughly 1.6x to 2x the
single-region bill with the replication leg priced near 20 dollars per TB moved between regions. Say
out loud that those figures are approximate: the invoice drifts, the ratio does not.

\`\`\`
single-region footprint           ~30,000 USD a month  (approximate, ratio is the point)
active-passive with a standby     ~55,000 USD a month  (~1.8x)
cost of the extra nine            ~25,000 USD a month  = ~300,000 USD a year
downtime it buys back             ~8.8 h -> ~53 min    = ~8 hours a year
break-even cost of an hour down   300,000 / 8          = ~37,000 USD an hour
\`\`\`

So 99.99% is defensible exactly when an hour down costs more than about 37,000 dollars, and saying
which side of that line you are on is the senior version of the requirement. A checkout flow taking a
million dollars a day loses roughly 42,000 dollars an hour, so the nine pays for itself and you should
say so in the same breath you write it. An internal analytics dashboard loses close to nothing per
hour, so 99.99% there spends 300,000 dollars a year protecting a page people reload: write 99.9% and
put the money on the read path. Two refinements an interviewer will respect: the hours are not equal,
because an outage at peak costs several times one at 3 a.m., and the storage half of the standby is
often already paid for, since you wanted an off-region replica for durability regardless.

So an availability NFR does not automatically mean "more regions accepting traffic". Ask what a
partition is allowed to do to a write, ask what an hour of downtime is worth, and let those two
answers pick the topology.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Non-functional requirement",
    "Design lever it forces"
  ],
  "rows": [
    [
      "p99 read under 200ms",
      "Redis cache plus a CDN on the read path"
    ],
    [
      "100M DAU, about 50k peak QPS",
      "Shard the datastore, keep the app tier stateless"
    ],
    [
      "99.99% availability",
      "Multi-region replication with failover"
    ],
    [
      "No data loss once a write is acked",
      "Quorum or replicated writes, write-ahead log"
    ],
    [
      "Feed may be eventually consistent",
      "AP stance, async fan-out via Kafka"
    ]
  ],
  "highlightCols": [
    "Design lever it forces"
  ],
  "caption": "Each NFR is a number, and each one names the lever it forces. An NFR that forces no lever is filler, and you should drop it."
}
\`\`\`

**Interview nuance:** When you state an NFR, immediately name the design lever it forces. That single
habit, NFR then lever, is what separates a candidate who lists requirements from one who uses them to
drive architecture. If an NFR does not force a lever, it is filler and you should drop it.

Recap: Write NFRs as quantified, testable numbers (percentiles, nines, QPS), take an explicit
consistency stance, split read and write SLAs, and tie each NFR to the specific design lever it forces.
When that lever is a second region, price it: the fourth nine costs on the order of 1.8x your footprint
to buy back about eight hours a year, so it is worth it only above roughly 37,000 dollars an hour of
downtime.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You are about to write NFRs for your own design below. You write 'p99 feed read under 200ms'. What must the very next sentence do?",
  "options": [
    {
      "label": "Name the lever it forces: a cache tier and CDN on the read path",
      "correct": true,
      "feedback": "Right. NFR then lever is the habit that separates a candidate who lists requirements from one who uses them to drive the architecture."
    },
    {
      "label": "Add more NFRs so the list looks thorough",
      "feedback": "Tempting, coverage feels safe. But an NFR that forces no lever is filler, and a long list of them reads as padding rather than rigor."
    },
    {
      "label": "Soften it to 'reads should generally be fast' in case you miss the target",
      "feedback": "That un-quantifies the requirement: no dashboard can verify 'generally fast', so it can no longer drive or defend any decision."
    }
  ],
  "reveal": "In your design write, give each NFR three parts: a number (a percentile, nines, or QPS), the lever it forces, and, for consistency, an explicit AP or CP stance with the reason your system tolerates staleness or cannot."
}
\`\`\`
`.trim()

const coreEntitiesApiTeach = `
## Two artifacts that anchor the whole design

Once the problem is scoped, estimated, and its NFRs are set, the abstract problem becomes concrete in
two artifacts: the core entities (the nouns your system stores) and the API sketch (the interface
clients call). Doing these two before you draw any boxes anchors the whole design, because every
service, cache, and datastore you add later exists to serve some entity through some endpoint.

### Core entities: nouns, not schemas

Core entities come straight from the nouns in your functional requirements. For a URL shortener, "users
can create a short link" and "users can be redirected" give you the entity ShortLink, and if you support
accounts, User. The discipline here is to list only the fields that matter for the design, not a fully
normalized schema. A ShortLink needs \`code\` (the short slug), \`long_url\`, \`created_at\`, maybe
\`owner_id\` and \`expires_at\`. It does not need you to enumerate every column and index up front; that
is a rabbit hole that burns time and reveals nothing about your systems thinking. You are naming
entities to establish the data model's shape, not writing a migration.

**Interview nuance:** Resist fully normalizing the schema at this stage. Interviewers read a candidate
who spends five minutes on third-normal-form column design as someone who cannot tell the load-bearing
decisions from the details. Name the entity, list the three or four fields that drive the design (the
ones that get indexed, sharded, or looked up), and move on.

\`\`\`csdiagram
{
  "type": "er",
  "tables": [
    {
      "name": "ShortLink",
      "columns": [
        {
          "name": "code",
          "key": "pk",
          "type": "string, the short slug"
        },
        {
          "name": "long_url",
          "type": "string"
        },
        {
          "name": "owner_id",
          "key": "fk",
          "type": "nullable"
        },
        {
          "name": "created_at",
          "type": "timestamp"
        },
        {
          "name": "expires_at",
          "type": "timestamp, nullable"
        }
      ]
    },
    {
      "name": "User",
      "columns": [
        {
          "name": "id",
          "key": "pk",
          "type": "string"
        },
        {
          "name": "email",
          "type": "string"
        }
      ]
    }
  ],
  "relations": [
    {
      "from": "ShortLink",
      "to": "User",
      "kind": "n-1",
      "label": "owned by"
    }
  ],
  "caption": "The whole entity sketch for a URL shortener. Five fields on ShortLink, not a normalized schema: the slug you look up by, the target, the owner you might shard or filter on, and the two timestamps. Anything else is a column you can add during implementation."
}
\`\`\`

### The API sketch: one endpoint per requirement

The API sketch is one endpoint per functional requirement, with request and response shapes concrete
enough to reveal the data flow. For a URL shortener:

\`\`\`
POST /links
  req:  { "long_url": "https://...", "custom_alias?": "promo" }
  resp: { "code": "aZ3xK", "short_url": "https://sho.rt/aZ3xK" }
  (idempotency-key header so retrying the same long_url is stable)

GET /{code}
  resp: 302 redirect, Location: <long_url>
  (302 not 301, so you keep control of the link and can gather analytics;
   301 is cached by browsers and you lose the redirect and the click data)
\`\`\`

The 301-versus-302 choice is a classic probe: 301 (permanent) is cached hard by browsers and CDNs,
which is great for read latency but means the browser stops asking your service, so you lose click
analytics and can never repoint the link. 302 (temporary) keeps every redirect flowing through you.
Most shorteners choose 302 to retain control and analytics, accepting the extra request. Knowing that
tradeoff is the point.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A stakeholder pushes for 301 redirects on your shortener because browsers cache them and repeat visits get faster. What does that speed cost you?",
  "options": [
    {
      "label": "Nothing; a permanent redirect is strictly better for a link that never changes",
      "feedback": "Tempting, the latency win is real. But 'never changes' hides the catch: once browsers cache the 301 they stop calling you, so you can never repoint the link or count another click."
    },
    {
      "label": "Click analytics and the ability to ever repoint the link",
      "correct": true,
      "feedback": "Right. Cached 301s mean requests stop flowing through your service. Most shorteners accept the extra request of a 302 to keep control and the click data."
    },
    {
      "label": "A bit of extra storage for the cached entries",
      "feedback": "Storage is not the issue: the browser holds the mapping, not you. The real loss is that traffic bypasses your service entirely."
    }
  ]
}
\`\`\`

### Choose the protocol deliberately

REST over HTTP is the right default for a public-facing API: it is cacheable, universally understood,
and works through any client. Use gRPC for internal service-to-service calls where you control both
ends and want lower latency and typed contracts (it sends a compact binary format instead of JSON text,
over a connection that carries many calls at once, which
[Level 1's HTTP versions lesson](/learn/system-design/foundations/sd-l1-http-versions) unpacks). Use a streaming protocol (WebSocket, Server-Sent Events, or gRPC streaming) when the
server must push, like a live location feed or a chat. State which and why: "REST for the public create
and redirect endpoints, gRPC between the API gateway and the internal link service."

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Pick the right protocol for each call in a ride-sharing system.",
  "buckets": [
    "REST",
    "gRPC",
    "Streaming"
  ],
  "items": [
    {
      "label": "Public endpoint where a rider requests a trip",
      "bucket": "REST",
      "feedback": "Public-facing, cacheable, callable from any client: the REST default earns its place here."
    },
    {
      "label": "API gateway calling the internal pricing service, both ends owned by you",
      "bucket": "gRPC",
      "feedback": "You control both ends, so a typed contract sent as compact binary over one shared connection beats REST's universality."
    },
    {
      "label": "Pushing the driver's live location to the rider's map every second",
      "bucket": "Streaming",
      "feedback": "The server must push without being asked: WebSocket, SSE, or gRPC streaming, not request-response polling."
    },
    {
      "label": "A third-party partner API for booking trips from another app",
      "bucket": "REST",
      "feedback": "Tempting to reuse gRPC everywhere, but you do not control the partner's stack. REST is the universal boundary."
    },
    {
      "label": "Trip-status updates like 'driver arriving' pushed to the rider",
      "bucket": "Streaming",
      "feedback": "Another server-push case: polling a REST endpoint would waste requests and still feel laggy."
    }
  ]
}
\`\`\`

Two boundary concerns belong in the API sketch because they are easy to forget and interviewers look
for them. **Idempotency:** for creates, an idempotency key makes retries safe (the client can retry a
timed-out \`POST /links\` without creating duplicate codes for the same URL). **Pagination and auth:**
any endpoint returning a list needs cursor-based pagination (\`?cursor=...&limit=25\`), where each page
hands back a marker saying where the next page should start rather than a page number, so rows added
meanwhile cannot shuffle the results
([Level 1](/learn/system-design/foundations/sd-l1-pagination-errors) has the whole story), and any
write or private read needs an auth token at the boundary. Mentioning where these live shows you have
designed real APIs, not just toy ones.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "A timed-out create, with and without an idempotency key",
  "actors": [
    {
      "id": "client",
      "label": "Client"
    },
    {
      "id": "api",
      "label": "Link service"
    },
    {
      "id": "store",
      "label": "Link store"
    }
  ],
  "toggles": [
    {
      "id": "idemKey",
      "label": "Client sends an idempotency key",
      "description": "the same key rides the first request and the retry"
    }
  ],
  "steps": [
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "POST /links, no key",
      "when": "!idemKey"
    },
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "POST /links, key k-42",
      "when": "idemKey"
    },
    {
      "from": "api",
      "to": "store",
      "kind": "request",
      "label": "insert code aZ3xK",
      "state": {
        "codes for this URL": "aZ3xK"
      }
    },
    {
      "from": "api",
      "to": "client",
      "kind": "response",
      "label": "201 aZ3xK, response lost",
      "status": "lost"
    },
    {
      "from": "client",
      "kind": "timer",
      "label": "Timeout. Committed or not?",
      "predict": {
        "question": "The response never arrived. What does the client now know about what the server did?",
        "options": [
          "It failed, so a retry is safe",
          "Nothing certain, it may have committed",
          "It succeeded, only the reply was lost"
        ]
      }
    },
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "Retry, still no key",
      "when": "!idemKey"
    },
    {
      "from": "api",
      "to": "store",
      "kind": "request",
      "label": "insert code bQ7mn",
      "status": "error",
      "when": "!idemKey",
      "state": {
        "codes for this URL": "aZ3xK and bQ7mn"
      }
    },
    {
      "from": "api",
      "to": "client",
      "kind": "response",
      "label": "201 bQ7mn, a duplicate",
      "status": "error",
      "when": "!idemKey"
    },
    {
      "from": "client",
      "to": "api",
      "kind": "request",
      "label": "Retry with key k-42",
      "when": "idemKey"
    },
    {
      "from": "api",
      "to": "store",
      "kind": "request",
      "label": "look up key k-42",
      "when": "idemKey"
    },
    {
      "from": "store",
      "to": "api",
      "kind": "response",
      "label": "k-42 already used: aZ3xK",
      "when": "idemKey"
    },
    {
      "from": "api",
      "to": "client",
      "kind": "response",
      "label": "201 aZ3xK, the same code",
      "when": "idemKey",
      "state": {
        "codes for this URL": "aZ3xK"
      }
    }
  ],
  "caption": "Toggle the key on and off. Without it the retry is a brand new logical request and one URL ends up with two codes. With it the service recognizes k-42 and returns the code it already minted. The timeout itself never tells the client which side of that line it is on, which is why the key belongs in the API sketch rather than in the implementation."
}
\`\`\`

Recap: Turn requirement nouns into entities with only the design-relevant fields, define one endpoint
per requirement with concrete request/response shapes, choose REST vs gRPC vs streaming deliberately,
and place idempotency, pagination, and auth at the boundary.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A client calls 'POST /links', the response times out, and the client retries. Without an idempotency key, what does your design risk?",
  "options": [
    {
      "label": "Nothing; the second request fails because the URL already exists",
      "feedback": "Tempting, but nothing in a plain 'POST /links' deduplicates. The server cannot tell the retry is the same logical request, so it happily creates a second code."
    },
    {
      "label": "Two different short codes for the same long URL",
      "correct": true,
      "feedback": "Right. The timeout is ambiguous, so the first request may have succeeded. An idempotency key lets the server recognize the retry and return the original code."
    },
    {
      "label": "The retry is rejected automatically because HTTP forbids duplicate POSTs",
      "feedback": "HTTP has no such rule: POST is explicitly non-idempotent, which is exactly why the key must be designed in at the boundary."
    }
  ],
  "reveal": "In your design write, name the entities with only their design-relevant fields, sketch one endpoint per requirement with concrete shapes, state your protocol choice with a reason, and mark where idempotency, pagination, and auth live."
}
\`\`\`
`.trim()

const fermiEstimationTeach = `
## Get to a defensible number in under five minutes

Fermi estimation is the skill of getting a number that is right to within one order of magnitude,
fast, by decomposing a big unknown into small quantities you are willing to assume. The physicist
Enrico Fermi famously estimated the yield of a nuclear test by dropping bits of paper and watching how
far the blast pushed them. In a system design interview the same move applies: you never actually know
the QPS, so you build it out of assumptions you state out loud.

The process matters more than the precision. Four rules:

1. Decompose the unknown into things you can assume (users, actions per user, object sizes).
2. Write down every assumption explicitly so the interviewer can challenge one number, not the whole
   result.
3. Label units on every line (requests/day, bytes/object, seconds). Most estimation mistakes are unit
   mistakes.
4. Round aggressively to powers of ten. 86,400 seconds/day becomes 10^5. You are choosing a sharding
   strategy, not filing taxes.

### Worked example

Suppose 50M daily active users, each doing 10 reads and 1 write per day.

\`\`\`
reads/day  = 50M x 10 = 500M   = 5 x 10^8
writes/day = 50M x 1  =  50M   = 5 x 10^7
seconds/day ~= 86,400          ~= 10^5

avg read QPS  = 5 x 10^8 / 10^5 = 5,000
avg write QPS = 5 x 10^7 / 10^5 =   500
\`\`\`

Average is not what your capacity must survive. Real traffic is peaky: a diurnal curve plus launch
spikes. A 2x to 3x peak multiplier over the daily average is the standard defensible assumption. So
plan for roughly 15k peak read QPS and 1.5k peak write QPS.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Fermi engine: from assumptions to peak QPS",
  "predictPrompt": {
    "question": "50M users each do 10 reads per day. Roughly what average read QPS is that?",
    "options": [
      "About 50 QPS",
      "About 500 QPS",
      "About 5,000 QPS",
      "About 50,000 QPS"
    ]
  },
  "workedExample": "With the initial 50M DAU doing 10 reads and 1 write per user per day, the arithmetic gives 5,000 average read QPS and 500 average write QPS, and the 3x peak multiplier lifts those to 15,000 and 1,500. Drag DAU up to 500M and watch every number in the chain shift one power of ten.",
  "inputs": [
    {
      "kind": "slider",
      "id": "dau",
      "label": "Daily active users",
      "min": 100000,
      "max": 1000000000,
      "scale": "log",
      "initial": 50000000,
      "unit": "users"
    },
    {
      "kind": "slider",
      "id": "reads_per_user",
      "label": "Reads per user per day",
      "min": 1,
      "max": 100,
      "scale": "linear",
      "step": 1,
      "initial": 10
    },
    {
      "kind": "slider",
      "id": "writes_per_user",
      "label": "Writes per user per day",
      "min": 0.5,
      "max": 20,
      "scale": "linear",
      "step": 0.5,
      "initial": 1
    },
    {
      "kind": "slider",
      "id": "peak_multiplier",
      "label": "Peak-to-average multiplier",
      "min": 1,
      "max": 5,
      "scale": "linear",
      "step": 0.5,
      "initial": 3,
      "unit": "x"
    }
  ],
  "outputs": [
    {
      "id": "avg_read_qps",
      "label": "Average read QPS",
      "expr": "dau * reads_per_user / 100000",
      "format": "compact",
      "unit": "QPS"
    },
    {
      "id": "avg_write_qps",
      "label": "Average write QPS",
      "expr": "dau * writes_per_user / 100000",
      "format": "compact",
      "unit": "QPS"
    },
    {
      "id": "peak_read_qps",
      "label": "Peak read QPS",
      "expr": "avg_read_qps * peak_multiplier",
      "format": "compact",
      "unit": "QPS",
      "sparkline": {
        "over": "dau"
      }
    },
    {
      "id": "peak_write_qps",
      "label": "Peak write QPS",
      "expr": "avg_write_qps * peak_multiplier",
      "format": "compact",
      "unit": "QPS"
    }
  ],
  "caption": "The chain the lesson teaches: users x actions per day, divided by roughly 10^5 seconds per day, then converted from average to peak."
}
\`\`\`

**Interview nuance:** interviewers do not care whether you land on 5,000 or 6,200 QPS. They care that
you can defend the shape of the calculation and that you convert average to peak. Saying "I will assume
a 3x peak multiplier because of the daily traffic curve" scores; a single unexplained number does not.

### Two more lines: what you store and what you cache

Peak QPS sizes the serving tier. Two more lines off the same assumptions size the datastore and the
cache, and they are the other two numbers an interviewer asks for by name. Storage first, with the
multiplier candidates forget:

\`\`\`
objects/day = writes/day        = 5 x 10^7
object size (a row plus metadata) = 1 KB = 10^3 bytes

raw/day    = 5 x 10^7 x 10^3 B  = 5 x 10^10 B  = 50 GB/day
raw over a 90-day retention     = 50 GB x 90   ~= 4.5 TB

provisioned = raw x replication factor
RF = 3, because a replicated database rents you a disk per copy
provisioned = 4.5 TB x 3        ~= 13.5 TB
\`\`\`

The replication factor is not a rounding error. Quote the raw 4.5 TB and you have understated what you
actually pay for and provision by 3x, so say "4.5 TB raw, about 13.5 TB at RF=3" and the interviewer
can challenge the RF instead of the whole line. Check that the multiplier belongs before you apply it,
because it does not always: a database or a block-storage volume bills you once per replica, while an
S3-class object store replicates internally and bills for one logical copy, so multiplying a blob
estimate by 3 overstates that line rather than correcting it.

Cache is sized off a different corpus, and this is where the common error lives. You do not cache what
you retain, you cache what is still being read, and then only the hot fraction of that. The Pareto
assumption is that the hot ~20% of objects serves ~80% of reads:

\`\`\`
actively-read window = objects/day x object size x days still being read
                     = 5 x 10^7 x 10^3 B x 7 days   ~= 350 GB
cache size          ~= 20% of the actively-read window
                     = 0.2 x 350 GB                 ~= 70 GB, buying an ~80% hit rate
\`\`\`

Retention belongs on the storage line only. Size the cache off the retained 4.5 TB and you quote
900 GB, more than ten times what the read distribution asks for, and the error grows every time
somebody extends retention. Quote the cache with the hit rate it buys: 70 GB serving 80% of reads has
taken four fifths of the read load off the datastore, and that is the sentence that justifies the
spend.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You have peak read and write QPS on the board and eight minutes of estimation time left. What do you do with it?",
  "options": [
    {
      "label": "Derive storage and bandwidth for every entity",
      "feedback": "Tempting, because thoroughness feels safe. But sizing every entity is analysis paralysis: eight minutes spent on numbers that move no decision, while the design the interviewer is actually grading goes untouched."
    },
    {
      "label": "Compute only what changes a decision, then move on",
      "correct": true,
      "feedback": "Right. Peak write QPS tells you whether to shard, and peak read QPS tells you whether you need a cache tier. If a calculation cannot move the architecture, skip it and spend the eight minutes on the design."
    },
    {
      "label": "Recompute the QPS with exact seconds per day",
      "feedback": "Precision is not the product here. 86,400 versus 10^5 changes nothing you will decide, and the interviewer is grading the shape of the calculation rather than its third digit."
    }
  ]
}
\`\`\`

### Only compute what changes a decision

The last rule is the one that separates a senior answer: only compute a number if it changes a
decision. Peak write QPS of 1.5k tells you a single well-tuned Postgres primary can likely absorb
writes, so you may not need to shard yet. A read QPS of 15k tells you that you want a cache tier and
read replicas. A daily storage number tells you whether you need object storage plus a sharded metadata
DB. If a calculation cannot move the architecture, skip it.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "What an estimate is for",
  "stages": [
    {
      "label": "Assumptions",
      "note": "state every one out loud"
    },
    {
      "label": "Arithmetic",
      "note": "round to powers of ten"
    },
    {
      "label": "A number",
      "note": "label its units"
    },
    {
      "label": "A design decision",
      "note": "justify one choice with it"
    }
  ],
  "highlight": [
    "A design decision"
  ],
  "caption": "If the chain does not end in a design decision, the number was not worth the minutes it cost."
}
\`\`\`

**Interview nuance:** the classic failure here is analysis paralysis, spending eight minutes deriving
storage to three significant figures while the design goes untouched. Estimate only enough to unblock
the next decision, then move.

Recap: decompose into stated assumptions, label units, round to powers of ten, convert average to peak
with a 2 to 3x multiplier, take storage from raw times the replication factor you actually pay for and
cache from the hot fraction of the actively-read window, and compute only the numbers that change the
architecture.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your Fermi chain lands on 5,000 average read QPS. The interviewer asks what the system must be built to survive. Your answer?",
  "options": [
    {
      "label": "5,000 QPS, what the arithmetic says",
      "feedback": "Tempting, it is the number you just derived. But it is a daily average, and real traffic follows a diurnal curve: a system built to the mean falls over at the evening peak."
    },
    {
      "label": "About 15,000 QPS, at a 3x peak multiplier",
      "correct": true,
      "feedback": "Right. A stated 2 to 3x peak-to-average multiplier is the defensible move: 5,000 average becomes roughly 15,000 at the evening peak, and the interviewer can now challenge the multiplier instead of the whole result."
    },
    {
      "label": "50,000 QPS, to be safe",
      "feedback": "An unexplained 10x is just a different unjustified number, and it will size you a fleet you do not need. What scores is the assumption said out loud, not the padding."
    }
  ],
  "reveal": "In your design write, run this exact chain: state assumptions, label units, round to powers of ten, convert average to peak out loud, and let each number you compute justify one design decision."
}
\`\`\`
`.trim()

const qpsReadWriteTeach = `
## The most decision-shaping number: the read:write ratio

The single most decision-shaping number in an estimate is the read:write ratio. It tells you which
path to optimize, and optimizing the wrong path is one of the most common ways to lose a design round.
A 100:1 read-heavy system (a social feed, a product catalog) wants caches,
[read replicas](/learn/system-design/scaling-data/sd-l3-read-replicas) (extra copies of the database
that answer reads so the original is left free to take writes), and denormalized read models
(the same fact stored again in a shape the read already wants, so no expensive joining-together
happens at read time, which
[Level 2 covers](/learn/system-design/data-storage/sd-l2-normalization-denorm)). A write-heavy or
balanced system (an analytics ingest pipeline, a metrics store) wants write batching, append-only
logs, and horizontally sharded write paths.

Start by converting DAU to QPS with explicit arithmetic, exactly as in Fermi estimation. Then compute
reads and writes separately and take the ratio.

### Fan-out: where one write becomes many

The subtlety in feed-like systems is fan-out: one write can generate many logical reads, or one read
can require merging many sources. This is the fan-out-on-write versus fan-out-on-read decision.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Before reading the comparison, commit: which delivery strategy does each property belong to?",
  "buckets": [
    "Fan-out on write (push)",
    "Fan-out on read (pull)"
  ],
  "items": [
    {
      "label": "Reading a feed is one cheap cache lookup",
      "bucket": "Fan-out on write (push)",
      "feedback": "Push pays at write time so the read is precomputed: one cache GET and done."
    },
    {
      "label": "One post triggers an insert into every follower's feed",
      "bucket": "Fan-out on write (push)",
      "feedback": "The cost side of push: the write amplifies by the follower count."
    },
    {
      "label": "Posting is a single cheap append",
      "bucket": "Fan-out on read (pull)",
      "feedback": "Pull defers the work: the write path stays light because nobody's feed is touched yet."
    },
    {
      "label": "Opening the feed means fetching from every followee and merging",
      "bucket": "Fan-out on read (pull)",
      "feedback": "The deferred cost lands here: N fetches plus a merge and sort at query time."
    },
    {
      "label": "The better fit for a celebrity with 10 million followers",
      "bucket": "Fan-out on read (pull)",
      "feedback": "Tempting to say push since feed reads dominate, but pushing one celebrity post means 10 million inserts. Pulling their posts at read time caps the blast radius."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Dimension", "Fan-out on write (precompute)", "Fan-out on read (merge at query time)"],
  "rows": [
    ["What happens", "user posts → push into every follower's feed cache", "user opens feed → pull recent posts from each followee → merge and sort"],
    ["Read cost", "cheap: one cache GET", "expensive: N fetches plus a merge"],
    ["Write cost", "expensive: N inserts", "cheap: one append"],
    ["Good when", "reads far outnumber writes", "a few accounts have enormous fan-out"],
    ["Breaks on", "a celebrity with 10M followers: one post becomes 10M inserts", "a user following thousands of accounts: one read becomes thousands of fetches"]
  ],
  "caption": "The two failure modes are mirror images, which is why production feeds do both: push for ordinary accounts, pull for the handful of celebrities, and merge the two at read time."
}
\`\`\`

Worked example: a feed with 50M DAU, each user reads their feed 20 times/day and posts 0.5 times/day,
average 200 followers.

\`\`\`
reads/day  = 50M x 20  = 10^9       -> avg  ~10k QPS,  peak ~30k QPS
writes/day = 50M x 0.5 = 2.5 x 10^7 -> avg ~250 QPS,  peak ~750 QPS
read:write ratio ~= 40:1  (read-heavy)
\`\`\`

But if you fan out on write, each post writes into ~200 follower feeds. Effective feed-insert QPS =
250 x 200 = 50k QPS of cache writes. So the naive write QPS (250) understates the real write cost by
the fan-out factor. This is why the ratio alone is not enough; you must model where the fan-out
happens.

**Interview nuance:** the strong answer usually picks a hybrid. Fan out on write for normal users
(cheap reads), but for celebrities with millions of followers, fan out on read (pull their posts at
query time) so a single tweet does not trigger tens of millions of feed inserts. Naming this hybrid is
a senior signal.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Fan-out: what the delivery strategy does to write QPS",
  "predictPrompt": {
    "question": "50M DAU post 0.5 times a day with 200 followers each. With push (fan-out on write), what is the effective feed-insert QPS?",
    "options": [
      "About 250",
      "About 5,000",
      "About 50,000",
      "About 500,000"
    ]
  },
  "workedExample": "At the initial values (50M DAU, 0.5 posts per user per day, 200 followers, push delivery) the posts table sees only 250 average write QPS, but push fan-out multiplies that into 50,000 feed inserts per second, while feed reads at 20 opens per user per day run 10,000 QPS for a 40:1 read:write ratio. Switch the strategy to pull to collapse the fan-out back to 250, then drag followers toward 10M to see why celebrities break pure push. On hybrid the fan-out falls off a cliff at the 100k cutoff, because authors past it are pulled at read time instead of pushed.",
  "inputs": [
    {
      "kind": "slider",
      "id": "dau",
      "label": "Daily active users",
      "min": 1000000,
      "max": 2000000000,
      "scale": "log",
      "initial": 50000000,
      "unit": "users"
    },
    {
      "kind": "slider",
      "id": "posts_per_user",
      "label": "Posts per user per day",
      "min": 0.1,
      "max": 5,
      "scale": "linear",
      "step": 0.1,
      "initial": 0.5
    },
    {
      "kind": "slider",
      "id": "followers",
      "label": "Average followers per user",
      "min": 1,
      "max": 10000000,
      "scale": "log",
      "initial": 200,
      "unit": "followers"
    },
    {
      "kind": "select",
      "id": "strategy_cap",
      "label": "Delivery strategy",
      "options": [
        {
          "label": "Push: fan out on write to every follower",
          "value": 100000000
        },
        {
          "label": "Pull: write once, merge at read time",
          "value": 1
        },
        {
          "label": "Hybrid: push below a 100k-follower cutoff, pull above it",
          "value": 100000
        }
      ],
      "initial": 0
    }
  ],
  "outputs": [
    {
      "id": "write_qps",
      "label": "Average post write QPS",
      "expr": "dau * posts_per_user / 100000",
      "format": "compact",
      "unit": "QPS"
    },
    {
      "id": "fanout_write_qps",
      "label": "Effective fan-out write QPS",
      "expr": "write_qps * max(1, followers * min(1, floor(strategy_cap / followers)))",
      "format": "compact",
      "unit": "QPS",
      "sparkline": {
        "over": "followers"
      }
    },
    {
      "id": "read_qps",
      "label": "Average feed read QPS (20 opens per user per day)",
      "expr": "dau * 20 / 100000",
      "format": "compact",
      "unit": "QPS"
    },
    {
      "id": "rw_ratio",
      "label": "Read:write ratio",
      "expr": "read_qps / write_qps",
      "format": "number",
      "unit": ":1"
    }
  ],
  "caption": "The naive write QPS understates the real load: the delivery strategy decides where the fan-out cost lands, and hybrid moves it off the write path once an author passes the cutoff."
}
\`\`\`

### Averages lie: design for the hot key

Access is Zipfian: a small number of hot keys (viral posts, celebrity accounts, trending products)
take a hugely disproportionate share of traffic. Your design must survive the hot key, not just the
average. A hot key can saturate a single cache node or shard even when the fleet-wide average looks
fine, so you plan for replication of hot keys (keeping that one key on several nodes so the load
splits) or request coalescing (when a thousand requests all want the same missing key, one of them
goes and fetches it while the rest wait for that single answer).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your cache fleet averages 15% utilization with plenty of headroom. A post goes viral. Is the fleet safe?",
  "options": [
    {
      "label": "Yes; 15% average leaves more than 6x headroom before saturation",
      "feedback": "Tempting, the fleet-wide math checks out. But a viral post is one hot key living on one node: that single node can saturate while the average still reads 15%."
    },
    {
      "label": "No; the one node that owns the hot key can saturate",
      "correct": true,
      "feedback": "Right. Access is Zipfian, so a few keys take a wildly disproportionate share. You survive it by replicating hot keys or coalescing requests, not by trusting the average."
    },
    {
      "label": "Only if total traffic more than doubles",
      "feedback": "Total volume barely needs to move: the danger is distribution, not volume. One key's share can crush its shard while fleet totals look calm."
    }
  ]
}
\`\`\`

Finally, translate QPS into a first-order server count. If a tuned application server handles ~10k
QPS, then 30k peak read QPS needs at least 3 to 4 app servers behind the load balancer plus headroom,
and a cache handling 100k+ ops/sec covers the feed reads.

Recap: derive read and write QPS separately, take the ratio to decide read-optimized versus
write-optimized, model where fan-out happens (write vs read, and a celebrity hybrid), and design for
the hot key rather than the average.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your estimate says 40:1 read-heavy, and you chose push fan-out with an average of 200 followers per user. Which conclusion is right?",
  "options": [
    {
      "label": "The write path is safe; optimize reads",
      "feedback": "Tempting, 40:1 sounds decisive. But that ratio counts posts, not the inserts each post causes. Push multiplies every post by 200 followers, and the amplified write load is now your biggest number."
    },
    {
      "label": "Model the fan-out before trusting the ratio",
      "correct": true,
      "feedback": "Right. Effective feed-insert QPS is the post rate times the follower count, so 250 posts per second becomes 50,000 inserts per second under push, larger than the 10,000 read QPS the ratio pointed you at. The write side needs real design work."
    },
    {
      "label": "Switch everything to pull",
      "feedback": "Pull does remove the write amplification, and it hands every ordinary feed load N fetches plus a merge in exchange. The senior answer is the hybrid: push for normal users, pull for celebrities."
    }
  ],
  "reveal": "In your design write, derive read and write QPS separately, state the ratio, show where fan-out multiplies which path, name your push, pull, or hybrid choice, and say how you survive the hot key rather than the average."
}
\`\`\`
`.trim()

const storageBandwidthCacheTeach = `
## Three capacity numbers, three formulas, three classic mistakes

Storage, bandwidth, and cache are the three capacity numbers that decide your datastore, your CDN
strategy, and your cache tier. Each has a formula and a classic mistake.

### Storage: metadata and blobs are different systems

The base formula is:

\`\`\`
storage = objects/day  x  object size  x  retention (days)
\`\`\`

The critical discipline is to separate metadata from blobs. A photo is 2 MB of blob but only ~1 KB of
metadata (id, owner, timestamps, storage key, caption). These belong in different systems: blobs in an
object store (S3), metadata in a sharded database. Estimating them together hides the fact that your
database only needs to hold gigabytes while your object store holds petabytes.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your raw math says 12 TB of photos over the retention window, which you will keep in an S3-class object store. What storage number do you quote?",
  "options": [
    {
      "label": "About 36 TB, since durable stores keep 3 copies",
      "feedback": "This is the multiplier most candidates reach for, and it is the right one for a replicated database or a block-storage volume, where you rent a disk per replica. An object store is not that. It replicates internally and bills you for one logical copy, so RF=3 here triple-counts the bill."
    },
    {
      "label": "About 12 TB, the raw number the formula gave",
      "correct": true,
      "feedback": "Right, and this is the case where the raw number is the answer. The provider handles redundancy inside the service and charges you per logical byte stored, so the ~20 dollars per TB-month already has the durability in it. Keep the multiplier for the metadata database, where 3 replicas really are 3 disks you pay for."
    },
    {
      "label": "About 17 TB, raw plus erasure overhead",
      "feedback": "Erasure coding is genuinely how an object store reaches eleven nines cheaply, but it happens inside the service and its overhead is already inside the per-TB rate. What you choose as a customer is the storage class, not the coding scheme."
    }
  ]
}
\`\`\`

Two multipliers people get wrong, and they get them wrong in opposite directions:

- **Replication factor, but only where you pay per replica.** A replicated database or a block-storage
  volume costs you once per copy, so RF=3 triples that line: 4.5 TB of metadata rows becomes about
  13.5 TB provisioned. Object storage is the exception that catches people out. S3-class services
  replicate and erasure-code internally and bill for one logical copy, so multiplying a blob estimate
  by 3 overstates the bill by 3x.
- **Index and overhead.** Secondary indexes (extra lookup structures the database keeps beside your
  rows so a query does not scan all of them, built as a
  [B-tree](/learn/system-design/data-storage/sd-l2-btree-vs-lsm) in most databases) and the free space
  left for future rows commonly add 20 to 50% on top of raw row size.

### Price the lever, because the price is what decides

"Consider tiering" is not a judgment, it is a gesture at one. The judgment needs a number, so carry
three approximate storage prices and say out loud that they are approximate: standard cloud object
storage is roughly 20 dollars per TB-month, archive tiers roughly 1 to 4 dollars per TB-month, and
in-memory cache roughly 5 dollars per GB-month self-managed, or about double that on a managed
service, which is 5,000 dollars per TB-month. The absolute
figures drift year to year and large customers negotiate them down, so hedge them. The ratios survive:
memory is over 200x the price of object storage per byte, and archive is another 10x below standard.

Every one of those prices is per logical TB stored rather than per copy, which is why the lever on
blobs is the storage class and not the replication factor. Run it on the 12 TB above, assuming reads
land on the newest 5 percent of the corpus and the rest can age onto an archive tier:

\`\`\`
raw payload, billed once             12 TB
all on standard object storage       12 TB x ~20 USD/TB-month     ~=   240 USD a month
newest 5% standard, the rest archive 0.6 x ~20 + 11.4 x ~2        ~=    35 USD a month
saving                                                            ~=   205 USD a month
\`\`\`

Now run the identical lever on the media service in the exercise below, 20 TB of new blobs a day held
for five years:

\`\`\`
raw payload, billed once            ~36.5 PB  (36,500 TB)
all on standard object storage       36,500 x ~20 USD/TB-month    ~=  730k USD a month
newest 5% standard, the rest archive 1,825 x ~20 + 34,675 x ~2    ~=  106k USD a month
saving                                                            ~=  624k USD a month
\`\`\`

Same lever, the same 85 percent saved, opposite decisions. At 12 TB the whole argument is worth 205
dollars a month, less than an afternoon of your time, so tiering is a footnote and spending three
interview minutes on it is a mistake. At 36.5 PB it is over 600,000 dollars a month, about 7.5 million
a year, and a candidate who never raises it has walked past the dominant line item in their own
design. Magnitude, not principle, decides whether a cost lever is worth naming.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "The identical tiering lever",
    "Metadata service, 12 TB",
    "Media service, 36.5 PB"
  ],
  "rows": [
    [
      "All on standard object storage",
      "~240 USD a month",
      "~730,000 USD a month"
    ],
    [
      "Newest 5% standard, the rest archived",
      "~35 USD a month",
      "~106,000 USD a month"
    ],
    [
      "Saving",
      "~205 USD a month",
      "~624,000 USD a month"
    ],
    [
      "Share of the bill removed",
      "about 85%",
      "about 85%"
    ],
    [
      "Worth interview minutes?",
      "No: name it in one clause and move on",
      "Yes: it is the largest line in the design"
    ]
  ],
  "highlightCols": [
    "Media service, 36.5 PB"
  ],
  "caption": "The percentage saved is identical in both columns, which is exactly why the percentage cannot tell you whether to raise the lever. Only the absolute number can, so estimate the bill before deciding a cost argument is worth your minutes."
}
\`\`\`

Name the catch beside the saving, or the number is only half an argument. Archive tiers buy that 10x
and charge for it in restore time of minutes to hours, per-GB retrieval fees, and a minimum storage
duration that makes an early delete cost about what keeping the bytes would have. That is why the
answer is tier by age rather than move everything: the bytes you are still reading stay where reads
are cheap. The durability half of the trade has already been made for you here. Inside the object
store the provider is erasure coding, storing parity shards instead of whole copies, which is how
eleven nines arrives at the price of one logical copy; replication factor becomes your lever again the
moment you run the storage yourself, on block storage or in a database.

### Bandwidth: ingress and egress separately

\`\`\`
bandwidth = QPS  x  payload size
ingress = write QPS x write payload      (upload path)
egress  = read QPS  x read payload       (download/serve path)
\`\`\`

Egress is usually the larger and more expensive number, and in cloud pricing egress leaves your
provider's network at real dollar cost. A read-heavy media service serving 2 MB objects at 250k QPS is
pushing 500 GB/s of egress, which is a "you must use a CDN" signal, not a "size your app servers"
signal, because the CDN serves it from the edge and shields the origin.

### Cache sizing with the 80/20 rule

You do not cache the whole corpus; you cache the hot working set. The Pareto assumption is that ~20%
of data serves ~80% of requests, and often it is far more skewed (the recent and the viral). That is
two steps, in this order: first cut the retained corpus down to the slice that still gets read, then
take the hot fraction of that slice.

\`\`\`
actively-read dataset = objects/day  x  object size  x  recency window (days still being read)
cache size           ~= hot fraction (~20%)  x  actively-read dataset
\`\`\`

Retention belongs in the storage formula, not this one. A service holding 4.5 TB over 90 days whose
reads land almost entirely on the last week has an actively-read dataset of roughly 350 GB, and an
80/20 cut on that suggests roughly 70 GB of hot data. Size the cache off the full 4.5 TB instead and
you quote 900 GB, more than 10x what the read distribution asks for, and that error grows every time
someone extends retention. Then verify the hit rate the number buys you: 70 GB serving an 80% hit
rate has removed four fifths of the read load from the datastore, which is what justifies the cache
economically.

Chasing a higher hit rate costs disproportionately more cache, not proportionally more. The skew that
lets 20% of the data serve 80% of reads also means the leftover requests are spread thin across the
long tail, so going from an 80% to a 90% hit rate costs a bit more than double (70 GB becomes about
164 GB on this service), and 99% needs most of the actively-read slice. Each extra nine is bought at a
worse price than the one before it.

At the approximate 5 dollars per GB-month above, those three cache sizes are about 350 dollars a month
for the 80% target, about 820 for 90%, and near 1,750 for 99%. Two decisions fall out of that, and
neither one falls out of the percentages alone. First, the sizing mistake now has a bill: quoting 900
GB off the retained 4.5 TB rather than the actively-read window is about 4,500 dollars a month to hold
bytes nobody is asking for, and it climbs every time somebody extends retention. Second, whether to
buy the extra ten points of hit rate is arithmetic. Those points cost about 470 dollars a month and
remove 10% of origin reads: at 50k read QPS that is 5k QPS, which fits inside one existing replica's
headroom, so you are paying for nothing. At 500k QPS the same ten points is 50k QPS, which at the tens
of thousands of reads per second one node sustains is two or three read replicas you no longer run,
and now the cache is the cheap side of the trade.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Storage, ingress, and the 80/20 cache in one chain",
  "predictPrompt": {
    "question": "50M records a day at 1 KB each, kept for 90 days. Roughly how much raw storage is that?",
    "options": [
      "About 45 GB",
      "About 450 GB",
      "About 4.5 TB",
      "About 45 TB"
    ]
  },
  "workedExample": "At the initial 50M records per day, 1,000 bytes each, and 90 days of retention, raw storage lands at 4.5 TB and ingress is a modest 500 KB/s, but only the last 7 days of that corpus is still being read, about 350 GB, so the 80/20 cut sizes the hot cache at roughly 70 GB for the 80% hit target. Drag retention out to 5 years and storage grows while the cache holds still, because the extra years are stored, not read. Push the hit target toward 99 and the cache climbs into the hundreds of GB, since each extra point has to reach further into the long tail.",
  "inputs": [
    {
      "kind": "slider",
      "id": "records_per_day",
      "label": "New records per day",
      "min": 100000,
      "max": 10000000000,
      "scale": "log",
      "initial": 50000000,
      "unit": "records"
    },
    {
      "kind": "slider",
      "id": "bytes_per_record",
      "label": "Bytes per record",
      "min": 100,
      "max": 10000000,
      "scale": "log",
      "initial": 1000,
      "unit": "bytes"
    },
    {
      "kind": "slider",
      "id": "retention_days",
      "label": "Retention",
      "min": 1,
      "max": 1825,
      "scale": "linear",
      "step": 1,
      "initial": 90,
      "unit": "days"
    },
    {
      "kind": "slider",
      "id": "cache_hit_target",
      "label": "Cache hit target",
      "min": 50,
      "max": 99,
      "scale": "linear",
      "step": 1,
      "initial": 80,
      "unit": "%"
    }
  ],
  "outputs": [
    {
      "id": "storage_total",
      "label": "Raw storage over retention",
      "expr": "records_per_day * bytes_per_record * retention_days",
      "format": "bytes",
      "sparkline": {
        "over": "retention_days"
      }
    },
    {
      "id": "ingress_bandwidth",
      "label": "Ingress bandwidth",
      "expr": "records_per_day * bytes_per_record / 100000",
      "format": "bytes",
      "unit": "/s"
    },
    {
      "id": "actively_read",
      "label": "Actively read data (recency window)",
      "expr": "records_per_day * bytes_per_record * min(retention_days, 7)",
      "format": "bytes"
    },
    {
      "id": "cache_size",
      "label": "Hot cache size for that hit target",
      "expr": "actively_read * pow(cache_hit_target / 100, 7.2)",
      "format": "bytes"
    }
  ],
  "caption": "Raw storage before replication and index overhead; the cache is sized off the actively read window, not the retained corpus, and each extra point of hit rate costs disproportionately more of it."
}
\`\`\`

**Interview nuance:** interviewers probe "how big is your cache and why that size." The winning answer
ties cache size to a target hit rate and to the read load removed from the origin, not to a fraction of
total storage pulled from thin air.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Chain",
    "Start from",
    "Then",
    "Then",
    "What you can quote"
  ],
  "rows": [
    [
      "Storage",
      "Raw payload",
      "Times RF where you pay per replica",
      "Plus index and B-tree overhead",
      "Provisioned storage"
    ],
    [
      "Cache",
      "Hot ~20% of the actively read window",
      "Gives the cache size",
      "Against a target hit rate",
      "Read load removed from the datastore"
    ]
  ],
  "highlightCols": [
    "What you can quote"
  ],
  "caption": "Two chains that get collapsed into one. Retention belongs to the storage line only: the cache line starts from the recency window, which is why extending retention must not grow the cache."
}
\`\`\`

Recap: size storage as objects x size x retention with metadata and blobs kept separate, multiply the
database line by replication factor and add index overhead while leaving the object-store line at one
logical copy, compute ingress and egress bandwidth separately (egress drives CDN), and size the cache
from the hot ~20% of the actively read window against a target hit rate. Then price it at roughly 20
dollars per TB-month for standard object storage, 1 to 4 for an archive tier, and 5 dollars per
GB-month for cache memory, because the same tiering lever is a footnote at 12 TB and over 600,000
dollars a month at 36.5 PB.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each piece of a media service's data into the tier where it belongs.",
  "buckets": [
    "Object store",
    "Sharded database",
    "Cache tier"
  ],
  "items": [
    {
      "label": "The 2 MB photo blobs themselves",
      "bucket": "Object store",
      "feedback": "Blobs live in S3-class object storage, never in database rows. This split is what keeps the database at gigabytes while the object store holds petabytes."
    },
    {
      "label": "The 1 KB per-photo metadata rows",
      "bucket": "Sharded database",
      "feedback": "Metadata (id, owner, timestamps, storage key) is small and query-heavy, so it belongs in a sharded database."
    },
    {
      "label": "The hot 20 percent of actively read data",
      "bucket": "Cache tier",
      "feedback": "The Pareto cut: the recent and the viral serve most reads, and this slice is what you size the cache from, against a target hit rate."
    },
    {
      "label": "Secondary indexes and B-tree overhead",
      "bucket": "Sharded database",
      "feedback": "Index overhead adds 20 to 50 percent on top of raw row size, which is why it belongs in the database sizing, not the blob math."
    },
    {
      "label": "Five-year-old blobs almost nobody opens",
      "bucket": "Object store",
      "feedback": "Cold blobs stay in the object store, and the lever on them is the storage class: age them onto an archive tier at roughly a tenth the standard price. Replication factor is not the lever here, because the object store bills one logical copy either way."
    }
  ],
  "reveal": "In the design write, run the whole chain: objects x size x retention with metadata and blobs kept separate, multiply the metadata line by replication and add index overhead while the blob line stays at one logical copy, compute ingress and egress separately (egress is the CDN signal), then size the cache from the hot fraction against a target hit rate."
}
\`\`\`
`.trim()

const latencyNumbersTeach = `
## The constants that make your math credible

Fast, credible estimation rests on a small set of memorized constants. If you quote a same-datacenter
round trip as 50 ms or a memory read as 1 ms, every downstream number is wrong by orders of magnitude
and the interviewer stops trusting your math. This lesson is the cheat-sheet.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Before you open the ladder, commit to a number: roughly how long is a network round trip between two servers in the same datacenter?",
  "options": [
    {
      "label": "About 0.5 ms",
      "correct": true,
      "feedback": "Right. Same-DC round trips cost about half a millisecond, which is why a handful of sequential in-region calls is cheap but a chatty sequence of dozens is not."
    },
    {
      "label": "About 10 ms",
      "feedback": "Tempting because 10 ms feels like a fair price for any network hop, but 10 ms is disk-seek territory. Same-DC networking is about 20x faster than that."
    },
    {
      "label": "About 50 ms",
      "feedback": "That is a cross-region round trip, like US to EU. Quoting it for same-DC inflates every downstream estimate by about 100x, and the interviewer stops trusting the math."
    }
  ]
}
\`\`\`

<details>
<summary>The latency ladder</summary>

Rounded, order-of-magnitude, the numbers that matter:

\`\`\`csdiagram
{
  "type": "ladder",
  "title": "The latency ladder",
  "scale": "log",
  "bands": [
    {
      "label": "L1 cache reference",
      "value": 1,
      "display": "~1 ns",
      "note": "The baseline every other number on this ladder is measured against."
    },
    {
      "label": "Main memory (RAM) read",
      "value": 100,
      "display": "~100 ns",
      "note": "Roughly 1,000x faster than an SSD random read: this ratio is why you cache in memory."
    },
    {
      "label": "Read 1 MB sequentially from RAM",
      "value": 50000,
      "display": "~50 us",
      "note": "Sequential RAM reads stay in the tens of microseconds even for a full megabyte, assuming roughly 20 GB/s of single-threaded bandwidth. Older tables say 250 us; modern hardware is faster."
    },
    {
      "label": "SSD random read",
      "value": 100000,
      "display": "~100 us",
      "note": "0.1 ms per random read; memory is about 1,000x faster, so hot data does not belong here."
    },
    {
      "label": "Round trip within same DC",
      "value": 500000,
      "display": "~0.5 ms",
      "note": "A network hop inside one datacenter costs about half a millisecond."
    },
    {
      "label": "Read 1 MB from SSD",
      "value": 1000000,
      "display": "~1 ms",
      "note": "Bulk sequential SSD reads land at about a millisecond per megabyte."
    },
    {
      "label": "Disk (HDD) seek",
      "value": 10000000,
      "display": "~10 ms",
      "note": "An SSD is roughly 100x faster than this seek: why you avoid random disk seeks."
    },
    {
      "label": "Round trip cross-region",
      "value": 100000000,
      "display": "~50-150 ms",
      "note": "US-EU territory: 100x to 300x slower than a same-DC round trip, so chatty request sequences stay within one region."
    }
  ],
  "caption": "Rounded, order-of-magnitude constants. Quote them within 10x and always convert a rung into a design decision: cache here, avoid the seek there, keep the sequence in one region."
}
\`\`\`

</details>

The key ratios to internalize: memory is roughly 1,000x faster than an SSD random read, an SSD is
roughly 100x faster than an HDD seek, a same-datacenter round trip (~0.5 ms) is roughly 100x to 300x
faster than a cross-region round trip. These ratios are why you cache in memory, why you avoid random
disk seeks, and why you keep chatty request sequences within one region.

**Interview nuance:** the practical takeaway interviewers want is not the exact nanoseconds but the
design consequence. "Cross-region is ~100 ms, so a synchronous read-your-writes across regions will
feel slow; I will serve reads from a regional replica and replicate asynchronously" is the sentence
that earns the point. Read-your-writes is the promise that a user immediately sees the change they
just made, and buying it across an ocean means every read waits for that ~100 ms crossing.

<details>
<summary>Units, time, and object sizes</summary>

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Category",
    "Quantity",
    "Order-of-magnitude value"
  ],
  "rows": [
    [
      "Data sizes",
      "1 KB / 1 MB / 1 GB / 1 TB",
      "10^3 / 10^6 / 10^9 / 10^12 bytes"
    ],
    [
      "Time",
      "1 day",
      "86,400 s (~10^5 s)"
    ],
    [
      "Time",
      "1 month",
      "~2.5M s (~2.5 x 10^6 s)"
    ],
    [
      "Time",
      "1 year",
      "~31.5M s (~3 x 10^7 s)"
    ],
    [
      "Object size",
      "Text message or tweet",
      "100s of bytes to ~1 KB"
    ],
    [
      "Object size",
      "Database row (metadata)",
      "~1 KB"
    ],
    [
      "Object size",
      "Compressed web page",
      "100s of KB"
    ],
    [
      "Object size",
      "Photo (post-compression)",
      "~1 to 2 MB"
    ],
    [
      "Object size",
      "Minute of video (SD/HD)",
      "~5 to 15 MB"
    ]
  ],
  "highlightCols": [
    "Order-of-magnitude value"
  ],
  "caption": "Keep these base-10 sizes and seconds-per-period constants on tap so QPS, storage, and bandwidth estimates take seconds."
}
\`\`\`

</details>

<details>
<summary>Single-machine ceilings</summary>

The rough capacities you assume before proving otherwise:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "One machine",
    "Rough ceiling to assume before you prove otherwise"
  ],
  "rows": [
    [
      "App server (dynamic DB-backed endpoints)",
      "~500 to 2k QPS"
    ],
    [
      "Tuned app server (trivial or cached handler)",
      "~10k to 50k QPS"
    ],
    [
      "Redis or in-memory cache node",
      "~100k+ ops/sec"
    ],
    [
      "Single relational DB primary",
      "A few thousand writes/sec, tens of thousands of reads/sec"
    ],
    [
      "One server's live connections",
      "~100k+ WebSockets (tuned)"
    ]
  ],
  "caption": "Distinguish dynamic database-backed endpoints (~500 req/s conservative planning baseline) from trivial or cached stateless handlers (~10k to 50k QPS), then turn QPS into a server or shard count in one step."
}
\`\`\`

</details>

These ceilings turn a QPS number into a server count in one step: 30k peak read QPS on a cached
stateless tier (~10k QPS/server) means 3 to 4 servers plus headroom, whereas dynamic endpoints that
hit a database on every request typically top out closer to ~500 req/s per box (the conservative
baseline used in the scaling ladder). Meanwhile, 1M write QPS against a ~5k-writes/sec DB node means
you need ~200 shards, which immediately justifies a horizontally sharded datastore.

**Interview nuance:** you will not be graded on decimal precision. You will be graded on whether your
quoted numbers are within an order of magnitude and whether you convert them into a decision (cache
here, shard there, replicate this way). Being off by 1000x on a single constant can invalidate an
otherwise good design.

Recap: memorize the latency ladder (memory ~100 ns, SSD ~100 us, same-DC ~0.5 ms, cross-region ~50 to
150 ms), the day/month-to-seconds conversions, typical object sizes, and single-machine ceilings, then
always translate a number into a design decision.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "From memory, place each operation on its rung of the latency ladder.",
  "buckets": [
    "Nanoseconds",
    "Microseconds",
    "Milliseconds or more"
  ],
  "items": [
    {
      "label": "L1 cache reference",
      "bucket": "Nanoseconds",
      "feedback": "About 1 ns, the fastest rung on the ladder."
    },
    {
      "label": "Main memory (RAM) read",
      "bucket": "Nanoseconds",
      "feedback": "About 100 ns. Memory is roughly 1,000x faster than an SSD random read, which is the entire case for in-memory caching."
    },
    {
      "label": "SSD random read",
      "bucket": "Microseconds",
      "feedback": "About 100 us. It feels fast, but it is three orders of magnitude slower than RAM."
    },
    {
      "label": "Read 1 MB sequentially from RAM",
      "bucket": "Microseconds",
      "feedback": "About 50 us. Sequential access is far cheaper than the same bytes fetched randomly."
    },
    {
      "label": "Disk (HDD) seek",
      "bucket": "Milliseconds or more",
      "feedback": "About 10 ms per seek, which is why random disk access patterns are a design smell."
    },
    {
      "label": "Cross-region round trip",
      "bucket": "Milliseconds or more",
      "feedback": "50 to 150 ms. This is the constant that rules out chatty synchronous cross-region calls and argues for regional replicas."
    }
  ],
  "reveal": "In the design write, quote each constant within an order of magnitude and immediately convert it into a decision: cache hot reads in memory, avoid random seeks, keep chatty sequences inside one region, and turn QPS into a server or shard count using the single-machine ceilings."
}
\`\`\`

**Sources:** [Latency numbers every programmer should know](https://colin-scott.github.io/personal_website/research/interactive_latency.html) · [Dean's LADIS 2009 keynote](https://www.cs.cornell.edu/projects/ladis2009/talks/dean-keynote-ladis2009.pdf)
`.trim()

const phasedDeliveryClockTeach = `
## A system-design round is a time-boxed delivery problem

You have roughly 45 minutes, one interviewer, and one goal: end with a working design plus enough
depth to prove you can build it. The single biggest reason strong engineers fail this round is not
weak knowledge, it is pacing. They spend 15 minutes perfecting requirements, draw half a diagram, and
the timer ends before there is anything to deep-dive on. A repeatable phase structure with an explicit
minute budget prevents that. If you are interviewing for a 30-minute intern round, compress this
script into the 4-phase clock from the
[30-minute intern playbook](/learn/system-design/interview-method/sd-l0-intern-30min-playbook); for
45-minute new-grad and full-loop rounds, run the 6-phase clock below.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You have 45 minutes. How much of the clock do requirements plus estimation together deserve?",
  "options": [
    {
      "label": "About 15 to 20 minutes",
      "feedback": "Tempting, because a design built on wrong requirements really is worthless. But this is exactly how strong engineers fail the round: 15 minutes of polished requirements leaves no clock for the design or the dive. Requirements are the setup, not the main event."
    },
    {
      "label": "About 5 to 7 minutes",
      "correct": true,
      "feedback": "Right. Phases 1 and 2 together get about 5 to 7 minutes: enough for the functional and non-functional reqs, the constraint that matters, and a QPS and storage number. The bulk of the clock goes to design and deep dives, which is what is actually scored."
    },
    {
      "label": "Almost none, jump to the diagram",
      "feedback": "Skipping scope entirely means designing the wrong system, and no amount of drawing recovers from that. You still need the requirements and the binding constraint first, it just takes minutes rather than a quarter of the round."
    }
  ]
}
\`\`\`

### The canonical 6-phase clock for a 45-minute round

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Phase",
    "Budget",
    "Exit criterion"
  ],
  "rows": [
    [
      "1. Clarify, scope, NFRs",
      "~5 min",
      "You have functional and non-functional reqs plus the constraint that matters"
    ],
    [
      "2. Estimation (entities, QPS)",
      "~2 min",
      "You have a read and write QPS and a rough storage number to size with"
    ],
    [
      "3. API surface",
      "~5 min",
      "The 3 to 5 core endpoints or events are named with inputs and outputs"
    ],
    [
      "4. High-level design",
      "~15 min",
      "A complete boxes-and-arrows design where every functional req is satisfied"
    ],
    [
      "5. Deep dive(s)",
      "~10 min",
      "The tightest NFR bottleneck is addressed with a committed choice"
    ],
    [
      "6. Wrap-up",
      "~3 min",
      "Top remaining bottleneck, failure mode, monitoring, and cost driver stated"
    ]
  ],
  "highlightCols": [
    "Budget"
  ],
  "caption": "Phases 1 and 2 together are only about 5 to 7 minutes. The bulk of the clock goes to phases 4 and 5, which is what the interviewer is actually scoring."
}
\`\`\`

Notice that phases 1 and 2 together take only about 5 to 7 minutes. Requirements and estimation are
the setup, not the main event. The bulk of the clock, phases 4 and 5, goes to design and depth,
because that is what the interviewer is actually scoring.

### The prime directive

Reach a COMPLETE working design before you add any complexity. A simple design that satisfies every
functional requirement beats an elaborate half-design every time. Do not split the data across
machines, bolt on a queue between services, or optimize the cache until the plain version works end to
end.

Two skills make the clock work in practice. First, **exit criteria**. Each phase has a concrete
condition that tells you it is done and you may move on. Without one you drift. When you have a read
QPS and a storage estimate, estimation is over, stop refining the number. Second, **narrated
transitions**. You say the phase change out loud so the interviewer follows your lead: "I have a
working design now, so let me harden the availability, which is the tightest requirement here." This
keeps you visibly in control and signals seniority.

**Interview nuance:** treat the framework as a scaffold, not a script. If the interviewer jumps you to
the data model in minute 3, follow them, then loop back to fill the gaps. Reordering on their cue is a
strength. Rigidly reciting phases while they try to steer is the tell of a memorized answer.

**Interview nuance:** if you are running long, say so and cut. "I am watching the clock, so I will
lock the high-level design and move straight to the delivery bottleneck." Interviewers reward
candidates who self-correct pacing over ones who need rescuing.

Compare two candidates running the same 45-minute clock: one exits each phase the moment its exit
criterion is met, while the other drifts in setup and premature optimizations.

\`\`\`cswidget
{
  "type": "steps",
  "title": "45-Minute Exit-Criterion Lock vs Scope Drift",
  "frames": [
    {
      "note": "Minute 7: Candidate A stops refining scope and math the moment 3 core actions, a tightest NFR, and QPS/storage estimates exist. Candidate B keeps polishing edge cases and third-decimal math.",
      "rows": [
        {
          "label": "Candidate A (locked)",
          "cells": [
            { "text": "Min 7: scope + QPS done", "state": "active" },
            { "text": "Starts API surface", "state": "new" }
          ]
        },
        {
          "label": "Candidate B (drifting)",
          "cells": [
            { "text": "Still listing edge cases", "state": "dim" },
            { "text": "Refining 5-yr disk math", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "note": "Minute 25: Candidate A finishes a plain, working end-to-end design satisfying every functional requirement. Candidate B only started drawing at minute 18 and has not closed the basic write path.",
      "rows": [
        {
          "label": "Candidate A (locked)",
          "cells": [
            { "text": "3 core APIs defined", "state": "dim" },
            { "text": "End-to-end flow complete", "state": "active" },
            { "text": "20 min left for depth", "state": "new" }
          ]
        },
        {
          "label": "Candidate B (drifting)",
          "cells": [
            { "text": "Half-drawn boxes", "state": "dim" },
            { "text": "Untraced write path", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "At minute 25, Candidate A spots a neat caching idea right as the plain baseline finishes. What keeps the clock on track?",
        "options": [
          "Pause and re-derive the minute-6 storage numbers first",
          "Declare the baseline complete and pivot to the tightest NFR",
          "Redraw the whole diagram around a sharded cluster right away",
          "Add four extra product features while momentum is high"
        ]
      },
      "note": "Minute 32: Candidate A narrates the phase transition aloud and spends Phase 5 committing to one concrete deep dive on the tightest NFR. Candidate B adds premature sharding to an unfinished diagram.",
      "rows": [
        {
          "label": "Candidate A (locked)",
          "cells": [
            { "text": "Baseline locked aloud", "state": "dim" },
            { "text": "Deep dive on tightest NFR", "state": "active" },
            { "text": "Committed choice + tradeoff", "state": "new" }
          ]
        },
        {
          "label": "Candidate B (drifting)",
          "cells": [
            { "text": "Premature sharding added", "state": "dropped" },
            { "text": "Reads still untraced", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "note": "Minute 45: Candidate A closes with a calm 3-minute wrap-up naming the next bottleneck, failure mode, and alert metric. Candidate B runs out of time mid-sentence with no scored deep dive.",
      "rows": [
        {
          "label": "Candidate A (locked)",
          "cells": [
            { "text": "Working baseline", "state": "dim" },
            { "text": "One committed deep dive", "state": "dim" },
            { "text": "Bottleneck + metrics wrap", "state": "active" }
          ]
        },
        {
          "label": "Candidate B (drifting)",
          "cells": [
            { "text": "Timer expires mid-box", "state": "dropped" },
            { "text": "Zero deep-dive signal", "state": "dropped" }
          ]
        }
      ]
    }
  ],
  "caption": "Exit criteria stop perfectionism in Phases 1 and 2 so Phases 4 and 5 get the clock the rubric actually scores."
}
\`\`\`

Recap: budget about 5 to 7 minutes for requirements and estimation, spend the bulk on design and deep
dives, use an exit criterion to leave each phase, and narrate every transition so you visibly lead the
round to a complete design.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Minute 25: your simple design satisfies every functional requirement, and you just spotted a clever caching optimization. What does the prime directive say to do?",
  "options": [
    {
      "label": "Add the optimization while it is fresh",
      "feedback": "Tempting, but bolting complexity onto a design you have not yet declared complete is how elaborate half-designs happen. The prime directive says the plain version works end to end first, and only then is an optimization worth considering."
    },
    {
      "label": "Lock the complete design, then dive deep",
      "correct": true,
      "feedback": "Right. A complete working design comes first. Narrate the phase change out loud so the interviewer follows the transition, then spend the depth budget where the tightest NFR points, which may or may not be that cache."
    },
    {
      "label": "Go back and re-check the estimates",
      "feedback": "Estimation ended the moment you had a read/write QPS and a storage number, which is its exit criterion. Re-refining those numbers at minute 25 is exactly the drift that exit criteria exist to prevent."
    }
  ],
  "reveal": "In the design write, budget the six phases before you start, name each exit criterion as you hit it, and narrate every transition so you visibly lead the round to a complete design plus one committed deep dive."
}
\`\`\`
`.trim()

const highLevelDataflowTeach = `
## Draw the system, then prove it works

The high-level design phase is where you draw the system and prove it works by tracing one concrete
request through it. Two failure modes bracket this phase. Some candidates draw a beautiful diagram
with 15 boxes and never show how a single request flows, so nobody knows if it actually works. Others
draw so little that the design is ambiguous. The fix for both is the same discipline: start with the
simplest set of boxes that satisfies the requirements, then evolve it by introducing each new
component with an explicit justification, and finally walk one request end to end.

### Start simple

Almost every system begins as the same skeleton:

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The skeleton, then each box with a reason",
  "layout": "lr",
  "nodes": [
    {
      "id": "client",
      "label": "Client",
      "kind": "client"
    },
    {
      "id": "lb",
      "label": "Load Balancer",
      "kind": "lb"
    },
    {
      "id": "app",
      "label": "App Servers",
      "kind": "service"
    },
    {
      "id": "db",
      "label": "Database",
      "kind": "db"
    },
    {
      "id": "cache",
      "label": "Cache (Redis)",
      "kind": "cache"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "lb",
      "kind": "sync",
      "label": "HTTPS request"
    },
    {
      "from": "lb",
      "to": "app",
      "kind": "sync",
      "label": "routes to a server"
    },
    {
      "from": "app",
      "to": "db",
      "kind": "sync",
      "label": "reads and writes"
    },
    {
      "from": "app",
      "to": "cache",
      "kind": "sync",
      "label": "hot-key reads"
    }
  ],
  "stages": [
    {
      "adds": [
        "client",
        "lb",
        "app"
      ],
      "note": "Start with the simplest set of boxes that can serve a request: clients reach stateless app servers through a load balancer."
    },
    {
      "adds": [
        "db"
      ],
      "note": "The functional requirements need data to outlive the request, so app servers persist to a database. This is already a complete, working system for a huge class of problems."
    },
    {
      "adds": [
        "cache"
      ],
      "note": "Add Redis only with a justification: reads are 10x writes and the same hot keys repeat, so caching cuts p99 and datastore QPS."
    }
  ],
  "caption": "Every box enters with a requirement-tied reason, and every arrow is labeled with what flows and how. A box without a justification is the most common wrong turn."
}
\`\`\`

That is a complete, working system for a huge class of problems. Only now do you add components, and
only with a reason tied to a requirement:

- A **gateway / reverse proxy** (Envoy, NGINX), the single front door every request passes through,
  when you want authentication, rate limiting, or TLS termination (decrypting the secure connection
  once at this box instead of on every server behind it) done in one place rather than in each
  service. [Level 1](/learn/system-design/foundations/sd-l1-reverse-proxy-gateway) builds one.
- A **cache** (Redis) when reads dominate and repeat, to cut datastore load and tail latency.
- A **message queue** (Kafka, SQS), a waiting line that holds work until a background worker takes
  it, when work is async, spiky, or must survive a consumer being down
  ([Level 6](/learn/system-design/event-driven/sd-l6-queue-pubsub-log)).
- A **CDN** (CloudFront), rented machines around the world holding copies of your files near each
  visitor, when you serve static or geographically distributed content
  ([Level 1](/learn/system-design/foundations/sd-l1-cdn-caching-foundations)).
- An **object store** (S3) for large blobs (images, video, files) that do not belong in a row.
- A **search index** (Elasticsearch) when you need full-text search, or faceted queries (filtering by
  several attributes at once, like price and brand and rating together), that the primary store
  cannot serve.
- A **geospatial index** (Redis geo commands, or a purpose-built tree held in memory) when the query
  is "what is near this point" and it is asked at a rate the primary store cannot serve.

The discipline is that you say why each box exists. "I am adding Redis here because reads are 10x
writes and the same hot keys repeat, so caching cuts p99 and datastore QPS." A box without a
justification is the single most common wrong turn: adding Kafka or sharding you cannot yet defend
makes you look like you are pattern-matching, not designing.

### The palette entry most people have to invent on the spot

Five of those six boxes are familiar. The proximity store usually is not, so here is what earns it a
place. Take a scooter-share fleet: every scooter reports its position every few seconds, and riders
ask "what is within 500 meters of me". A relational store can express that query:

\`\`\`
-- on the primary database, with the PostGIS extension (it teaches SQL about points on a map)
UPDATE scooters SET loc = POINT(-122.41, 37.77) WHERE id = 42;   -- one durable row write per ping
SELECT id FROM scooters
 WHERE status = 'available'
   AND ST_DWithin(loc, POINT(-122.41, 37.77), 500);   -- within 500 meters of this point
\`\`\`

It fails on rate, not on syntax. Every ping is a durable write to a single primary, meaning the row
is saved to disk before the write is acknowledged, and saving that row also rewrites the sorted
lookup structure the database keeps for the location column, which costs a little time on every
single ping. The fleet pings whether or not anyone is searching, so the write load is set by the
fleet size rather than by demand.

An in-memory geospatial index answers the same question out of RAM, and the position update is a
single in-memory write:

\`\`\`
GEOADD   scooters:sf -122.41 37.77 scooter:42
GEOSEARCH scooters:sf FROMLONLAT -122.41 37.77 BYRADIUS 500 m ASC COUNT 20
  -> scooter:42, scooter:88, scooter:17     (nearest first)
\`\`\`

The key name is half the design. The map is chopped into cells, like squares drawn on graph paper,
and each scooter is filed under the cell it is currently sitting in, one key per cell. A search then
reads the caller's own cell plus the ring of cells around it instead of scanning the whole fleet, and
each server owns a block of neighboring cells. Filing them by scooter id instead would not work,
because "near this point" does not follow id order: the two scooters on your street have unrelated
ids and would land on different servers.

Like every other box, it enters with a requirement behind it: a proximity query at a rate the primary
store cannot absorb. It is not free either, because nothing in RAM is durable, so the thing that must
survive a restart lives somewhere else.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Each situation justifies exactly one added box. Which component earns its place on the diagram?",
  "buckets": [
    "Message queue",
    "Cache",
    "Object store"
  ],
  "items": [
    {
      "label": "Work is spiky and must survive a consumer being down",
      "bucket": "Message queue",
      "feedback": "Queues (Kafka, SQS) buffer async work so a burst or a dead consumer does not lose requests."
    },
    {
      "label": "Reads are 10x writes and the same hot keys repeat",
      "bucket": "Cache",
      "feedback": "Repeated hot reads are the cache case: Redis cuts datastore QPS and 'p99'."
    },
    {
      "label": "User-uploaded videos that do not belong in a database row",
      "bucket": "Object store",
      "feedback": "Large blobs go to S3-class storage; the database keeps only the metadata and the storage key."
    },
    {
      "label": "Thumbnail generation the upload response should not wait for",
      "bucket": "Message queue",
      "feedback": "Async work the caller does not block on is queue work: accept the upload, enqueue the job, return."
    },
    {
      "label": "Cutting tail latency on a read-heavy product page",
      "bucket": "Cache",
      "feedback": "Serving repeats from memory is the standard tail-latency lever on read-heavy paths."
    }
  ]
}
\`\`\`

### Trace a concrete request

Now the part that separates a strong answer: pick one real operation and follow it through every box,
both the write path and the read or delivery path. For a chat message the write path is client to
gateway to chat service, persist to the message store, enqueue for delivery. The read path is the
recipient's connection receiving a push, or the recipient client pulling on reconnect. Tracing forces
you to notice gaps: where is the message stored before delivery, what happens if the recipient is
offline, how does the sender get an ack.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "One chat message traced end to end",
  "stages": [
    {
      "label": "Client",
      "note": "sends on an open WebSocket"
    },
    {
      "label": "Gateway",
      "note": "auth, rate limit, TLS termination"
    },
    {
      "label": "Chat service",
      "note": "validates, assigns a message id"
    },
    {
      "label": "Message store",
      "note": "durable write, then ack the sender"
    },
    {
      "label": "Delivery queue",
      "note": "async fan-out to recipients"
    },
    {
      "label": "Recipient",
      "note": "push if online, pull on reconnect"
    }
  ],
  "highlight": [
    "Message store"
  ],
  "caption": "The write path and the delivery path of one message, in the order they happen. Tracing it is what surfaces the gaps: where the message waits before delivery, what happens when the recipient is offline, and at which stage the sender gets an ack."
}
\`\`\`

Tracing also surfaces a decision the boxes cannot show on their own: what puts the messages in order.
Two clients send at almost the same moment, each stamping its own clock:

\`\`\`
client A, phone clock 12:00:03.100   "did you send it?"   reaches the chat service second
client B, phone clock 12:00:02.900   "sending now"        reaches the chat service first

ordered by the clients' clocks -> B, then A
   but B's phone runs 400ms slow, so that order is fiction and nothing in the system can detect it
\`\`\`

The chat service is already assigning a message id on the way through, so give it the ordering job
too. The conversation is the partition key, meaning the field you split the data by, so exactly one
server owns conversation c-77 and every message in it goes through that server
([Level 3](/learn/system-design/scaling-data/sd-l3-partitioning-strategies) is the whole lesson). That
one authority hands out a sequence number per conversation as messages arrive:

\`\`\`
partition owning c-77, next_seq = 41
  B's message arrives  -> seq 41   stored in c-77
  A's message arrives  -> seq 42   stored in c-77

every reader of c-77 sorts by seq and sees the same order, including a client that reconnects
and pulls everything after its last-seen seq. Client clocks are kept for display only.
\`\`\`

Server-assigned, monotonic, one authority per conversation. Across conversations there is no shared
order, and none is needed, which is why the partition key can be the conversation.

**Interview nuance:** label your arrows. An arrow should carry what flows and how: "WebSocket frame,"
"gRPC call," "async event on Kafka topic \`messages\`." Unlabeled arrows hide the exact decisions
interviewers probe. Group boxes into tiers (edge, service, data) so the diagram stays legible as it
grows.

**Interview nuance:** explicitly point at where each functional requirement is satisfied. "Requirement
1, send a message, happens on this write path; requirement 2, delivery, happens on this arrow." This
is how you prove completeness before you move to deep dives, and it is what lets you honestly say "I
have a working design now."

Recap: start with the minimal client-LB-app-DB-cache skeleton, add each component only with a
requirement-tied justification, label arrows with data and protocol, and prove the design by tracing
one concrete request through both its write and its read or delivery path.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your diagram has 12 labeled boxes and covers every requirement on paper. What proves the design actually works before you move to deep dives?",
  "options": [
    {
      "label": "Add another layer of detail inside each box",
      "feedback": "Tempting because detail feels like rigor, but a dozen detailed boxes with no flow shown is the classic failure of this phase: nobody in the room knows whether a single request survives the trip."
    },
    {
      "label": "Trace one concrete request end to end",
      "correct": true,
      "feedback": "Right. Walk a real operation box by box, down the write path and back up the read or delivery path, and the gaps surface: where the data waits, what happens when the recipient is offline, how the sender gets an ack. Then point at where each functional requirement is satisfied."
    },
    {
      "label": "List the technologies for each box",
      "feedback": "Naming Kafka and Redis proves nothing by itself. A brand name without a traced flow and a requirement-tied justification reads as pattern-matching rather than designing."
    }
  ],
  "reveal": "In the design write, start from the client-LB-app-DB-cache skeleton, justify every added box against a requirement, label arrows with what flows and how, then walk one request end to end before you claim the design is complete."
}
\`\`\`
`.trim()

const deepDivesWrapupTeach = `
## Depth on purpose, not a data dump

Once you have a complete design, the interviewer wants to see depth. But depth chosen at random reads
as a data dump. The skill is to let the non-functional requirements and the traffic model point you at
the real bottleneck, dive there, compare two viable options, commit to one, and then close with a
short operational wrap-up. This is the phase that most separates senior from junior signal, and it is
also the phase most often skipped because candidates monologue their favorite topic until the clock
runs out.

### Step one: find the bottleneck from the NFRs

Look at what the requirements and your QPS numbers stress:

- Tight **read latency** with hot keys points to caching and a possible hot-partition problem.
- High **availability** with a single primary points to a single point of failure that needs
  replication or failover.
- **Write-heavy** load past one node's capacity points to sharding and its partition-key choice.
- **Tail latency** (the p99: the slowest 1 percent of requests) under fanout points to
  precomputation, async work, or
  [backpressure](/learn/system-design/scaling-compute/sd-l4-load-shedding-backpressure), which is a
  busy service telling its callers to slow down instead of quietly falling further behind.

You name the bottleneck out loud: "My tightest NFR is redirect availability, and my design has the
datastore as a single point of failure, so that is where I will dive."

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "New scenario: a read-heavy feed with a tight 'p99' target and a handful of celebrity keys everyone requests. Where does the dive go?",
  "options": [
    {
      "label": "Sharding, since the datastore will not scale",
      "feedback": "Tempting default, but this load is read-heavy, not write-heavy past a node's capacity. Sharding is the lever for write volume, and it does not fix a hot key that lands on one shard anyway."
    },
    {
      "label": "Caching and the hot-partition problem",
      "correct": true,
      "feedback": "Right. Tight read latency plus hot keys is exactly the caching branch: repeated reads of the same keys are what caches remove, and the celebrity keys are the hot partitions to call out."
    },
    {
      "label": "Replication and failover for the primary",
      "feedback": "That branch answers a high-availability requirement built on a single point of failure. Nothing here says availability is the tightest NFR, so diving there is depth chosen at random."
    }
  ]
}
\`\`\`

### Step two: reach for the right lever

Use the standard levers deliberately: sharding (and the partition key), replication (and sync vs
async), caching (and the invalidation rule), async and queues (to absorb spikes), and indexing (to
serve a query the primary store cannot). You are not listing all of them, you are reaching for the one
that removes this bottleneck.

### Step three: compare two options and commit

This is the heart of the dive. For a hot partition you might compare "add read replicas" vs "add a
cache with request coalescing" and recommend the cache because reads repeat and replicas add
replication lag. The recommendation, with a reason, is what earns the grade. Listing options without a
stance is the classic senior-level miss.

**Interview nuance:** quantify the tradeoff. "Fanout-on-write costs one write per follower, so a
10M-follower account is a 10M-write storm, which is why I use fanout-on-read for celebrities." A
number turns an opinion into an argument.

### Step four: the operational wrap-up

Reserve the last 2 to 3 minutes and deliver four things crisply: where it breaks first at 10x scale,
the main failure mode, what you would monitor (specific metrics and alerts), and the dominant cost
driver. Add any unaddressed security or privacy gap as a prioritized next step. This wrap-up is what
makes you sound like someone who has run systems in production, not just drawn them.

### The cost driver is a ranking, and it is rarely the box you drew

"Cost driver" means the line item that dominates the bill, so the answer is a ranking with a winner,
not a list of things that cost money. Three candidates take that top spot almost every time: bytes
that leave your network (egress), bytes you keep forever (raw x retention, times a replication factor
only on the stores you provision per replica), and memory or GPUs held hot so a request can be
answered fast. Application compute is rarely the winner, and neither is the component you were
proudest of drawing.

Rank the photo feed from the exercise below, using the approximate prices from the storage lesson and
saying out loud that they are approximate: about 20 dollars per TB-month for standard object storage,
about 2 for an archive tier, about 5 dollars per GB-month for cache memory, and about 10 dollars per
TB of CDN egress at negotiated volume.

\`\`\`
blob storage  100M new photos/day x 2 MB      = 200 TB/day, ~73 PB after a year
              billed once, ~20 USD/TB-month   = ~1.5M USD a month, +120k each further month
CDN egress    500M users x 50 views/day x 150 KB
              = ~110 PB/month, ~10 USD/TB     = ~1.1M USD a month
feed cache    500M feeds x 200 entries x ~64 B
              = ~6.4 TB of RAM, ~5 USD/GB     = ~32k USD a month
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Cost line",
    "Where the number comes from",
    "USD a month",
    "Share of the bill"
  ],
  "rows": [
    [
      "Blob storage",
      "200 TB of new photos a day, about 73 PB after a year, billed once at ~20 USD/TB-month",
      "~1,500,000",
      "~57%"
    ],
    [
      "CDN egress",
      "500M users x 50 views x 150 KB, about 110 PB a month at ~10 USD/TB",
      "~1,100,000",
      "~42%"
    ],
    [
      "Feed cache",
      "500M feeds x 200 entries x ~64 B, about 6.4 TB of RAM at ~5 USD/GB-month",
      "~32,000",
      "~1%"
    ]
  ],
  "highlightCols": [
    "Share of the bill"
  ],
  "caption": "The box a candidate is usually proudest of drawing is the 1 percent line. Halving the cached feed saves about 16,000 dollars against a bill near 2.6 million, while aging old blobs onto an archive tier attacks the 57 percent line, which is why a cost answer is a ranking with a winner rather than a list."
}
\`\`\`

That ranking changes what you say in the last two minutes. Trimming precomputed feeds from 200 posts
to 100, the change you can actually see on your own diagram, saves about 16,000 dollars a month
against a bill near 2.6 million: a rounding error, and proposing it signals you optimized whatever you
happened to draw. Aging blobs past 90 days onto an archive tier attacks the top line instead, and
since about three quarters of a year-old corpus is already older than 90 days, it moves most of that
1.5 million into a tier costing roughly a tenth as much, paid for in restore latency on the rare old
photo. Name the line you are attacking and roughly what it is worth, and the cost item stops being a
checklist word.

Notice how close the top two are: storage leads egress by only about a third here, so this is a
ranking you state rather than assume, and a year of different traffic assumptions would reorder it.
The storage line is also the only one of the three that grows while traffic is flat, which is what
makes retention a design decision rather than an ops setting. Nobody has to use the product any more
than they already do for that extra 120,000 dollars a month to arrive.

**Interview nuance:** the wrap-up is where you volunteer what you did not have time to cover. "I did
not address abuse or rate limiting; at this scale I would put that behind the gateway as the next
step." Naming your own gaps is a seniority signal, not a weakness.

\`\`\`cswidget
{
  "type": "steps",
  "title": "One deep dive, chosen rather than volunteered",
  "frames": [
    {
      "note": "The design is complete and nothing in it is wrong yet. You have about ten minutes of depth budget and no reason yet to spend it in one place rather than another.",
      "rows": [
        {
          "label": "Tightest NFRs",
          "cells": [
            {
              "text": "99.99% redirect availability"
            },
            {
              "text": "p99 redirect under 100ms"
            },
            {
              "text": "Reads outnumber writes 10 to 1"
            }
          ]
        },
        {
          "label": "The design",
          "cells": [
            {
              "text": "Client"
            },
            {
              "text": "Load balancer"
            },
            {
              "text": "API"
            },
            {
              "text": "Cache"
            },
            {
              "text": "Single DB primary"
            }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "Depth budget in hand. What picks where the dive goes?",
        "options": [
          "The topic you know best",
          "Whichever component sounds most advanced",
          "Where the tightest NFR meets a weak spot",
          "The newest box on the diagram"
        ]
      },
      "note": "Step one. The requirements pick the target, not your comfort zone. A 99.99% availability promise sitting on a single primary is a requirement meeting a single point of failure, so name that pairing out loud before you dive.",
      "rows": [
        {
          "label": "Tightest NFRs",
          "cells": [
            {
              "text": "99.99% redirect availability",
              "state": "active"
            },
            {
              "text": "p99 redirect under 100ms",
              "state": "dim"
            },
            {
              "text": "Reads outnumber writes 10 to 1",
              "state": "dim"
            }
          ]
        },
        {
          "label": "The design",
          "cells": [
            {
              "text": "Client",
              "state": "dim"
            },
            {
              "text": "Load balancer",
              "state": "dim"
            },
            {
              "text": "API",
              "state": "dim"
            },
            {
              "text": "Cache",
              "state": "dim"
            },
            {
              "text": "Single DB primary",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "Steps two and three. Reach for the lever the bottleneck asks for, compare exactly two viable options, and commit with a number attached. Listing options without a stance is the classic miss at this exact moment.",
      "rows": [
        {
          "label": "Tightest NFRs",
          "cells": [
            {
              "text": "99.99% redirect availability",
              "state": "active"
            },
            {
              "text": "p99 redirect under 100ms",
              "state": "dim"
            },
            {
              "text": "Reads outnumber writes 10 to 1",
              "state": "dim"
            }
          ]
        },
        {
          "label": "Two viable options",
          "cells": [
            {
              "text": "Sync replica, automatic failover",
              "state": "active"
            },
            {
              "text": "Async replica, manual promotion",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "Committed, with a number",
          "cells": [
            {
              "text": "Failover in seconds, writes pay 1 RTT",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Step four, and the phase most often skipped because the clock ran out inside step three. Reserve two to three minutes for these five, and volunteer the gap you knowingly left rather than hoping nobody asks.",
      "rows": [
        {
          "label": "Wrap-up, last 3 minutes",
          "cells": [
            {
              "text": "Breaks first at 10x: cache size",
              "state": "new"
            },
            {
              "text": "Failure mode: split brain",
              "state": "new"
            },
            {
              "text": "Monitor: replica lag and 5xx rate",
              "state": "new"
            },
            {
              "text": "Cost driver: egress bandwidth",
              "state": "new"
            },
            {
              "text": "Gap left: no abuse rate limiting",
              "state": "new"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Four steps, and the first one is the one candidates skip: the NFRs choose the dive. Depth you volunteered because you knew it well reads as a data dump no matter how good the content is."
}
\`\`\`

Recap: let the NFRs and traffic model pick the bottleneck, dive with the right lever, compare two
options and commit with a quantified reason, then close in 2 to 3 minutes on the top remaining
bottleneck, failure mode, monitoring, and cost driver, where the cost driver is the ranked top line
with a rough monthly figure attached rather than the name of a component.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "1M write QPS against a single primary that handles a few thousand writes per second, and reads are light. Pick the dive and the lever.",
  "options": [
    {
      "label": "Add a cache in front of the primary",
      "feedback": "Tempting reflex, but caches absorb reads and this load is writes. Every one of the 1M writes per second still lands on the primary, and the lesson already told you reads are light."
    },
    {
      "label": "Add read replicas of the primary",
      "feedback": "Replicas scale reads and availability, and every write still funnels through the one primary that accepts them. The write ceiling you were asked about is untouched."
    },
    {
      "label": "Shard the datastore and defend the key",
      "correct": true,
      "feedback": "Right. Write-heavy load past one node's capacity is the sharding branch, roughly 200 shards at 1M writes per second against a few thousand per node. Then compare one viable alternative, commit with a quantified reason, and keep 2 to 3 minutes for the operational wrap-up."
    }
  ],
  "reveal": "In the design write, let the NFRs and traffic model pick the bottleneck, compare two options and commit with a number, then close on where it breaks at 10x, the main failure mode, what you would monitor, and the dominant cost driver, naming any gap you did not cover."
}
\`\`\`
`.trim()

const tradeoffArticulationTeach = `
## A fact is not a decision

The single fastest way to sound junior is to name a technology without naming what you gave up to get
it. "I'll use Cassandra" is a fact. "I'll use Cassandra because I need writes accepted in several
regions at once, and I can live with a row read right after a write briefly showing the old value,
which costs me the ability to change two rows in one all-or-nothing step" is a decision. Staff-level
interviewers grade the second sentence, not the first.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Which of these interview sentences are facts, and which are decisions?",
  "buckets": [
    "Fact",
    "Decision"
  ],
  "items": [
    {
      "label": "I'll use Cassandra",
      "bucket": "Fact",
      "feedback": "Naming a technology is a fact. Nothing was weighed and nothing was given up."
    },
    {
      "label": "I'll use Cassandra for writes in several regions at once, accepting briefly stale reads and giving up all-or-nothing changes across rows",
      "bucket": "Decision",
      "feedback": "A lens, a commitment, and a named cost. This is the sentence staff-level interviewers grade."
    },
    {
      "label": "We should add Redis here",
      "bucket": "Fact",
      "feedback": "Tempting to count as a decision because it sounds decisive, but there is no assumption, no trade, and no cost named. It is a brand name, not a choice."
    },
    {
      "label": "Assuming reads outnumber writes 100 to 1, I'll denormalize the counter into the post row, doubling write cost to make reads a single-key lookup",
      "bucket": "Decision",
      "feedback": "Assumption stated, option picked, cost quantified. The interviewer can push on any part of it, which is exactly what you want."
    }
  ]
}
\`\`\`

### Reach for the lens before the answer

Every real choice in a design is a tradeoff, and there is almost always a principled lens that frames
it:

- **CAP / PACELC**: under a partition, do you keep serving (AP) or refuse to serve stale data (CP)?
  PACELC adds the case with no partition: even then, do you favor latency or consistency? A payment
  ledger is CP/consistency. A social feed is AP/latency.
- **Push vs pull**: do you compute work at write time (fan-out on write, fast reads, expensive writes)
  or read time (fan-out on read, cheap writes, slow reads)? Celebrity followers break naive push.
- **Sync vs async**: does the caller block for the result, or do you accept the request, return a 202,
  and finish on a queue? Async buys throughput and resilience at the cost of end-to-end visibility.
- **Durability vs freshness**: does this data have to survive a crash, or is it superseded faster than
  you could restore it? A ledger row has to survive. A position ping that a new one replaces every few
  seconds does not, and paying for durability on it costs write throughput and buys nothing.
- **SQL vs NoSQL, normalize vs denormalize, cache vs recompute**: each is a spend-here-to-save-there
  trade. Have the worked version of the last one ready, because it is the one people wave at. Storing
  a post's like count in the post row makes every read one lookup and makes every like two writes,
  the like itself plus the stored number it has to keep true. Counting the likes at read time is
  always correct and costs one aggregate query per view. At 100 reads per write, storing wins by
  about 100x the work; at 1 read per write it is pure overhead you now have to keep honest.

The durability lens is the one candidates skip, because "store it durably" always sounds like the
responsible answer. Run it on the geospatial index from the high-level design lesson. The same query
has two homes, and they trade different things:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "The same proximity query, two homes",
    "Durable, on the primary store",
    "In memory, in a cell-partitioned index"
  ],
  "rows": [
    [
      "What one position update does",
      "Appends the change to the database journal on one primary, then saves the row, before the write is acknowledged",
      "Overwrites one entry in memory on the server that owns that map cell"
    ],
    [
      "Cost of that update, off the latency ladder",
      "About 1 ms, paid by every vehicle every few seconds whether or not anyone is searching",
      "About 100 ns, roughly 10,000x cheaper"
    ],
    [
      "Survives a restart",
      "Yes, that is what you are paying for",
      "No: the index is empty until every vehicle has reported in again"
    ],
    [
      "So the real cost is",
      "Write throughput, and at fleet scale it is the thing that breaks first",
      "A gap of seconds after a restart when a search misses vehicles that exist"
    ]
  ],
  "highlightCols": [
    "In memory, in a cell-partitioned index"
  ],
  "caption": "Priced with the constants from the latency lesson, durability on this write costs about 10,000x what the in-memory version does, and buys the one thing memory cannot give you. Whether that is a bargain depends entirely on how long a position is worth anything."
}
\`\`\`

Neither column is a decision yet. It becomes one when you say how long a stale position is worth
anything, what an empty index for a few seconds after a restart actually costs, and which data in the
same system (the trip, the receipt, the dispute) has the opposite answer and therefore belongs in a
different store.

### Commit, with the assumption stated

The move that separates strong candidates is committing. Weak candidates enumerate ("we could do A, or
B, or C") and stall, waiting for the interviewer to choose. That reads as indecision. State the
assumption the decision rests on, pick, and say what you are giving up: "Assuming reads dominate
writes 100 to 1 and we can tolerate a few seconds of staleness, I'll denormalize the counter into the
post row. This doubles write cost but turns a JOIN-and-aggregate read into a single-key lookup. If
writes ever approach reads, I would revisit."

Quantify whenever a number is available, even a rough one. "This doubles storage but halves p99 read
latency" is a sentence an interviewer can push on, which is exactly what you want.

**Interview nuance:** Interviewers often probe with "why not the other option?" They are not
disagreeing; they are checking whether you understood the tradeoff or got lucky. Have the losing
option's one real advantage ready, and re-state the assumption that made you overrule it.

**Interview nuance:** Tie every decision to an assumption that can be revisited, so your design has a
documented seam for scale. "At 10x traffic this assumption breaks, and then I'd shard by user" shows
evolution-over-time thinking without you having to build the sharded version now.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Turning a fact into a decision",
  "stages": [
    {
      "label": "The choice",
      "note": "SQL or NoSQL?"
    },
    {
      "label": "Pick the lens",
      "note": "CAP/PACELC, push vs pull"
    },
    {
      "label": "State the assumption",
      "note": "reads outnumber writes 100 to 1"
    },
    {
      "label": "Commit",
      "note": "NoSQL, said out loud"
    },
    {
      "label": "Name what you gave up",
      "note": "easy cross-entity transactions"
    }
  ],
  "highlight": [
    "Name what you gave up"
  ],
  "caption": "A fact names a technology. A decision runs the whole chain, and the last link, naming the cost, is the one candidates skip."
}
\`\`\`

Recap: Frame every major choice through a principled lens, commit to one option on a stated
assumption, quantify the trade, and name what you gave up.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You committed to Cassandra and the interviewer asks 'why not Postgres?' What is happening, and what is the strong reply?",
  "options": [
    {
      "label": "They disagree, so walk it back and switch",
      "feedback": "Tempting read, but the probe is usually not disagreement. Reversing the moment you are questioned signals you never understood why you chose, which is worse than the original pick being debatable."
    },
    {
      "label": "They are checking you understood the trade",
      "correct": true,
      "feedback": "Right, so hold the position with the trade visible. Name the losing option's one real advantage, Postgres offers easy transactions and mature SQL, then re-state the assumption that overruled it, which here is your multi-region write requirement. That pair is what is being graded."
    },
    {
      "label": "They want every alternative listed",
      "feedback": "Enumerating options without a stance is the stall that reads as indecision. One committed choice, with the losing option's advantage acknowledged out loud, beats a catalog every time."
    }
  ],
  "reveal": "In the design write, run the chain on every major choice: pick the lens, state the assumption, commit, quantify the trade, and name what you gave up, plus the seam where 10x traffic would make you revisit."
}
\`\`\`
`.trim()

const levelCalibrationTeach = `
## The same prompt, graded four different ways

The same prompt, "Design a rate limiter," is a pass or a fail depending on the level you are
interviewing for, and the difference is not "more" but "aimed differently." An intern or junior who
reaches for a staff-depth answer often never finishes a working baseline, while a junior-depth answer
in a staff loop fails for lack of proactive depth. Calibration is knowing which bar you are in and
steering to that rubric.

Most companies grade a system-design round on roughly four axes:

- **Problem navigation**: scoping, requirements, handling ambiguity.
- **Technical excellence**: correct components, sound data model, working design.
- **Communication**: narration, structure, responsiveness.
- **Proactive depth**: finding bottlenecks and going deep without being asked.

### What "complete" means per level

- **Intern / New Grad**: clarity, communication, and a clean 1-to-2-tier baseline. Ask 3 to 4 scoping
  questions, sketch crisp endpoints and tables, draw client to server to datastore, and explain one
  obvious scaling move (like adding Redis or a load balancer) when traffic grows. Over-engineering
  sharding or multi-region early hurts more than it helps.
- **Junior**: a correct high-level design. Core components (LB, app tier, database, cache), a basic
  path from request to response, and awareness that scale exists. Completeness beats depth. Finishing
  a clean, correct end-to-end design is a strong junior answer. You are not expected to derive novel
  tradeoffs; you are expected to not have holes.
- **Senior**: everything junior, plus you find the bottlenecks yourself and quantify the tradeoffs.
  You do one or two real deep dives (the hot partition, the cache invalidation strategy, the fan-out)
  unprompted. You drive the round without the interviewer pulling you along. Estimation is not
  decoration; it justifies a design decision.
- **Staff+**: everything senior, plus you own the ambiguity. You frame an under-specified prompt into
  a crisp problem, and your tradeoffs extend past the technical into org, cost, and reliability ("this
  doubles our on-call surface," "this triples storage spend at our scale"). You reason about how the
  system evolves over two years, and you make the call on what not to build.

For "Design a rate limiter," concretely: an intern or new grad clarifies the limit rule, sketches an
API middleware checking a per-user counter in memory or shared Redis, returns HTTP 429, and explains
why shared state matters once you run multiple servers. A junior nails token-bucket in a single
service plus Redis for shared state. A senior adds the distributed-counter race, the
sliding-window-vs-token-bucket tradeoff, and what happens when Redis is down (fail-open vs
fail-closed). A staff candidate additionally frames whose traffic and which tier, argues the cost of
per-user vs per-IP granularity, and picks a degradation policy tied to a business risk.

### What the three limiter algorithms actually count

The senior move in that list is comparing the algorithms with numbers rather than naming them, so
here is what each one keeps in memory and what it lets through. The limit throughout is 100 requests
per minute for one key.

\`\`\`
Fixed window: one counter per key per clock minute.
  12:00:00   INCR rl:k:1200 -> 1                 allowed
  12:00:59   the 100th request lands             allowed, counter now full
  12:00:59.5 the 101st                           429
  12:01:00   the key rolls to rl:k:1201, counter resets to 0
  12:01:01   100 more requests land              all allowed
  cost: 200 requests inside about two seconds across the boundary, a 2x burst against a
        "100 per minute" promise. State: one integer per key, and it expires itself.
\`\`\`

\`\`\`
Sliding-window log: keep a timestamp per request and drop the ones that aged out.
  ZADD             rl:k <now> <request-id>     one entry per request
  ZREMRANGEBYSCORE rl:k 0 <now - 60s>          evict everything older than the window
  ZCARD            rl:k -> 87                  87 in the last 60s, so admit and repeat
  cost: exact, with no boundary burst, because the window moves with the clock instead of
        jumping. State: up to 100 entries per key instead of one integer, so memory scales
        with the limit times the number of live keys.
\`\`\`

\`\`\`
Token bucket: capacity 100, refilling at 100 tokens per 60s (1.67 per second).
  bucket full at 100, each request takes one token, empty bucket -> 429
  drained to 0, then idle 30s   -> about 50 tokens back, so a 50-request burst is admitted
  sustained load settles at the refill rate, 1.67 requests per second
  cost: two numbers per key, tokens and last-refill time, computed lazily on the next request.
        Smooths the long-run rate to the refill while still allowing a burst up to capacity,
        which is the knob the other two do not offer.
\`\`\`

Three different answers to the same "100 per minute", and the difference is the shape of what they
admit at the edges plus what they cost to store. Which of those costs your system can pay is the part
you commit to out loud.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Algorithm",
    "State kept per key",
    "What it admits at the edges",
    "Entries held for 1M live keys",
    "Reach for it when"
  ],
  "rows": [
    [
      "Fixed window",
      "One integer that expires itself",
      "Up to 2x the limit across a boundary: 200 requests in about two seconds",
      "~1M",
      "A short 2x burst is harmless and you want the cheapest thing that works"
    ],
    [
      "Sliding-window log",
      "One timestamp per request in the window, so up to 100 at this limit",
      "Exact, no boundary burst: the window moves with the clock instead of jumping",
      "~100M",
      "The burst is the thing that hurts and you can pay 100x the memory to remove it"
    ],
    [
      "Token bucket",
      "Two numbers: tokens left and last refill time",
      "A burst up to the full 100 after idle time, then settles at the refill rate of 1.67 per second",
      "~2M",
      "The usual default: one knob for burst size, one for the sustained rate"
    ]
  ],
  "highlightCols": [
    "Entries held for 1M live keys"
  ],
  "caption": "Exactness is bought with memory, and the price is about 100x per key. That single sentence, said with the numbers attached, is the senior move in this comparison, because it turns three names you memorized into a choice you can defend."
}
\`\`\`

\`\`\`cswidget
{
  "type": "steps",
  "title": "One rate limiter prompt, three target levels",
  "frames": [
    {
      "note": "Junior: a correct path end to end with no holes. Token bucket in one service, Redis holding the shared counter, a clean 429 with Retry-After. Completeness beats depth at this bar.",
      "rows": [
        {
          "label": "On the board",
          "cells": [
            {
              "text": "Client",
              "state": "new"
            },
            {
              "text": "Load balancer",
              "state": "new"
            },
            {
              "text": "Limiter service",
              "state": "new"
            },
            {
              "text": "Redis counter",
              "state": "new"
            },
            {
              "text": "429 + Retry-After",
              "state": "new"
            }
          ]
        },
        {
          "label": "Said out loud",
          "cells": [
            {
              "text": "Token bucket, state in Redis",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "The same prompt, answered at the senior bar. What changes?",
        "options": [
          "More boxes join the diagram",
          "A different algorithm replaces the bucket",
          "The boxes hold still and the talk goes deeper",
          "A second region appears"
        ]
      },
      "note": "Senior: the same five boxes, untouched. What is added is depth on them, found without being asked: the race when two instances update one counter, the window tradeoff quantified, and a stance on Redis being down.",
      "rows": [
        {
          "label": "On the board",
          "cells": [
            {
              "text": "Client",
              "state": "dim"
            },
            {
              "text": "Load balancer",
              "state": "dim"
            },
            {
              "text": "Limiter service",
              "state": "dim"
            },
            {
              "text": "Redis counter",
              "state": "dim"
            },
            {
              "text": "429 + Retry-After",
              "state": "dim"
            }
          ]
        },
        {
          "label": "Unaided depth",
          "cells": [
            {
              "text": "Counter race, atomic INCR",
              "state": "new"
            },
            {
              "text": "Fixed vs sliding vs bucket",
              "state": "new"
            },
            {
              "text": "Redis down: fail open or shut",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Staff+: still the same five boxes. The layer on top owns the ambiguity and reaches past the technical into cost, org, and how the limiter looks in two years, including what you deliberately do not build.",
      "rows": [
        {
          "label": "On the board",
          "cells": [
            {
              "text": "Client",
              "state": "dim"
            },
            {
              "text": "Load balancer",
              "state": "dim"
            },
            {
              "text": "Limiter service",
              "state": "dim"
            },
            {
              "text": "Redis counter",
              "state": "dim"
            },
            {
              "text": "429 + Retry-After",
              "state": "dim"
            }
          ]
        },
        {
          "label": "Unaided depth",
          "cells": [
            {
              "text": "Counter race, atomic INCR",
              "state": "dim"
            },
            {
              "text": "Fixed vs sliding vs bucket",
              "state": "dim"
            },
            {
              "text": "Redis down: fail open or shut",
              "state": "dim"
            }
          ]
        },
        {
          "label": "Owns the ambiguity",
          "cells": [
            {
              "text": "Whose traffic, which tier",
              "state": "new"
            },
            {
              "text": "Per user vs per IP, by cost",
              "state": "new"
            },
            {
              "text": "Degradation tied to risk",
              "state": "new"
            },
            {
              "text": "What not to build in v1",
              "state": "new"
            }
          ]
        }
      ]
    }
  ],
  "caption": "The boxes never change across the three levels. What grows is what you say about them, which is why depth stacked on an unfinished design fails at every level."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Same prompt, 'Design a rate limiter.' Which target level does each answer move signal most strongly?",
  "buckets": [
    "Junior",
    "Senior",
    "Staff+"
  ],
  "items": [
    {
      "label": "Draws client to LB to API to Redis to DB and finishes with a clean 429 plus Retry-After, no holes anywhere",
      "bucket": "Junior",
      "feedback": "Completeness beats depth at this level: a correct end-to-end design with no holes is exactly the junior bar."
    },
    {
      "label": "Unprompted, raises the race when two instances update the shared counter and fixes it with an atomic increment",
      "bucket": "Senior",
      "feedback": "Finding the concurrency bottleneck without being asked is the unaided-depth move that marks a senior answer."
    },
    {
      "label": "Asks whose traffic is being limited and weighs per-user vs per-IP keying by what each choice costs the business",
      "bucket": "Staff+",
      "feedback": "Framing the ambiguity and tying granularity to business cost extends past the technical, which is the staff signal."
    },
    {
      "label": "Compares fixed window, sliding window, and token bucket, then commits to one with a quantified reason",
      "bucket": "Senior",
      "feedback": "Quantified tradeoffs plus a commitment are senior moves. A junior is not expected to derive them; a staff answer goes further, into org, cost, and evolution."
    },
    {
      "label": "Names what not to build in v1 and sketches how the limiter evolves over the next two years",
      "bucket": "Staff+",
      "feedback": "Evolution thinking and deliberate cuts are the staff extras layered on top of an already-senior answer."
    }
  ]
}
\`\`\`

**Interview nuance:** Match estimation depth and deep-dive count to the level. An intern or new grad
keeps math quick and tackles one clear bottleneck after the basic flow works; a junior doing three
deep dives runs out of time on the basics; a senior who does zero looks shallow. Budget roughly one
deep dive for senior, two for staff, in a 45-minute round.

**Interview nuance:** If you do not know the level, ask, or infer it from the recruiter's title and
the interviewer's follow-ups. When in doubt, deliver a complete junior-plus backbone first, then go
deep, so you always have a finished answer before you gamble time on depth.

Recap: Aim depth and breadth at the target rubric; intern and new-grad rounds want clear scoping and
a working baseline, junior wants a complete correct design, senior wants unaided bottleneck-finding
and quantified tradeoffs, and staff wants ambiguity-framing plus org, cost, and evolution thinking.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You are about to write your own rate limiter answer and you do not know the target level. What is the safest way to structure it?",
  "options": [
    {
      "label": "Open with your deepest material, the distributed-counter race",
      "feedback": "Tempting, because depth is what separates the levels going up. But depth-first risks the classic failure: the clock runs out inside the deep dive and the design never finishes. Depth only counts on top of a complete backbone, at every level."
    },
    {
      "label": "Build a complete backbone, then layer depth",
      "correct": true,
      "feedback": "Right. A finished junior-plus design is the floor every level grades from: token bucket in one service with Redis for shared state, drawn end to end. From there you add unaided bottleneck dives for senior, and ambiguity framing, cost, and evolution thinking for staff."
    },
    {
      "label": "Mirror the interviewer's energy and improvise",
      "feedback": "Reading the room helps you calibrate the depth, but it is not a structure. Without backbone-first you can still end the round with an unfinished answer, and an unfinished answer fails at every level."
    }
  ],
  "reveal": "Backbone first, depth second. In the design exercise coming up, show the complete request path end to end before you spend words on your one or two deep dives, and say out loud which level you are aiming the depth at."
}
\`\`\`
`.trim()

const templatePitfallsTeach = `
## A backbone you can reproduce in 60 seconds

Under interview pressure, working memory shrinks. The fix is a one-page template you have internalized
so well you can reproduce it in the first 60 seconds of any round, without it sounding like a recited
script. The template is a backbone you hang the specific prompt on, not a monologue you deliver.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You know your template cold. The interviewer opens with: 'Assume requirements are known, go straight to the storage design.' What do you do?",
  "options": [
    {
      "label": "Run quick scoping and estimation phases anyway first",
      "feedback": "Tempting, because the phases exist for good reasons and skipping steps can look undisciplined. But marching through a memorized order the prompt just waved off reads as not listening, and that is its own red flag."
    },
    {
      "label": "Skip the first two phases, and say so out loud",
      "correct": true,
      "feedback": "Right. The template is a backbone you hang the prompt on, not a script, so announce the skip and start at storage. Bending it visibly shows the interviewer you own the structure rather than recite it."
    },
    {
      "label": "Drop the template for this round entirely",
      "feedback": "You still need the later phases: high-level design, the deep dive, and the wrap-up. One phase waved off by the prompt does not invalidate the other four."
    }
  ]
}
\`\`\`

<details>
<summary>The phase backbone (45-minute budget)</summary>

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Phase",
    "Budget",
    "What you walk away with"
  ],
  "rows": [
    [
      "1. Scope and requirements",
      "~5 min",
      "Functional and non-functional reqs, clarified"
    ],
    [
      "2. Estimation (back of envelope)",
      "~2 min",
      "QPS, storage, bandwidth"
    ],
    [
      "3. API and data model",
      "~5 min",
      "The contract and the schema"
    ],
    [
      "4. High-level design",
      "~15 min",
      "Box-and-arrow, request path"
    ],
    [
      "5. Deep dive(s)",
      "~10 min",
      "The one or two hard parts"
    ],
    [
      "6. Bottlenecks and wrap-up",
      "~3 min",
      "Scale, failure, tradeoffs, what next"
    ]
  ],
  "highlightCols": [
    "Budget"
  ],
  "caption": "The backbone to reproduce in 60 seconds. Bend it to the prompt, and say out loud which phases you are skipping."
}
\`\`\`

</details>

<details>
<summary>Stock clarifying and NFR prompts</summary>

Open with: who are the users and how many, read-heavy or write-heavy, what is the consistency
requirement, what latency is acceptable, what is the scale (DAU, QPS), and what is explicitly out of
scope. Asking these is problem navigation points on the rubric.

</details>

<details>
<summary>The estimation checklist</summary>

So you never freeze on numbers: DAU to QPS (DAU x actions/day / 86,400, then x2 or x3 for peak),
storage (records/day x bytes/record x retention), bandwidth (QPS x payload size), cache size (hot
set, often the 20% that serves 80%), and server count (QPS / per-box throughput).

</details>

<details>
<summary>The component palette</summary>

Pull from these without inventing, and each one links to the lesson that teaches it properly:
[load balancer](/learn/system-design/foundations/sd-l1-load-balancing),
[API gateway](/learn/system-design/foundations/sd-l1-reverse-proxy-gateway), app/service tier,
[cache](/learn/system-design/foundations/sd-l1-cdn-caching-foundations) (Redis),
[message queue](/learn/system-design/event-driven/sd-l6-queue-pubsub-log) (Kafka),
[CDN](/learn/system-design/foundations/sd-l1-cdn-caching-foundations), object store (S3),
search index (Elasticsearch), and a database with
[replicas](/learn/system-design/scaling-data/sd-l3-read-replicas) and
[shards](/learn/system-design/scaling-data/sd-l3-partitioning-strategies). When you need a box, it is
almost always one of these.

</details>

<details>
<summary>Trade-off lenses</summary>

Reach for: CAP/PACELC, push vs pull, sync vs async, SQL vs NoSQL, normalize vs denormalize.

</details>

<details>
<summary>The top pitfalls, each with its counter</summary>

- **Solutioning before scoping**: naming Kafka before you know the requirements. Counter: spend the
  first 5 minutes on requirements, always.
- **Unbounded feature list**: trying to design everything. Counter: pick the core 2 to 3 features and
  defer the rest out loud.
- **Generic NFRs**: "it should be scalable and fast." Counter: attach numbers (100K QPS, p99 under
  200ms).
- **Designing in silence**: thinking without narrating. Counter: talk continuously.
- **No wrap-up**: running out of time with no summary. Counter: reserve the last 2 to 3 minutes to name
  bottlenecks and next steps.

</details>

**Interview nuance:** The template must bend to the prompt. If the interviewer says "assume you know
the requirements, go straight to the storage design," skip phases 1 and 2 and say so. Rigidly marching
through a memorized order when the prompt does not want it is itself a red flag.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Each snippet is from a real round. Which classic pitfall is the candidate committing?",
  "buckets": [
    "Solutioning before scoping",
    "Generic NFRs",
    "Designing in silence"
  ],
  "items": [
    {
      "label": "'We will need Kafka here,' said forty seconds in, before a single requirement is on the board",
      "bucket": "Solutioning before scoping",
      "feedback": "Naming components before requirements is the classic opening mistake. The counter: force the first five minutes onto scope, always."
    },
    {
      "label": "'It should be scalable and fast,' with no numbers attached",
      "bucket": "Generic NFRs",
      "feedback": "Scalable to what QPS, fast at which percentile? An NFR without a number cannot drive a single design decision."
    },
    {
      "label": "Ninety seconds of drawing without a word while the interviewer watches",
      "bucket": "Designing in silence",
      "feedback": "Invisible thinking reads as being stuck. Narrate continuously, or at minimum announce the pause."
    },
    {
      "label": "Picking a database because it is the one you know best, before asking about the read/write mix",
      "bucket": "Solutioning before scoping",
      "feedback": "The same pitfall in different clothes: the choice arrived before the requirement that should justify it."
    },
    {
      "label": "'Latency should be good' offered as the entire performance requirement",
      "bucket": "Generic NFRs",
      "feedback": "Attach a number, like 'p99' under 200ms, or the requirement can neither be graded nor designed against."
    }
  ]
}
\`\`\`

Recap: Carry a phase-and-time backbone, stock clarifying/NFR prompts, an estimation checklist, a
component palette, and trade-off lenses, and actively counter the five classic pitfalls, adapting the
template to the actual prompt.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Time to build your own one-page template. What makes it survive contact with a real prompt?",
  "options": [
    {
      "label": "Word-for-word memorization you deliver identically every round",
      "feedback": "Tempting, because pressure rewards memorization. But a verbatim monologue is itself pitfall territory: it reads as not listening the moment the prompt deviates from the plan you rehearsed."
    },
    {
      "label": "A backbone of phases and checklists you adapt out loud",
      "correct": true,
      "feedback": "Right. Internalize the phases, the stock clarifying questions, and the estimation checklist until you can reproduce them in 60 seconds, then bend the structure visibly: skip phases when the interviewer says to, and move the deep dive to wherever this specific prompt is hard."
    },
    {
      "label": "No template at all, so improvising keeps you flexible",
      "feedback": "Under interview pressure working memory shrinks. With no backbone you will drop a phase, usually estimation or the wrap-up, and the rubric notices exactly those absences."
    }
  ],
  "reveal": "Backbone plus adaptation. As you write your template in the exercise, mark which phases you would compress or skip when the prompt demands it, and pin a one-line counter next to each of the five pitfalls."
}
\`\`\`
`.trim()

const communicationWhiteboardingTeach = `
## The interviewer's attention is the scarce resource

In a system-design round the interviewer is not a passive grader watching from behind glass. They are
one person, usually with about 45 minutes, who is simultaneously your collaborator and your scoring
signal. Their attention is the scarce resource you manage. Everything below is about keeping them
inside your head and using their input as a steering wheel rather than a distraction.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Mid-design, you go quiet for ten seconds to think through the write path. From the interviewer's side of the table, how does that read?",
  "options": [
    {
      "label": "Composed and deliberate; strong candidates think before they speak",
      "feedback": "Tempting, and true in everyday conversation. But the interviewer cannot see thinking: ten unannounced silent seconds are indistinguishable from being stuck."
    },
    {
      "label": "Invisible; unannounced silence reads as being stuck",
      "correct": true,
      "feedback": "Right. Silent thinking is invisible thinking. The fix costs one sentence, 'let me think for a few seconds about the write path,' which turns the same pause into a visible, deliberate move."
    },
    {
      "label": "Neutral; the interviewer grades the diagram, not the talking",
      "feedback": "Communication is a graded axis of its own. The board and the narration are both scoring signal, and silence spends the interviewer's scarce attention without buying anything."
    }
  ]
}
\`\`\`

### Narrate continuously

Silent thinking is invisible, and invisible thinking reads as being stuck. The habit to build is
saying the assumption, the option set, and the pick, out loud, in that order: "I am assuming reads
dominate, so I have two options for the timeline, fan-out on write or on read, and I am going to start
with fan-out on write because reads are the hot path; I will revisit for celebrity accounts." Now the
interviewer can follow, agree, or redirect. A pause to think is fine if you announce it: "let me think
for a few seconds about the write path" is night-and-day better than ten silent seconds.

### Organize the board into fixed zones

A layout that always works:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Zone on the board",
    "What lives there",
    "Why it earns the space"
  ],
  "rows": [
    [
      "Top left, pinned",
      "10M DAU, 4K QPS peak. p99 under 100ms, read heavy.",
      "You and the interviewer share one reference for every number either of you quotes"
    ],
    [
      "Right edge",
      "Parking lot: analytics, custom alias",
      "Shows the deferral was deliberate rather than forgotten"
    ],
    [
      "Center, with room to grow",
      "Client to load balancer to API to cache to database, box and arrow",
      "The design is the thing being graded, so it gets the largest area"
    ]
  ],
  "highlightCols": [
    "Zone on the board"
  ],
  "caption": "A layout that always works: requirements pinned top left, the design in the middle where it can grow, and a parking lot on the side for what you deferred out loud."
}
\`\`\`

Requirements and estimates pinned top-left so you and the interviewer share a reference. The
box-and-arrow diagram in the center where it can grow. A parking lot on the side for topics you
deliberately defer, which both shows discipline and reassures the interviewer you did not forget them.

### Treat every interviewer comment as a hint with intent

When they ask "what happens if two writes hit the same counter?" they are almost never curious in the
abstract; they are steering you toward a deep dive they want to see. Follow it, and confirm the intent
out loud: "sounds like you want me to focus on the concurrency there, let me do that." The skill is
telling a hint (follow now) from a rabbit hole (defer to the parking lot). A hint from the
interviewer: follow it. A tangent you generated yourself that is not on the critical path: park it and
move on.

### Lead without steamrolling

Leading is proposing a path and checking in: "I will cover the data model, then scaling, does that
order work for you?" Steamrolling is marching through a rehearsed outline and ignoring interjections.
The first reads as senior and collaborative; the second reads as not listening, which tanks the
communication axis even when the design is correct.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Mid-round, each of these comes up. Do you follow it now, or write it in the parking lot?",
  "buckets": [
    "Follow it now",
    "Park it"
  ],
  "items": [
    {
      "label": "Interviewer: 'What happens if two writes hit the same counter?'",
      "bucket": "Follow it now",
      "feedback": "An interviewer question is almost never idle curiosity; it is steering toward a deep dive they want to see. Confirm the intent out loud and go."
    },
    {
      "label": "You suddenly want to explain the analytics pipeline, which is off the critical path",
      "bucket": "Park it",
      "feedback": "A self-generated tangent off the critical path goes to the parking lot, with one sentence saying you will come back to it."
    },
    {
      "label": "Interviewer: 'I am a bit worried about message ordering.'",
      "bucket": "Follow it now",
      "feedback": "A voiced worry is the strongest hint there is: it names exactly where they think the design has a gap."
    },
    {
      "label": "You realize custom URL aliases would be fun to design but are not a core feature",
      "bucket": "Park it",
      "feedback": "Fun but non-core is exactly what the parking lot exists for. Parking it out loud shows discipline, not forgetfulness."
    },
    {
      "label": "Interviewer: 'How does this behave when the cache goes down?'",
      "bucket": "Follow it now",
      "feedback": "A failure-mode question is an invitation to the deep dive they want to grade. Following it immediately is points on the communication axis."
    }
  ]
}
\`\`\`

**Interview nuance:** Remote and shared-whiteboard rounds (Excalidraw, a Google Doc, CoderPad's
diagram tool) change the physics. You lose body-language signal and drawing is slower, so pre-learn
the tool's shortcuts before the interview, keep shapes to plain boxes and labeled arrows, and talk a
little more to compensate for the interviewer's reduced ability to read your face. Do not burn two
minutes making a box pretty.

**Interview nuance:** The two most common self-inflicted wounds are going silent to think and ignoring
a hint because it was not in your planned outline. Both read as not listening. Announce every pause,
and treat every hint as a course correction you welcome.

Recap: Narrate assumption-option-choice continuously, lay the board out in fixed zones with a parking
lot, follow interviewer hints as intentional steering while parking your own tangents, and lead by
proposing and checking rather than steamrolling.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You are 20 minutes in with a planned outline: data model next, then scaling. The interviewer interjects with a durability question. What move scores best?",
  "options": [
    {
      "label": "Acknowledge it politely and continue with the data model",
      "feedback": "Tempting, because finishing an outline is real structure and structure is graded. But ignoring a hint to protect that outline is steamrolling, and it tanks the communication axis even when the design underneath is right."
    },
    {
      "label": "Confirm the intent, follow the hint now",
      "correct": true,
      "feedback": "Right. Say it out loud: 'sounds like you want me to go deep on durability, let me do that now.' Following the steering keeps the interviewer inside your head, and you resume leading afterward by re-proposing the order with a check-in."
    },
    {
      "label": "Write durability in the parking lot for later",
      "feedback": "The parking lot is for your own tangents, not theirs. Parking the interviewer's hint treats their steering as a distraction, which is the exact inversion of the rule this lesson gives you."
    }
  ],
  "reveal": "Hints from them you follow; tangents from you, you park. In the design exercise, practice the whole loop: narrate assumption, options, choice; keep the board in fixed zones with a parking lot; and close each hint with a check-in before returning to your plan."
}
\`\`\`
`.trim()

const singleServerToMillionsTeach = `
## Start small, then earn every extra box

One of the fastest ways to fail an intern or new-grad system design round is to draw Kafka, a
sharded database, and three global regions at minute five. When you pile on components before traffic
breaks anything, interviewers hear pattern-matching rather than engineering judgment. Strong early-career
candidates start with the simplest system that works and add each new box only when a concrete limit
forces it.

![Four stages of scaling a web application from 100 users on one box to 10K with CDN and replica, 1M with stateless fleet, Redis, and async queue, and 10M+ with sharded databases](/images/learn/system-design/intern-scaling-ladder.svg)

At **Stage 1 (100 users)**, one application server and one database handle everything. You can even
run both on a single virtual machine or pair one app box with a tiny managed database. Deployments
are trivial, requests take almost zero internal network hops, and debugging stays inside one log
stream. For a launch prototype or small campus tool, adding distributed infrastructure here wastes
engineering time and introduces failure modes you do not have traffic to justify.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "stage-one-restraint",
  "prompt": "In minute 4 of an intern interview, you are designing a club-signup tool for 250 students. What should your initial architecture look like?",
  "options": [
    {
      "label": "Two global regions with read replicas ready",
      "feedback": "Multi-region replicas protect against regional outages at tens of millions of users, not a 250-student signup form."
    },
    {
      "label": "One web server backed by a single relational database",
      "correct": true,
      "feedback": "Right. At a few hundred users, one web server and one database keep deploys fast, latency low, and debugging simple until real traffic earns extra boxes."
    },
    {
      "label": "A load-balanced app fleet with Redis sessions and async jobs",
      "feedback": "Horizontal fleets, Redis, and queues solve million-user CPU and latency limits. Drawing them for 250 students signals premature over-engineering."
    },
    {
      "label": "Sharded primary databases plus a Kafka pipeline for future growth",
      "feedback": "Designing for hypothetical future scale before any limit breaks adds operational drag and hides whether you understand real bottlenecks."
    }
  ]
}
\`\`\`

## Stage 2: 10K users and the first real split

As daily traffic climbs into the thousands, two bottlenecks show up before anything else. First,
serving images, stylesheets, and video clips straight from your web server saturates its network
bandwidth and ties up worker threads. Second, growing read queries start competing with writes for
CPU and disk I/O on your single database instance.

The lean upgrade has three moves: split the database onto its own managed host so web and data tiers
scale independently, put a **CDN** in front of static assets so edge servers near users absorb file
traffic, and attach a **read replica** to handle read-heavy dashboards and feeds. Writes still go to
one primary database, which keeps your data model and transactions simple.

\`\`\`csdiagram
{
  "type": "table",
  "columns": ["Stage", "Active users", "What breaks first", "Components you add"],
  "rows": [
    ["Stage 1", "~100", "Nothing yet; keep shipping fast", "1 app server + 1 relational DB"],
    ["Stage 2", "~10K", "Static bandwidth and DB read load", "Managed DB + CDN + read replica"],
    ["Stage 3", "~1M", "Single app CPU, DB read QPS, slow jobs", "Load balancer + stateless fleet + Redis + async queue"],
    ["Stage 4", "10M+", "Primary write ceiling and zone outages", "Database sharding + multi-AZ or multi-region"]
  ],
  "highlightCols": ["Components you add"],
  "caption": "Each rung on the scaling ladder enters only after a concrete bottleneck breaks the rung below it."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "stage-two-bottleneck",
  "prompt": "A campus event app reaches 8,000 daily users on one box. Event photos eat 80% of server bandwidth, and listing queries slow down ticket writes. Which upgrade fits best?",
  "options": [
    {
      "label": "Shard the database by event id and add a Kafka cluster",
      "feedback": "Sharding and Kafka solve multi-million-user write and event volume. At 8,000 users they add heavy operational complexity without fixing static image bandwidth."
    },
    {
      "label": "Offload images to a CDN and add a managed read replica",
      "correct": true,
      "feedback": "Right. A CDN removes the static photo bandwidth from your app server, and splitting onto a managed database with a read replica isolates heavy SELECT queries from ticket writes."
    },
    {
      "label": "Deploy active-active clusters across three global cloud regions",
      "feedback": "Multi-region active-active replication introduces cross-region latency and conflict handling you do not need when a single managed primary still has plenty of write headroom."
    },
    {
      "label": "Rewrite the web server in a faster compiled language",
      "feedback": "A faster language does not stop image bytes from saturating network bandwidth or prevent read queries from contending with database writes."
    }
  ]
}
\`\`\`

## Stage 3: 1M users and stateless horizontal scale

Around one million users, upgrading to a bigger machine (vertical scaling) hits hardware limits, and
running one application server leaves you with a single point of failure. To scale horizontally, add
a **load balancer** and run multiple identical app servers behind it. That only works cleanly when
app servers are **stateless**: move login sessions out of local process memory into a shared
in-memory store like **Redis** so any server can handle any user request.

At this rung, repeated hot reads (trending items, user profiles, session lookups) also overwhelm read
replicas. Putting Redis in front of the database cuts hot read latency from milliseconds to under a
millisecond. Finally, decouple slow background work such as sending emails, resizing uploads, or
building reports by pushing jobs onto an **async message queue** consumed by separate worker
processes, keeping user-facing API responses fast.

## Stage 4: 10M+ users, sharding, and interview restraint

Once write volume saturates a single primary database or a data center outage breaks your uptime
target, you finally reach Stage 4. Here you **shard** (partition) the database across multiple
primaries using a thoughtful shard key such as \`user_id\` or \`tenant_id\`, deploy stateless and
stateful tiers across multiple **availability zones (multi-AZ)** for automatic failover, and expand
to **multi-region** serving when global latency or disaster recovery requires it.

In an intern or new-grad interview, your biggest advantage is narrating the trigger before adding any
box. Say out loud: "At 10K users one primary database with a CDN is plenty; once hot reads climb
toward 1M users I will introduce Redis and stateless app servers behind a load balancer." That single
habit proves you design from real constraints instead of reciting buzzwords.

\`\`\`cswidget
{
  "type": "calc",
  "title": "Scaling Stage & QPS Capacity Estimator",
  "predictPrompt": {
    "question": "With 100,000 daily active users making 20 requests each per day and a 3x traffic peak, roughly how many app servers (at 500 dynamic DB-backed req/s each) do you need?",
    "options": [
      "1 server (under 100 peak req/s)",
      "4 servers (around 2,000 peak req/s)",
      "14 servers (around 7,000 peak req/s)",
      "40 servers (around 20,000 peak req/s)"
    ]
  },
  "workedExample": "At the initial values (100,000 daily users, 20 requests per user per day, and a 3x typical peak), average load is ~23.1 req/s and peak traffic is ~69.4 req/s, which still fits comfortably on 1 app server. This calculator budgets 500 req/s per app server for dynamic database-backed endpoints (whereas trivial or cached stateless handlers can handle 10k to 50k QPS, as covered in the latency numbers lesson). Drag daily active users up to 1,000,000 and average load climbs to ~231 req/s with peak at ~694 req/s, crossing the single-server line into 2 servers behind a Stage 3 load balancer. Push it to 10,000,000 users and average load reaches ~2.31K req/s with peak at ~6.94K req/s across 14 app servers, where Stage 4 sharding and multi-AZ earn their keep.",
  "inputs": [
    {
      "kind": "slider",
      "id": "dau",
      "label": "Daily active users",
      "min": 100,
      "max": 100000000,
      "scale": "log",
      "initial": 100000,
      "unit": "users"
    },
    {
      "kind": "slider",
      "id": "reqs_per_user",
      "label": "Requests per user per day",
      "min": 5,
      "max": 100,
      "scale": "linear",
      "step": 5,
      "initial": 20,
      "unit": "req/day"
    },
    {
      "kind": "select",
      "id": "peak_factor",
      "label": "Peak traffic multiplier",
      "options": [
        { "label": "2x steady", "value": 2 },
        { "label": "3x typical", "value": 3 },
        { "label": "5x spiky", "value": 5 }
      ],
      "initial": 1
    }
  ],
  "outputs": [
    {
      "id": "avg_qps",
      "label": "Average QPS",
      "expr": "dau * reqs_per_user / 86400",
      "format": "compact",
      "unit": "req/s"
    },
    {
      "id": "peak_qps",
      "label": "Peak QPS",
      "expr": "avg_qps * peak_factor",
      "format": "compact",
      "unit": "req/s",
      "sparkline": {
        "over": "dau"
      }
    },
    {
      "id": "app_nodes",
      "label": "App servers needed (500 dynamic req/s each)",
      "expr": "max(1, ceil(peak_qps / 500))",
      "format": "number",
      "unit": "servers"
    }
  ],
  "caption": "Watch how moving from 100 to 10K, 1M, and 10M users drives you across the four scaling stages: single server, managed DB plus CDN and replica, stateless fleet with Redis and queues, and finally sharding with multi-AZ."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "scaling-stage-fit",
  "prompt": "Match each architecture upgrade to the scaling stage where it first earns its keep.",
  "buckets": [
    "Stage 2 (10K users)",
    "Stage 3 (1M users)",
    "Stage 4 (10M+ users)"
  ],
  "items": [
    {
      "label": "Serve user photos from a CDN and move Postgres to its own host",
      "bucket": "Stage 2 (10K users)",
      "feedback": "Separating the database and offloading static bandwidth to a CDN are the first clean moves once a single server strains."
    },
    {
      "label": "Move session state into Redis so an LB can route to stateless servers",
      "bucket": "Stage 3 (1M users)",
      "feedback": "Externalizing sessions unlocks horizontal app-tier scaling and removes the single-server bottleneck."
    },
    {
      "label": "Send image transcoding jobs through an async queue to background workers",
      "bucket": "Stage 3 (1M users)",
      "feedback": "Async queues keep slow background work off the request thread once traffic grows into the hundreds of thousands or millions."
    },
    {
      "label": "Partition the primary database across shards by tenant_id",
      "bucket": "Stage 4 (10M+ users)",
      "feedback": "Sharding adds routing and cross-shard join costs, so wait until single-primary write throughput or dataset size genuinely forces it."
    },
    {
      "label": "Attach a read replica to absorb growing report SELECT queries",
      "bucket": "Stage 2 (10K users)",
      "feedback": "A managed read replica is a low-friction early step when read traffic starts competing with writes."
    }
  ],
  "reveal": "Walk up the ladder one bottleneck at a time: single server, then managed DB plus CDN and replica, then stateless fleet plus Redis and async queue, and only then sharding and multi-AZ."
}
\`\`\`

**Sources:** [AWS Well-Architected Performance Pillar](https://docs.aws.amazon.com/wellarchitected/latest/performance-efficiency-pillar/welcome.html) · [Scaling Memcache at Facebook](https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala) · Designing Data-Intensive Applications, ch. 1
`.trim()

const intern30MinPlaybookTeach = `
## Why intern rounds run on a different clock

Intern and new-grad system design interviews rarely give you a full 45 minutes at the whiteboard.
After introductions, a brief warm-up, and closing questions, you usually have **30 to 35 minutes** of
design time. Copying a senior six-phase marathon inside that window is a common trap: candidates burn
twelve minutes on math and run out of clock before their core architecture works.

![Proportional 30-minute intern system design timeline across four phases: Scope (0-4m), API and Data (4-10m), Core Architecture (10-20m), and Scale and Limits (20-30m)](/images/learn/system-design/intern-interview-clock.jpg)

A tighter clock calls for a cleaner four-phase script. Each phase has a minute checkpoint and a
visible board artifact, so both you and your interviewer stay synced. Finishing a clean baseline with
ten minutes left to scale one bottleneck beats an ambitious half-drawn system every time.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "intern-clock-time-recovery",
  "prompt": "You are 18 minutes into a 30-minute intern round. You still have not traced a working read or write path because you spent 12 minutes estimating disk math and listing edge cases. How do you recover the round?",
  "options": [
    {
      "label": "Finish every capacity calculation before drawing",
      "feedback": "Sunk-cost math is what already ate the clock. Finishing extra calculations guarantees you hit minute 30 with no working architecture."
    },
    {
      "label": "Park side cases, trace one working flow, then fix one limit",
      "correct": true,
      "feedback": "Right. Announce a quick time reset, drop non-core edge cases, trace one clean write and read end to end, and use the final minutes to scale the tightest bottleneck."
    },
    {
      "label": "Skip the baseline diagram and talk only about sharding and Kafka",
      "feedback": "Talking about distributed tools without a traced baseline leaves the interviewer unsure whether your endpoints, tables, and boxes even connect."
    },
    {
      "label": "Restart requirements from scratch so your early notes stay fully polished",
      "feedback": "Re-polishing early requirements burns the remaining design window; moving forward to a complete minimal stack recovers far more rubric signal."
    }
  ]
}
\`\`\`

## Four phases for a 30-to-35-minute round

Treat these four checkpoints as guardrails you narrate aloud:

- **Phase 1, Clarify (0 to 4 min):** Confirm 2 to 3 core actions, rough scale (thousands vs millions),
  and 2 out-of-scope features.
- **Phase 2, API & Data Model (4 to 10 min):** Write 3 to 4 REST endpoints and 2 to 3 core tables
  with primary and foreign keys so your boxes match real data.
- **Phase 3, Core Architecture (10 to 20 min):** Draw the minimal working stack (client, load
  balancer, app server, database, plus object storage for files) and trace one write and one read end
  to end.
- **Phase 4, Scale & Bottlenecks (20 to 30 min):** Name the tightest limit on your board (hot reads,
  heavy uploads, or a single point of failure), apply one fix (cache, CDN, queue, or replica), and
  state one tradeoff.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "30-minute intern system design clock",
  "stages": [
    {
      "label": "1. Clarify (0-4m)",
      "note": "2-3 features, scale, out of scope"
    },
    {
      "label": "2. API & Data (4-10m)",
      "note": "3-4 endpoints and core tables"
    },
    {
      "label": "3. Core Architecture (10-20m)",
      "note": "minimal stack + traced write/read"
    },
    {
      "label": "4. Scale & Bottlenecks (20-30m)",
      "note": "one real limit + fix + tradeoff"
    }
  ],
  "highlight": ["3. Core Architecture (10-20m)"],
  "caption": "Protect minutes 10 to 20 for a complete, traced end-to-end architecture so Phase 4 always has a working design to scale."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "intern-clock-minute-nine",
  "prompt": "It is minute 9 of a 30-minute intern round. You have agreed on three features, sketched four endpoints, and listed two tables. You feel tempted to calculate exact 5-year disk storage. What should you do next?",
  "options": [
    {
      "label": "Spend five minutes deriving exact 5-year disk storage numbers",
      "feedback": "Exact multi-year disk math rarely changes an intern-level baseline and steals minutes directly from the core architecture phase."
    },
    {
      "label": "Start core architecture and walk a real request end to end",
      "correct": true,
      "feedback": "Right. Phase 2 is done once your core endpoints and tables are clear. Moving into Phase 3 on time guarantees you finish a working end-to-end design before scaling."
    },
    {
      "label": "Expand the scope with four extra social features before drawing boxes",
      "feedback": "Widening scope mid-round breaks your time budget and leaves less time to finish the core loop you already agreed to build."
    },
    {
      "label": "Jump straight to multi-region database sharding",
      "feedback": "Sharding before you have drawn a single working server-and-database flow creates complexity with no baseline to anchor it."
    }
  ]
}
\`\`\`

## What intern interviewers actually grade vs senior rounds

Senior rubrics test unprompted distributed-systems depth: consensus, cross-region replication lag,
capacity bills, and migrations. Intern and new-grad interviewers grade a practical, high-signal bar:

- **Structured scoping:** asking clear questions and cutting non-core features before drawing.
- **Coherent end-to-end flow:** endpoints, database tables, and architecture boxes agreeing with one
  another.
- **Sound fundamentals:** stateless servers, basic indexes, caching hot reads, and object storage for
  files.
- **Coachability:** narrating choices aloud and adapting smoothly to interviewer hints.

You do not need to invent a custom storage engine or quote hardware benchmarks from memory. You need
a finished, coherent design where every user action reaches a real endpoint, touches a real table,
and returns a clear response with no dangling arrows.

## How to recover smoothly when you get stuck

Every candidate hits a blank moment during an interview. What hurts you is not pausing briefly; it is
going silent for 45 seconds or throwing random buzzwords at the board hoping one sticks. Use this
three-step recovery loop whenever your mind blanks:

1. **Name the exact gap aloud:** "I know this feed query slows down as rows grow, and I am deciding
   between an index tweak and a Redis cache."
2. **Anchor back to the baseline:** Point to the concrete query or request path on your board so you
   reason from facts instead of guessing.
3. **Propose a starting option and check in:** "Since reads dominate, I would start with cache-aside
   Redis on a short TTL. Does that direction fit, or should we inspect indexing first?"

Interviewers treat intern rounds as collaborative engineering pairing sessions. Turning a brief stall
into a clear, structured technical question shows composure, honesty, and strong teamwork under
pressure.

Step through how a clean 30-minute whiteboard evolves across all four phases, including how to rescue
the round if you get pulled into a math rabbit hole before minute 18:

\`\`\`cswidget
{
  "type": "steps",
  "title": "30-Minute Whiteboard Evolution & Minute-18 Recovery",
  "frames": [
    {
      "note": "Minutes 0 to 4 (Scope): lock two to three core actions, rough scale, and two explicit exclusions. Keeping scope tight leaves 26 full minutes for design and scaling.",
      "rows": [
        {
          "label": "Phase",
          "cells": [
            { "text": "0-4m: Clarify & scope", "state": "active" }
          ]
        },
        {
          "label": "Board artifacts",
          "cells": [
            { "text": "3 core user actions", "state": "new" },
            { "text": "Scale: 50K DAU", "state": "new" },
            { "text": "Out: search, chat", "state": "dropped" }
          ]
        },
        {
          "label": "Pacing status",
          "cells": [
            { "text": "On budget (26 min left)", "state": "active" }
          ]
        }
      ]
    },
    {
      "note": "Minutes 4 to 10 (API & Data): write three to four REST endpoints and two core tables with primary and foreign keys. Resist the temptation to expand into five-year disk math here.",
      "rows": [
        {
          "label": "Phase",
          "cells": [
            { "text": "4-10m: API & Data model", "state": "active" }
          ]
        },
        {
          "label": "Board artifacts",
          "cells": [
            { "text": "3 core actions locked", "state": "dim" },
            { "text": "3 REST endpoints", "state": "new" },
            { "text": "2 tables + PK/FK", "state": "new" },
            { "text": "Temptation: 5-yr disk math", "state": "active" }
          ]
        },
        {
          "label": "Pacing status",
          "cells": [
            { "text": "Watch out: math rabbit hole", "state": "active" }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "You slipped into a storage-math rabbit hole and it is now minute 18 with no drawn request flow. What recovers your whiteboard fastest?",
        "options": [
          "Finish the 5-year byte table before drawing any boxes",
          "Announce a reset, park math, trace one write and read",
          "Jump straight to multi-region database sharding",
          "Re-interview the prompt to add extra secondary features"
        ]
      },
      "note": "Minutes 10 to 20 (Core Architecture & Minute-18 Recovery): announce a clean time reset aloud, drop the byte table, draw the minimal working stack, and trace one write and one read end to end.",
      "rows": [
        {
          "label": "Phase",
          "cells": [
            { "text": "10-20m: Core architecture", "state": "active" }
          ]
        },
        {
          "label": "Board artifacts",
          "cells": [
            { "text": "5-yr disk math", "state": "dropped" },
            { "text": "LB -> App -> DB + S3", "state": "active" },
            { "text": "1 write + 1 read traced", "state": "new" }
          ]
        },
        {
          "label": "Pacing status",
          "cells": [
            { "text": "Baseline locked (10m left)", "state": "active" }
          ]
        }
      ]
    },
    {
      "note": "Minutes 20 to 30 (Scale & Bottlenecks): point to the tightest limit on your working board, apply one targeted fix such as cache-aside Redis, and name one tradeoff before the clock ends.",
      "rows": [
        {
          "label": "Phase",
          "cells": [
            { "text": "20-30m: Scale & limits", "state": "active" }
          ]
        },
        {
          "label": "Board artifacts",
          "cells": [
            { "text": "LB -> App -> DB + S3", "state": "dim" },
            { "text": "Limit: hot feed reads", "state": "active" },
            { "text": "Fix: Redis cache + TTL", "state": "new" },
            { "text": "Tradeoff: brief staleness", "state": "new" }
          ]
        },
        {
          "label": "Pacing status",
          "cells": [
            { "text": "Complete, clean close", "state": "active" }
          ]
        }
      ]
    }
  ],
  "caption": "Each phase adds one concrete board artifact; if math steals time in Phase 2, dropping side calculations and tracing one end-to-end flow rescues the round."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "intern-recovery-signals",
  "prompt": "Sort each in-interview behavior by how it lands on an intern or new-grad rubric.",
  "buckets": [
    "Builds intern signal",
    "Hurts intern signal"
  ],
  "items": [
    {
      "label": "Announcing a 10-second pause to trace a write from client to DB",
      "bucket": "Builds intern signal",
      "feedback": "Narrating short pauses keeps the interviewer inside your thought process and shows methodical verification."
    },
    {
      "label": "Drawing Kafka and sharded Cassandra at minute 3 before scoping",
      "bucket": "Hurts intern signal",
      "feedback": "Solutioning with heavy distributed tools before agreeing on features reads as buzzword matching."
    },
    {
      "label": "Asking after Phase 2: 'Do these three endpoints cover the core flow?'",
      "bucket": "Builds intern signal",
      "feedback": "Short check-ins confirm alignment early and prevent wasting ten minutes on the wrong feature slice."
    },
    {
      "label": "Going silent for a minute while guessing a partition key alone",
      "bucket": "Hurts intern signal",
      "feedback": "Long unannounced silence looks like being stuck; name the tradeoff aloud so the interviewer can collaborate."
    },
    {
      "label": "Admitting a gap clearly and anchoring back to the simple baseline",
      "bucket": "Builds intern signal",
      "feedback": "Honest gap-naming followed by a grounded baseline proposal demonstrates composure and coachability."
    }
  ],
  "reveal": "Run the 4-phase clock cleanly: 0-4m clarify, 4-10m API and data model, 10-20m traced core architecture, 20-30m one concrete bottleneck and tradeoff, and narrate every pause."
}
\`\`\`

**Sources:** [Google Tech Dev Guide: Interviews](https://techdevguide.withgoogle.com/resources/topics/interview-prep/) · [Stripe University Careers](https://stripe.com/jobs/university) · [System Design Primer](https://github.com/donnemartin/system-design-primer)
`.trim()

const apiToSchemaBridgeTeach = `
## Turn user actions into a REST contract

In many intern interviews, candidates jump straight to boxes labeled "Backend" and "Database" without
ever showing how a user click turns into an HTTP request and a stored record. Bridging actions to APIs
and tables takes only five minutes and makes the rest of your architecture almost write itself.

Start from 3 to 4 core user actions and turn each verb-noun pair into one REST endpoint with explicit
HTTP status codes. Imagine a link-bookmarking app where signed-in users save a bookmark, list their
saved links, and delete a link:

- \`POST /v1/bookmarks\` with JSON body \`{ url, title }\` creates a row and returns \`201 Created\`
  (or \`400\`/\`422\` for a malformed URL, \`401\` if unauthenticated).
- \`GET /v1/bookmarks?cursor=...&limit=20\` returns \`200 OK\` with the user's newest links and a
  \`next_cursor\` token for clean pagination.
- \`DELETE /v1/bookmarks/{id}\` removes the row and returns \`204 No Content\` (or \`404 Not Found\`
  if missing, \`403 Forbidden\` if another user owns that bookmark).

Naming the exact verbs, paths, and failure codes immediately clarifies what data your server must
validate and store.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "http-status-idempotency",
  "prompt": "A mobile client retries a timed-out POST /v1/bookmarks request after a shaky subway handoff, and later another user tries DELETE /v1/bookmarks/42 on someone else's bookmark. Which API design handles both cleanly?",
  "options": [
    {
      "label": "Return 200 OK for every call and hide auth errors",
      "feedback": "Returning 200 OK for everything masks authorization failures and forces clients to parse custom error strings instead of standard HTTP semantics."
    },
    {
      "label": "Use an Idempotency-Key on POST and return 403 for wrong owner",
      "correct": true,
      "feedback": "Right. POST is not naturally idempotent, so a client-generated Idempotency-Key prevents duplicate rows on retry, while 403 Forbidden rejects an authenticated user touching someone else's resource."
    },
    {
      "label": "Retry bare POST without keys and reply 401 when another user deletes",
      "feedback": "Retrying a bare POST creates duplicate bookmarks, and 401 means unauthenticated rather than authenticated-without-permission (403)."
    },
    {
      "label": "Insert a second row on every retry and answer 500 when ownership checks fail",
      "feedback": "Duplicate inserts corrupt the user's list, and 500 signals a server crash rather than an expected permission refusal (403)."
    }
  ]
}
\`\`\`

## Map endpoints to tables, keys, and database families

Every core noun in your endpoints becomes a table or collection. Default to a **relational database
(PostgreSQL)** whenever you have structured records, clear ownership, or foreign-key relationships
such as \`users\` and \`bookmarks\` joined through \`bookmarks.user_id\`. Relational engines give you
strong ACID transactions, unique constraints, and flexible queries out of the box.

![Six core database families: start with relational SQL by default and add a specialized store only when your access pattern requires it](/images/learn/system-design/database-families-map.jpg)

Reach for a specialized store only when a specific access pattern demands it: a **key-value store**
(Redis, DynamoDB) for single-key lookups and hot caches, a **document store** for nested variable
payloads, **object storage (S3)** for large binary files like images and PDFs, or a **search index**
for full-text queries. Never shove multi-megabyte files into relational rows when an object store URL
column is cheaper and faster.

\`\`\`csdiagram
{
  "type": "er",
  "tables": [
    {
      "name": "users",
      "columns": [
        { "name": "id", "key": "pk", "type": "uuid" },
        { "name": "email", "type": "text UNIQUE" },
        { "name": "created_at", "type": "timestamptz" }
      ]
    },
    {
      "name": "bookmarks",
      "columns": [
        { "name": "id", "key": "pk", "type": "uuid" },
        { "name": "user_id", "key": "fk", "type": "uuid" },
        { "name": "url", "type": "text" },
        { "name": "title", "type": "text" },
        { "name": "created_at", "type": "timestamptz" }
      ]
    }
  ],
  "relations": [
    { "from": "bookmarks", "to": "users", "kind": "n-1", "label": "owned by" }
  ],
  "caption": "Every endpoint maps straight to columns and keys: POST writes a bookmark row, GET filters by user_id ordered by created_at, and DELETE checks ownership via user_id."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "access-pattern-to-store",
  "prompt": "Pick the cleanest primary storage family for each everyday product requirement.",
  "buckets": [
    "Relational (SQL)",
    "Key-Value / Cache",
    "Object Store (S3)"
  ],
  "items": [
    {
      "label": "User accounts, saved bookmarks, and owner foreign keys",
      "bucket": "Relational (SQL)",
      "feedback": "Structured entities with ownership checks and relational integrity are the textbook SQL fit."
    },
    {
      "label": "Short-lived session tokens and per-user rate-limit counters",
      "bucket": "Key-Value / Cache",
      "feedback": "Simple key lookups with TTL expiry and sub-millisecond reads belong in Redis or a key-value store."
    },
    {
      "label": "User-uploaded profile photos and PDF lecture slides",
      "bucket": "Object Store (S3)",
      "feedback": "Large binary blobs belong in S3-class object storage; keep only the lightweight metadata and URL in SQL."
    },
    {
      "label": "Ticket reservations requiring atomic multi-row updates",
      "bucket": "Relational (SQL)",
      "feedback": "When two rows must update together without double-booking, ACID relational transactions protect correctness."
    },
    {
      "label": "Hot precomputed product cards fetched by item_id in ~1 ms",
      "bucket": "Key-Value / Cache",
      "feedback": "Repeated single-key reads under tight latency budgets belong in an in-memory cache tier."
    }
  ]
}
\`\`\`

## Pick the 1 to 2 indexes that prevent full-table scans

Primary keys give you fast lookups by \`id\`, yet most product screens do not fetch by bookmark
\`id\`. Your list endpoint executes \`WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20\`. Without
a secondary index supporting that access pattern, the database scans every row in the table (an
\`O(N)\` full-table scan) and stalls as soon as the table hits millions of rows.

One targeted composite B-tree index solves the problem: put the equality filter column first and the
sort column second so the engine jumps directly to that owner's slice in \`O(log N)\` time and reads
20 already-ordered rows. Resist indexing every column just in case. Every extra index consumes RAM
and disk and forces extra tree updates on every \`INSERT\` or \`UPDATE\`.

Walk through the full request-to-storage lifecycle for the bookmark service, from creation to an
unindexed scan, an indexed seek, and an ownership-checked delete:

\`\`\`cswidget
{
  "type": "steps",
  "title": "From User Action to Composite Index Seek",
  "frames": [
    {
      "note": "Step 1 (Create): POST /v1/bookmarks carries an Idempotency-Key so mobile retries never duplicate links. Postgres inserts one row, updates the primary key B-tree on id, and replies 201 Created.",
      "rows": [
        {
          "label": "Endpoint",
          "cells": [
            { "text": "POST /v1/bookmarks", "state": "active" },
            { "text": "Idempotency-Key header", "state": "new" }
          ]
        },
        {
          "label": "Database work",
          "cells": [
            { "text": "INSERT into bookmarks", "state": "active" },
            { "text": "PK (id) B-tree updated", "state": "new" }
          ]
        },
        {
          "label": "HTTP response",
          "cells": [
            { "text": "201 Created", "state": "active" }
          ]
        }
      ]
    },
    {
      "note": "Step 2 (Unindexed read): GET /v1/bookmarks filters by user_id and sorts by created_at DESC. With only the primary key on id, Postgres scans all 20M rows in O(N) and filesorts the matches.",
      "rows": [
        {
          "label": "Endpoint",
          "cells": [
            { "text": "GET /v1/bookmarks?limit=20", "state": "active" }
          ]
        },
        {
          "label": "Query plan",
          "cells": [
            { "text": "PK (id) only: O(N) scan", "state": "dropped" },
            { "text": "20M rows touched + filesort", "state": "dropped" }
          ]
        },
        {
          "label": "Latency",
          "cells": [
            { "text": "Seconds under load", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "predict": {
        "question": "Which composite B-tree column order lets Postgres jump directly to one user's newest 20 links without sorting?",
        "options": [
          "(created_at DESC) alone so newest links sit first",
          "(created_at DESC, user_id) to sort before filtering",
          "(user_id, created_at DESC) for equality then sort",
          "Separate single-column indexes on every column"
        ]
      },
      "note": "Step 3 (Composite seek): putting the equality column first and sort column second in (user_id, created_at DESC) turns the query into an O(log N) B-tree seek that reads 20 already-sorted rows.",
      "rows": [
        {
          "label": "Endpoint",
          "cells": [
            { "text": "GET /v1/bookmarks?limit=20", "state": "dim" }
          ]
        },
        {
          "label": "Query plan",
          "cells": [
            { "text": "Full-table scan", "state": "dropped" },
            { "text": "Index (user_id, created_at)", "state": "new" },
            { "text": "O(log N) seek + 20 rows", "state": "active" }
          ]
        },
        {
          "label": "Latency",
          "cells": [
            { "text": "Single-digit milliseconds", "state": "active" }
          ]
        }
      ]
    },
    {
      "note": "Step 4 (Authorized delete): DELETE /v1/bookmarks/{id} seeks by PK id in O(log N), verifies bookmarks.user_id matches the signed-in caller, and returns 204 for the owner or 403 for anyone else.",
      "rows": [
        {
          "label": "Endpoint",
          "cells": [
            { "text": "DELETE /v1/bookmarks/{id}", "state": "active" }
          ]
        },
        {
          "label": "Database work",
          "cells": [
            { "text": "PK (id) seek: O(log N)", "state": "active" },
            { "text": "Verify user_id == caller", "state": "new" }
          ]
        },
        {
          "label": "HTTP response",
          "cells": [
            { "text": "Owner: 204 No Content", "state": "active" },
            { "text": "Other user: 403 Forbidden", "state": "new" },
            { "text": "Missing: 404 Not Found", "state": "dim" }
          ]
        }
      ]
    }
  ],
  "caption": "Every endpoint maps directly to a concrete access path: PK inserts, a targeted composite B-tree seek for list queries, and an owner-verified delete."
}
\`\`\`

## Cross-check the bridge before drawing boxes

Before moving to architecture diagrams, run a quick 30-second audit on your board:

1. Does every endpoint read or write a real table you drew?
2. Does every frequent \`WHERE\` and \`ORDER BY\` query have an index (or key-value lookup) that
   avoids scanning the full table?
3. Are unique business rules (such as one email per account or one RSVP per user per event) enforced
   by a unique constraint in the schema rather than hoped for in application code?

When all three checks pass, your API, schema, and indexes form a rock-solid foundation for scaling.
That short check also catches missing foreign keys, orphan tables, and unindexed list endpoints before
you ever draw a cache or load balancer.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "composite-index-choice",
  "prompt": "Your bookmarks table has 20M rows and primary key (id). Users constantly load their newest 20 links with WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20. Which index stops full-table scans best?",
  "options": [
    {
      "label": "A single-column index on created_at descending only",
      "feedback": "Ordering globally by created_at still forces the database to inspect rows from thousands of other users until it finds 20 matching your user_id."
    },
    {
      "label": "Composite index placing user_id first, then created_at DESC",
      "correct": true,
      "feedback": "Right. Putting the equality predicate (user_id) first narrows the B-tree to one user's entries, and trailing created_at DESC lets Postgres read the newest 20 rows in order without sorting."
    },
    {
      "label": "Separate single-column indexes on every column in the bookmarks table",
      "feedback": "Indexing every column slows down every write, bloats memory, and still cannot beat one composite index tailored to the exact filter-and-sort query."
    },
    {
      "label": "No secondary index since primary key id already exists",
      "feedback": "The primary key index is ordered by bookmark id, not user_id, so querying by user_id triggers an expensive full-table scan."
    }
  ],
  "reveal": "Always bridge actions to endpoints, endpoints to tables and keys, and hot queries to 1 or 2 targeted composite indexes with equality columns before range or sort columns."
}
\`\`\`

**Sources:** [PostgreSQL Multicolumn Indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html) · [MDN HTTP Response Status Codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status) · Designing Data-Intensive Applications, ch. 3
`.trim()

export const systemDesignLevel0: DesignLevel = {
  id: 0,
  slug: "interview-method",
  title: "Level 0: Interview & Communication Method",
  tagline:
    "Run a system-design round like a senior: scope, estimate, structure the walkthrough, and drive tradeoffs.",
  estimatedHours: 6,
  modules: [
    {
      id: "sd-l0-m5",
      title: "Intern & New-Grad Fast Start",
      description:
        "Scale step by step from one server to 10M+ users, pace a 30-minute intern round across four phases, and translate user actions into clean APIs, tables, and indexes.",
      lessons: [
        {
          id: "sd-l0-single-server-to-millions",
          title: "From 1 Server to 10M Users: Scaling Ladder",
          summary:
            "Grow a web app across four clear stages from 100 users to 10M+, and see why premature sharding sinks intern interviews.",
          estimatedMinutes: 12,
          difficulty: "easy",
          skills: ["scaling", "architecture", "intern-prep"],
          teach: {
            markdown: singleServerToMillionsTeach,
            demoCode: `import math

def plan_architecture(name, dau, reqs_per_day=20, read_ratio=0.9, peak_factor=3):
    avg_qps = dau * reqs_per_day / 86400
    peak_qps = max(1, math.ceil(avg_qps * peak_factor))
    read_qps = round(peak_qps * read_ratio)
    write_qps = peak_qps - read_qps
    app_nodes = max(1, math.ceil(peak_qps / 500))
    if dau < 5_000 and peak_qps < 20:
        stage = "Stage 1: 1 app server + 1 relational DB"
    elif app_nodes == 1 and read_qps < 500 and write_qps < 200:
        stage = "Stage 2: Managed DB + CDN + 1 read replica"
    elif write_qps < 2_000 and dau < 5_000_000:
        stage = f"Stage 3: LB + {app_nodes} stateless nodes + Redis + async queue"
    else:
        stage = f"Stage 4: {app_nodes} nodes + sharded DB + multi-AZ"
    read_tier = "Redis + replica" if read_qps >= 500 else ("1 read replica" if dau >= 5_000 else "primary DB")
    print(f"{name:15} | peak={peak_qps:>6} req/s (R:{read_qps}/W:{write_qps}) | {read_tier}")
    print(f"  -> {stage}")

# Edit DAU or read_ratio below and click Run it to see when each stage flips.
for app in [
    ("Campus club", 250, 15, 0.85),
    ("Event tickets", 15_000, 25, 0.90),
    ("Course reviews", 1_200_000, 20, 0.95),
    ("Global social", 15_000_000, 40, 0.80),
]:
    plan_architecture(*app)`,
            estimatedMinutes: 6,
          },
          apply: {
            id: "sd-l0-single-server-to-millions-apply",
            prompt:
              "Walk a campus study-group web app through all four scaling stages from 100 users to 10M+ users, naming the bottleneck that triggers each stage and the exact component you add.",
            thinkAbout: [
              "What breaks first at 10K users when everything runs on a single box?",
              "Why must user sessions leave local app memory before you add a load balancer at 1M users?",
              "Which write or availability pressure finally justifies database sharding and multi-AZ at 10M+ users?",
            ],
            modelAnswerOutline: [
              "**Stage 1 (~100 users):** one application server and one relational database (Postgres) handling user accounts, study groups, and posts. Zero extra moving parts keeps deploys fast and debugging trivial.",
              "**Stage 2 (~10K users):** uploaded syllabus PDFs and images saturate web bandwidth, and group-listing reads compete with writes on one DB node. Move Postgres to a managed host, serve static assets through a CDN (backed by object storage), and attach one read replica for browsing queries.",
              "**Stage 3 (~1M users):** a single app box hits CPU limits and becomes a single point of failure, hot group pages hammer the replica, and reminder emails slow down HTTP requests. Externalize session state into Redis, scale stateless app servers horizontally behind a load balancer, cache hot group reads in Redis, and push emails and PDF thumbnails onto an async queue with worker processes.",
              "**Stage 4 (10M+ users):** write throughput saturates a single primary database and a single availability zone outage breaks availability targets. Shard the primary database on `school_id` or `group_id` (naming cross-shard lookup tradeoffs), run stateless and database tiers multi-AZ for automatic failover, and add multi-region replicas only if global latency demands it.",
              "Common wrong turn: drawing Kafka, sharded databases, and multi-region failover at Stage 1 before traffic breaks a single server.",
            ],
            rubric: [
              {
                name: "Bottleneck-driven evolution",
                weak: "Drops caches, queues, and shards onto the first diagram without stating which traffic limit broke.",
                adequate:
                  "Sequences components across stages from small to large, but gives generic reasons like needing more scale.",
                strong:
                  "Names the specific bottleneck that breaks at each stage, such as image egress, read load, or primary writes, before adding a box.",
              },
              {
                name: "Stateless tier and async boundary",
                weak: "Scales app servers horizontally while leaving sessions in local memory or blocking requests on slow tasks.",
                adequate:
                  "Adds a load balancer and cache at mid scale, but omits either externalized sessions or an async job queue.",
                strong:
                  "Externalizes session state into Redis for a stateless fleet behind a load balancer and moves slow jobs to an async queue.",
              },
              {
                name: "Stage-4 sharding restraint",
                weak: "Introduces database sharding or multi-region replication at 100 or 10K users when a single primary suffices.",
                adequate:
                  "Defers sharding until 10M+ users, but never names a partition key or why multi-AZ enters for availability.",
                strong:
                  "Holds off on sharding until primary write throughput saturates, picks a concrete shard key, and adds multi-AZ for resilience.",
              },
            ],
          },
          practice: {
            id: "sd-l0-single-server-to-millions-practice",
            prompt:
              "Explain how you would evolve a college course-review site from 500 students during registration week to 5M users across universities, including what you intentionally leave out at launch.",
            thinkAbout: [
              "Why is registration week a read-heavy spike, and which Stage 2 and Stage 3 levers absorb it cheaply?",
              "What stays deliberately unbuilt at 500 users so you ship cleanly without operational drag?",
              "At 5M users across schools, what shard key keeps most course-listing queries on a single partition?",
            ],
            modelAnswerOutline: [
              "**Launch (500 students):** one web server and one Postgres database. Intentionally leave out Redis, Kafka, sharding, and microservices because one box easily serves hundreds of students.",
              "**Growing campus (10K to 50K users):** registration week creates sharp read spikes on popular course pages. Split Postgres to a managed instance, add a read replica for review reads, and serve static bundles and instructor headshots from a CDN.",
              "**National scale (1M users):** move sessions to Redis, run stateless app servers behind an L7 load balancer, cache hot course review summaries in Redis with short TTLs, and push profanity moderation and email digests to an async queue.",
              "**Multi-university peak (5M+ users):** deploy multi-AZ for availability and partition review data by `university_id` once a single primary nears write or storage limits, keeping per-campus course lookups on one shard.",
              "Common wrong turn: trying to shard reviews at 500 users or neglecting read caching for the registration-week read storm.",
            ],
          },
        },
        {
          id: "sd-l0-intern-30min-playbook",
          title: "The 30-Minute Intern Interview Playbook",
          summary:
            "Pace a 30-to-35-minute intern or new-grad system design round across four phases, hit the real rubric, and recover smoothly when stuck.",
          estimatedMinutes: 10,
          difficulty: "easy",
          skills: ["time-management", "communication", "intern-prep"],
          teach: {
            markdown: intern30MinPlaybookTeach,
            estimatedMinutes: 5,
          },
          apply: {
            id: "sd-l0-intern-30min-playbook-apply",
            prompt:
              "Plan a 30-minute intern system design walkthrough for a campus lost-and-found app across all four phases, stating what goes on the board in each phase and one scripted recovery move if you stall on scaling.",
            thinkAbout: [
              "Which 2 to 3 core features fit inside a 4-minute clarify window, and what do you park out of scope?",
              "How do your Phase 2 endpoints and tables directly anchor the boxes you draw in Phase 3?",
              "What exact sentence gets you unstuck aloud without guessing buzzwords?",
            ],
            modelAnswerOutline: [
              "**Phase 1, Clarify (0 to 4 min):** pin 3 core features on the top-left of the board (post a found item with a photo, browse/search recent items, mark an item claimed), confirm rough scale (~50K students, read-heavy), and park real-time chat and ML image matching out of scope.",
              "**Phase 2, API & Data Model (4 to 10 min):** write 3 REST endpoints (`POST /v1/items`, `GET /v1/items?category=...&cursor=...`, `PATCH /v1/items/{id}/claim`) and 2 core tables (`users`, `lost_items` with `id`, `reporter_id`, `status`, `photo_url`, `created_at`). Check in briefly with the interviewer before drawing boxes.",
              "**Phase 3, Core Architecture (10 to 20 min):** draw client, load balancer, stateless API server, Postgres database, and S3 object storage + CDN for item photos. Trace one write (upload photo to S3 via pre-signed URL, save metadata row in Postgres) and one read (query open items by category and recency).",
              "**Phase 4, Scale & Bottlenecks (20 to 30 min):** name the hottest bottleneck (repeated homepage browsing of recent open items), add a Redis cache-aside layer plus a composite index on `(status, created_at DESC)`, and state one tradeoff (short TTL means a claimed item may appear open for a few seconds until purged).",
              "**Stuck recovery script:** 'I know querying open items by category and date could slow down as history grows, so anchoring back to our Postgres table, I am weighing a composite index versus a Redis cache. Since reads dominate, I would start with the index and add Redis for the first page. Does that sound right to explore?'",
              "Common wrong turn: burning 12 minutes on storage arithmetic and reaching minute 25 with no traced read or write flow.",
            ],
            rubric: [
              {
                name: "Four-phase time allocation",
                weak: "Spends half the round on requirements or skips straight to boxes with no clear minute checkpoints.",
                adequate:
                  "Lists all four phases with rough times, but leaves unclear what concrete deliverable ends each phase.",
                strong:
                  "Budgets clarify, API and schema, core architecture, and scaling inside 30 minutes with an explicit board artifact per phase.",
              },
              {
                name: "Intern-calibrated scope",
                weak: "Piles on senior complexity like multi-region replication or custom queues before a basic path works.",
                adequate:
                  "Keeps the architecture simple, yet misses either tracing a concrete request or checking in on scope.",
                strong:
                  "Locks 2 to 3 core features, traces one write and read through a clean baseline, and saves one focused bottleneck for phase 4.",
              },
              {
                name: "Stuck-moment recovery",
                weak: "Offers no recovery plan when stuck, or suggests guessing buzzwords and going quiet to think alone.",
                adequate:
                  "Mentions asking the interviewer for help, without anchoring the question to a concrete baseline or gap.",
                strong:
                  "Names the specific gap aloud, anchors back to the simple working design, and proposes a testable option to invite feedback.",
              },
            ],
          },
          practice: {
            id: "sd-l0-intern-30min-playbook-practice",
            prompt:
              "Outline how you would run a 35-minute new-grad interview for a real-time classroom Q&A board where the interviewer interrupts at minute 15 to ask how you handle a sudden 10x spike during a lecture.",
            thinkAbout: [
              "What should already be on the board by minute 15 so the interruption has a solid foundation?",
              "How do you acknowledge the interviewer's pivot without losing control of the remaining 20 minutes?",
              "Which two lightweight levers (caching hot question lists, SSE/polling throttle, async upvote batching) handle the lecture burst?",
            ],
            modelAnswerOutline: [
              "**Minutes 0 to 15 (before the pivot):** scope to post question, upvote question, and view top questions per lecture (0 to 4m); write the 3 endpoints and `lectures`, `questions`, `upvotes` tables (4 to 10m); sketch the basic client -> LB -> stateless API -> Postgres path and trace posting a question (10 to 15m).",
              "**Handling the minute-15 interruption:** welcome the hint aloud ('Great point, let us zoom in on that 10x lecture burst now, and I will keep the last 5 minutes for a quick wrap-up'). Never brush off the interviewer to finish a rehearsed script.",
              "**Minutes 15 to 29 (solving the 10x burst):** identify that 1,000 students refreshing the same lecture board simultaneously creates a read and upvote hot spot on one `lecture_id`. Cache the top-questions list per lecture in Redis with short TTL or event-driven invalidation, push live updates via SSE instead of tight 1-second polling, and guard duplicate upvotes with a unique `(question_id, user_id)` constraint.",
              "**Minutes 29 to 35 (wrap-up):** check back on the basic flow, name one tradeoff (briefly stale upvote counts in exchange for protecting Postgres), and summarize monitoring metrics (p99 board load latency, Redis hit rate).",
            ],
          },
        },
        {
          id: "sd-l0-api-to-schema-bridge",
          title: "From User Actions to APIs & Database Schemas",
          summary:
            "Translate three user actions into clean REST endpoints, status codes, relational or NoSQL tables, keys, and the indexes that avoid full scans.",
          estimatedMinutes: 12,
          difficulty: "easy",
          skills: ["api-design", "data-modeling", "indexing", "intern-prep"],
          teach: {
            markdown: apiToSchemaBridgeTeach,
            demoCode: `from bisect import bisect_left

# Pyodide-safe model of SQL EXPLAIN QUERY PLAN for:
# SELECT id, title FROM posts WHERE author_id = ? ORDER BY created_at DESC LIMIT 10
NUM_ROWS, NUM_AUTHORS, TARGET_AUTHOR, LIMIT = 500, 25, 7, 10
posts = [(i, i % NUM_AUTHORS, 1_700_000_000 + i * 60, f"Post #{i}") for i in range(1, NUM_ROWS + 1)]

def run_no_index():
    top = sorted((r for r in posts if r[1] == TARGET_AUTHOR), key=lambda r: r[2], reverse=True)[:LIMIT]
    return "SCAN posts (USE TEMP B-TREE FOR ORDER BY)", len(posts), top

def run_created_only():
    top, scanned = [], 0
    for r in sorted(posts, key=lambda r: -r[2]):
        scanned += 1
        if r[1] == TARGET_AUTHOR:
            top.append(r)
            if len(top) == LIMIT:
                break
    return "SCAN posts USING INDEX idx_posts_created", scanned, top

def run_composite():
    # Models: CREATE INDEX idx_posts_author_created ON posts(author_id, created_at DESC)
    idx = sorted((r[1], -r[2], r) for r in posts)
    pos = bisect_left([(e[0], e[1]) for e in idx], (TARGET_AUTHOR, float("-inf")))
    top = [e[2] for e in idx[pos : pos + LIMIT] if e[0] == TARGET_AUTHOR]
    return "SEARCH posts USING INDEX idx_posts_author_created", len(top), top

for label, (plan, scanned, top) in [("BEFORE", run_no_index()), ("WRONG ", run_created_only()), ("AFTER ", run_composite())]:
    print(f"{label} | {plan} | inspected={scanned:>3}/{NUM_ROWS} | newest={top[0][0] if top else None}")`,
            estimatedMinutes: 6,
          },
          apply: {
            id: "sd-l0-api-to-schema-bridge-apply",
            prompt:
              "Translate three core actions for an event RSVP app (create event, RSVP to event, list an event's attendees) into REST endpoints with status codes, database tables with keys, and the 1 to 2 indexes that keep queries fast.",
            thinkAbout: [
              "Which HTTP verbs and status codes cleanly express creation, duplicate RSVP conflicts, and missing events?",
              "What primary keys, foreign keys, and unique constraints enforce one RSVP per user per event?",
              "Which composite index prevents a full-table scan when listing an event's attendees in order?",
            ],
            modelAnswerOutline: [
              "**REST endpoints & status codes:** `POST /v1/events` (`{ title, starts_at, capacity }`) -> `201 Created` (`400`/`422` invalid input, `401` unauthenticated); `POST /v1/events/{eventId}/rsvps` -> `201 Created` (`404` unknown event, `409 Conflict` if already RSVPed or event full); `GET /v1/events/{eventId}/attendees?cursor=...&limit=50` -> `200 OK` with paginated attendees.",
              "**Core relational tables (PostgreSQL):** `users(id PK, email UNIQUE, name)`, `events(id PK, host_id FK -> users.id, title, starts_at, capacity, created_at)`, and `rsvps(id PK, event_id FK -> events.id, user_id FK -> users.id, status, created_at)` with a `UNIQUE (event_id, user_id)` constraint so duplicate RSVPs are blocked atomically at the database layer.",
              "**Targeted indexes:** (1) `UNIQUE (event_id, user_id)` automatically speeds duplicate checks and per-user RSVP lookups; (2) composite B-tree index on `rsvps(event_id, created_at DESC, id DESC)` lets the attendee listing endpoint seek straight to one event's rows already sorted for cursor pagination without a full-table scan.",
              "**Bridge verification:** every endpoint touches a named table, every hot `WHERE`/`ORDER BY` uses an index with equality (`event_id`) before sort (`created_at`), and non-critical columns stay unindexed to keep writes fast.",
              "Common wrong turn: checking duplicate RSVPs with an application `SELECT` before `INSERT` (races under concurrent taps) or forgetting the composite index on `rsvps(event_id, created_at DESC)`.",
            ],
            rubric: [
              {
                name: "REST endpoints and status codes",
                weak: "Names vague actions without HTTP verbs, resource paths, or concrete success and error status codes.",
                adequate:
                  "Defines REST paths for the three actions with 200 responses, but misses 201, 409, or authorization errors.",
                strong:
                  "Maps all three actions to clean REST verbs and paths with accurate 201, 200, 400, 404, and duplicate-RSVP 409 codes.",
              },
              {
                name: "Schema keys and relationships",
                weak: "Lists loose field names with no primary keys, foreign keys, or constraint preventing duplicate RSVPs.",
                adequate:
                  "Models events and rsvps tables with primary and foreign keys, yet leaves duplicate RSVPs unguarded.",
                strong:
                  "Defines events and rsvps tables with primary keys, foreign keys, and a unique constraint on (event_id, user_id).",
              },
              {
                name: "Query-aligned indexing",
                weak: "Adds no secondary indexes beyond primary keys, or indexes every column without naming the write cost.",
                adequate:
                  "Adds an index on event_id for listing attendees, but ignores sort order or pagination efficiency.",
                strong:
                  "Adds a composite index ordered with equality key first and sort column second to serve paginated lists without full scans.",
              },
            ],
          },
          practice: {
            id: "sd-l0-api-to-schema-bridge-practice",
            prompt:
              "Translate a team task-tracker workflow (create task, assign task, list open tasks for a project ordered by due date) into REST endpoints, relational tables, and composite indexes, and justify why one blob or cache store sits outside SQL.",
            thinkAbout: [
              "How do you structure a partial update like assigning a task (`PATCH`) vs creating one (`POST`)?",
              "What exact column order belongs in the composite index for `WHERE project_id = ? AND status = 'open' ORDER BY due_at ASC`?",
              "Which piece of task data (file attachments or hot project summary counts) belongs outside PostgreSQL?",
            ],
            modelAnswerOutline: [
              "**REST endpoints:** `POST /v1/projects/{projectId}/tasks` -> `201 Created`; `PATCH /v1/tasks/{taskId}` (`{ assignee_id }`) -> `200 OK` (`403` if outside project, `404` if missing); `GET /v1/projects/{projectId}/tasks?status=open&cursor=...&limit=25` -> `200 OK`.",
              "**Relational tables:** `projects(id PK, name)`, `users(id PK, email UNIQUE)`, `tasks(id PK, project_id FK -> projects.id, assignee_id FK -> users.id NULLABLE, title, status, due_at, attachment_url, created_at)`.",
              "**Composite index:** `tasks(project_id, status, due_at ASC, id ASC)` puts both equality filters (`project_id`, `status`) ahead of the sort column (`due_at`) so listing open project tasks stays `O(log N)` without sorting millions of closed rows. Optionally add `tasks(assignee_id, status)` only if a 'My Tasks' screen is in scope.",
              "**Store outside SQL:** store task file attachments (screenshots, specs, PDFs) in S3-class object storage referenced by `attachment_url` in `tasks`, keeping relational rows compact and backups fast (or cache hot project task boards in Redis if read traffic spikes).",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l0-m1",
      title: "Requirements & Scoping",
      description:
        "Turn a vague one-line prompt into an agreed, finishable problem: scope, functional and non-functional requirements, and the API sketch.",
      lessons: [
        {
          id: "sd-l0-clarify-scope",
          title: "Clarifying a Vague Prompt",
          summary:
            "Turn a one-line prompt into a scoped problem with three to five sharp questions and explicit out-of-scope.",
          estimatedMinutes: 25,
          difficulty: "easy",
          skills: ["scoping", "requirements", "communication"],
          teach: {
            markdown: clarifyScopeTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-clarify-scope-apply",
            prompt:
              "Write the 3 to 5 clarifying questions you would ask for the bare prompt 'Design Twitter', and for each one show how a likely answer narrows the design.",
            thinkAbout: [
              "Which product slice is actually in scope, and what will you explicitly defer?",
              "What do you need to know about actors, scale, and read/write mix before drawing anything?",
              "How do you avoid analysis paralysis and move within three to five questions?",
            ],
            modelAnswerOutline: [
              "Assume the interviewer is a collaborator, not an oracle: propose assumptions and get buy-in.",
              "Separate the product ask from the system ask; confirm the feature slice (home timeline vs full Twitter).",
              "Ask about users and actors, primary use cases, scale (DAU), read:write ratio, and geo distribution.",
              "Explicitly negotiate out-of-scope items (search, ads, DMs) to protect the time budget.",
              "Restate the problem back to confirm shared understanding, then commit and move on.",
              "Common wrong turn: interrogating with 15 questions or jumping to boxes before scoping.",
            ],
            rubric: [
              {
                name: "Question count and focus",
                weak: "Asks a sprawling list of ten or more trivia questions or skips scoping and starts drawing components.",
                adequate:
                  "Limits questions to three to five items, but includes low-impact choices like programming language or cloud vendor.",
                strong:
                  "Asks three to five high-leverage questions covering actors, feature slice, scale, and read-to-write mix.",
              },
              {
                name: "Design-branch narrowing",
                weak: "Lists clarifying questions without showing how any answer changes the resulting architecture.",
                adequate:
                  "Notes generally that answers affect scale, without tying specific answers to concrete component choices.",
                strong:
                  "Links each likely answer to a pruned branch, such as read-heavy feeds pushing toward caching and fan-out.",
              },
              {
                name: "Out-of-scope boundary and restatement",
                weak: "Leaves search, ads, and direct messages ambiguous and never confirms a shared contract before moving on.",
                adequate:
                  "Defers a couple of secondary features, yet skips restating the agreed slice back to the interviewer.",
                strong:
                  "Explicitly parks non-core features like search and ads, then restates the agreed slice in one confirming sentence.",
              },
            ],
          },
          practice: {
            id: "sd-l0-clarify-scope-practice",
            prompt:
              "The interviewer answers 'Assume a global user base and design for whatever scale you think is right.' Write how you would scope 'Design a ride-sharing dispatch service' under that vague answer: state the assumptions you would commit to, the one slice you would build, and the two things you would defer, all in under a minute of talking.",
            thinkAbout: [
              "When the interviewer refuses to constrain scope, how do you constrain it yourself without stalling?",
              "Which single assumption (scale, consistency, geography) most changes this design, and what value do you commit to?",
              "How do you name the deferred pieces so the interviewer can pull one back in if they want it?",
            ],
            modelAnswerOutline: [
              "Convert the non-answer into committed assumptions out loud: state DAU, region count, and consistency needs and ask for a quick nod.",
              "Pick the load-bearing slice: match a rider to a nearby driver and track the trip; defer pricing, ratings, and payments.",
              "Name the assumption that dominates the design (real-time location updates at high write volume) and design to it.",
              "Restate the self-imposed scope in one sentence so the interviewer can redirect cheaply if it is wrong.",
              "Common wrong turn: treating 'design for any scale' as permission to skip scoping and start drawing boxes.",
            ],
          },
        },
        {
          id: "sd-l0-functional-requirements",
          title: "Functional Requirements",
          summary:
            "Pick the three user capabilities that define the core loop, phrase them as 'users can X', and defer the rest with a reason.",
          estimatedMinutes: 20,
          difficulty: "easy",
          skills: ["requirements", "product-thinking"],
          teach: {
            markdown: functionalRequirementsTeach,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l0-functional-requirements-apply",
            prompt:
              "Write the top 3 functional requirements for a photo-sharing app as 'users should be able to...' statements and justify why you deferred the rest.",
            thinkAbout: [
              "Which 3 capabilities define the primary user journey?",
              "How does each requirement later become an endpoint and a data-flow path?",
              "What secondary features are you deferring and why is that safe?",
            ],
            modelAnswerOutline: [
              "Frame the core loop first: create content, build a social graph, consume content. Everything else in a photo-sharing app assumes those three exist.",
              "**Users should be able to post a photo (with a caption).** The content-creation path: entity Photo, endpoint `POST /photos`, data flow of client to upload service to blob store (S3) plus a metadata write.",
              "**Users should be able to follow other users.** Builds the social graph: entity Follow, endpoint `POST /follows`. Without the graph a feed has no meaning, so this is not optional.",
              "**Users should be able to view a feed of recent photos from people they follow.** The consumption path, the highest-traffic one, and the reason the system exists: endpoint `GET /feed`, and the requirement that forces the fan-out design decision later.",
              "The three map cleanly to three core entities (User, Photo, Follow) and three endpoints, which keeps the design coherent: every box drawn later traces back to one of these.",
              "Explicitly defer likes, comments, stories, DMs, search, notifications, and explore because they are additive rather than structural: new tables and endpoints keyed on existing entities that do not alter how a photo is posted or a feed is assembled, so bolting them on later is incremental work, not a redesign.",
              "Common wrong turn: listing ten requirements including likes, comments, stories, DMs, and search, then running out of time having designed none of them properly. Three well-chosen requirements covering the full create-graph-consume loop beat ten shallow ones.",
            ],
            rubric: [
              {
                name: "Core user-loop coverage",
                weak: "Lists six or more scattered features or omits one leg of the create, follow-graph, and feed-consume loop.",
                adequate:
                  "Picks three user-facing capabilities, but mixes a secondary feature like likes into the core three.",
                strong:
                  "Selects post photo, follow user, and view home feed so the create, social graph, and consume loop is complete.",
              },
              {
                name: "Capability-to-API traceability",
                weak: "Phrases requirements as backend components or vague wishes rather than testable user capabilities.",
                adequate:
                  "Writes clear 'users should be able to' statements without connecting them to entities or API endpoints.",
                strong:
                  "Frames each capability as 'users can X' and maps it directly to its core entity, endpoint, and data path.",
              },
              {
                name: "Structural deferral rationale",
                weak: "Never names out-of-scope features, or defers items solely because there is not enough time.",
                adequate:
                  "Lists deferred features like comments, stories, and DMs without explaining why adding them later is safe.",
                strong:
                  "Defers likes, comments, stories, and search while showing they are additive layers that do not alter core posting or feed assembly.",
              },
            ],
          },
          practice: {
            id: "sd-l0-functional-requirements-practice",
            prompt:
              "Write the top 3 functional requirements for Spotify that define the core listening experience as user-capability statements, map each to an entity and an endpoint, and justify why you defer the rest.",
            thinkAbout: [
              "Which capability makes Spotify a music service rather than a social app, and what minimal loop (discover, consume, organize) surrounds it?",
              "Which requirement forces the hardest infrastructure (CDN, adaptive bitrate), and why must it stay in scope?",
              "Why is recommendations, despite being iconic, safe to defer from the top three?",
            ],
            modelAnswerOutline: [
              "State the irreducible core: search and play a track is what makes Spotify Spotify, so the three requirements cover discover, consume, and organize.",
              "**Users should be able to search for a track or artist.** Entities Track and Artist, endpoint `GET /search?q=`, backed by a search index (Elasticsearch) over the catalog. Discovery is the entry point; without it there is nothing to play.",
              "**Users should be able to stream a track on demand.** Entity Track plus AudioFile, endpoint `GET /tracks/{id}/stream`. The heart of the product and the hard part: it forces a CDN, adaptive bitrate, and chunked delivery, with a data flow of client to CDN edge to origin blob store and a metadata service authorizing and returning a manifest.",
              "**Users should be able to create and play a playlist.** Entity Playlist (an ordered list of track ids), endpoints `POST /playlists` and `GET /playlists/{id}`. Playlists define the repeat-usage loop.",
              "Defer recommendations, social features, podcasts, offline downloads, and Wrapped, with a structural justification: recommendations are a separate ML-driven read path over the same catalog and play history; social sharing is additive metadata; offline is client-side caching layered on the same stream endpoint. None alter how a track is searched, streamed, or grouped.",
              "Common wrong turn: putting recommendations in the top three. It is a whole subsystem that assumes streaming and play history already work, so it cannot be part of the irreducible core.",
            ],
          },
        },
        {
          id: "sd-l0-nonfunctional-requirements",
          title: "Non-Functional Requirements, Quantified",
          summary:
            "Turn 'scalable and reliable' into quantified, testable targets (p99, nines, QPS) and name the design lever each one forces.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["nfr", "slo", "capacity"],
          teach: {
            markdown: nonfunctionalRequirementsTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-nonfunctional-requirements-apply",
            prompt:
              "List 4-5 non-functional requirements for a 100M-DAU feed system as quantified, testable statements and name the design lever each one forces.",
            thinkAbout: [
              "Which NFRs actually change your architecture, and which are generic filler?",
              "When the network splits, would you rather show slightly stale data or show an error? That answer, said out loud with a reason, is your CAP/PACELC stance.",
              "How do read-path and write-path SLAs differ here?",
            ],
            modelAnswerOutline: [
              "State assumptions first: 100M DAU, read-heavy at roughly 100:1, global, a few seconds of feed staleness acceptable. Rough math: tens of feed loads per user per day is on the order of 50k peak read QPS and maybe 500 write QPS.",
              "**p99 feed-load latency under 200ms.** Forces a read-through cache (Redis, a store that keeps data in memory and answers in about a millisecond) holding precomputed timelines plus a CDN for media, because a database query per feed load cannot hit that tail at 50k QPS.",
              "**Sustain 50k peak read QPS (2-3x the average).** Forces horizontal sharding of the timeline store and a stateless app tier behind a load balancer so reads scale independently of writes.",
              "**99.99% availability (about 52 minutes of downtime per year).** Forces multi-region deployment with replication and automatic failover, and eliminating single points of failure. 99.9% would be 8.8 hours, unacceptable for a global consumer feed.",
              "**Durability: a post, once acknowledged, is never lost.** Forces replicated quorum writes (for example Cassandra, a database that stores every row on several machines, with replication factor 3) plus a write-ahead log, so a single node failure cannot drop a committed post.",
              "**Eventual consistency for the feed with bounded staleness of a few seconds.** The explicit PACELC stance: AP during a partition, and even without one favor latency over consistency by serving replicas and caches. Forces asynchronous fan-out through a queue like Kafka (a durable waiting line that holds the work until a background worker picks it up) rather than synchronous timeline updates.",
              "Split the paths deliberately: read path p99 under 200ms and heavily cached; write path acknowledges the post durably in under 500ms, then fans out asynchronously so the writer never waits on millions of follower timelines.",
              "Common wrong turn: listing 'scalable, reliable, fast, consistent' with no numbers (forces no decisions), or claiming strong consistency and high availability together, which CAP forbids under partition.",
            ],
          },
          practice: {
            id: "sd-l0-nonfunctional-requirements-practice",
            prompt:
              "Write 4-5 quantified non-functional requirements for a payment processing system like Stripe handling 5,000 transactions per second, and the lever each forces. Note where your consistency stance differs from a social feed and why.",
            thinkAbout: [
              "Which failure is catastrophic here: stale data, lost data, or a double charge? How does that invert the feed's priorities?",
              "What makes retries dangerous in a payment API, and which mechanism makes them safe?",
              "Why might you choose active-passive failover over active-active for money movement?",
            ],
            modelAnswerOutline: [
              "Open by naming the inversion: payments flip a feed's priorities. Correctness beats availability, and a lost or double-charged transaction is a business-ending failure, not a cosmetic glitch. Assumptions: 5,000 TPS peak, global, strict regulatory and audit requirements.",
              "**Strong consistency and exactly-once semantics on every charge.** The opposite of the feed's AP stance: per PACELC choose CP, rejecting a payment during a partition rather than risking a double charge. Forces a transactional store (PostgreSQL, or Spanner when the same account must stay consistent across regions) with idempotency keys on every charge request so retries never double-charge.",
              "**Zero tolerance for losing a committed transaction.** Forces synchronous replication with quorum acknowledgement and a durable write-ahead log before returning success. Never acknowledge a charge that is not persisted on multiple replicas.",
              "**p99 charge latency under 500ms.** Payments can be slower than a feed read because correctness dominates, but users still abandon slow checkouts. Forces an efficient synchronous write path and connection pooling, not caching (you cannot cache a money movement).",
              "**Sustain 5,000 TPS with headroom to 15,000 for peaks (Black Friday).** Forces horizontal partitioning by merchant or account and careful hot-partition handling, since large merchants concentrate volume.",
              "**99.99%+ availability with a full audit trail.** Forces multi-region active-passive failover (not active-active, to preserve a single source of truth for consistency) plus an append-only ledger of every state transition for compliance and reconciliation.",
              "Name the contrast explicitly: a feed favors availability and eventual consistency because stale data is harmless, so it fans out asynchronously and caches aggressively. Payments favor consistency and durability because incorrect data is catastrophic, so they use synchronous transactional writes, idempotency, and an immutable ledger, accepting higher latency to get there.",
              "Common wrong turn: importing feed habits (aggressive caching, eventual consistency, fire-and-forget writes) into a money path, or promising strong consistency and active-active availability at once without saying what a partition does to charges.",
            ],
          },
        },
        {
          id: "sd-l0-core-entities-api",
          title: "Core Entities & the API Sketch",
          summary:
            "Turn requirement nouns into design-relevant entities and one endpoint per requirement, with protocol, idempotency, and auth chosen deliberately.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["api-design", "data-modeling"],
          teach: {
            markdown: coreEntitiesApiTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-core-entities-api-apply",
            prompt:
              "Define the core entities and the REST/RPC endpoints (create, redirect) for a URL shortener with request/response shapes, and note where you would choose REST vs gRPC vs a stream.",
            thinkAbout: [
              "Which nouns in the requirements become entities, and which fields actually matter?",
              "What is the minimal endpoint set, one per functional requirement?",
              "Where do idempotency keys, pagination, and auth belong at the boundary?",
            ],
            modelAnswerOutline: [
              "Assumptions: two functional requirements, create a short link and redirect from a short code, with optional user accounts and custom aliases. That gives two core entities.",
              "**Entities with design-relevant fields only.** ShortLink: `code` (PK, the short slug, indexed for O(1) lookup), `long_url`, nullable `owner_id`, `created_at`, optional `expires_at`. User (only if accounts are in scope): id, email, created_at. Deliberately no further normalization; `code` is the field that matters because it is the sharding and lookup key.",
              "**`POST /links` (create).** Headers: Authorization, Idempotency-Key. Request { long_url, custom_alias?, expires_at? }, response 201 { code, short_url }. The idempotency key means a client retrying a timed-out request gets the same code back instead of minting a duplicate; server-side the key maps to the created link for a short window.",
              "**`GET /{code}` (redirect).** Responds 302 Found with Location: long_url (404 if missing, 410 if expired). Choose 302 over 301 so every click flows through the service, preserving analytics and the ability to repoint or expire links, accepting one extra hop per redirect. 301 is cached hard by browsers and CDNs, so you lose the click data and control.",
              "**`GET /links?cursor=...&limit=25`** for listing a user's links: needs auth and cursor-based pagination.",
              "**Protocol choice with reasons.** REST over HTTPS for the public create and redirect endpoints (clients are browsers and arbitrary HTTP callers; cacheable, universal). gRPC internally between the API gateway and the link service for lower latency and typed Protobuf contracts. No streaming needed; nothing is pushed. Auth (bearer token) sits at the gateway for writes and private reads; the public redirect needs none.",
              "Common wrong turn: fully normalizing the schema with a dozen columns and indexes, or forgetting idempotency and the 301 vs 302 decision, which are exactly what a senior interviewer probes.",
            ],
          },
          practice: {
            id: "sd-l0-core-entities-api-practice",
            prompt:
              "Sketch the core entities and the API for requesting a ride and streaming live driver location to the rider in a ride-hailing app like Lyft. Specify where you use REST, where you use a streaming protocol, and why.",
            thinkAbout: [
              "Which fields on Ride and Driver actually drive the design (state machine, location freshness, matching keys)?",
              "Which interaction is request/response and which is a continuous server push, and what protocol fits each?",
              "Where does an idempotency key protect the rider from double-charging over a flaky mobile network?",
            ],
            modelAnswerOutline: [
              "Assumptions: the flow in scope is a rider requests a ride, gets matched to a driver, and watches the driver approach on a live map.",
              "**Entities with only the design-driving fields.** Ride: id (PK), rider_id, nullable driver_id (null until matched), `status` enum(requested, matched, enroute, arrived, completed, cancelled), pickup {lat, lng}, dropoff {lat, lng}, requested_at. Driver: id, status (available/ontrip), current_location {lat, lng}, updated_at. The `status` state machine governs the flow; `current_location` updates every few seconds.",
              "**REST for the transactional flow.** `POST /rides` with Authorization and Idempotency-Key headers, request { pickup, dropoff }, response 201 { ride_id, status: requested }; `GET /rides/{id}` for current status and matched driver. The idempotency key matters: a rider double-tapping request on a flaky mobile network must not create two rides or two charges.",
              "**Streaming for live driver location.** The server must push a new position every 4 to 5 seconds; polling `GET /rides/{id}` every second would be wasteful and laggy at scale. Open a WebSocket (or SSE) after matching: `WS /rides/{id}/track` pushing { driver_location, eta_seconds } every ~4s.",
              "**Behind the scenes:** drivers publish location updates into a geospatial index (a lookup structure answering 'what is near this point'; here Redis with geohashing, which encodes map squares as short strings so nearby places share a prefix); a location service pushes the matched driver's position down the rider's WebSocket. Internal services talk gRPC for the low-latency matching and location calls.",
              "The split, stated as a rule: REST for one-shot transactional actions (create, status, cancel) where request/response fits and idempotency protects money movement; a streaming protocol for continuous server push where polling would not scale.",
              "Common wrong turn: serving live location over repeated REST polls (wastes QPS, choppy map), or opening a WebSocket for the one-shot ride request where plain REST is simpler and cacheable at the edge.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l0-m2",
      title: "Back-of-the-Envelope Estimation",
      description:
        "Turn a vague prompt into defensible numbers for QPS, storage, bandwidth, and cache size in under five minutes, and use each number to justify a concrete architecture decision.",
      lessons: [
        {
          id: "sd-l0-fermi-estimation",
          title: "The Fermi Estimation Method",
          summary:
            "Decompose an unknown into stated assumptions, round to powers of ten, convert average to peak, and compute only numbers that change a decision.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["estimation", "capacity"],
          teach: {
            markdown: fermiEstimationTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l0-fermi-estimation-apply",
            prompt:
              "Estimate peak QPS, daily storage, and cache size for a service with 50M DAU averaging 10 reads and 1 write per day, showing every assumption and unit.",
            thinkAbout: [
              "What assumptions must you state so the numbers are defensible?",
              "How do you get from average to peak, and what spike multiplier is reasonable?",
              "Which computed number actually changes a design decision?",
            ],
            modelAnswerOutline: [
              "State assumptions up front: 50M DAU, 10 reads and 1 write per user per day, average object size 1 KB (a row of structured data plus metadata), 90-day retention for the hot dataset, and a 3x peak-to-average multiplier for the diurnal curve.",
              "**QPS.** Reads/day = 50M x 10 = 5 x 10^8; writes/day = 5 x 10^7. Dividing by ~10^5 seconds/day gives avg 5,000 read QPS and 500 write QPS; a 3x peak multiplier gives ~15k peak read QPS and ~1,500 peak write QPS.",
              "**QPS design implication:** 15k read QPS wants a cache tier plus a few read replicas; 1,500 write QPS is comfortably inside a single tuned primary, so no write sharding on day one.",
              "**Storage.** New objects/day = writes/day = 5 x 10^7. At 1 KB each that is 50 GB/day; over 90 days about 4.5 TB, and with replication factor 3 for durability roughly 13 to 14 TB provisioned. Implication: beyond a single node's comfortable working set, so a sharded or managed store (DynamoDB, Cassandra) is justified, with blobs kept out of the primary DB.",
              "**Cache.** Size from the hot working set, not the full corpus: assume the hot ~20% of recent objects serves ~80% of reads. The truly hot set (last few days of writes plus popular older items) is tens of GB, so a 50 to 100 GB Redis cluster captures the bulk of read traffic, cheap relative to the read-replica load it removes.",
              "The number that most changes the design is peak read vs peak write QPS: read-heavy by 10:1 pushes toward caching and replication rather than write sharding.",
              "Common wrong turn: computing storage to three significant figures while never stating the peak multiplier, then optimizing a write path that was never the bottleneck.",
            ],
          },
          practice: {
            id: "sd-l0-fermi-estimation-practice",
            prompt:
              "Estimate peak ingest QPS and daily storage for Instagram-scale photo uploads: assume 500M DAU, each uploading 2 photos per day and viewing 50, average photo 2 MB after server-side compression. State assumptions and call out which number forces a specific storage choice.",
            thinkAbout: [
              "What does the read:write skew tell you about where the serving load actually lands?",
              "Which storage number rules out a relational database for the blobs, and what does it force instead?",
              "Where do thumbnails and metadata live, and how much smaller is metadata than the blobs?",
            ],
            modelAnswerOutline: [
              "Assumptions: 500M DAU, 2 uploads/day and 50 views/day per user, 2 MB per stored photo (post-compression, before thumbnails), 3x peak multiplier, and blobs in an S3-class object store, which bills one logical copy.",
              "**QPS.** Uploads/day = 500M x 2 = 10^9; views/day = 2.5 x 10^10. Dividing by ~10^5 s/day: avg upload QPS ~10,000 and avg view QPS ~250,000; with a 3x peak, ~30k peak upload QPS and ~750k peak view QPS. The 25:1 read:write skew screams CDN plus object store, not database-served images.",
              "**Storage.** New photos/day = 10^9 at 2 MB each = 2 PB/day of blobs, plus 10 to 20% for thumbnails, so call it 2.2 to 2.4 PB/day. No replication multiplier belongs on this line: the object store replicates internally and charges for one logical copy, which is the opposite of the metadata database, where 3 replicas are 3 disks you rent. Over a year the blob footprint is on the order of an exabyte.",
              "That single number forces the storage choice: photos must live in an object store (S3-class) fronted by a CDN, with only compact metadata (photo id, owner, S3 key, timestamps, ~1 KB/photo, so ~1 TB/day) in a sharded database. You cannot put multi-petabyte-per-day blobs in Postgres.",
              "**Serving implications:** 750k peak view QPS is served almost entirely from the CDN edge, so origin QPS is a small fraction. 30k peak upload QPS goes through an ingest tier that writes blobs to the object store and enqueues thumbnail generation (Kafka or SQS plus workers). Metadata writes at 30k QPS need sharding by photo id or user id.",
              "Common wrong turn: sizing a database to hold the images themselves, or forgetting that egress at this view volume is a CDN and bandwidth-cost problem, not a database problem.",
            ],
          },
        },
        {
          id: "sd-l0-qps-read-write",
          title: "QPS and Read-vs-Write Modeling",
          summary:
            "Derive read and write QPS separately, use the ratio to pick which path to optimize, and model where fan-out multiplies the real load.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["estimation", "read-write-ratio"],
          teach: {
            markdown: qpsReadWriteTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l0-qps-read-write-apply",
            prompt:
              "Derive read QPS vs write QPS for a social feed from DAU and a fan-out assumption, then state whether you would optimize the read or write path.",
            thinkAbout: [
              "What is the read:write ratio, and does it point you to cache-heavy or write-optimized design?",
              "Is fan-out done on read or on write, and how does that change QPS?",
              "How do hotspots and Zipfian access change the averages?",
            ],
            modelAnswerOutline: [
              "Assumptions: 50M DAU, each opens the feed 20 times/day (reads) and posts 0.5 times/day (writes), average 200 followers, 3x peak multiplier.",
              "**Base QPS.** Reads/day = 50M x 20 = 10^9, so avg ~10k and peak ~30k read QPS. Writes/day = 50M x 0.5 = 2.5 x 10^7, so avg ~250 and peak ~750 post QPS. The base read:write ratio is about 40:1, firmly read-heavy.",
              "**The ratio says optimize the read path.** Reads must be a cheap cache lookup, not a live merge across hundreds of followees. So fan out on write: when a user posts, push the post id into each follower's precomputed feed (a per-user list in Redis). A feed read becomes a single cache range-read.",
              "**But fan-out changes the real write cost.** Each post touches ~200 follower feeds, so effective feed-insert QPS = 250 x 200 = 50k avg (150k peak) cache writes. The dominant write load now lives in the cache/feed-store tier, not the source-of-truth posts table (still only ~750 peak QPS). Size the fan-out workers and cache write throughput for 150k peak inserts.",
              "**Hotspots force a hybrid.** A celebrity with 10M followers would trigger 10M feed inserts per post, a write storm fan-out-on-write cannot absorb. Users above a follower threshold (say 100k) are fan-out-on-read: their posts are pulled and merged at read time. Zipfian access also makes viral posts hot keys, so replicate hot feed entries across cache nodes and coalesce duplicate reads.",
              "**Server count:** 30k peak read QPS at ~10k QPS/server is ~4 app servers plus headroom; a Redis cluster sized for 150k+ writes/sec handles fan-out.",
              "Common wrong turn: reporting the 40:1 ratio, declaring 'read-heavy, add a cache,' and never noticing that fan-out-on-write made the system write-bound in the cache tier.",
            ],
          },
          practice: {
            id: "sd-l0-qps-read-write-practice",
            prompt:
              "Estimate send QPS vs delivery QPS for WhatsApp-scale group messaging assuming 2B users, 40 messages sent per user per day, and an average group size of 8. Decide whether the delivery path or the send path is the scaling bottleneck and justify the fan-out strategy.",
            thinkAbout: [
              "How does group size turn one send into many deliveries, and what multiplier does that put on QPS?",
              "Is messaging read-heavy like a feed, or delivery/write-heavy, and what does that flip in your design?",
              "How does the online-vs-offline split of recipients change the delivery mechanism?",
            ],
            modelAnswerOutline: [
              "Assumptions: 2B users, 40 sends/user/day, average group size 8 (each sent message fans out to ~7 other recipients), 3x peak multiplier.",
              "**Send QPS.** Messages sent/day = 2B x 40 = 8 x 10^10. Divided by ~10^5 s/day: avg ~800k send QPS, peak ~2.4M send QPS.",
              "**Delivery QPS.** Each send delivers to ~7 recipients, so deliveries/day = 5.6 x 10^11: avg ~5.6M and peak ~17M delivery QPS. The delivery path is roughly 7x the send path and is clearly the bottleneck. Messaging is write/delivery-heavy, the opposite of a read-heavy feed.",
              "**Fan-out strategy.** On send, write the message once to a durable per-conversation log (Cassandra-class store), then fan out delivery per recipient: push over an existing persistent connection (WebSocket) if the device is online, or write to a per-user pending queue and trigger a push notification (APNs/FCM) if offline. Delivery is fan-out-on-write into per-recipient inboxes.",
              "**Bottleneck handling.** 17M peak delivery QPS demands a large fleet of connection servers, each holding hundreds of thousands of live WebSockets, sharded by user id, with a pub/sub or routing layer to find which connection server holds a given recipient. Large groups are the hot spots: a 1,000-member group turns one send into 1,000 deliveries, so cap group size and treat very large groups closer to a broadcast/read model.",
              "Common wrong turn: optimizing the send write (only 2.4M QPS) and under-provisioning the delivery fan-out (the 17M-QPS reality), or forgetting the online-vs-offline split that decides push-vs-queue.",
            ],
          },
        },
        {
          id: "sd-l0-storage-bandwidth-cache",
          title: "Storage, Bandwidth & Cache Sizing",
          summary:
            "Size storage with the multipliers that actually apply, compute ingress and egress separately, and size the cache from the hot working set.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["estimation", "storage", "cache"],
          teach: {
            markdown: storageBandwidthCacheTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l0-storage-bandwidth-cache-apply",
            prompt:
              "Size 5-year storage and the hot-cache tier for a media service, applying the 80/20 rule to decide what lives in cache vs cold storage.",
            thinkAbout: [
              "How do you separate metadata size from blob size in the storage estimate?",
              "What working-set fraction belongs in the hot cache tier?",
              "Which of your two stores pays a replication multiplier, and which is billed for one logical copy?",
            ],
            modelAnswerOutline: [
              "Assumptions: 10M new media objects/day, average blob 2 MB, metadata ~1 KB/object, 5-year retention (~1,825 days), blobs in an S3-class object store that bills one logical copy, and RF 3 plus ~30% index overhead for the metadata database.",
              "**Blob storage.** 10^7 objects/day x 2 MB = 20 TB/day of blobs. Over 5 years: ~36.5 PB, and that is also the number you pay for, because the object store replicates and erasure-codes internally and charges per logical byte. Tier by age rather than by replication factor: the newest ~5% on standard at ~20 dollars per TB-month and the older tail on an archive class at ~2 takes the line from ~730k to ~106k a month. Blobs live in an object store (S3-class), never in the database.",
              "**Metadata storage.** 10^7 objects/day x 1 KB = 10 GB/day. Over 5 years: ~18 TB raw; here the multiplier is real, so with RF 3 and ~30% index overhead about 70 TB provisioned, in a sharded database (DynamoDB or sharded Postgres/Cassandra) sharded by object id. Note the roughly 500x gap between blobs (36.5 PB) and metadata (70 TB), and note that the multiplier sits on the small line and not the big one: keeping the two separate is what keeps the database tractable.",
              "**Cache tier.** Cache the hot working set, not 36.5 PB. The hot set is dominated by recency and virality: the last few days of uploads plus trending older items. Put a modest hot tier (a few hundred GB to a few TB of the hottest objects plus all hot metadata) in Redis, and rely primarily on a CDN for blob egress. The CDN edge cache, sized to the hot ~20% by request volume, is what actually absorbs read traffic; the origin cache handles metadata and cache-miss coalescing.",
              "**What lives where:** hot metadata and hottest blobs in cache; recent blobs on standard object storage behind a CDN; the older tail on an archive class of the same object store; all metadata in the sharded DB at RF 3.",
              "Common wrong turn: applying RF=3 to the object-store line (overstating that bill 3x) or dropping it from the metadata line, lumping blobs into the database, or sizing the cache as a fixed fraction of 36.5 PB rather than from the hot request distribution.",
            ],
          },
          practice: {
            id: "sd-l0-storage-bandwidth-cache-practice",
            prompt:
              "Size storage, egress bandwidth, and the cache/CDN tier for Netflix-scale video streaming: assume 250M subscribers, each streaming 2 hours/day at an average 5 Mbps bitrate, and a catalog of 100k titles at an average 15 GB per title (summed across encodings). Decide where the real capacity problem is.",
            thinkAbout: [
              "Is the catalog's total storage actually large by modern standards, or is it a fixed and modest number?",
              "Why is bandwidth about peak concurrency rather than daily totals, and what does the peak egress number force?",
              "How skewed is title popularity, and what does that mean an edge cache needs to hold?",
            ],
            modelAnswerOutline: [
              "Assumptions: 250M subscribers, 2 hours/day each, 5 Mbps average delivered bitrate, catalog 100k titles x 15 GB/title across encodings, and a ~1.2x peak multiplier on concurrent viewing, below the usual 2x to 3x band because the subscriber base spans time zones and flattens the global concurrency curve.",
              "**Catalog storage.** 100k x 15 GB = 1.5 PB, billed once in the object store rather than multiplied by a replication factor. The multiplier that is real here is geo-distribution: every regional cache or edge appliance that holds a copy pays for that copy again, which is what takes the served footprint to a few PB. Either way it is a fixed, modest number: the catalog is small and mostly static. Storage is not the hard problem.",
              "**Egress bandwidth is the real problem.** Bandwidth is about concurrency, not daily totals: 250M x 2 h / 24 h = ~21M average concurrent streams, about 8% of subscribers. Applying the 1.2x peak multiplier gives ~25M concurrent streams at peak, roughly 10% of subscribers, x 5 Mbps = 125 Tbps of peak egress. That number is the entire design constraint. You cannot serve 125 Tbps from central origins; it must come from a CDN deployed deep into ISP networks (Netflix's Open Connect model), caching popular titles inside or adjacent to ISPs.",
              "**Cache/CDN tier.** Apply the 80/20 rule hard: a small fraction of titles (new releases, trending shows) drives the overwhelming majority of streams. Each edge appliance caches the hot terabytes (a few thousand popular titles) and serves them locally; misses fall back to regional caches then origin. Because the catalog is only ~1.5 PB, a full copy fits in a regional cache. Fill happens off-peak overnight.",
              "**Verdict:** not storage (1.5 PB is small), not control-plane QPS (playback starts are modest), but sustained peak egress at 125 Tbps, which forces a purpose-built edge CDN rather than a centralized serving tier.",
              "Common wrong turn: sizing central data-center bandwidth for 125 Tbps, or fixating on catalog storage when the binding constraint is peak concurrent egress served from the edge.",
            ],
          },
        },
        {
          id: "sd-l0-latency-numbers",
          title: "Latency Numbers Every Engineer Should Know",
          summary:
            "Memorize the latency ladder, unit conversions, object sizes, and single-machine ceilings, and turn each constant into a design decision.",
          estimatedMinutes: 20,
          difficulty: "easy",
          skills: ["estimation", "latency"],
          teach: {
            markdown: latencyNumbersTeach,
            estimatedMinutes: 8,
          },
          apply: {
            id: "sd-l0-latency-numbers-apply",
            prompt:
              "Order these by latency from memory and give rough magnitudes: L1/RAM read, SSD read, same-datacenter round trip, cross-region round trip, disk seek.",
            thinkAbout: [
              "What is the rough order of magnitude at each rung of the latency ladder?",
              "How do you convert one day and one month into seconds for QPS math?",
              "What single-machine ceilings (QPS, connections) do you assume?",
            ],
            modelAnswerOutline: [
              "Ordered fastest to slowest: RAM read ~100 ns (L1 cache even faster at ~1 ns); SSD random read ~100 us, roughly 1,000x slower than RAM; same-datacenter round trip ~0.5 ms, in the same ballpark as an SSD read; disk (HDD) seek ~10 ms, about 100x slower than SSD; cross-region round trip ~50 to 150 ms, roughly 100x to 300x a same-DC round trip.",
              "The full order: RAM (100 ns) < SSD (100 us) < same-DC RTT (0.5 ms) < HDD seek (10 ms) < cross-region RTT (50 to 150 ms). The big cliffs are RAM-to-SSD (1,000x) and same-DC-to-cross-region (100x+).",
              "**Design consequences:** memory is ~1,000x faster than SSD, so hot data belongs in an in-memory cache. A disk seek is ~10 ms, so avoid random access on spinning disk and prefer sequential I/O or SSDs. Cross-region is ~100 ms, so never make synchronous cross-region calls on the request path; serve from a regional replica and replicate asynchronously, accepting eventual consistency.",
              "**Time and unit conversions:** 1 day ~= 86,400 s ~= 10^5 s; 1 month ~= 2.5M s; 1 year ~= 3 x 10^7 s. Data units: 1 KB ~= 10^3, 1 MB ~= 10^6, 1 GB ~= 10^9, 1 TB ~= 10^12 bytes.",
              "**Single-machine ceilings:** a tuned stateless app server ~10k to 50k QPS; a Redis node ~100k+ ops/sec; a single relational primary a few thousand writes/sec and tens of thousands of reads/sec; one tuned server ~100k+ live WebSocket connections. These turn any QPS number into a server or shard count in one step.",
              "Common wrong turn: quoting a same-DC round trip as tens of milliseconds or a memory read as microseconds, which throws every downstream latency budget off by orders of magnitude.",
            ],
            rubric: [
              {
                name: "Ordering and magnitudes",
                weak: "Misorders key tiers or quotes figures off by 100x or more, such as putting same-DC RTT at tens of milliseconds.",
                adequate:
                  "Orders RAM, SSD, same-DC RTT, HDD seek, and cross-region RTT accurately, with one magnitude off by roughly 10x.",
                strong:
                  "Orders all five tiers accurately and quotes RAM (~100 ns), SSD (~100 us), same-DC (~0.5 ms), HDD (~10 ms), and cross-region (~50-150 ms).",
              },
              {
                name: "Design consequences of cliffs",
                weak: "Recites raw latency numbers as trivia without linking any gap to an architecture decision.",
                adequate:
                  "Notes that memory is faster than disk, yet never connects cross-region RTT or seek time to system choices.",
                strong:
                  "Converts the 1,000x RAM-to-SSD cliff into caching and the ~100 ms cross-region hop into regional replicas and async replication.",
              },
              {
                name: "Unit conversions and box ceilings",
                weak: "Omits seconds-per-day conversions and single-machine throughput ceilings needed to size servers.",
                adequate:
                  "Quotes ~86,400 seconds per day or one machine ceiling, without showing how QPS turns into a server count.",
                strong:
                  "Uses ~10^5 s/day plus rough ceilings (~10k QPS app server, ~100k+ Redis ops, ~5k DB writes) to translate QPS into host counts.",
              },
            ],
          },
          practice: {
            id: "sd-l0-latency-numbers-practice",
            prompt:
              "Explain how you would use the latency ladder to justify a design decision in a global e-commerce checkout with users in the US, EU, and Asia, where inventory is the source of truth in a single US region. Give a concrete latency budget and the tradeoff you accept.",
            thinkAbout: [
              "How many cross-region round trips can a sub-second checkout afford, and what does each one cost from Asia?",
              "Which reads can move to regional replicas and caches, and which single write must stay authoritative?",
              "What consistency tradeoff do you accept on inventory, and what compensating action covers the edge case?",
            ],
            modelAnswerOutline: [
              "The binding constant is the cross-region round trip: US to EU is ~80 to 100 ms and US to Asia ~150 to 200 ms. A checkout making 4 sequential cross-region calls from Asia at ~150 ms each stacks ~600 ms of pure network latency before any processing, blowing a sub-200 ms p99 budget.",
              "**Latency budget for a 200 ms checkout:** DNS/TLS amortized by connection reuse, edge/CDN termination ~10 ms, regional app processing ~20 ms, in-region cache reads (~100 us each) negligible, and at most ONE cross-region call to the authoritative inventory. Spend the budget on making it exactly one, issued asynchronously or optimistically where possible.",
              "**The ladder justifies:** serve product browsing and cart from regional read replicas and in-region caches (memory reads at ~100 ns and same-DC round trips at ~0.5 ms are effectively free against the budget). Keep the single US region as the source of truth for the final inventory decrement, done as an optimistic reservation: the regional service tentatively reserves stock and confirms with one asynchronous cross-region write, reconciling on conflict.",
              "**Tradeoff accepted:** eventual consistency on inventory. Two shoppers in different regions might both reserve the last unit within the replication window, so accept a small oversell risk resolved by a compensating action (cancel and refund, or backorder) rather than paying a ~150 ms synchronous cross-region lock on every checkout.",
              "For extremely scarce, high-value inventory, invert the trade: route those SKUs' checkout to the US region and accept the higher latency for correctness.",
              "Common wrong turn: making checkout synchronously consistent across regions (correct but 600 ms+ from Asia), or ignoring the cross-region constant entirely and being surprised by tail latency.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l0-m3",
      title: "The Structured Walkthrough",
      description:
        "Run the round on a fixed clock: a repeatable 6-phase plan, a boxes-and-arrows design proven by tracing one real request, then an NFR-driven deep dive and an operational wrap-up.",
      lessons: [
        {
          id: "sd-l0-phased-delivery-clock",
          title: "Phased Delivery & the Interview Clock",
          summary:
            "Budget the 45 minutes across six phases with exit criteria, reach a complete simple design before adding complexity, and narrate every transition.",
          estimatedMinutes: 25,
          difficulty: "easy",
          skills: ["framework", "time-management"],
          teach: {
            markdown: phasedDeliveryClockTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-phased-delivery-clock-apply",
            prompt:
              "Produce a labeled 6-phase walkthrough plan for a 45-minute 'Design a URL shortener' round, with a minute budget per phase and the exit criterion for each.",
            thinkAbout: [
              "How much time goes to requirements+estimation vs design+deep dives?",
              "What is the exit criterion that lets you move to the next phase?",
              "How do you narrate transitions so the interviewer follows your lead?",
            ],
            modelAnswerOutline: [
              "Assumption: 45-minute round, a URL shortener like Bitly, one interviewer scoring completeness and depth.",
              "**Phase 1, Clarify and NFRs (~5 min).** Confirm the two features: create a short link, redirect to the long URL. Confirm scale (say 100M new URLs/month, 10:1 read:write on redirects) and the tightest NFR: redirect latency and high read availability, since a slow or down redirect breaks every embedded link. Exit: functional reqs stated and latency plus availability named as the constraint that matters.",
              "**Phase 2, Estimation (~2 min).** 100M writes/month is ~40 writes/sec; at 10:1 about 400 reads/sec, peaks maybe 5x. Storage: 100M/month x 12 x 5 years x ~500 bytes is roughly 3 TB over 5 years. Exit: a QPS and a storage number to size the datastore and cache.",
              "**Phase 3, API (~5 min).** `POST /urls {longUrl} -> {shortCode}` and `GET /{shortCode} -> 301/302 redirect`. Exit: the two core endpoints named with inputs and outputs.",
              "**Phase 4, High-level design (~15 min).** Client, load balancer, stateless app servers, a key-generation strategy (base62 of a counter or a hash), a primary datastore keyed by shortCode (DynamoDB or a KV store), and a Redis cache in front of reads. Trace a create and a redirect end to end. Exit: a complete diagram where both features work.",
              "**Phase 5, Deep dive (~10 min).** Attack the tightest NFR: redirect read latency and availability. Cache hot codes in Redis, use 301 vs 302 deliberately, discuss key-generation collisions. Exit: the read-path bottleneck has a committed solution.",
              "**Phase 6, Wrap-up (~3 min).** Top remaining bottleneck (cache stampede on a viral link), main failure mode (datastore hot partition), monitoring (redirect p99, cache hit rate), cost driver (read QPS and storage). Exit: all four stated.",
              "Common wrong turn: spending 12 minutes debating base62 vs hashing in phase 3 and never finishing the diagram. Lock a good-enough key scheme and move on.",
            ],
            rubric: [
              {
                name: "Minute budget balance",
                weak: "Spends 15 or more minutes on requirements and math, starving high-level design and the deep dive.",
                adequate:
                  "Lists six phases summing to 45 minutes, though phases 1 and 2 still absorb more than ten minutes.",
                strong:
                  "Keeps scoping and estimation within 5 to 7 minutes and reserves the bulk of the clock for design, deep dive, and a 3-minute wrap-up.",
              },
              {
                name: "Concrete exit criteria",
                weak: "Labels each phase by name only, with no stopping condition showing when it is safe to advance.",
                adequate:
                  "States rough goals per phase, yet leaves estimation or high-level design open to open-ended drift.",
                strong:
                  "Pairs every phase with a checkable exit gate, such as QPS plus storage locked or both create and redirect traced end to end.",
              },
              {
                name: "URL-shortener alignment and narration",
                weak: "Copies a generic phase list that never applies to URL shortening or skips narrating phase handoffs.",
                adequate:
                  "Adapts phases to short links, but focuses the deep dive on minor details instead of redirect read latency.",
                strong:
                  "Aims the deep dive at redirect latency and availability, includes narrated phase transitions, and covers wrap-up bottlenecks.",
              },
            ],
          },
          practice: {
            id: "sd-l0-phased-delivery-clock-practice",
            prompt:
              "Produce a labeled phase plan for a compressed 35-minute 'Design Twitter/X home timeline' round where the interviewer has told you up front they care most about read fanout at 500M daily active users. Show how you re-budget the shortened clock and where you cut.",
            thinkAbout: [
              "When the interviewer pre-declares the scoring focus, which phases shrink and which grow?",
              "What is the minimum breadth you still need before the deep dive is credible?",
              "How do you quantify why fanout is the thing that matters at 500M DAU?",
            ],
            modelAnswerOutline: [
              "Assumption: 35 minutes, and the interviewer pre-declared the scoring focus is read fanout at 500M DAU. That changes the budget: less breadth, more time reserved for the fanout deep dive.",
              "**Clarify and NFRs (~4 min).** Scope: post a tweet, view home timeline. The NFR that matters is given: timeline read latency at massive fanout, with eventual consistency acceptable (a tweet appearing a few seconds late is fine). Exit: focus confirmed as read-path fanout.",
              "**Estimation (~2 min).** 500M DAU reading timelines a few times a day is on the order of 100k+ timeline reads/sec at peak, far more reads than writes. This number is the whole reason fanout matters. Exit: the read QPS that justifies precomputation.",
              "**API (~3 min).** `POST /tweets` and `GET /timeline?userId`. Keep it to two.",
              "**High-level design (~9 min).** Clients, gateway, write service, fanout service, a per-user timeline cache (Redis), and a tweet store. Trace a post and a timeline read. Exit: a complete design where a tweet reaches followers' cached timelines.",
              "**Deep dive, fanout (~14 min).** Where the extra time goes: compare fanout-on-write (precompute each follower's timeline) vs fanout-on-read (assemble at query time). Commit to a hybrid: fanout-on-write for normal users, fanout-on-read for celebrity accounts with millions of followers to avoid write amplification. Quantify the celebrity write storm.",
              "**Wrap-up (~3 min).** Remaining bottleneck (hot celebrity accounts), failure mode (fanout queue backlog), monitoring (timeline read p99, fanout lag), cost driver (Redis timeline storage across 500M users).",
              "The cut: compress API and component breadth so the fanout dive, the thing being scored, gets nearly half the round. Matching depth to the stated focus is the point.",
            ],
          },
        },
        {
          id: "sd-l0-high-level-dataflow",
          title: "High-Level Architecture & Data-Flow",
          summary:
            "Start from the minimal skeleton, justify every added box against a requirement, label arrows, and prove the design by tracing one request end to end.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["architecture", "diagramming"],
          teach: {
            markdown: highLevelDataflowTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l0-high-level-dataflow-apply",
            prompt:
              "Draw the boxes-and-arrows for a chat app and narrate a single message's full path from sender client to recipient device, including the write and the delivery.",
            thinkAbout: [
              "What is the simplest set of components that satisfies the requirements?",
              "Can you trace both the write path and the read/delivery path concretely?",
              "Where is each functional requirement satisfied in the picture?",
            ],
            modelAnswerOutline: [
              "Assumptions: 1:1 chat, messages must persist and be delivered even if the recipient is briefly offline, ordering per conversation matters, near-real-time delivery.",
              "**The diagram:** Sender --WSS--> Gateway/LB --> Chat Service --> Message Store (Cassandra); Chat Service --> Delivery Queue (Kafka) --> Presence/Connection Manager --WSS--> Recipient.",
              "**Why each box:** clients hold a persistent WebSocket to a connection manager so the server can push; a gateway terminates TLS and authenticates; the chat service owns write logic; Cassandra as the message store because writes are heavy, sharded by conversation ID with a clustering key on timestamp for per-conversation ordering; a presence/connection manager tracks which server holds each user's live socket; a delivery queue (Kafka) decouples persistence from delivery so a slow or offline recipient never blocks the write.",
              "**Write path traced:** sender sends a WebSocket frame to the gateway; the chat service assigns a message ID and sequence number, persists to Cassandra partitioned by conversation ID (satisfies 'send and store'), publishes a delivery event to Kafka, and returns an ack so the sender's UI shows 'sent.'",
              "**Delivery path traced:** a delivery worker consumes the event and asks presence which server holds the recipient's socket. If online, it forwards the message over that WebSocket (satisfies 'deliver in real time') and marks delivered. If offline, the message stays in Cassandra; on reconnect the client pulls all messages with sequence greater than its last-seen (satisfies 'deliver after being offline').",
              "**Key tradeoff:** persisting before delivering (write then async fanout) costs a little latency but guarantees no message is lost if delivery fails, the right call for chat.",
              "Common wrong turn: adding sharding, read replicas, and a search cluster before proving the basic send-store-deliver loop works.",
            ],
          },
          practice: {
            id: "sd-l0-high-level-dataflow-practice",
            prompt:
              "Draw the boxes-and-arrows for Uber-style ride matching and trace one request from a rider tapping 'request ride' to a nearby driver's phone ringing, at 1M concurrent riders. Handle both the write (request) and the delivery (dispatch to driver) paths and show where geospatial matching lives.",
            thinkAbout: [
              "Where do continuous driver location updates land, and why can that not be the primary database?",
              "What happens between 'trip row created' and 'driver phone rings', box by box?",
              "How does the design handle a driver declining or timing out on the offer?",
            ],
            modelAnswerOutline: [
              "Assumptions: riders and drivers both stream location; a request must match to a nearby available driver within a couple of seconds; at 1M concurrent riders, location updates and matching dominate.",
              "**The diagram:** Rider App --> Gateway --> Trip Service --> Trip Store (Postgres/Dynamo); Trip Service --> Matching Service <--> Geo Index (Redis geohash / QuadTree); Matching Service --> Dispatch Queue --> Driver Connection Manager --push--> Driver App.",
              "**Why these boxes:** driver apps continuously push location into an ingest path updating a geospatial index (Redis with geohash buckets, map squares encoded as short strings so nearby places share a prefix, or an in-memory QuadTree, a tree that keeps splitting the map into four smaller squares, sharded by region); the matching service queries that index for nearby available drivers; a trip store records trip state; a dispatch queue decouples matching from notifying drivers.",
              "**Write path traced:** rider taps request, gateway authenticates, trip service creates a trip row in state REQUESTED (the durable write), then calls matching. Matching queries the geo index for the N nearest available drivers in the rider's geohash cell and neighbors, ranks by ETA, picks a candidate.",
              "**Dispatch path traced:** the match is published to the dispatch queue; the driver connection manager finds the chosen driver's live connection and pushes an offer, ringing their phone. On decline or a ~15s timeout, matching falls back to the next candidate. On accept, the trip transitions to MATCHED and both apps are notified.",
              "**Scale note at 1M concurrent:** the geo index is the hot component; shard it by city or geohash region and keep it in memory for sub-100ms lookups.",
              "Common wrong turn: putting matching directly on Postgres with a `SELECT ... ORDER BY distance`, which cannot serve the query rate; geospatial matching needs a purpose-built in-memory index.",
            ],
          },
        },
        {
          id: "sd-l0-deep-dives-wrapup",
          title: "Deep Dives & the Operational Wrap-Up",
          summary:
            "Let the tightest NFR pick the bottleneck to dive on, then compare two options and commit with a quantified reason instead of listing them.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["deep-dive", "operations", "cost"],
          teach: {
            markdown: deepDivesWrapupTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l0-deep-dives-wrapup-apply",
            prompt:
              "Pick the tightest non-functional requirement from a completed design and do a deep dive that removes the bottleneck it exposes, then deliver a 2-minute wrap-up naming the top remaining bottleneck, failure mode, what you would monitor, and the biggest cost driver.",
            thinkAbout: [
              "Which NFR points to the real bottleneck (hot partition, SPOF, tail latency)?",
              "What two viable approaches can you compare with an explicit recommendation?",
              "What breaks first at 10x scale, and what is the dominant cost driver?",
            ],
            modelAnswerOutline: [
              "Using the URL shortener as the completed design: its tightest NFR is redirect read latency and availability. Every embedded short link breaks if redirects are slow or down, reads are ~10x writes, and a small hot set of viral links concentrates traffic.",
              "**The bottleneck named:** at read peak the datastore serves the redirect lookup on every hit, and a viral link concentrates traffic on one partition, so there is both datastore load and a hot-partition risk.",
              "**Two options compared.** Option A: add read replicas so reads spread across nodes. Option B: put Redis in front, cache shortCode to longUrl with a long TTL, and add request coalescing so a cache miss on a hot key triggers exactly one datastore read while other requests wait.",
              "**Commit with a reason:** Option B. Redirect reads are highly repetitive and the hot working set is small, so a cache gives a >95% hit rate and sub-millisecond p99, whereas replicas still pay full datastore latency and add replication lag. Keep the datastore for the long tail and misses. For a link going viral, request coalescing plus a short jittered lock prevents a thundering herd on first miss.",
              "**Wrap-up, 10x break point:** a single viral link overwhelming one Redis shard; shard the cache by shortCode hash so hot keys spread, and consider an in-process cache on app servers for the very hottest.",
              "**Wrap-up, failure mode:** Redis node loss causing a cache-miss flood onto the datastore hot partition; mitigate with a replica and coalescing so the miss storm is bounded.",
              "**Wrap-up, monitoring and cost:** redirect p99, cache hit rate, datastore read QPS per partition, 5xx rate on `GET /{code}`, alert if hit rate drops below 90%. Cost drivers: read QPS (cache and compute) and long-term storage (~3 TB over 5 years, growing).",
              "Common wrong turn: diving into fancy key generation or analytics while the read path, the actual NFR at risk, goes unaddressed and the wrap-up gets skipped.",
            ],
          },
          practice: {
            id: "sd-l0-deep-dives-wrapup-practice",
            prompt:
              "Pick the tightest NFR for a completed Instagram-style photo feed design serving 500M users, run a deep dive that removes the bottleneck, and deliver a wrap-up. The hard constraint: feed load p99 must stay under 200ms even for users following 5,000 accounts, and photos are stored as large blobs.",
            thinkAbout: [
              "Why can assembling the feed at read time not hit 200ms for a 5,000-follow user?",
              "Where does the fanout-on-write approach itself break, and which accounts break it?",
              "How do you keep multi-megabyte photo blobs off the latency-critical feed path entirely?",
            ],
            modelAnswerOutline: [
              "**Tightest NFR:** feed read p99 under 200ms at 500M users with heavy read fanout (a user following 5,000 accounts). Assembling a feed by querying every followed account at read time cannot hit 200ms, so feed assembly is the bottleneck.",
              "**Option A, fanout-on-read:** query recent posts from all followed accounts at request time and merge. Simple and storage-cheap, but a 5,000-follow user triggers thousands of lookups per feed load, blowing the 200ms budget.",
              "**Option B, fanout-on-write:** on post, push the post ID into each follower's precomputed feed list in Redis, so a feed read is a single fast range read of an already-sorted list.",
              "**Commit to a hybrid:** fanout-on-write for normal accounts so reads are cheap; fanout-on-read for celebrity accounts with millions of followers, because writing one post into 50M feeds is a write storm and wasteful for users who may never open the app. At read time, merge the precomputed feed with a live pull of the handful of celebrities the user follows.",
              "**Blobs off the hot path:** photos live in S3 and are served via CloudFront CDN; the feed carries only IDs and CDN URLs, never blob bytes, so blob size never touches the 200ms path.",
              "**Wrap-up:** 10x break point is the fanout write pipeline backing up when many mid-size accounts post simultaneously (absorb with a Kafka fanout queue and autoscaled workers). Failure mode: Redis feed-store loss, rebuilt lazily from the post store on miss, accepting a slower first load. Monitoring: feed p99, fanout lag (post time to feed-visible time), CDN hit rate, Redis memory per shard. Cost driver: Redis memory for 500M precomputed feeds and CDN egress, which is exactly why celebrities are excluded from write fanout.",
              "Common wrong turn: serving photo bytes through the app tier, which couples blob bandwidth to the latency-critical feed path instead of offloading to S3 and a CDN.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l0-m4",
      title: "Driving the Conversation & Tradeoffs",
      description:
        "Frame every major choice as an explicit committed tradeoff, calibrate depth to the level you are interviewing for, run the round from a reusable template, and narrate so the interviewer stays inside your head.",
      lessons: [
        {
          id: "sd-l0-tradeoff-articulation",
          title: "Trade-off Articulation & Decision Framing",
          summary:
            "Frame choices through a principled lens (CAP/PACELC, push/pull, sync/async), commit on a stated assumption, quantify, and name what you gave up.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["tradeoffs", "decision-framing"],
          teach: {
            markdown: tradeoffArticulationTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-tradeoff-articulation-apply",
            prompt:
              "Choose a datastore for a social feed system: compare SQL versus NoSQL against your specific consistency, scale, and query requirements, and commit to one with justification.",
            thinkAbout: [
              "Which principled lens (CAP/PACELC, push/pull, sync/async) frames this choice?",
              "What assumptions does the decision depend on, so it can be revisited at scale?",
              "What are you giving up, not just gaining?",
            ],
            modelAnswerOutline: [
              "Assumptions: feed storage for a Twitter-scale product, reads dominate writes ~100:1, a post is immutable once created, users tolerate a feed a few seconds stale. Target scale: tens of millions of DAU, hundreds of thousands of feed reads/sec at peak.",
              "**The lens: PACELC plus push versus pull.** The feed is an availability-and-latency problem, not a consistency problem: showing a post 3 seconds late is fine, a 500ms feed load is not. That pushes toward the AP/latency corner, where wide-column and key-value stores live.",
              "**Decision:** store posts and the per-user materialized timeline in a NoSQL wide-column store (Cassandra or DynamoDB), keyed by user id with the timeline as a partition sorted by time. Reads become a single-partition range scan, exactly what these stores are built for: single-digit-millisecond reads at scale with tunable consistency (quorum settings favoring availability).",
              "**What is given up by not choosing SQL:** easy multi-row ACID transactions and ad hoc JOINs. A social feed does not need them; the relational strengths are exactly the things a feed does not exercise, so paying their scaling cost (a single primary write node, harder horizontal sharding) buys nothing here.",
              "**Where SQL would win, and the revisit seam:** the user graph and account/billing data are relational and need consistency, so they belong in Postgres. If this were an analytics feed needing arbitrary slice-and-dice, or if writes ever approached reads, revisit: the denormalized fan-out-on-write timeline is a write-amplification bet that only pays off while reads dominate.",
              "Common wrong turn: listing 'SQL is consistent, NoSQL is scalable' and refusing to pick, or picking NoSQL for scale while ignoring that the social graph itself still wants a relational or graph store.",
            ],
          },
          practice: {
            id: "sd-l0-tradeoff-articulation-practice",
            prompt:
              "Choose the primary datastore for Uber's real-time driver-location and trip-matching service (hundreds of thousands of location updates per second, sub-second match queries over 'drivers near this point'), and justify the pick against the tradeoff you are accepting.",
            thinkAbout: [
              "Does every location ping actually need durability, or does staleness make old pings worthless anyway?",
              "What query shape (proximity search) must the store answer fast, and which stores are built for it?",
              "Which data in this system must never be lost, and does it belong in the same store as live location?",
            ],
            modelAnswerOutline: [
              "Assumptions: 1 to 5 million active drivers, each pinging location every 4 seconds, so on the order of 250K to 1M writes/sec; matching queries are geospatial ('nearest available drivers to a rider') and must return well under a second; a driver's location is disposable (a 4-second-stale ping is worthless anyway).",
              "**The lens:** PACELC latency-favoring with a heavy write and geospatial-query workload, plus a freshness-not-durability angle: no need to durably persist every ping, only the current location, queryable by proximity, fast.",
              "**Decision:** keep live location in an in-memory geospatial store, Redis with geospatial commands (GEOADD/GEOSEARCH) sharded by geographic cell, as the hot serving layer. Redis absorbs the write rate in memory and answers radius queries in single-digit milliseconds. Partition the world into cells (an S2 or geohash grid: numbering schemes that give every map cell an id so nearby cells sort together) so each shard owns a region and matching is a bounded local search, not a global scan.",
              "**What is given up:** durability and rich secondary querying. The correct trade, because a lost location ping self-heals in 4 seconds and location is only ever queried by proximity.",
              "**The data that must never be lost goes elsewhere:** trip records (fares, receipts, dispute history) go to a separate durable store, sharded SQL or a durable document store, written asynchronously off the hot path.",
              "**Revisit seam:** if match quality needs richer filters (driver rating, vehicle type) at query time, enrich from a cache alongside Redis rather than moving the hot geo query into a heavier store.",
              "Common wrong turn: putting live location in Postgres with PostGIS 'because it does geo.' It does, but a single relational primary cannot absorb 1M writes/sec of ephemeral data, and you would pay for durability on exactly the data that does not need it.",
            ],
          },
        },
        {
          id: "sd-l0-level-calibration",
          title: "Level Calibration: Junior vs Senior vs Staff",
          summary:
            "Aim your depth at the target level: junior wants a complete design, senior wants unaided deep dives, staff wants ambiguity, cost, and evolution.",
          estimatedMinutes: 25,
          difficulty: "medium",
          skills: ["calibration", "rubric"],
          teach: {
            markdown: levelCalibrationTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-level-calibration-apply",
            prompt:
              "Take 'Design a rate limiter' and describe how a passing answer differs at junior, senior, and staff level on scope, depth, and trade-off sophistication.",
            thinkAbout: [
              "What does 'complete' look like at each level?",
              "How many deep dives and how much estimation depth fit each level?",
              "What are the graded rubric axes?",
            ],
            modelAnswerOutline: [
              "Grade against four axes: problem navigation, technical excellence, communication, proactive depth. The prompt is the same; the aim differs.",
              "**Intern / New Grad (clarity and working end-to-end basics):** clarify the limit rule and scope (e.g. 100 req/min per user), sketch an API middleware or gateway checking a counter in memory or shared Redis once multiple servers run, return HTTP 429 with Retry-After, and trace one allowed and one rejected request end to end without over-engineering sharding or multi-region.",
              "**Junior (completeness over depth):** define the goal (cap requests per user per window), pick token bucket, place the limiter as middleware in the API gateway backed by a shared Redis counter so multiple app instances agree, draw the request path, and state the response (HTTP 429 with Retry-After). No holes, correct components, end to end. Zero to one estimation, no unprompted deep dives expected. Finishing cleanly is the win.",
              "**Senior (unaided depth and quantified tradeoffs):** everything above, plus proactively raising the concurrency problem: two instances read-modify-write the same Redis counter and race, so reach for atomic INCR with expiry or a Lua script. Compare fixed window (cheap, allows a 2x burst at the boundary) vs sliding-window-log (accurate, more memory) vs token bucket (smooth, tunable) and commit with a reason. Ask what happens when Redis is unavailable and pick fail-open or fail-closed on purpose. One solid deep dive, estimation that sizes the Redis memory. Drive without prompting.",
              "**Staff+ (ambiguity, org, cost, evolution):** first frame the under-specified prompt: rate limiting for what, external API abuse, internal service protection, or fairness? Who is the key: user, IP, or API token, and what does each choice cost? Extend tradeoffs past the technical: a per-user distributed limiter adds a Redis dependency to every request, expanding the on-call and failure surface, so an approximate local limiter with periodic sync may be worth the accuracy loss. Reason about evolution (start centralized, move to a sidecar/local-token design as QPS grows) and make an explicit call on what not to build now.",
              "Budget roughly zero to one focused bottleneck for intern/junior, one deep dive for senior, and two for staff; spending the whole clock on deep dives before the baseline works fails at every level.",
              "Common wrong turn: giving a staff-depth, never-finished answer to an intern or junior prompt, or a bare token-bucket sketch with no bottleneck-finding to a staff loop.",
            ],
          },
          practice: {
            id: "sd-l0-level-calibration-practice",
            prompt:
              "Describe what specifically lifts your answer from a strong senior answer to a staff answer in a Staff Engineer interview at Stripe where the prompt is 'Design a rate limiter for our public payments API,' given that this is real money and real merchants.",
            thinkAbout: [
              "What is the real business requirement behind rate limiting a payments API: abuse, fairness, or blast radius?",
              "Which degradation policy decisions are business decisions rather than technical defaults?",
              "What two-year evolution and deliberate deferrals would a staff answer name?",
            ],
            modelAnswerOutline: [
              "A strong senior answer is already good: token bucket per API key, atomic counters in a Redis cluster, tiered limits by plan, 429 with Retry-After, a deep dive on the distributed-counter race, and a fail-open-vs-fail-closed decision. Staff means making it specific to Stripe's business.",
              "**First, frame the ambiguity as a product question:** rate limiting a payments API is not primarily abuse prevention, it is fairness and blast-radius control. One merchant's runaway retry loop must not exhaust capacity for everyone else, so the real requirement is per-merchant isolation with global protection underneath. That reframing is the staff move.",
              "**Second, org and cost tradeoffs:** a hard fail-closed limiter that wrongly blocks a legitimate merchant during a Black Friday spike is lost revenue and a support escalation, so the degradation policy is a business decision. Fail-open on the limiter's own infrastructure failure (never block a real payment because Redis blinked) while keeping the per-key ceiling enforced, and separate the idempotency layer so retries stay safe even when limits are loose.",
              "**Also flag the money-path dependency:** a synchronous Redis call on every payment adds latency to the money path and a dependency to on-call, which argues for a local token cache synced asynchronously, trading a little accuracy for a smaller failure surface on the critical path.",
              "**Third, evolution and what not to build:** start with centralized counters, plan the migration to a cell-based or sidecar limiter as QPS grows, and explicitly defer ML-based anomaly limiting as out of scope for v1. Naming the two-year path and the deliberate cut is what a staff interviewer listens for.",
              "Common wrong turn: adding more algorithms and more Redis tuning (deeper senior) instead of reframing the problem in business terms (staff): isolation, revenue risk, failure surface, and evolution.",
            ],
          },
        },
        {
          id: "sd-l0-template-pitfalls",
          title: "A Reusable Template & the Top Pitfalls",
          summary:
            "Carry a phase backbone, stock questions, an estimation checklist, a component palette, and tradeoff lenses, and actively counter the five classic pitfalls.",
          estimatedMinutes: 25,
          difficulty: "easy",
          skills: ["template", "pitfalls"],
          teach: {
            markdown: templatePitfallsTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-template-pitfalls-apply",
            prompt:
              "Write a one-page personal cheat template (phases, clarifying questions, estimation checklist, component palette, trade-off lenses) you could reproduce in the first minute of any round, and list the 5 pitfalls you will actively avoid.",
            thinkAbout: [
              "What is the minimal template that starts any round without sounding scripted?",
              "Which pitfalls most commonly cause failure, and how do you counter each?",
              "How do you adapt the template to the actual prompt's constraints?",
            ],
            modelAnswerOutline: [
              "**Phase backbone (45-min budget):** (1) Scope and requirements, 5 min: functional plus non-functional, clarify before designing. (2) Estimation, 2 min: QPS, storage, bandwidth. (3) API and data model, 5 min. (4) High-level design, 15 min: box-and-arrow request path. (5) Deep dive on the 1 to 2 hard parts, 10 min. (6) Bottlenecks and wrap-up, 3 min.",
              "**Clarifying and NFR questions to open with:** How many users (DAU) and what QPS? Read-heavy or write-heavy? Consistency requirement (strong or eventual)? Latency target (p99)? What is explicitly out of scope? Any hard constraints (regions, compliance, budget)?",
              "**Estimation checklist:** DAU x actions/day / 86,400 = average QPS, then x2 to x3 for peak. Storage = writes/day x bytes/record x retention. Bandwidth = QPS x payload. Cache = hot 20% of the data. Servers = peak QPS / per-box throughput.",
              "**Component palette:** load balancer, API gateway, stateless app tier, Redis cache, Kafka queue, CDN, S3 object store, Elasticsearch, primary DB with read replicas and shards.",
              "**Trade-off lenses:** CAP/PACELC, push vs pull, sync vs async, SQL vs NoSQL, normalize vs denormalize.",
              "**The 5 pitfalls and counters:** (1) Solutioning before scoping: force the first 5 minutes onto requirements. (2) Unbounded feature list: pick 2 to 3 core features and defer the rest out loud. (3) Generic NFRs: attach real numbers to every 'scalable/fast.' (4) Designing in silence: narrate every assumption and choice continuously. (5) No wrap-up: reserve the last 2 to 3 minutes for bottlenecks, failure modes, and next steps.",
              "**Adapting it:** the template is a backbone, not a script. If the interviewer hands over the requirements and says 'go to storage,' skip phases 1 and 2, say so, and jump in.",
              "Common wrong turn: memorizing this as a monologue and delivering it verbatim regardless of the actual prompt, which reads as not listening.",
            ],
          },
          practice: {
            id: "sd-l0-template-pitfalls-practice",
            prompt:
              "Adapt your one-page template to a 35-minute clock (a compressed onsite slot, not 45) for the prompt 'Design a URL shortener like Bitly,' and show the running order and time budget you would actually use, including where you cut.",
            thinkAbout: [
              "Which phases are cheap to lose but expensive to miss, and which can safely compress?",
              "Which two estimation numbers actually drive a design decision for a URL shortener?",
              "Where does the single deep dive belong for this specific system?",
            ],
            modelAnswerOutline: [
              "With 35 minutes, compress rather than skip. The rubric axes are the same, so protect scoping and wrap-up (cheap to lose, expensive to miss) and compress the middle.",
              "**(1) Scope, 4 min:** core features are create-short-URL and redirect; name and defer analytics and custom aliases. NFRs: read-heavy (redirects outnumber creations roughly 100:1), redirect p99 under 100ms, high availability (a dead link is a broken product).",
              "**(2) Estimation, 3 min:** assume 100M new URLs/month, about 40 writes/sec on average, and at 100:1 about 4K redirects/sec on average, so 8K to 12K/sec at peak with the 2x to 3x multiplier; 100M/month x 500 bytes x 5 years is low terabytes, small enough that the interesting problem is read latency, not storage.",
              "**(3) API and key generation, 5 min:** `POST /shorten`, `GET /{code}` redirecting with 301/302; the code is base62 of a counter or a hash. Commit to a distributed counter (or pre-generated key ranges per host) to avoid collision-checking on the write path.",
              "**(4) High-level design, 9 min:** LB, stateless app tier, a KV store (DynamoDB or Cassandra) keyed by short code, and an aggressive cache (Redis plus CDN) in front because reads dominate and the hot set is small.",
              "**(5) One deep dive, 8 min:** read scaling and cache strategy, since that is where this design lives, not the write path.",
              "**(6) Wrap-up, 6 min:** the bottleneck is the redirect read path, so cache heavily and consider read replicas; call out the counter as a single point of contention and how key-range pre-allocation fixes it.",
              "**Where the cut lands:** a single deep dive instead of two, and estimation kept to the two numbers that drive a decision (read:write ratio and total storage class). Refuse to cut scoping or wrap-up, the phases whose absence a grader notices most.",
            ],
          },
        },
        {
          id: "sd-l0-communication-whiteboarding",
          title: "Communication, Whiteboarding & Reading the Interviewer",
          summary:
            "Narrate assumption-option-choice continuously, keep the board in fixed zones with a parking lot, and treat interviewer hints as intentional steering.",
          estimatedMinutes: 25,
          difficulty: "easy",
          skills: ["communication", "whiteboarding", "interview-technique"],
          teach: {
            markdown: communicationWhiteboardingTeach,
            estimatedMinutes: 10,
          },
          apply: {
            id: "sd-l0-communication-whiteboarding-apply",
            prompt:
              "Explain how you would run the first 20 minutes of a system-design round out loud: how you narrate your thinking, lay out the diagram, and respond when the interviewer nudges you toward a topic you had not planned to cover.",
            thinkAbout: [
              "How do you keep the interviewer inside your head instead of leaving them to guess what you are thinking silently?",
              "What is the difference between a hint you should follow and a rabbit hole you should defer?",
              "How do you lay out a diagram so it stays readable as the design grows?",
              "What changes when the whiteboard is a shared remote tool instead of a physical wall?",
            ],
            modelAnswerOutline: [
              "Assume a 45-minute round, one interviewer, whose attention is both collaborator and score. The first 20 minutes: scope, estimate, and get a high-level design on the board, narrating throughout.",
              "**Minutes 0 to 5, requirements, narrated:** say what you are doing before doing it ('Before I design anything I want to nail requirements, so let me ask a few questions'). Ask users/DAU, read vs write, consistency, latency, scope, and write the answers top-left on the board as the shared reference. State assumptions out loud: 'I will assume eventual consistency is fine for the feed, tell me if that is wrong.'",
              "**Minutes 5 to 10, estimation, narrated:** derive QPS and storage out loud so the interviewer sees the reasoning, not just the number, and pin the results next to the requirements. If you need a moment, announce it: 'give me a few seconds to size the write rate.'",
              "**Minutes 10 to 20, high-level design:** propose an order and check in ('I will lay out the request path first, then go deep on the hot spot, does that work?'), then draw in the center zone, plain boxes and labeled arrows, client to LB to API to cache to DB, saying each component's job and the one assumption it rests on as you add it.",
              "**Handling an unplanned nudge:** treat it as intentional steering, not a distraction. Confirm the intent ('sounds like you want me to go deep on durability, happy to, let me do that now') and follow it. A self-generated tangent gets parked instead: write it in the parking-lot zone, say 'I will come back to analytics later,' and move on. A hint from them you follow; a tangent from you, you park.",
              "**Remote variant:** on a shared tool like Excalidraw, pre-learn shortcuts, keep shapes minimal, narrate a bit more because they cannot read your face, and never spend time beautifying boxes.",
              "Common wrong turn: going silent to think (announce the pause instead) or ignoring the nudge because it was not in the outline (reads as not listening).",
            ],
          },
          practice: {
            id: "sd-l0-communication-whiteboarding-practice",
            prompt:
              "Explain out loud how you read the signal and adjust when, 30 minutes into a fully remote round on Excalidraw designing a chat system, the interviewer has gone mostly quiet then interrupts with 'I am a bit worried about message ordering,' given you cannot see their face and had planned to talk about storage next.",
            thinkAbout: [
              "What does a long silence followed by a specific interruption tell you about where the interviewer thinks your gap is?",
              "How do you verbally re-sync when you cannot read body language?",
              "What is the technically rigorous answer to per-conversation message ordering?",
            ],
            modelAnswerOutline: [
              "**Reading the signal:** a mostly-silent remote interviewer who suddenly interrupts with a specific concern is giving a high-value signal, and remote makes it higher-value because you get fewer of them. 'I am a bit worried about message ordering' is not idle curiosity; it says exactly where they want depth and probably where they suspect the design has a gap. Drop the planned storage detour without resistance.",
              "**Confirm intent out loud** because on a shared tool you cannot nod and read a reaction: 'Good flag, sounds like you want me to make ordering rigorous before I move on to storage. Let me do that now.' That sentence shows you heard them and verbally re-syncs the two of you.",
              "**Then actually go deep, narrating and drawing:** within a single conversation you need a total order; across conversations you do not. Commit to a per-conversation sequence number assigned by the owning partition (the conversation is the partition key), so all messages in a chat get a monotonic sequence from one authority, avoiding cross-node clock disagreement.",
              "**Cover the edges:** client send-time cannot be trusted for ordering, so order by server-assigned sequence and use client timestamps only for display. Handle out-of-order delivery (a client receives seq 5 before seq 4) by having the client buffer and reorder by sequence.",
              "**Board hygiene for remote:** plain boxes and labeled arrows, write 'ordering: per-conversation seq #' directly on the diagram so the decision is visible without re-explaining, and talk a little more to fill the missing body-language channel.",
              "**Close the loop:** check in ('does that resolve the ordering concern, or should I go further?') before returning to storage, confirming you actually closed their worry rather than assuming it from silence.",
            ],
          },
        },
      ],
    },
  ],
}
