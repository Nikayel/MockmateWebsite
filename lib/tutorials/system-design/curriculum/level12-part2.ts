/**
 * System Design Level 12 (Part 2): Applied Cryptography & Trust Systems.
 *
 * Modules sd-l12-m4 (Threshold Crypto, Privacy & Confidential Computing) and
 * sd-l12-m5 (Post-Quantum Migration & Crypto Agility). Assembled into level12.ts
 * alongside level12-part1.ts.
 */
import type { DesignModule } from "@/lib/tutorials/types"

const shamirThresholdMpcTeach = `
## The single-point root key problem

Every HSM, KMS, and hardware wallet protects a private key at rest, yet one structural weakness remains: a single key living in one machine or controlled by one operator is a single point of compromise and a single point of outage. If an attacker steals that key, they can sign arbitrary transactions or mint arbitrary certificates. If the hardware dies with no safe backup, the organization loses permanent control of its root of trust.

Threshold cryptography removes that single point of failure by splitting cryptographic authority across \`n\` independent parties so that any \`t\` of them can act, while \`t - 1\` compromised parties learn nothing about the secret.

## Shamir secret sharing splits storage, not signing

Shamir's Secret Sharing (SSS) hides a secret \`S\` as the constant term \`f(0)\` of a random degree \`t - 1\` polynomial over a finite field, then hands each participant a distinct point \`(i, f(i))\`. Any \`t\` points recover the exact polynomial via Lagrange interpolation; \`t - 1\` points leave \`S\` information-theoretically uniform across every possible value.

SSS is excellent for splitting a vault recovery key or root-seal backup across executives in different offices. Notice what happens, however, the moment you try to use a Shamir-split key for daily online signing.

\`\`\`cswidget
{
  "type": "check",
  "id": "shamir-reconstruct-risk",
  "kind": "predict",
  "prompt": "A custody service splits its signing key 3-of-5 with Shamir's Secret Sharing and signs 400 daily treasury payouts. What structural risk returns on every single payout?",
  "options": [
    {
      "label": "Lagrange interpolation leaks two shares in transit",
      "feedback": "Encrypted channels protect shares in transit. The weakness is not network eavesdropping during interpolation, it is what exists in memory right after interpolation finishes."
    },
    {
      "label": "The full private key reappears in memory on one machine",
      "correct": true,
      "feedback": "Right. Shamir sharing only protects the secret while it is at rest. To sign a payload, a dealer or combiner host must collect 3 shares and reconstruct the complete private key in RAM, re-creating a single point of compromise on every signature."
    },
    {
      "label": "The external verification key must rotate after every single quorum signature",
      "feedback": "Reconstructing a Shamir secret yields the exact same private key, so the public verification key stays unchanged. The real hazard is that the assembled key now sits whole inside one host."
    }
  ]
}
\`\`\`

Because Shamir reconstruction must assemble the full secret in one place before computing a signature, every signing event re-creates the single point of failure you split the key to eliminate.

## Threshold signatures and MPC never assemble the key

Threshold Signature Schemes (TSS) and Multi-Party Computation (MPC) close that gap by running Distributed Key Generation (DKG) so the complete private key never exists anywhere, not at creation, not in storage, and not during signing. Each signer holds only a secret share and produces a partial signature over the message. An untrusted aggregator combines any \`t\` partial signatures into one standard signature, such as Schnorr via FROST (RFC 9591), threshold ECDSA, or threshold BLS. Downstream verifiers see an ordinary signature against a single public key and need zero protocol changes.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Approach",
    "Full key assembled?",
    "Fault tolerance",
    "Verifier impact",
    "Best production fit"
  ],
  "rows": [
    [
      "Single HSM key",
      "Yes, inside one HSM boundary",
      "None without backup clone",
      "Standard signature",
      "Low-quorum service keys with strict physical HSM control"
    ],
    [
      "Shamir Secret Sharing (SSS)",
      "Yes, on the combiner during use",
      "Survives n - t lost shares",
      "Standard signature",
      "Cold backup, KMS root unseal, rare disaster recovery"
    ],
    [
      "Threshold Signatures (FROST, BLS, MPC-ECDSA)",
      "Never, from DKG through signing",
      "Survives n - t offline signers",
      "Standard single signature",
      "Hot custody wallets, CA roots, multi-region release signing"
    ]
  ],
  "highlightCols": [
    "Full key assembled?"
  ],
  "caption": "SSS splits storage while TSS and MPC split computation. Moving from SSS to TSS removes the combiner as a single point of key compromise."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "2-of-3 threshold signing quorum without key assembly",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "policy", "label": "Policy Gate (checks approvals)", "kind": "service" },
    { "id": "s1", "label": "Signer 1 (Region A HSM)", "kind": "zone" },
    { "id": "s2", "label": "Signer 2 (Region B Enclave)", "kind": "zone" },
    { "id": "s3", "label": "Signer 3 (On-Prem Airgap)", "kind": "zone" },
    { "id": "agg", "label": "Signature Aggregator", "kind": "service" },
    { "id": "ver", "label": "Verifier (standard public key)", "kind": "external" }
  ],
  "edges": [
    { "from": "policy", "to": "s1", "kind": "sync", "label": "sign request" },
    { "from": "policy", "to": "s2", "kind": "sync", "label": "sign request" },
    { "from": "policy", "to": "s3", "kind": "async", "label": "offline / standby" },
    { "from": "s1", "to": "agg", "kind": "sync", "label": "partial sig 1" },
    { "from": "s2", "to": "agg", "kind": "sync", "label": "partial sig 2" },
    { "from": "agg", "to": "ver", "kind": "sync", "label": "combined sig" }
  ],
  "caption": "Any two signers satisfy the quorum even while Signer 3 is offline. The aggregator combines partial signatures without ever holding a secret share."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "id": "tss-coordinator-policy",
  "kind": "predict",
  "prompt": "In a 2-of-3 FROST custody setup, an attacker compromises the orchestration host that collects approvals and routes sign requests to the three signers. How do you stop that host from authorizing a rogue payout?",
  "options": [
    {
      "label": "Raise the threshold from 2-of-3 to 3-of-5",
      "feedback": "Changing quorum size does not help if honest signers blindly sign whatever digest a compromised orchestrator hands them."
    },
    {
      "label": "Have each signer independently verify payout policy and MFA",
      "correct": true,
      "feedback": "Right. When every signer checks destination allowlists, spend limits, and signed MFA proofs itself, a rogue orchestrator cannot trick honest signers into emitting partial signatures."
    },
    {
      "label": "Encrypt every partial signature with TLS before sending it to the aggregator",
      "feedback": "TLS stops network eavesdroppers, not a compromised orchestrator that already sits at the endpoint assembling signing requests."
    }
  ]
}
\`\`\`

## Proactive refresh and custody quorum workflows

Splitting a key does not stop a patient attacker who compromises Signer 1 in January and Signer 2 in June. **Proactive secret sharing** defeats slow mobile adversaries by running a periodic refresh round: signers add zero-sum random polynomials to their shares so every share changes while the underlying joint secret and external public key stay identical. Stolen shares from January cannot combine with stolen shares from June.

In production custody and KMS systems, every signer independently verifies the policy predicate (transaction limits, MFA approvals, allowlisted destinations) before releasing its partial signature. That prevents a compromised coordinator from tricking honest signers into endorsing an unauthorized payload.

\`\`\`cswidget
{
  "type": "check",
  "id": "sss-tss-mpc-classify",
  "kind": "classify",
  "prompt": "Sort each operational property into the mechanism that matches it.",
  "buckets": [
    "Shamir Secret Sharing",
    "Threshold Signing (TSS/MPC)"
  ],
  "items": [
    {
      "label": "Fits cold disaster recovery of a vault unseal key",
      "bucket": "Shamir Secret Sharing",
      "feedback": "Rare offline recovery tolerates assembling the secret inside a controlled ceremony, making simple SSS the cleanest choice."
    },
    {
      "label": "Signs live payloads without assembling the private key",
      "bucket": "Threshold Signing (TSS/MPC)",
      "feedback": "Each signer produces a partial signature from its own share, so the full key never exists on any host."
    },
    {
      "label": "Re-creates a single compromise host whenever the key is used",
      "bucket": "Shamir Secret Sharing",
      "feedback": "Lagrange interpolation requires collecting t shares onto one machine to rebuild the secret."
    },
    {
      "label": "Supports zero-sum proactive share refresh under a stable public key",
      "bucket": "Threshold Signing (TSS/MPC)",
      "feedback": "Signers refresh shares periodically so an attacker's old share expires before they can steal a second one, without rotating the external public key."
    }
  ]
}
\`\`\`

**Sources:** [Shamir 1979, How to Share a Secret](https://dl.acm.org/doi/10.1145/359168.359176) · [RFC 9591, FROST Threshold Schnorr](https://www.rfc-editor.org/rfc/rfc9591.html) · [NIST Threshold Cryptography](https://csrc.nist.gov/projects/threshold-cryptography)
`.trim()

const zeroKnowledgeSystemsTeach = `
## Proving a computation without revealing its inputs

Most distributed trust problems reduce to a tension between verification and confidentiality: a server wants to verify that a client satisfied a rule, yet the client does not want to hand over the raw data that proves it. A Zero-Knowledge Proof (ZKP) resolves this by letting a **prover** convince a **verifier** that a public computation \`y = f(x, w)\` ran honestly on some private witness \`w\`, without disclosing anything about \`w\` beyond the truth of the statement.

Every sound ZKP system guarantees three properties: **completeness** (an honest prover with a valid witness always convinces the verifier), **soundness** (a cheating prover without a valid witness cannot forge a proof except with negligible probability), and **zero-knowledge** (the proof reveals zero extra bits about the witness, because a simulator could produce an indistinguishable transcript without knowing \`w\`).

## Prover cost versus verifier speed

In real architectures, the defining systems property of modern ZKPs is radical **asymmetry** between proving and verification. Generating a proof requires expressing the rule as an arithmetic circuit, executing it to collect a witness trace, and running heavy polynomial commitments or multi-scalar multiplications on CPU or GPU. That can take hundreds of milliseconds on a phone or tens of seconds on a GPU cluster.

Verifying the resulting proof, however, takes a few milliseconds of stateless math regardless of how large the original computation was. That asymmetry flips scalability: one heavyweight prover can prove a batch of ten thousand state transitions once, and millions of lightweight verifiers can check the result cheaply.

\`\`\`cswidget
{
  "type": "check",
  "id": "zk-asymmetry-placement",
  "kind": "predict",
  "prompt": "A mobile wallet lets users prove they hold a valid credential over age 21 without sending their birthdate to partner websites. Which architecture matches ZKP resource constraints?",
  "options": [
    {
      "label": "Send the raw credential to a central prover API",
      "feedback": "Uploading the private birthdate to a central prover breaks the zero-knowledge privacy boundary because the operator now sees every user's raw identity and browsing sites."
    },
    {
      "label": "Generate the proof on the phone and verify at the partner edge",
      "correct": true,
      "feedback": "Right. Keeping the witness on the user's device preserves privacy, a small identity circuit proves in under a second on mobile, and partner edges verify the compact proof in milliseconds."
    },
    {
      "label": "Run both proof generation and verification asynchronously inside the partner's analytics warehouse",
      "feedback": "If the partner holds the inputs to generate the proof, the partner already saw the secret birthdate, defeating the purpose of zero-knowledge."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Zero-knowledge proof lifecycle",
  "stages": [
    { "label": "Witness + Statement", "note": "private secret w + public input x" },
    { "label": "Circuit Trace", "note": "compile rule into constraints" },
    { "label": "Prover", "note": "heavy CPU/GPU work (ms to s)" },
    { "label": "Compact Proof", "note": "bytes to KB over network" },
    { "label": "Verifier", "note": "stateless check in a few ms" }
  ],
  "highlight": ["Prover", "Verifier"],
  "caption": "Proving pays the heavy compute cost once where the secret lives; verification stays fast and stateless anywhere the result is consumed."
}
\`\`\`

## SNARKs versus STARKs in production

Production teams usually choose between two families: **SNARKs** (Succinct Non-Interactive Arguments of Knowledge, such as Groth16 and PLONK) and **STARKs** (Scalable Transparent Arguments of Knowledge). The choice is an engineering trade between proof bytes, setup assumptions, and quantum resilience.

Trusted setups deserve special scrutiny in design reviews. A Groth16 circuit-specific ceremony produces proving and verifying keys from random "toxic waste": if any single participant in a multi-party ceremony deletes their randomness honestly, nobody can forge proofs, yet modifying even one constraint in the circuit requires re-running the ceremony. Universal SNARKs like PLONK run one ceremony reusable across many circuits, while STARKs eliminate ceremonies altogether by relying purely on public hash randomness.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Property",
    "SNARKs (Groth16, PLONK)",
    "STARKs (FRI-based)"
  ],
  "rows": [
    [
      "Typical proof size",
      "~200 bytes to ~1 KB",
      "~40 KB to ~200 KB"
    ],
    [
      "Setup requirement",
      "Circuit-specific or universal trusted setup (MPC ceremony)",
      "Transparent (public randomness only, no toxic waste)"
    ],
    [
      "Verification time",
      "Constant, ~1 to 5 ms",
      "Polylogarithmic, ~5 to 20 ms"
    ],
    [
      "Post-quantum security",
      "No (pairing-based elliptic curves)",
      "Yes (collision-resistant hash functions)"
    ],
    [
      "Common production pattern",
      "Bandwidth-tight headers, mobile proofs, final outer wrapper",
      "High-throughput batch proving, zkVMs, recursive rollups"
    ]
  ],
  "highlightCols": [
    "SNARKs (Groth16, PLONK)",
    "STARKs (FRI-based)"
  ],
  "caption": "Many production rollups combine both: prove thousands of transactions fast in a transparent STARK, then wrap the final proof inside a tiny SNARK for cheap verification."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "id": "zk-recursive-wrap-tradeoff",
  "kind": "predict",
  "prompt": "A rollup needs high-throughput transparent batch proving for 10,000 transactions, yet Layer 1 verification caps each submitted proof at 1 KB. Which architecture solves both?",
  "options": [
    {
      "label": "Submit raw STARK proofs uncompressed to L1",
      "feedback": "Raw FRI-based STARK proofs typically run 40 KB to 200 KB, far exceeding a 1 KB on-chain verification limit."
    },
    {
      "label": "Prove batches in a STARK, then wrap the root in one tiny SNARK",
      "correct": true,
      "feedback": "Right. Proving the large batch with a STARK exploits fast transparent proving, and wrapping the STARK verifier inside a final SNARK shrinks the L1 payload to ~200 bytes to 1 KB."
    },
    {
      "label": "Re-run every transaction sequentially on L1 validators after Groth16 checking",
      "feedback": "Re-executing every transaction on L1 throws away the entire compression benefit of a zkRollup."
    }
  ]
}
\`\`\`

## Where ZKPs earn their complexity

Never reach for a ZKP when ordinary TLS, blind signatures, or access control already solves the threat model. ZKPs justify circuit engineering and auditing costs in four concrete niches: **private identity and age checks** (proving a government-signed attribute without exposing the record or creating cross-site tracking IDs), **proof of solvency** (proving an exchange's Merkle-sum liabilities stay below on-chain assets without leaking customer balances), **zkRollup batch compression** (replacing thousands of re-executed transactions with one succinct validity proof), and **verifiable offloaded computation** (checking that an untrusted cloud worker ran the exact approved algorithm on committed inputs).

\`\`\`cswidget
{
  "type": "check",
  "id": "zk-snark-stark-classify",
  "kind": "classify",
  "prompt": "Match each engineering trade to the ZKP family it describes.",
  "buckets": [
    "SNARKs",
    "STARKs"
  ],
  "items": [
    {
      "label": "Produces ~200-byte proofs suitable for tight HTTP headers",
      "bucket": "SNARKs",
      "feedback": "Pairing-based SNARKs like Groth16 yield constant ~200-byte proofs, far smaller than hash-based STARK proofs."
    },
    {
      "label": "Requires no trusted setup ceremony or toxic waste disposal",
      "bucket": "STARKs",
      "feedback": "STARKs are transparent, relying solely on publicly verifiable randomness and hash functions."
    },
    {
      "label": "Resists quantum attacks because security rests on hash functions",
      "bucket": "STARKs",
      "feedback": "Hash-based FRI commitments avoid elliptic-curve discrete log assumptions broken by Shor's algorithm."
    },
    {
      "label": "Uses a circuit-specific or universal MPC ceremony for setup",
      "bucket": "SNARKs",
      "feedback": "Groth16 requires a per-circuit ceremony and PLONK requires a universal structured reference string."
    }
  ]
}
\`\`\`

**Sources:** [Goldwasser-Micali-Rackoff 1989](https://epubs.siam.org/doi/10.1137/0218012) · [Groth16, IACR ePrint 2016/260](https://eprint.iacr.org/2016/260) · [STARKs, IACR ePrint 2018/046](https://eprint.iacr.org/2018/046)
`.trim()

const blindSignaturesPrivacyTokensTeach = `
## Breaking the link between who you are and what you do

Conventional API authentication ties every action to an identity: you sign in, receive a session cookie or JWT, and present it on every call. That stops abuse, yet it also lets the backend build a complete behavioral log of every page you fetched or telemetry event you sent. Privacy-enhancing cryptography decouples **eligibility** (proving you are human, a paid subscriber, or an enrolled device) from **linkability** (recognizing the same user across requests).

Three production protocols cover the core separation boundaries: **Blind Signatures (Privacy Pass)** decouple token issuance from redemption, **Oblivious HTTP (OHTTP)** decouples client IP address from request payload, and **Private Set Intersection (PSI)** checks set membership without uploading raw lists.

## Blind signatures and Privacy Pass tokens

In an RSA Blind Signature scheme (standardized in Privacy Pass, RFC 9576 and RFC 9578), a client picks a random token \`t\`, multiplies its hash by a random blinding factor \`r^e mod N\`, and asks an **Issuer** to sign the blinded value after passing an attestation check (such as a device integrity check or CAPTCHA). The Issuer signs without ever seeing \`t\`. The client divides out \`r\` locally to obtain a valid signature on \`t\`, then later redeems \`(t, sig)\` at an **Origin**.

\`\`\`cswidget
{
  "type": "check",
  "id": "blind-sig-unlinkability",
  "kind": "predict",
  "prompt": "After passing an attestation check, a client receives a Privacy Pass blind signature and redeems the unblinded token an hour later. Why can the Issuer and Origin not link issuance to redemption even if they merge their logs?",
  "options": [
    {
      "label": "The client encrypts the token with a key the Origin never sees",
      "feedback": "The Origin must read the plaintext token t and verify the Issuer's signature over it, so encryption is not what prevents correlation."
    },
    {
      "label": "The Issuer signed a blinded value and never observed the final token",
      "correct": true,
      "feedback": "Right. Because the random blinding factor r masks the token during signing and is stripped locally before redemption, the Issuer's issuance log and the Origin's redemption log share no linkable identifier."
    },
    {
      "label": "Privacy Pass requires rotating the Issuer's RSA signing keypair after each token request",
      "feedback": "Rotating keys per user would actually break unlinkability by turning each public key into a unique tracking tag. Issuers intentionally keep one key across a large anonymity set."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Privacy Pass blind issuance and unlinkable redemption",
  "actors": [
    { "id": "client", "label": "Client" },
    { "id": "issuer", "label": "Token Issuer" },
    { "id": "origin", "label": "Origin API" }
  ],
  "toggles": [
    {
      "id": "collude",
      "label": "Issuer and Origin merge logs",
      "description": "Both servers share all recorded transcripts to try linking the user"
    }
  ],
  "steps": [
    {
      "from": "client",
      "label": "Pick random token t and secret blind factor r",
      "kind": "note",
      "status": "ok",
      "state": { "client": "t, r", "issuer_log": "empty", "origin_log": "empty" }
    },
    {
      "from": "client",
      "to": "issuer",
      "label": "Attestation + blinded_t = H(t) * r^e",
      "kind": "request",
      "status": "ok",
      "state": { "issuer_log": "user=alice, blinded_t" }
    },
    {
      "from": "issuer",
      "to": "client",
      "label": "blind_sig = (blinded_t)^d",
      "kind": "response",
      "status": "ok"
    },
    {
      "from": "client",
      "label": "Unblind locally: sig = blind_sig / r",
      "kind": "note",
      "status": "ok",
      "state": { "client": "(t, sig) ready" }
    },
    {
      "from": "client",
      "to": "origin",
      "label": "Redeem (t, sig) for protected API call",
      "kind": "request",
      "status": "ok",
      "state": { "origin_log": "spent: t (valid sig)" }
    },
    {
      "from": "origin",
      "to": "client",
      "label": "200 OK (t stored in nullifier set to block replay)",
      "kind": "response",
      "status": "ok",
      "when": "!collude"
    },
    {
      "from": "issuer",
      "to": "origin",
      "label": "Compare logs: blinded_t cannot match t without secret r",
      "kind": "event",
      "status": "error",
      "when": "collude",
      "state": { "linkability": "0 bits leaked (algebraically uniform)" }
    }
  ],
  "caption": "Even if Issuer and Origin collude, the random blinding factor r makes every valid token equally likely to have come from any issuance under the same key."
}
\`\`\`

To stop a client from replaying the same unblinded token twice, the Origin stores every redeemed token \`t\` in a spent-token set until the Issuer's key expires. Notice also an operational trap: an Issuer must serve a large population under the same signing key, because issuing per-cohort keys shrinks the anonymity set into a tracking tag.

## Oblivious HTTP splits IP address from payload

Blind tokens hide account identity, yet the Origin still sees the client's **IP address** at the TCP layer. **Oblivious HTTP (OHTTP, RFC 9458)** closes that network leak by splitting the request path across two independently operated hops: an **Oblivious Relay** (which terminates TLS from the client and sees the client IP, but receives only an HPKE-encrypted HTTP blob) and an **Oblivious Gateway** (which decrypts the HTTP request and sees the payload, but only sees the Relay's IP). Privacy holds as long as the Relay and Gateway do not collude, which is why production deployments run the Relay on a separate legal entity (such as Fastly or Cloudflare fronting Apple or Mozilla telemetry).

## Private Set Intersection matches without uploading raw data

When a client needs to learn which items in its local list appear in a server's database, such as checking saved passwords against a breach corpus or finding which address-book contacts already use a messenger, uploading raw lists exposes every non-matching entry. **Private Set Intersection (PSI)** protocols (often built on oblivious pseudorandom functions, OPRFs) let both sides learn only the intersection. The client blinds each local item, the server evaluates a keyed PRF \`H(x)^k\` over the blinded values without seeing \`x\`, and the client unblinds the result to compare against the server's hashed set or bloom filter.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Protocol",
    "What stays hidden",
    "Core trust assumption",
    "Production uses"
  ],
  "rows": [
    [
      "Privacy Pass (RFC 9576/9578)",
      "Link between user attestation and API redemption",
      "Large anonymity set per key; spent-token replay store",
      "Anti-abuse without cookies or CAPTCHAs (Cloudflare, Apple PAT)"
    ],
    [
      "Oblivious HTTP (RFC 9458)",
      "Link between client IP address and HTTP payload",
      "Relay and Gateway operators do not collude",
      "Private DNS, telemetry ingestion, AI prompt relays"
    ],
    [
      "Private Set Intersection (PSI)",
      "All elements outside the client-server intersection",
      "Server cannot brute-force low-entropy blinded items offline",
      "Password breach checks, private contact discovery, ad attribution"
    ]
  ],
  "highlightCols": [
    "What stays hidden"
  ],
  "caption": "Production privacy architectures compose these layers: Privacy Pass blocks bots, OHTTP hides client IP, and PSI compares lists without raw uploads."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "id": "privacy-primitives-classify",
  "kind": "classify",
  "prompt": "Assign each requirement or mechanism to the privacy protocol built for it.",
  "buckets": [
    "Privacy Pass",
    "Oblivious HTTP (OHTTP)",
    "Private Set Intersection"
  ],
  "items": [
    {
      "label": "Proving humanity to an API without tracking cookies",
      "bucket": "Privacy Pass",
      "feedback": "Blind tokens transfer one-time human attestation without carrying a persistent cookie."
    },
    {
      "label": "Separating client IP visibility from encrypted HTTP payload visibility",
      "bucket": "Oblivious HTTP (OHTTP)",
      "feedback": "The Relay sees only the IP while the Gateway decrypts only the HPKE-wrapped HTTP request."
    },
    {
      "label": "Matching address-book hashes without exposing non-matching contacts",
      "bucket": "Private Set Intersection",
      "feedback": "PSI reveals only elements present in both sets while hiding unmatched entries."
    },
    {
      "label": "Tracking redeemed token IDs to prevent double spending",
      "bucket": "Privacy Pass",
      "feedback": "Origins record each spent token until key rotation so one blind signature cannot be replayed."
    },
    {
      "label": "Relying on non-collusion between two independent service operators",
      "bucket": "Oblivious HTTP (OHTTP)",
      "feedback": "If the Relay and Gateway merge logs with timing data, IP and payload can be re-linked."
    },
    {
      "label": "Evaluating a server-keyed OPRF over client-blinded local entries",
      "bucket": "Private Set Intersection",
      "feedback": "Blinded OPRF evaluation prevents the server from seeing the client's raw query items."
    }
  ]
}
\`\`\`

**Sources:** [RFC 9576, Privacy Pass Architecture](https://www.rfc-editor.org/rfc/rfc9576.html) · [RFC 9578, Privacy Pass Issuance](https://www.rfc-editor.org/rfc/rfc9578.html) · [RFC 9458, Oblivious HTTP](https://www.rfc-editor.org/rfc/rfc9458.html)
`.trim()

const confidentialComputingTeesTeach = `
## Closing the data-in-use gap

TLS protects **data in transit** and KMS envelope encryption protects **data at rest**, yet the moment an application decrypts a record to process it, plaintext sits in host RAM. On a standard cloud server, anyone with root access on the host OS, a compromised hypervisor, or physical access to memory chips can dump process memory and steal both the data and the decryption keys.

**Confidential computing** closes this data-in-use gap using a hardware-enforced Trusted Execution Environment (TEE). The CPU or hypervisor isolates an enclave's memory pages, encrypts DRAM with hardware-managed keys, and blocks the host OS and cloud operator from inspecting registers or memory inside the boundary.

## Enclave models: Nitro Enclaves, TDX, SEV-SNP, and PCC

Production TEEs fall into two main shapes. **Process or VM enclaves** like **AWS Nitro Enclaves** carve isolated CPU cores and RAM off an EC2 host with zero persistent disk, zero SSH, and zero external network, leaving only a local \`vsock\` channel to the untrusted parent host. **Confidential VMs** like **Intel TDX** and **AMD SEV-SNP** encrypt an entire guest VM's memory at the silicon memory controller so unmodified Linux workloads run inside a hardware trust boundary. **Apple Private Cloud Compute (PCC)** extends the same principle to custom Apple silicon racks with published binary transparency logs so external researchers can audit the exact inference code running in the cloud.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Platform",
    "Isolation boundary",
    "Host / operator visibility",
    "Operational tradeoff"
  ],
  "rows": [
    [
      "AWS Nitro Enclaves",
      "Isolated sibling VM carved from EC2 host",
      "Parent host sees only encrypted vsock traffic",
      "No disk or direct network; requires vsock proxy and minimal image"
    ],
    [
      "Intel TDX / AMD SEV-SNP",
      "Hardware-encrypted full Confidential VM",
      "Hypervisor cannot read guest RAM or registers",
      "Easier lift-and-shift, larger trusted computing base (full guest OS)"
    ],
    [
      "Apple Private Cloud Compute",
      "Custom Apple silicon nodes + stateless OS",
      "No persistent storage, no remote shell, verifiable build logs",
      "Vertically integrated hardware stack; strongest auditability"
    ]
  ],
  "highlightCols": [
    "Isolation boundary"
  ],
  "caption": "Smaller enclaves shrink the trusted computing base (TCB) at the cost of extra plumbing; Confidential VMs simplify deployment while pulling a full OS into the trust boundary."
}
\`\`\`

## Remote attestation turns code identity into key access

Hardware isolation alone proves nothing to a remote caller or KMS: how does KMS know it is talking to your audited binary inside a genuine enclave rather than a modified copy running on an attacker's laptop? **Remote attestation** (modeled in RFC 9334, RATS) binds cryptographic identity to exact boot measurements.

During boot, the hardware hashes the enclave image and configuration into tamper-proof registers (such as PCR0 in Nitro or MRTD in TDX). The enclave generates an ephemeral asymmetric keypair inside isolated memory and asks the hardware root of trust to sign an **attestation quote** containing both the boot measurement hashes, the enclave's public key, and a fresh verifier nonce.

\`\`\`cswidget
{
  "type": "check",
  "id": "tee-attestation-binding",
  "kind": "predict",
  "prompt": "An untrusted parent EC2 host proxies encrypted customer data into a Nitro Enclave. What must KMS verify inside the hardware-signed attestation document before releasing the decryption key?",
  "options": [
    {
      "label": "The parent EC2 instance's IAM role and VPC security group",
      "feedback": "An attacker who gains root on the parent host already inherits its IAM role and VPC position. Relying only on host IAM lets a rogue enclave binary request the key."
    },
    {
      "label": "That the expected image hash and enclave public key are signed by hardware",
      "correct": true,
      "feedback": "Right. Checking the hardware-signed image measurement (PCR0) proves the exact audited code is running, and encrypting the DEK directly to the attested enclave public key ensures the untrusted parent host can never read the released key."
    },
    {
      "label": "That the enclave's private key matches a static certificate preloaded into the parent host's filesystem",
      "feedback": "A static key stored on the parent host could be extracted by a root attacker. Enclave keypairs must be generated ephemerally inside enclave RAM and bound into the signed quote."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Remote attestation and KMS key release",
  "stages": [
    { "label": "Boot & Measure", "note": "hardware hashes image into PCR/MRTD" },
    { "label": "Signed Quote", "note": "root of trust signs PCR + enclave pubkey" },
    { "label": "KMS Policy Check", "note": "verifies signature, PCR allowlist, nonce" },
    { "label": "Wrapped DEK", "note": "KMS encrypts DEK to enclave pubkey" },
    { "label": "Decrypt in RAM", "note": "only enclave privkey unwraps DEK" }
  ],
  "highlight": ["KMS Policy Check", "Wrapped DEK"],
  "caption": "Because KMS re-encrypts the data key under the enclave's attested public key, the untrusted host forwards bytes it can never decrypt."
}
\`\`\`

## Side channels, rollback, and layered defense

TEEs shrink the trusted computing base, yet they are never magic armor. First, **microarchitectural side channels** (cache timing, speculative execution, memory-access page faults) can leak secrets if code branches or indexes tables on secret bytes; cryptographic routines inside enclaves must remain constant-time. Second, because enclaves are stateless and rely on an untrusted host for storage, an attacker can mount a **rollback attack** by feeding an older valid encrypted disk snapshot back to the enclave to reset rate limits or replay spent states. Defending against rollback requires monotonic hardware counters or an external consensus log. Third, you still need TLS termination inside the enclave (not on the parent host) and authenticated encryption for every byte leaving enclave RAM.

\`\`\`cswidget
{
  "type": "check",
  "id": "tee-guarantees-limits-classify",
  "kind": "classify",
  "prompt": "Separate threats blocked by a TEE plus remote attestation from threats that still need outside defenses.",
  "buckets": [
    "Defended by TEE + Attestation",
    "Needs additional defenses"
  ],
  "items": [
    {
      "label": "Host OS root user dumping enclave process memory",
      "bucket": "Defended by TEE + Attestation",
      "feedback": "Hardware memory encryption and page-table isolation block the host OS from reading enclave RAM."
    },
    {
      "label": "Replaying an older encrypted snapshot of the database",
      "bucket": "Needs additional defenses",
      "feedback": "Stateless enclaves cannot detect disk rollback without monotonic counters or external state commitments."
    },
    {
      "label": "Swapping in a tampered binary to extract KMS keys",
      "bucket": "Defended by TEE + Attestation",
      "feedback": "A modified binary changes the measured PCR/MRTD digest, so KMS refuses to release keys."
    },
    {
      "label": "Secret-dependent branch timing and cache-line leaks",
      "bucket": "Needs additional defenses",
      "feedback": "Side channels observe microarchitectural timing outside encrypted RAM, requiring constant-time code."
    },
    {
      "label": "Physical DRAM bus probing on the server motherboard",
      "bucket": "Defended by TEE + Attestation",
      "feedback": "CPU memory encryption protects data traversing physical RAM channels."
    }
  ]
}
\`\`\`

**Sources:** [AWS Nitro Enclaves User Guide](https://docs.aws.amazon.com/enclaves/latest/user/nitro-enclave.html) · [RFC 9334, RATS Architecture](https://www.rfc-editor.org/rfc/rfc9334.html) · [Apple Private Cloud Compute](https://security.apple.com/blog/private-cloud-compute/)
`.trim()

const postQuantumThreatStandardsTeach = `
## Harvest-Now-Decrypt-Later sets the real deadline

Many engineering teams dismiss post-quantum cryptography (PQC) because a cryptographically relevant quantum computer (CRQC) does not exist today. That reasoning fails for confidentiality. Under the **Harvest-Now-Decrypt-Later (HNDL)** threat model, an adversary records encrypted TLS traffic or backups today and stores them cheaply until a future quantum computer breaks the key exchange.

If your data must remain confidential for \`Y\` years and migrating your systems takes \`M\` years, your real deadline arrives when \`M + Y\` exceeds the arrival of a CRQC. By contrast, **digital signatures** authenticating live requests or short-lived tokens cannot be forged retroactively in the past; they only need PQC before a quantum attacker can forge signatures in real time (except long-lived root certificates and firmware roots pinned in hardware for decades).

\`\`\`cswidget
{
  "type": "check",
  "id": "hndl-priority-check",
  "kind": "predict",
  "prompt": "A hospital system can fund only one post-quantum migration project this year. Which workload faces the most urgent risk from Harvest-Now-Decrypt-Later?",
  "options": [
    {
      "label": "Short-lived 10-minute JWTs signed with ECDSA P-256",
      "feedback": "Recording a 10-minute authentication token today does not help a future quantum attacker forge a live session years after the token expired."
    },
    {
      "label": "External TLS key exchange carrying 25-year patient records",
      "correct": true,
      "feedback": "Right. Recorded TLS key exchanges using classical ECDH can be decrypted retroactively once a CRQC exists, exposing medical records that must stay private for decades."
    },
    {
      "label": "Internal object storage buckets already encrypted at rest with AES-256-GCM",
      "feedback": "AES-256 retains 128 bits of post-quantum security even against Grover's algorithm, so symmetric storage encryption is not the urgent quantum gap."
    }
  ]
}
\`\`\`

## Shor breaks public-key math; Grover halves symmetric bits

Quantum threats split cleanly along algorithm families. **Shor's algorithm** solves integer factorization and discrete logarithms in polynomial time, completely breaking **RSA**, **Diffie-Hellman (DH/ECDH/X25519)**, **ECDSA**, and **Ed25519** regardless of practical key length.

**Grover's algorithm** provides only a quadratic speedup for unstructured search, effectively halving the bit security of symmetric ciphers and hash preimages. That means **AES-128** drops toward 64-bit effective search strength (too thin for high-assurance long-term data), while **AES-256** and **SHA-256 / SHA-384** retain strong post-quantum margins and do **not** need exotic replacements.

## NIST 2024 standards: ML-KEM, ML-DSA, and SLH-DSA

In August 2024, NIST finalized the first three production post-quantum Federal Information Processing Standards:

- **ML-KEM (FIPS 203, derived from CRYSTALS-Kyber):** Lattice-based Key Encapsulation Mechanism replacing ECDH/RSA key establishment. Fast key generation and encapsulation, moderate key sizes.
- **ML-DSA (FIPS 204, derived from CRYSTALS-Dilithium):** Lattice-based digital signature replacing ECDSA/Ed25519/RSA signing for certificates, JWTs, and APIs.
- **SLH-DSA (FIPS 205, derived from SPHINCS+):** Stateless hash-based signature built purely on hash assumptions. Tiny public keys, slow signing, and large signatures, making it a conservative backup for firmware and root CAs if lattice assumptions ever weaken.

\`\`\`cswidget
{
  "type": "check",
  "id": "pqc-slh-dsa-fit",
  "kind": "predict",
  "prompt": "Why did NIST standardize hash-based SLH-DSA (FIPS 205) alongside lattice-based ML-DSA (FIPS 204), even though SLH-DSA has much larger signatures and slower signing?",
  "options": [
    {
      "label": "SLH-DSA runs faster for high-RPS TLS edges",
      "feedback": "SLH-DSA is far slower to sign and produces ~8 KB signatures, making it a poor fit for high-RPS TLS handshakes."
    },
    {
      "label": "It hedges security purely on hashes if lattice math breaks",
      "correct": true,
      "feedback": "Right. Keeping a stateless hash-based signature standard gives offline root CAs and firmware signers a conservative fallback that does not depend on lattice assumptions."
    },
    {
      "label": "ML-DSA cannot authenticate X.509 certificates or JWTs without an RSA wrapper",
      "feedback": "ML-DSA is a full general-purpose digital signature standard designed to replace RSA and ECDSA directly across certificates and tokens."
    }
  ]
}
\`\`\`

## Byte budgets, TLS handshakes, and packet fragmentation

Unlike classical elliptic curves, PQC keys and signatures consume kilobytes instead of dozens of bytes. That directly hits real networks.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Algorithm",
    "Role",
    "Public key",
    "Ciphertext / Sig",
    "Production network impact"
  ],
  "rows": [
    [
      "X25519 (classical)",
      "Key exchange",
      "32 B",
      "32 B",
      "Fits effortlessly inside one 1,500 B Ethernet MTU"
    ],
    [
      "ML-KEM-768 (FIPS 203)",
      "Key encapsulation",
      "1,184 B",
      "1,088 B",
      "Hybrid ClientHello spans ~1.5 KB; triggers multi-packet TCP/QUIC flights"
    ],
    [
      "Ed25519 (classical)",
      "Signature",
      "32 B",
      "64 B",
      "Negligible overhead in JWTs and certificate chains"
    ],
    [
      "ML-DSA-65 (FIPS 204)",
      "Signature",
      "1,952 B",
      "3,309 B",
      "3-cert TLS chain grows by ~15 KB; stresses initial congestion window"
    ],
    [
      "SLH-DSA-128s (FIPS 205)",
      "Hash signature",
      "32 B",
      "7,856 B",
      "Too large for high-RPS handshakes; ideal for offline firmware roots"
    ]
  ],
  "highlightCols": [
    "Public key",
    "Ciphertext / Sig"
  ],
  "caption": "PQC compute is often as fast as or faster than RSA, so the primary production bottleneck is wire size: ClientHello fragmentation, larger TLS cert chains, and buggy middleboxes."
}
\`\`\`

A hybrid \`X25519 + ML-KEM-768\` TLS 1.3 \`ClientHello\` crosses the classic 1,460-byte TCP MSS boundary, splitting into two packets. Most modern stacks handle multi-packet handshakes cleanly, yet legacy firewalls and DPI appliances sometimes drop fragmented \`ClientHello\` records, causing silent connection stalls known as middlebox blackholing. Testing middlebox tolerance via canary rollouts, monitoring handshake-timeout deltas by network ASN, and enabling TLS certificate compression (RFC 8879) are mandatory engineering steps before flipping defaults globally. Keep in mind that migrating key exchange protects traffic confidentiality first, while certificate-chain signatures can follow once edge proxies and clients handle multi-kilobyte chains cleanly.

\`\`\`cswidget
{
  "type": "calc",
  "title": "PQC TLS Handshake Byte & Packet Overhead",
  "predictPrompt": {
    "question": "Starting from Hybrid X25519+ML-KEM-768 with 2 ML-DSA-65 certificates (~13.5 KB, 92% of TCP IW10), you add a 3rd cross-signed intermediate ML-DSA-65 cert. What happens to the initial handshake flight?",
    "options": [
      "It still fits comfortably inside the 10-packet TCP initial window",
      "It jumps to ~18.7 KB (13 packets, 128% of IW10), forcing an extra round trip",
      "TLS automatically trims ML-DSA signatures to 1,460 bytes per packet"
    ]
  },
  "workedExample": "At the initial settings (Hybrid X25519+ML-KEM-768, ML-DSA-65, and a 2-certificate chain), the handshake carries 13.46 KB across 10 TCP packets, consuming 92% of a typical 14.6 KB initial congestion window (IW10). Slide the certificate chain from 2 to 3 certs and total bytes jump to 18.72 KB (13 packets, 128% of IW10), stalling the handshake for an extra RTT. Now switch signatures back to ECDSA P-256 while keeping hybrid ML-KEM-768: overhead drops to 3.19 KB (22% of IW10), showing why teams migrate key exchange first.",
  "inputs": [
    {
      "kind": "select",
      "id": "kem_bytes",
      "label": "Key exchange (public key + ciphertext)",
      "options": [
        { "label": "X25519 only (64 B)", "value": 64 },
        { "label": "Hybrid X25519+ML-KEM-768 (2336 B)", "value": 2336 },
        { "label": "ML-KEM-1024 (3136 B)", "value": 3136 }
      ],
      "initial": 1
    },
    {
      "kind": "select",
      "id": "sig_bytes",
      "label": "Certificate signature + pubkey per cert",
      "options": [
        { "label": "ECDSA P-256 (128 B)", "value": 128 },
        { "label": "ML-DSA-65 (5261 B)", "value": 5261 },
        { "label": "SLH-DSA-128s (7888 B)", "value": 7888 }
      ],
      "initial": 1
    },
    {
      "kind": "slider",
      "id": "chain_certs",
      "label": "Certificates in TLS chain",
      "min": 1,
      "max": 4,
      "scale": "linear",
      "step": 1,
      "initial": 2,
      "unit": "certs"
    }
  ],
  "outputs": [
    {
      "id": "handshake_bytes",
      "label": "Total handshake crypto + framing",
      "expr": "kem_bytes + sig_bytes * chain_certs + 600",
      "format": "bytes"
    },
    {
      "id": "tcp_packets",
      "label": "TCP segments (1,460 B MSS)",
      "expr": "ceil(handshake_bytes / 1460)",
      "format": "number",
      "unit": "packets"
    },
    {
      "id": "iw10_ratio",
      "label": "Share of TCP IW10 window (14.6 KB)",
      "expr": "round(handshake_bytes / 14600 * 100) / 100",
      "format": "percent"
    }
  ],
  "caption": "Post-quantum handshake latency is driven by wire bytes, not CPU cycles. Compare hybrid KEM plus ECDSA certs against full ML-DSA or SLH-DSA chains across the 14.6 KB TCP IW10 cliff."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "id": "quantum-impact-classify",
  "kind": "classify",
  "prompt": "Classify each algorithm by how quantum computing affects it.",
  "buckets": [
    "Broken by Shor",
    "Use 256-bit (Grover)",
    "NIST 2024 PQC standard"
  ],
  "items": [
    {
      "label": "RSA-2048 and X25519 key exchange",
      "bucket": "Broken by Shor",
      "feedback": "Shor's algorithm breaks factoring and elliptic-curve discrete logarithms in polynomial time."
    },
    {
      "label": "AES symmetric encryption and SHA hashing",
      "bucket": "Use 256-bit (Grover)",
      "feedback": "Grover's quadratic speedup halves effective key search security, so AES-256 and SHA-256/384 stay strong."
    },
    {
      "label": "ML-KEM (FIPS 203)",
      "bucket": "NIST 2024 PQC standard",
      "feedback": "ML-KEM is NIST's primary lattice-based key encapsulation standard replacing ECDH."
    },
    {
      "label": "ECDSA and Ed25519 signatures",
      "bucket": "Broken by Shor",
      "feedback": "Elliptic-curve signature schemes rely on the discrete logarithm problem, broken by Shor's algorithm."
    },
    {
      "label": "ML-DSA (FIPS 204)",
      "bucket": "NIST 2024 PQC standard",
      "feedback": "ML-DSA is NIST's lattice-based digital signature standard."
    },
    {
      "label": "SLH-DSA (FIPS 205)",
      "bucket": "NIST 2024 PQC standard",
      "feedback": "SLH-DSA is NIST's stateless hash-based signature standard with conservative security assumptions."
    }
  ]
}
\`\`\`

**Sources:** [NIST FIPS 203, ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) · [NIST FIPS 204, ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) · [NIST FIPS 205, SLH-DSA](https://csrc.nist.gov/pubs/fips/205/final)
`.trim()

const hybridPqcCryptoAgilityTeach = `
## Why production ships hybrid schemes first

Switching straight from battle-tested elliptic curves to brand-new lattice cryptography trades one risk for another: classical math faces a future quantum threat, while newer post-quantum implementations and parameter sets have far fewer decades of cryptanalysis behind them. Remember SIKE, an isogeny-based NIST candidate broken on a single classical CPU in 2022.

Production systems resolve this by shipping **hybrid schemes** that combine a classical algorithm and a post-quantum algorithm into one shared secret through a transcript-bound key derivation function (KDF). Security follows an OR guarantee: the session stays confidential as long as **at least one** of the two components remains unbroken.

\`\`\`cswidget
{
  "type": "check",
  "id": "hybrid-combiner-guarantee",
  "kind": "predict",
  "prompt": "A platform deploys X25519MLKEM768 hybrid key exchange. Suppose a new classical attack later breaks ML-KEM-768 completely while X25519 remains secure. What happens to recorded sessions?",
  "options": [
    {
      "label": "All recorded sessions can be decrypted immediately",
      "feedback": "That would happen only under a pure ML-KEM deployment. Combining both shared secrets in a KDF means breaking one algorithm does not expose the derived session key."
    },
    {
      "label": "Sessions remain confidential because X25519 still protects the KDF",
      "correct": true,
      "feedback": "Right. A properly constructed hybrid combiner feeds both the X25519 shared secret and the ML-KEM shared secret (plus transcript context) into the KDF, so breaking either half alone still leaves the session key protected by the other."
    },
    {
      "label": "Active TLS connections automatically fail closed and rotate to AES-128",
      "feedback": "Protocol clients cannot detect an offline cryptanalytic paper automatically, and downgrading symmetric ciphers to AES-128 would weaken security rather than protect recorded traffic."
    }
  ]
}
\`\`\`

## Hybrid key exchange in TLS 1.3, Signal, and iMessage

Major protocols already run hybrids at planetary scale. Browsers and CDNs negotiate **X25519MLKEM768** in TLS 1.3 (concatenating X25519 and ML-KEM-768 shares into the TLS key schedule). **Signal's PQXDH** adds an ML-KEM-1024 prekey alongside classical X25519 Diffie-Hellman so initial messaging sessions resist Harvest-Now-Decrypt-Later. **Apple iMessage PQ3** goes a step further by periodically ratcheting fresh ML-KEM keys mid-conversation, pairing post-quantum confidentiality with post-compromise recovery.

Notice the combiner detail that separates a sound hybrid from a subtle bug: simply XORing two shared secrets without binding the public keys and ciphertexts into a KDF transcript can allow active ciphertext-malleability attacks when one component weakens. Always feed both shared secrets plus the exact ciphertexts and protocol labels into a domain-separated KDF (such as HKDF or SHA-3 KMAC).

## Designing crypto-agile envelopes and registries

**Crypto agility** is the ability to swap algorithms, key lengths, or protocols across a running fleet without rewriting data formats or breaking live clients. Most migration pain comes from implicit assumptions: hardcoded cipher constants, unversioned binary blobs, and fixed-width database columns (like \`BINARY(64)\` for Ed25519 signatures that choke on 3,309-byte ML-DSA signatures).

A crypto-agile envelope carries an explicit \`version\`, \`alg_id\`, and \`key_id\` header, binds that header into AEAD Associated Data (AAD) so attackers cannot tamper with it, stores variable-length key and signature blobs, and maintains a live **cryptographic inventory** (sometimes called a CBOM, or Cryptography Bill of Materials) mapping every service, cert, and storage bucket to the exact algorithms it currently exercises. Without that inventory, an emergency rotation turns into months of grep archaeology.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Hybrid TLS ingress and crypto-agile envelope reader",
  "layout": "tb",
  "reveal": "all",
  "nodes": [
    { "id": "client", "label": "Client (X25519MLKEM768)", "kind": "client" },
    { "id": "edge", "label": "TLS Edge (hybrid KEX)", "kind": "lb" },
    { "id": "reader", "label": "Envelope Reader (parses alg_id)", "kind": "service" },
    { "id": "policy", "label": "Server Algorithm Allowlist", "kind": "service" },
    { "id": "kms", "label": "Key Registry / KMS", "kind": "db" }
  ],
  "edges": [
    { "from": "client", "to": "edge", "kind": "sync", "label": "hybrid handshake" },
    { "from": "edge", "to": "reader", "kind": "sync", "label": "request + envelope" },
    { "from": "reader", "to": "policy", "kind": "sync", "label": "validate alg_id" },
    { "from": "policy", "to": "kms", "kind": "sync", "label": "fetch typed key" }
  ],
  "caption": "The envelope declares which algorithm produced it, while the server-side policy allowlist decides which algorithms are still legal to accept."
}
\`\`\`

## Dual-verify cutovers and preventing downgrade attacks

Agility becomes a vulnerability if a receiver blindly obeys whatever algorithm string arrives in an untrusted packet. That opens **downgrade attacks**, where an active attacker strips \`X25519MLKEM768\` or rewrites an envelope header to force a weaker legacy mode. Guard every migration with strict sequencing:

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Zero-downtime crypto algorithm cutover",
  "stages": [
    { "label": "1. Inventory", "note": "map keys, schemas, MTU limits" },
    { "label": "2. Dual-Verify", "note": "readers accept old + new allowlist" },
    { "label": "3. Flip Writers", "note": "emit new versioned alg_id" },
    { "label": "4. Re-wrap Data", "note": "migrate old stored envelopes" },
    { "label": "5. Retire Old", "note": "remove legacy alg from allowlist" }
  ],
  "highlight": ["2. Dual-Verify", "5. Retire Old"],
  "caption": "Deploy readers that accept the new algorithm before any writer emits it, bind every algorithm ID to key metadata and AAD, and remove retired algorithms from the allowlist once drain hits zero."
}
\`\`\`

Never let an envelope's \`alg_id\` pick an arbitrary key type: pin each \`key_id\` in your key registry to exactly one permitted algorithm, and authenticate the entire handshake transcript (as TLS 1.3 does) so any stripped cipher proposal invalidates the handshake MAC.

\`\`\`cswidget
{
  "type": "check",
  "id": "crypto-agility-antipatterns-classify",
  "kind": "classify",
  "prompt": "Sort each engineering choice by whether it enables safe crypto agility or creates migration and downgrade hazards.",
  "buckets": [
    "Enables safe agility",
    "Creates agility or downgrade hazard"
  ],
  "items": [
    {
      "label": "Binding version, alg_id, and key_id inside AEAD Associated Data",
      "bucket": "Enables safe agility",
      "feedback": "Authenticating envelope headers prevents attackers from mutating algorithm metadata in transit or in storage."
    },
    {
      "label": "Storing signatures in a fixed BINARY(64) database column",
      "bucket": "Creates agility or downgrade hazard",
      "feedback": "Hardcoding Ed25519's 64-byte size blocks migrating to multi-kilobyte ML-DSA signatures without breaking writes."
    },
    {
      "label": "Rolling out dual-verify readers before flipping writers to the new suite",
      "bucket": "Enables safe agility",
      "feedback": "Readers must understand both suites during rollout so zero-downtime migration never drops in-flight messages."
    },
    {
      "label": "Accepting any cipher named in an untrusted header without a server allowlist",
      "bucket": "Creates agility or downgrade hazard",
      "feedback": "Blindly honoring attacker-supplied algorithm strings invites downgrade and key-confusion exploits."
    }
  ]
}
\`\`\`

**Sources:** [IETF TLS Hybrid Key Exchange](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) · [Signal PQXDH Specification](https://signal.org/docs/specifications/pqxdh/) · [Apple iMessage PQ3](https://security.apple.com/blog/imessage-pq3/)
`.trim()

const cryptographicFailureModesTeach = `
## Strong primitives still fail when wired poorly

Real-world cryptographic breaches almost never break AES-256 or SHA-256 math. They exploit **composition failures**: choosing the right primitive and wiring it into a distributed system in a way that violates its security contract. Five failure patterns account for the overwhelming majority of production cryptographic incidents.

## Symmetric traps: nonce reuse and padding oracles

**1. AES-GCM nonce reuse.** AES-GCM is a counter-mode stream cipher paired with a polynomial authenticator (GHASH). It demands that a \`(key, nonce)\` pair is **never** reused. In stateless fleets, teams routinely trigger collisions by resetting a counter to zero on container restart, deriving deterministic nonces from a mutable \`row_id\`, or picking random 96-bit nonces past the birthday bound (~2^32 encryptions per key).

\`\`\`cswidget
{
  "type": "check",
  "id": "gcm-nonce-reuse-impact",
  "kind": "predict",
  "prompt": "A stateless service encrypts user records under a shared AES-256-GCM key using a deterministic nonce hashed from row_id. When a user edits their record and the service re-encrypts it, what does an attacker holding both ciphertexts gain?",
  "options": [
    {
      "label": "Only confirmation that the same row was edited twice",
      "feedback": "Nonce reuse in GCM leaks far more than equality. Reusing the exact keystream breaks both confidentiality and authenticity."
    },
    {
      "label": "The XOR of both plaintexts plus recovery of the GHASH authentication key",
      "correct": true,
      "feedback": "Right. Reusing a (key, nonce) pair in AES-GCM repeats the exact keystream (revealing P1 XOR P2) and exposes a linear equation that lets an attacker recover the GHASH key H and forge arbitrary ciphertexts under that key."
    },
    {
      "label": "Direct recovery of the raw 256-bit AES encryption key via a single subtraction",
      "feedback": "GCM nonce reuse does not directly leak the raw AES block-cipher key, yet it still destroys the system by leaking plaintext XORs and breaking GHASH authenticity completely."
    }
  ]
}
\`\`\`

Fix nonce reuse by rotating keys via per-message KDF subkeys, switching to **XChaCha20-Poly1305** (192-bit random nonces safe to ~2^64 messages), or using **AES-GCM-SIV** (RFC 8452) for nonce-misuse resistance.

**2. ECB mode and unauthenticated CBC padding oracles.** Never use ECB (identical plaintext blocks produce identical ciphertext blocks). Never deploy AES-CBC without an Encrypt-then-MAC layer. Whenever a server decrypts unauthenticated CBC ciphertext and leaks whether PKCS#7 padding was valid, through distinct HTTP status codes (\`400\` vs \`422\`), error strings, or response timing, an attacker can decrypt arbitrary ciphertext one byte at a time in roughly 128 queries per byte without knowing the key. Replace raw CBC with an AEAD cipher (AES-GCM or ChaCha20-Poly1305).

## Asymmetric and token traps: JWT confusion and key reuse

**3. JWT \`alg: none\` and RS256-to-HS256 key confusion.** A JWT header travels inside attacker-controlled input before verification runs. If verification middleware blindly reads \`header.alg\` and forwards a public RSA PEM key into a generic \`verify(token, key)\` function, an attacker can set \`alg: HS256\` and sign a forged admin token using the server's **public** RSA key as the HMAC secret. Fix this by pinning the expected algorithm server-side (ignoring \`header.alg\` for key-type dispatch), binding each \`kid\` to one explicit algorithm, and rejecting \`alg: none\` unconditionally.

**4. Cross-domain key reuse.** Never use the same keypair or symmetric secret for two cryptographic roles, such as signing webhooks and wrapping DEKs with one RSA key, or deriving both encryption and MAC keys from the same raw secret. A decryption oracle or protocol flaw in one domain immediately compromises the other. Enforce strict key separation: distinct key IDs per purpose, or domain-separated subkeys via HKDF (\`info = "vault-wrap-v1"\` vs \`info = "webhook-sign-v1"\`).

## Unauthenticated metadata and protocol downgrades

**5. Context swapping and unauthenticated headers.** Encrypting a payload with AES-GCM authenticates only the ciphertext, not the surrounding JSON envelope or database row columns. If \`tenant_id\`, \`user_id\`, \`key_id\`, and \`alg\` sit outside AEAD Associated Data (AAD), an attacker with storage write access can copy one user's ciphertext into another user's row or tamper with envelope fields.

\`\`\`cswidget
{
  "type": "check",
  "id": "aad-context-swap-check",
  "kind": "predict",
  "prompt": "A vault encrypts every customer's tax PDF under one tenant AES-256-GCM key with fresh random nonces, storing user_id alongside ciphertext without passing user_id as AAD. An attacker copies Alice's ciphertext into Bob's database row. What happens when Bob downloads his file?",
  "options": [
    {
      "label": "AES-GCM rejects the row because the row key changed",
      "feedback": "AES-GCM knows nothing about database columns unless your code explicitly passes them into the AAD parameter during both encrypt and decrypt."
    },
    {
      "label": "The service decrypts Alice's PDF cleanly and serves it to Bob",
      "correct": true,
      "feedback": "Right. Because the ciphertext and nonce are unmodified and the tenant key matches, GCM verification passes. Binding tenant_id, user_id, and field name into AAD makes swapped rows fail authentication immediately."
    },
    {
      "label": "Decryption succeeds but outputs corrupted random bytes due to CBC chaining mismatch",
      "feedback": "GCM is an authenticated counter mode, not CBC, and nothing inside the ciphertext changed, so it outputs Alice's exact readable PDF."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Failure mode",
    "Root mechanism",
    "Exploit impact",
    "Production fix"
  ],
  "rows": [
    [
      "AES-GCM nonce reuse",
      "Counter reset, deterministic ID nonce, or 96-bit birthday collision",
      "Plaintext XOR leak plus GHASH key recovery and forgery",
      "Per-key KDF rotation, XChaCha20-Poly1305 (192-bit), or AES-GCM-SIV"
    ],
    [
      "Unauthenticated CBC oracle",
      "CBC without MAC plus distinct padding vs parse errors or timing",
      "Full byte-by-byte plaintext recovery without the key",
      "Replace with AEAD (AES-GCM / ChaCha20-Poly1305)"
    ],
    [
      "JWT algorithm confusion",
      "Dispatching key verification from untrusted header.alg",
      "Attacker signs forged tokens with public RSA PEM via HS256",
      "Pin allowed algorithm server-side; bind kid to one algorithm"
    ],
    [
      "Cross-domain key reuse",
      "One RSA or symmetric key used for both signing and encryption",
      "Oracle or breach in one flow compromises the other domain",
      "One key per purpose, or HKDF with explicit domain labels"
    ],
    [
      "Unauthenticated metadata",
      "Envelope headers or row IDs omitted from AEAD AAD",
      "Cross-user ciphertext swap or silent downgrade to legacy cipher",
      "Bind version, alg, key_id, tenant_id, and record_id into AAD"
    ]
  ],
  "highlightCols": [
    "Production fix"
  ],
  "caption": "Treat every cryptographic API as a strict state-and-context contract: unique nonces, authenticated encryption, pinned algorithms, separated key domains, and AAD-bound context."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "id": "crypto-failure-fix-classify",
  "kind": "classify",
  "prompt": "Separate controls that eliminate the underlying cryptographic failure from patches that leave the system exploitable.",
  "buckets": [
    "Fixes the root flaw",
    "Still exploitable"
  ],
  "items": [
    {
      "label": "Pin expected JWT algorithm server-side and bind each kid to one key type",
      "bucket": "Fixes the root flaw",
      "feedback": "Ignoring header.alg for key-type dispatch blocks both alg: none and RS256-to-HS256 confusion."
    },
    {
      "label": "Return generic HTTP 400 on bad AES-CBC padding while keeping unauthenticated CBC",
      "bucket": "Still exploitable",
      "feedback": "Response timing differences still expose a padding oracle, and unauthenticated CBC permits silent bit-flipping."
    },
    {
      "label": "Pass tenant_id, user_id, key_id, and alg_id into AEAD Associated Data",
      "bucket": "Fixes the root flaw",
      "feedback": "Any header tamper or cross-row ciphertext copy now fails the AEAD authentication tag."
    },
    {
      "label": "Switch from 96-bit random AES-GCM nonces to XChaCha20-Poly1305 (192-bit nonces)",
      "bucket": "Fixes the root flaw",
      "feedback": "A 192-bit random nonce pushes the birthday collision bound past ~2^64 messages per key."
    },
    {
      "label": "Hash row_id with SHA-256 to build a deterministic 96-bit AES-GCM nonce",
      "bucket": "Still exploitable",
      "feedback": "Updating the same row re-encrypts new plaintext under the identical (key, nonce) pair."
    }
  ]
}
\`\`\`

**Sources:** [NIST SP 800-38D, AES-GCM](https://csrc.nist.gov/pubs/sp/800/38/d/final) · [RFC 8725, JWT Best Current Practices](https://www.rfc-editor.org/rfc/rfc8725.html) · [RFC 9180, HPKE](https://www.rfc-editor.org/rfc/rfc9180.html)
`.trim()

export const level12ModulesPart2: DesignModule[] = [
  {
    id: "sd-l12-m4",
    title: "Threshold Crypto, Privacy & Confidential Computing",
    description:
      "Eliminate single-point root keys with threshold signing and MPC, prove statements without revealing secrets using zero-knowledge systems, decouple identity from usage with blind tokens and OHTTP, and protect data in use inside hardware enclaves.",
    lessons: [
      {
        id: "sd-l12-shamir-threshold-mpc",
        title: "Threshold Signatures, Shamir Sharing & MPC",
        summary:
          "Eliminate single-point root keys by comparing Shamir secret sharing against threshold signatures (FROST, BLS), MPC signing, and proactive share refresh.",
        estimatedMinutes: 14,
        difficulty: "hard",
        skills: ["threshold-signatures", "shamir-secret-sharing", "mpc"],
        teach: {
          markdown: shamirThresholdMpcTeach,
          demoCode: `import secrets

P = 2**61 - 1

def split_secret(secret: int, n: int = 3) -> list[tuple[int, int]]:
    a = secrets.randbelow(P)
    return [(x, (secret + a * x) % P) for x in range(1, n + 1)]

def recover(s1: tuple[int, int], s2: tuple[int, int]) -> int:
    (x1, y1), (x2, y2) = s1, s2
    # Lagrange basis at x=0: L1(0) = -x2 / (x1 - x2), L2(0) = x1 / (x1 - x2)
    dx = (x1 - x2) % P
    l1 = (-x2 * pow(dx, -1, P)) % P
    l2 = (x1 * pow(dx, -1, P)) % P
    return (y1 * l1 + y2 * l2) % P

secret = 987654321012345
shares = split_secret(secret, n=3)
for idx, share in enumerate(shares, 1):
    print(f"Share {idx}: x={share[0]}, y={share[1]}")

for i, j in [(0, 1), (0, 2), (1, 2)]:
    got = recover(shares[i], shares[j])
    print(f"Shares {i + 1}+{j + 1} -> {got} (exact match: {got == secret})")

x1, y1 = shares[0]
fake_secret = 42
fake_slope = ((y1 - fake_secret) * pow(x1, -1, P)) % P
valid_for_fake = (fake_secret + fake_slope * x1) % P == y1
print(f"1 share alone also fits secret={fake_secret}: {valid_for_fake} (0 bits leaked)")`,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-shamir-threshold-mpc-apply",
          prompt:
            "Review the TreasuryGuard custody brief below and specify a 3-of-5 threshold signing architecture covering distributed key generation, per-signer policy checks, proactive share refresh, and disaster recovery.",
          thinkAbout: [
            "Why does Shamir Secret Sharing fail TreasuryGuard's compromise requirement for daily payouts?",
            "How do 5 signers spread across 3 cloud regions and 1 on-prem HSM satisfy both availability and quorum isolation?",
            "What stops a compromised coordinator from tricking honest signers into endorsing a rogue withdrawal?",
          ],
          supplied: {
            label: "TreasuryGuard signing quorum brief",
            body: `**Service profile.** TreasuryGuard operates institutional crypto and wire-settlement custody handling 450 outbound payouts per day with a 99.95% availability SLA and a 250ms signing p99 budget.

**Infrastructure footprint.** The platform spans 3 cloud regions (us-east, eu-west, ap-south) plus 1 on-prem HSM vault in Zurich. Downstream settlement rails expect a single standard Schnorr or Ed25519 signature against a long-lived public key that takes 14 days of partner governance to rotate.

**Security requirements.**
- No single host or cloud region may ever hold the complete private signing key at rest or in memory.
- Outbound payouts must continue automatically if any 1 cloud region or the Zurich HSM is offline.
- Compromising 1 signer node in Q1 and a different signer node in Q3 must not allow an attacker to assemble a signing quorum.`,
          },
          modelAnswerOutline: [
            "**Choice of scheme:** Use a 3-of-5 Threshold Signature Scheme (FROST threshold Schnorr / Ed25519) initialized via Distributed Key Generation (DKG) instead of Shamir Secret Sharing. Shamir reconstruction would assemble the full private key on a combiner host 450 times per day, violating TreasuryGuard's no-single-host-assembly constraint.",
            "**Placement across fault domains:** Place 5 independent signers across separate failure and admin domains: one in us-east, one in eu-west, one in ap-south, one in the Zurich on-prem HSM, and one in a separate cloud account or dedicated enclave cluster. Losing any single region or Zurich still leaves 4 live signers, comfortably meeting the 3-of-5 quorum within the 250ms p99 budget (FROST takes 2 rounds, or 1 online round with preprocessed nonce commitments).",
            "**Independent policy enforcement:** Never trust a central coordinator to validate payouts alone. Each signer receives the raw payout payload plus signed approver MFA assertions, independently verifies destination allowlists and velocity caps, and only then outputs its partial signature. The untrusted aggregator combines 3 partial signatures into one standard signature so partner rails never need a 14-day key-rotation ceremony.",
            "**Proactive share refresh and recovery:** Run monthly zero-sum proactive share refresh rounds across the 5 signers. Refreshing invalidates a share stolen in Q1 before a Q3 compromise occurs while keeping TreasuryGuard's external public verification key unchanged. Keep encrypted, offline disaster-recovery enrollment procedures for replacing a permanently destroyed signer via threshold resharing from the remaining 4 live nodes.",
          ],
          rubric: [
            {
              name: "Key lifecycle and non-assembly",
              weak: "Proposes Shamir Secret Sharing on a combiner server or a single KMS/HSM key, leaving the full key assembled during signing.",
              adequate:
                "Selects threshold signing (FROST or MPC) to avoid key assembly, but omits DKG or leaves signer placement vague.",
              strong:
                "Specifies 3-of-5 FROST/MPC with DKG across distinct regions plus the Zurich HSM, keeping the full key unassembled and preserving the external public key.",
            },
            {
              name: "Quorum policy and latency",
              weak: "Relies on a central coordinator to approve withdrawals while signers blindly sign any digest forwarded to them.",
              adequate:
                "Places policy checks on signers or mentions preprocessed rounds, but does not connect both to the 250ms budget and coordinator threat.",
              strong:
                "Enforces independent policy and MFA verification on every signer before partial signing and uses preprocessed commitments to meet the 250ms p99 SLA.",
            },
            {
              name: "Share refresh and recovery",
              weak: "Ignores the Q1-plus-Q3 mobile adversary requirement or recommends rotating the external public key every quarter.",
              adequate:
                "Mentions periodic key rotation or share refresh without explaining how the public verification key stays unchanged.",
              strong:
                "Schedules proactive zero-sum share refresh so Q1 shares cannot combine with Q3 shares while keeping the external public key stable, plus resharing for lost nodes.",
            },
          ],
        },
        practice: {
          id: "sd-l12-shamir-threshold-mpc-practice",
          prompt:
            "Architect a multi-organization software release signing pipeline where three independent build teams must approve every production artifact, one team's hardware module can be offline for maintenance, and downstream package managers must verify a single standard Ed25519 signature.",
          thinkAbout: [
            "Which threshold ratio allows one offline hardware module while still requiring multi-team approval?",
            "What artifact metadata must each team's signer independently verify before emitting a partial signature?",
            "How do you handle a compromised build team signing key without breaking pinned package-manager trust roots?",
          ],
          modelAnswerOutline: [
            "**Quorum topology:** Use a 2-of-3 FROST Ed25519 threshold scheme across the three independent build teams (each operating its own HSM or enclave-backed signer). Any two teams can complete a release during planned maintenance of the third HSM, while a single compromised team cannot ship a backdoored package.",
            "**Independent build attestation:** Instead of signing an opaque hash, each team's signer verifies reproducible-build attestations (SLSA provenance, matching source commit SHA, and reproducible artifact digest) before emitting its partial signature. An aggregator merges the 2 partial signatures into one standard 64-byte Ed25519 signature compatible with existing package managers.",
            "**Proactive refresh and revocation:** Run periodic proactive share refresh to expire stale shares without changing the pinned Ed25519 root key embedded in package managers. If one team's HSM is suspected compromised, immediately freeze automated release pipelines, perform threshold resharing to evict and replace the compromised party's share, or trigger a pre-distributed backup root rotation if threshold compromise (2+ shares) cannot be ruled out.",
          ],
        },
      },
      {
        id: "sd-l12-zero-knowledge-systems",
        title: "Zero-Knowledge Proofs in Production Systems",
        summary:
          "Reason about zero-knowledge proofs as a systems primitive: prover vs verifier asymmetry, SNARKs vs STARKs, and real uses from identity checks to zkRollups.",
        estimatedMinutes: 15,
        difficulty: "hard",
        skills: ["zero-knowledge-proofs", "snarks", "starks"],
        teach: {
          markdown: zeroKnowledgeSystemsTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-zero-knowledge-systems-apply",
          prompt:
            "Evaluate the AgeGate verification specification below and propose a zero-knowledge architecture covering proof-system selection, prover placement, cross-site unlinkability, and credential revocation.",
          thinkAbout: [
            "Which proof system satisfies both the 2 KB HTTP header ceiling and the 15ms verifier p99 budget?",
            "Why must proving run on the user's phone rather than an AgeGate cloud worker?",
            "How do you stop two partner merchants from correlating the same user via a reused credential signature or nullifier?",
          ],
          supplied: {
            label: "AgeGate private verification spec",
            body: `**Scale and latency.** AgeGate handles 40M monthly age-verification checks across 1,800 partner e-commerce sites. Partner edge proxies enforce a 15ms p99 verification latency budget and a strict 2 KB cap on the verification proof header.

**Client devices.** Users hold a government-signed digital ID containing name, birthdate, and a unique credential ID on mid-range smartphones. UX research caps client-side proof generation at 2 seconds.

**Privacy and compliance constraints.**
- Neither AgeGate nor partner sites may learn a user's exact birthdate or credential ID.
- Two partner sites comparing logs must be unable to tell whether the same shopper visited both sites.
- Stolen or revoked government IDs must be rejected within 24 hours.`,
          },
          modelAnswerOutline: [
            "**Proof system choice:** Choose a succinct SNARK (such as Groth16 or PLONK with a small arithmetic circuit) rather than a raw STARK. A ~200 B to ~1 KB SNARK fits cleanly under AgeGate's 2 KB HTTP header cap and verifies in 2 to 5 ms at partner edge proxies (well inside the 15ms p99 budget), whereas a 50 to 150 KB STARK would blow past the header limit.",
            "**Prover placement:** Run proving strictly on the user's smartphone inside the wallet app so the raw government ID and birthdate never leave the device. A lightweight age-threshold circuit (verifying the issuer signature, checking `today - birthdate >= 21 years`, and proving non-revocation) runs within the 2-second budget on mobile hardware.",
            "**Cross-site unlinkability:** Do not expose the raw issuer signature or a global credential hash as a public input. Derive a **domain-scoped nullifier** inside the circuit (`H(cred_secret, partner_origin)`) if per-merchant rate limiting is needed, or emit no persistent user identifier at all. Two of the 1,800 partner sites comparing logs see uncorrelated proofs and distinct domain nullifiers.",
            "**Revocation within 24 hours:** Publish a daily signed Merkle accumulator or sparse Merkle tree root of active (or revoked) credential IDs. The phone fetches the small Merkle inclusion/non-inclusion witness and proves inside the ZK circuit that its credential is valid under the latest daily root, while partner edges verify against the published root without seeing which leaf belongs to the user.",
          ],
          rubric: [
            {
              name: "Proof system selection and sizing",
              weak: "Picks STARKs without noticing the 2 KB header cap, or treats SNARKs and STARKs as interchangeable.",
              adequate:
                "Selects a SNARK for compact proof size and fast verification, but omits the trusted-setup tradeoff or header budget.",
              strong:
                "Selects a SNARK (Groth16/PLONK) specifically to stay under the 2 KB header and 15ms verifier p99 caps while noting ceremony/setup governance.",
            },
            {
              name: "Prover placement and privacy",
              weak: "Places proof generation on an AgeGate cloud server, exposing raw birthdates and credential IDs.",
              adequate:
                "Runs proving on the smartphone, but overlooks how reused signatures or static IDs could link a user across partner sites.",
              strong:
                "Keeps witness and proving strictly on-device under the 2-second budget and prevents cross-merchant correlation with randomized proofs or origin-scoped nullifiers.",
            },
            {
              name: "Revocation without tracking",
              weak: "Has partner sites query an online revocation API with the credential ID, breaking unlinkability.",
              adequate:
                "Mentions daily revocation lists without explaining how the proof checks revocation in zero knowledge.",
              strong:
                "Proves non-revocation against a daily signed Merkle root inside the circuit so stolen IDs fail within 24 hours without revealing which leaf was checked.",
            },
          ],
        },
        practice: {
          id: "sd-l12-zero-knowledge-systems-practice",
          prompt:
            "Propose a proof-of-solvency architecture for a financial exchange holding 8M customer accounts that publishes a verifiable attestation every 24 hours showing total reserve assets exceed total user liabilities without revealing individual balances or total customer count.",
          thinkAbout: [
            "Why does a naive Merkle tree fail if an exchange inserts negative balances to cancel out real liabilities?",
            "How can an individual customer independently verify their exact balance was included in the proved liability sum?",
            "Why might the exchange combine a STARK prover cluster with a final SNARK wrapper?",
          ],
          modelAnswerOutline: [
            "**Merkle-sum tree with non-negativity constraints:** Commit all 8M accounts into a Merkle-sum tree where each internal node stores both the child hashes and the sum of child balances. A ZK circuit proves every leaf balance is non-negative (blocking the classic negative-balance offset attack) and that parent sums equal the sum of their children up to `total_liabilities`.",
            "**Hiding account count and balances:** Pad the tree to a fixed power-of-two depth with zero-balance dummy leaves and salt every leaf commitment with a per-user secret so inclusion proofs reveal neither neighbor balances nor the exact count of real accounts. Each user downloads their private Merkle inclusion path to confirm their exact balance sits under the published root.",
            "**Asset-side verification and recursive proving:** Prove ownership of reserve addresses via signatures or audited custodian attestations, then assert `total_assets >= total_liabilities` in the final proof. Partition proving of the 8M leaves across a GPU/CPU worker pool using recursive STARKs (fast parallel proving) and optionally wrap the root proof in a compact SNARK so any user's browser verifies solvency in milliseconds.",
          ],
        },
      },
      {
        id: "sd-l12-blind-signatures-privacy-tokens",
        title: "Blind Signatures, Privacy Pass, OHTTP & PSI",
        summary:
          "Decouple identity from usage with Privacy Pass blind signatures, separate IP from payload via Oblivious HTTP, and match sets privately using PSI.",
        estimatedMinutes: 14,
        difficulty: "hard",
        skills: ["blind-signatures", "ohttp", "private-set-intersection"],
        teach: {
          markdown: blindSignaturesPrivacyTokensTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-blind-signatures-privacy-tokens-apply",
          prompt:
            "Examine the PulseEdge telemetry brief below and specify a privacy-preserving ingestion pipeline combining Privacy Pass blind tokens and Oblivious HTTP, including trust boundaries, replay defense, and latency control.",
          thinkAbout: [
            "Why is Privacy Pass alone insufficient if devices send telemetry straight to PulseEdge?",
            "Who must operate the OHTTP Relay versus the OHTTP Gateway so the non-collusion assumption is credible?",
            "How do you store spent token nullifiers at 120k events/sec without unbounded memory growth?",
          ],
          supplied: {
            label: "PulseEdge anonymous telemetry brief",
            body: `**Workload.** PulseEdge ingests 120k crash and performance telemetry events per second from 18M mobile devices.

**Abuse problem.** Open unauthenticated ingestion suffered bot-poisoned metrics that skewed crash dashboards. Adding standard device JWTs stopped bots, yet privacy auditors flagged that backend logs could join client IP addresses and device IDs to sensitive app-usage payloads.

**Constraints.**
- PulseEdge's telemetry backend must verify each event came from a genuine attested device without learning which device or which IP address sent it.
- Added end-to-end network latency must stay under 35ms p99.
- Replay of a captured event token must be rejected.`,
          },
          modelAnswerOutline: [
            "**Two-layer separation:** Combine **Privacy Pass (RFC 9576/9578)** for unlinkable anti-abuse with **Oblivious HTTP (RFC 9458)** for IP separation. Privacy Pass alone still leaks the client IP at the TCP socket; OHTTP alone does not stop a bot farm from flooding valid HPKE-wrapped junk through the relay.",
            "**Token issuance and anonymity set:** Devices periodically attest hardware integrity (App Attest / Play Integrity) to an Issuer and request a batch of blinded RSA tokens off the hot telemetry path. Use one shared signing key across all 18M devices (rotated daily or weekly) rather than per-region or per-tier keys so the anonymity set stays large.",
            "**OHTTP trust split and 35ms budget:** Contract an independent third-party CDN/edge operator as the **Oblivious Relay** so it sees client IPs but only opaque HPKE ciphertext, while PulseEdge runs the **Oblivious Gateway** that decrypts the payload and validates the unblinded Privacy Pass token without seeing client IPs. Keep persistent pooled HTTP/2 or HTTP/3 connections between Relay and Gateway POPs to stay well inside the 35ms p99 overhead budget.",
            "**Spent-token replay store at 120k events/sec:** Partition a short-lived Redis/Aerospike nullifier store keyed by redeemed token digest with TTL bound to the Issuer key's validity window (for example, 24 hours: ~10B events/day if every event redeems a token, or shard by token prefix and rotate keys every 4 to 6 hours to bound RAM). Reject duplicate token digests immediately while keeping zero IP or device metadata.",
          ],
          rubric: [
            {
              name: "IP and identity separation",
              weak: "Applies only Privacy Pass or only OHTTP, leaving either client IP addresses or bot floods exposed on the ingestion path.",
              adequate:
                "Combines Privacy Pass with OHTTP, but hosts both the Relay and Gateway under PulseEdge or skips anonymity-set key hygiene.",
              strong:
                "Pairs Privacy Pass blind tokens with an independently operated OHTTP Relay and PulseEdge Gateway, keeping one shared key across the 18M device cohort.",
            },
            {
              name: "Replay defense at 120k RPS",
              weak: "Omits double-spend prevention or proposes checking the Issuer online during redemption, breaking unlinkability and latency.",
              adequate:
                "Adds a spent-token set at the Gateway without sizing TTL, key-rotation bounds, or sharding for 120k events/sec.",
              strong:
                "Verifies signatures locally at the Gateway and shards a TTL-bounded spent-token store tied to short key epochs to block replays at 120k events/sec.",
            },
            {
              name: "Trust boundaries and latency",
              weak: "Ignores the 35ms p99 latency budget or fails to state what fails if Relay and Gateway collude.",
              adequate:
                "Names the non-collusion assumption, but leaves connection pooling or off-path token issuance unaddressed.",
              strong:
                "Issues blind tokens off the hot path, pools Relay-to-Gateway connections under the 35ms budget, and explicitly states non-collusion and metadata-scrubbing limits.",
            },
          ],
        },
        practice: {
          id: "sd-l12-blind-signatures-privacy-tokens-practice",
          prompt:
            "Specify a private credential-breach alerting service for 50M browser users that checks saved logins against a 4B-record leaked-password corpus without sending plaintext passwords or learning which exact accounts a user owns.",
          thinkAbout: [
            "How do bucketed hash prefixes (k-anonymity) combine with an OPRF-based PSI step to stop both server snooping and client corpus scraping?",
            "What bandwidth and latency tradeoffs appear when tuning prefix bucket size over 4B records?",
            "Why should the lookup path also strip IP/session metadata via OHTTP?",
          ],
          modelAnswerOutline: [
            "**Bucketed OPRF-PSI protocol:** Compute `H(username || password)` on the browser, send a short prefix (for example, 20 to 24 bits) to select an anonymity bucket of ~250 to 4,000 leaked records, and send a blinded curve point `H(cred)^r` for OPRF evaluation. The server returns the server-keyed OPRF response `H(cred)^(r*k)` plus the bucket's encrypted/hashed entries under key `k`.",
            "**Client-side intersection:** The browser unblinds `H(cred)^k` locally and checks membership inside the downloaded bucket. Because the server only sees a coarse prefix and a blinded point, it cannot identify the user's exact credential; because the server only returns one keyed bucket, the client cannot dump the entire 4B corpus.",
            "**Network and operational hardening:** Route check queries through OHTTP so the breach service cannot link repeated bucket queries to a user's IP address, pad response sizes to fixed multiples to defeat traffic-size side channels, and rotate the OPRF key `k` periodically when publishing refreshed breach snapshots.",
          ],
        },
      },
      {
        id: "sd-l12-confidential-computing-tees",
        title: "Confidential Computing & Hardware Enclaves (TEEs)",
        summary:
          "Protect data in use with Nitro Enclaves, Intel TDX, and AMD SEV-SNP: remote attestation quotes, KMS release policies, and enclave side-channel limits.",
        estimatedMinutes: 14,
        difficulty: "hard",
        skills: ["confidential-computing", "tees", "remote-attestation"],
        teach: {
          markdown: confidentialComputingTeesTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-confidential-computing-tees-apply",
          prompt:
            "Review the MedInfer specification below and detail an enclave-backed inference architecture covering remote attestation, KMS key-release policy, zero-downtime image upgrades, and rollback protection.",
          thinkAbout: [
            "Why must TLS terminate inside the enclave rather than on the parent host load balancer?",
            "What happens to live KMS key-release policies during a rolling upgrade when PCR0 changes?",
            "How could a malicious host exploit rollback if the enclave caches tenant quota or audit state on host disk?",
          ],
          supplied: {
            label: "MedInfer confidential inference spec",
            body: `**Workload.** MedInfer runs oncology CT-scan inference across cloud compute nodes processing 600 scans per minute. Each hospital tenant encrypts DICOM images under its own KMS-managed DEK before upload.

**Threat model.** Hospital compliance assumes a compromised cloud host OS or rogue cloud administrator may inspect host RAM, parent disk volumes, and local network interfaces.

**Operational requirements.**
- Plaintext DICOM scans and decrypted tenant DEKs may only exist inside hardware-isolated enclave memory.
- KMS may release a tenant's DEK solely to audited, reproducibly built MedInfer release images.
- Weekly model and runtime upgrades must roll out with zero downtime and without exposing state to snapshot rollback.`,
          },
          modelAnswerOutline: [
            "**End-to-end boundary:** Run the inference runtime inside hardware TEEs (AWS Nitro Enclaves or Confidential VMs with Intel TDX / AMD SEV-SNP plus confidential GPU support if accelerated) and terminate mTLS **inside** the enclave via a transparent TCP/vsock proxy on the untrusted parent host. Terminating TLS on the parent host would expose plaintext DICOM bytes in host RAM.",
            "**Attestation-gated KMS release:** Build MedInfer enclave images reproducibly in CI so auditors can independently compute the exact image digest (PCR0 / MRTD). On boot, each enclave generates an ephemeral RSA/ECIES keypair inside enclave RAM, fetches a hardware-signed attestation quote binding its public key and PCR0, and calls KMS `Decrypt`. The KMS key policy checks `kms:RecipientAttestation:ImageSha384` against the approved build digest and wraps the tenant DEK to the enclave's attested public key.",
            "**Zero-downtime weekly upgrades:** Maintain an explicit, short-lived allowlist of two signed build digests (current `vN` and canary `vN+1`) in the KMS release policy managed via audited IaC/quorum approval. Roll new enclave instances running `vN+1`, verify health and 600 scans/min throughput, drain `vN`, and revoke `vN`'s PCR digest from KMS immediately after cutover.",
            "**Rollback and side-channel hygiene:** Keep inference enclaves strictly stateless wherever possible (zero local disk secrets). For any persisted per-tenant billing or audit counters, anchor state commitments to an external append-only transparency log or monotonic counter rather than trusting encrypted snapshots stored on the untrusted parent disk, and keep crypto and input-parsing routines constant-time.",
          ],
          rubric: [
            {
              name: "Attestation and KMS key policy",
              weak: "Authorizes KMS decryption using the parent host's IAM role or static environment secrets instead of hardware attestation.",
              adequate:
                "Uses remote attestation quotes with KMS policy checks, but omits wrapping the DEK to an ephemeral enclave public key.",
              strong:
                "Binds reproducible build measurements (PCR0/MRTD) and an ephemeral in-enclave public key in the KMS policy so host root cannot intercept the DEK.",
            },
            {
              name: "Data-in-use and transport boundary",
              weak: "Terminates TLS on the parent host or decrypts DICOM scans outside the enclave before forwarding them.",
              adequate:
                "Keeps DICOM decryption inside the enclave, but leaves the parent-host transport or vsock boundary underspecified.",
              strong:
                "Terminates TLS directly inside the enclave over an untrusted host proxy so plaintext DICOM images and keys never touch host RAM.",
            },
            {
              name: "Upgrade lifecycle and rollback limits",
              weak: "Overlooks PCR changes during weekly upgrades or assumes encrypted host storage prevents state rollback.",
              adequate:
                "Mentions updating KMS image digests for weekly releases, but leaves rollback or side-channel limits unaddressed.",
              strong:
                "Uses a temporary two-version PCR allowlist with post-drain revocation for zero-downtime upgrades, keeps enclaves stateless, and anchors mutable state against rollback.",
            },
          ],
        },
        practice: {
          id: "sd-l12-confidential-computing-tees-practice",
          prompt:
            "Specify a multi-party fraud analytics clean room where two competing banks join transaction tables inside confidential VMs without either bank or the cloud operator viewing the other party's raw rows, addressing reproducible builds, mutual attestation auditing, and output privacy.",
          thinkAbout: [
            "How do both banks verify that the exact SQL or join binary running inside the CVM contains no hidden export path?",
            "What stops one bank from running crafted queries that reconstruct the other bank's individual customers from aggregate outputs?",
            "Why must both banks' KMS keys require the identical mutually signed measurement digest?",
          ],
          modelAnswerOutline: [
            "**Reproducible build and mutual KMS policy:** Both banks audit the clean-room container source (which allows only parameterized aggregate queries and bans raw row dumps), build it reproducibly to confirm an identical PCR/MRTD hash, and independently configure their own KMS release policies to unlock each bank's DEK only for that exact hardware-attested measurement.",
            "**Ingest and isolation:** Each bank encrypts its transaction table client-side and uploads ciphertext to object storage. Inside the Intel TDX / AMD SEV-SNP Confidential VM (with no SSH, no outbound internet except KMS/storage endpoints, and ephemeral memory), the runtime attests to both KMS systems, unwraps both DEKs in RAM, executes the approved join, and zeroizes memory on completion.",
            "**Output privacy and abuse bounds:** Hardware isolation protects the join in memory, not information leaked through the result itself. Enforce minimum k-threshold suppression, differential privacy noise budgets, and query-rate limits inside the attested clean-room code (anchored to an external append-only query ledger to block rollback resets) so neither bank can isolate a single competitor customer through repeated differencing queries.",
          ],
        },
      },
    ],
  },
  {
    id: "sd-l12-m5",
    title: "Post-Quantum Migration & Crypto Agility",
    description:
      "Prioritize post-quantum migration around Harvest-Now-Decrypt-Later timelines, adopt NIST 2024 standards with hybrid key exchange and crypto-agile envelopes, and diagnose recurring cryptographic failure modes in production systems.",
    lessons: [
      {
        id: "sd-l12-post-quantum-threat-standards",
        title: "Post-Quantum Threats & NIST PQC Standards",
        summary:
          "Plan for Harvest-Now-Decrypt-Later using NIST's 2024 PQC standards (ML-KEM, ML-DSA, SLH-DSA), Shor vs Grover impacts, and handshake MTU byte budgets.",
        estimatedMinutes: 13,
        difficulty: "medium",
        skills: ["post-quantum-cryptography", "ml-kem", "ml-dsa"],
        teach: {
          markdown: postQuantumThreatStandardsTeach,
          estimatedMinutes: 6,
        },
        apply: {
          id: "sd-l12-post-quantum-threat-standards-apply",
          prompt:
            "Prioritize the four workloads in the NordicHealth inventory below into a phased post-quantum migration roadmap, justifying each ordering with threat timelines, NIST 2024 algorithm choices, and MTU constraints.",
          thinkAbout: [
            "Which two workloads carry multi-decade exposure that starts before a quantum computer arrives?",
            "Why do 15-minute internal JWTs and AES-256-GCM backups rank differently from external TLS?",
            "What concrete network risk hits the 40% of patient mobile traffic crossing 1,400-byte MTU middleboxes?",
          ],
          supplied: {
            label: "NordicHealth crypto inventory brief",
            body: `**Workloads in scope.**
1. External TLS 1.3 ingress (X25519 + ECDSA P-256) carrying patient medical records that must stay confidential for 25 years.
2. Internal service-to-service JWTs signed with ES256 and valid for 15 minutes.
3. S3 clinical archive buckets encrypted at rest using AES-256-GCM with KMS-wrapped DEKs (RSA-OAEP-2048 wrapping keys).
4. Code-signing root keys for implanted cardiac monitors that ship with a 15-year unchangeable hardware root of trust.

**Network profile.** Telemetry shows 40% of patient mobile connections traverse legacy carrier middleboxes with a 1,400-byte MTU.`,
          },
          modelAnswerOutline: [
            "**Phase 1 (Immediate): External TLS 1.3 key exchange + long-lived firmware roots.** Prioritize (1) TLS key exchange first because of Harvest-Now-Decrypt-Later: adversaries recording X25519 handshakes today can decrypt 25-year patient records once a CRQC exists. Deploy hybrid `X25519MLKEM768` (FIPS 203). Simultaneously address (4) cardiac monitor firmware roots before new hardware batches tape out, using **SLH-DSA (FIPS 205)** or **ML-DSA (FIPS 204)** because a 15-year unchangeable ROM root cannot wait for late migration (and SLH-DSA's 32-byte public key + conservative hash security suit offline firmware signing).",
            "**Phase 2 (Near-term): Archive key-wrapping migration (not AES-256 replacement).** In (3), **AES-256-GCM** bulk encryption already retains 128-bit post-quantum resistance against Grover's algorithm, so you do **not** need to re-encrypt petabytes of S3 clinical archives. However, the **RSA-OAEP-2048** KEK wrapping those DEKs is broken by Shor's algorithm if wrapped backups leak; re-wrap DEKs under an ML-KEM-based or symmetric AES-256 KEK.",
            "**Phase 3 (Later): Internal 15-minute ES256 JWTs.** Workload (2) faces zero HNDL risk because a token recorded today expires in 15 minutes; attackers would need a live real-time CRQC to forge tokens. Migrate internal JWT signing to **ML-DSA-65 (FIPS 204)** later while budgeting for 3,309-byte signatures in HTTP header limits.",
            "**MTU and middlebox rollout plan:** A hybrid `X25519MLKEM768` ClientHello exceeds the 1,400-byte MTU on 40% of mobile paths, spanning two TCP segments. Canary hybrid TLS behind feature flags, measure handshake failure/timeout deltas across carriers, keep clean fallback telemetry, and defer large ML-DSA certificate chains until TLS certificate compression (RFC 8879) and edge compatibility are verified.",
          ],
          rubric: [
            {
              name: "Threat-timeline prioritization",
              weak: "Ranks short-lived internal JWTs or AES-256 bulk storage ahead of 25-year TLS confidentiality and 15-year hardware roots.",
              adequate:
                "Places external TLS first for HNDL, but overlooks either the 15-year cardiac monitor root or the RSA-2048 DEK wrapper on S3 backups.",
              strong:
                "Prioritizes external TLS (25-year HNDL) and 15-year unchangeable firmware roots first, separates RSA-2048 KEK re-wrapping from safe AES-256 bulk data, and defers 15-minute JWTs.",
            },
            {
              name: "Algorithm and symmetric sizing",
              weak: "Recommends replacing AES-256 with a lattice cipher or confuses ML-KEM with signature algorithms.",
              adequate:
                "Maps ML-KEM to key exchange and ML-DSA or SLH-DSA to signing, with minor gaps on Grover's effect on AES-256.",
              strong:
                "Selects ML-KEM-768 for TLS/wrapping, SLH-DSA or ML-DSA for 15-year firmware roots, ML-DSA for later JWTs, and explicitly leaves AES-256-GCM untouched under Grover bounds.",
            },
            {
              name: "Handshake and MTU operational risk",
              weak: "Ignores packet growth and assumes hybrid TLS flips on with zero network impact across the 1,400-byte MTU paths.",
              adequate:
                "Notes that ML-KEM keys are larger than X25519, without connecting multi-packet ClientHello splits to legacy middlebox testing.",
              strong:
                "Connects the ~1.5 KB hybrid ClientHello to the 1,400-byte MTU across 40% of mobile paths and plans canary rollout, middlebox failure telemetry, and header-size checks.",
            },
          ],
        },
        practice: {
          id: "sd-l12-post-quantum-threat-standards-practice",
          prompt:
            "Evaluate the network and certificate-chain impact of replacing ECDSA P-256 certificates with ML-DSA-65 across a global CDN serving 1.5M TLS handshakes per second, quantifying certificate chain growth, TCP initial congestion window effects, and compression mitigations.",
          thinkAbout: [
            "How many kilobytes does a 3-certificate chain (leaf + intermediate + root) grow when each ML-DSA-65 public key is ~2 KB and each signature is ~3.3 KB?",
            "What happens when ServerHello + Certificate + CertificateVerify exceed the typical 10-MSS (~14.6 KB) TCP initial congestion window (IW10)?",
            "How do TLS certificate compression, Merkle Tree Certificates, or delegating short-lived leaf keys reduce handshake bloat?",
          ],
          modelAnswerOutline: [
            "**Chain byte math:** Each ML-DSA-65 cert carries a 1,952-byte public key plus a 3,309-byte issuer signature (~5.3 KB of raw crypto material per cert, vs ~130 bytes for ECDSA P-256). A leaf + intermediate chain plus a 3,309-byte `CertificateVerify` signature adds roughly 14 KB to the server's first handshake flight (and ~19+ KB with a cross-signed intermediate or SCTs).",
            "**Congestion window and latency impact:** Typical TCP IW10 allows ~14.6 KB per initial flight before waiting an extra RTT for client ACKs; QUIC additionally caps unvalidated server responses to 3x the client's initial datagram size to prevent amplification. Crossing those thresholds adds a full extra round-trip across 1.5M handshakes/sec, spiking tail TTFB on high-RTT mobile links.",
            "**Production mitigations:** Keep chains shallow (2 certs, avoiding extra cross-signs), enable RFC 8879 TLS certificate compression, maximize TLS 1.3 session resumption (PSK tickets avoid re-sending certificate chains), use OCSP stapling sparingly or prefer short-lived certificates, and track emerging Merkle Tree Certificate / KemTLS proposals to keep authentication inside IW10.",
          ],
        },
      },
      {
        id: "sd-l12-hybrid-pqc-crypto-agility",
        title: "Hybrid Post-Quantum Migration & Crypto Agility",
        summary:
          "Ship hybrid key exchange like X25519MLKEM768 and PQXDH safely, and design crypto-agile envelopes with explicit algorithm IDs and dual-verify cutovers.",
        estimatedMinutes: 14,
        difficulty: "hard",
        skills: ["hybrid-pqc", "crypto-agility", "envelope-versioning"],
        teach: {
          markdown: hybridPqcCryptoAgilityTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-hybrid-pqc-crypto-agility-apply",
          prompt:
            "Use the CipherBox migration memo below to specify a crypto-agile envelope format, database schema update, and phased dual-verify rollout plan that prevents downgrade attacks.",
          thinkAbout: [
            "What breaks immediately in Postgres when CipherBox introduces ML-DSA-65 alongside Ed25519?",
            "How does the envelope format prevent an attacker from stripping hybrid wrapping back to RSA-OAEP-2048?",
            "In what order must mobile clients, backend readers, and writers upgrade over the 9-month client tail?",
          ],
          supplied: {
            label: "CipherBox envelope migration memo",
            body: `**Current storage format.** CipherBox stores 1.2B encrypted user files. Each file's DEK is wrapped with RSA-OAEP-2048 and stored as an unversioned binary blob; file integrity signatures use Ed25519 stored in a Postgres \`signature BINARY(64)\` column.

**Migration goals.**
- Upgrade key wrapping to hybrid X25519 + ML-KEM-768 without breaking offline decryption during migration.
- Prepare signature storage and verification for future ML-DSA-65 adoption without another schema rewrite.
- Mobile apps have a 9-month upgrade tail before old versions can be deprecated.`,
          },
          modelAnswerOutline: [
            "**Versioned crypto-agile envelope:** Replace the unversioned blob with a self-describing structured envelope containing `version`, `wrap_alg_id` (for example, `1 = rsa-oaep-2048`, `2 = x25519-mlkem768-hkdf-sha256`), `key_id`, variable-length `wrapped_dek`, and `sig_alg_id`. Bind `version`, `wrap_alg_id`, `key_id`, `tenant_id`, and `file_id` into the file's AEAD Associated Data (AAD) so an attacker cannot swap headers or downgrade `wrap_alg_id`.",
            "**Database schema headroom:** Migrate Postgres `signature BINARY(64)` to a variable-length `BYTEA` column (plus an explicit `sig_alg_id SMALLINT` and `sig_key_id` column) with a generous upper size check (for example, 16 KB) so Ed25519 (64 B), ML-DSA-65 (3,309 B), and future schemes all fit without another schema migration across 1.2B rows.",
            "**Hybrid combiner design:** For `x25519-mlkem768`, combine both shared secrets (`ss_x25519 || ss_mlkem768`) plus the classical and PQ ciphertexts/public keys into HKDF-SHA-256 to derive the KEK wrapping the AES-256-GCM DEK. Confidentiality holds as long as either X25519 or ML-KEM-768 remains unbroken.",
            "**Phased dual-verify rollout and downgrade defense:** (1) Ship dual-read backend and mobile updates that understand both `wrap_alg_id = 1` and `2`, pinning each `key_id` in KMS/key registry to exactly one algorithm so an RSA key can never verify or unwrap a hybrid envelope. (2) Once the 9-month mobile upgrade tail passes minimum-version enforcement, flip writers to emit `wrap_alg_id = 2`. (3) Run background re-wrapping over the 1.2B legacy blobs, verify legacy read counts drop to zero, and remove `rsa-oaep-2048` from the server allowlist.",
          ],
          rubric: [
            {
              name: "Envelope versioning and schema headroom",
              weak: "Keeps unversioned blobs or fixed BINARY(64) columns, leaving ML-DSA-65 and future algorithms blocked.",
              adequate:
                "Adds version and algorithm IDs to the envelope or widens the Postgres column, but omits binding headers into AEAD AAD.",
              strong:
                "Defines a versioned envelope with explicit alg_id/key_id bound in AAD and widens Postgres signature storage to variable-length BYTEA for 1.2B rows.",
            },
            {
              name: "Hybrid wrapping combiner",
              weak: "Replaces RSA-OAEP-2048 with pure ML-KEM-768 alone or XORs raw outputs without a KDF transcript.",
              adequate:
                "Combines X25519 and ML-KEM-768, but does not explain transcript-bound KDF derivation or the OR security guarantee.",
              strong:
                "Combines X25519 and ML-KEM-768 shared secrets plus context via HKDF so confidentiality holds if either primitive weakens.",
            },
            {
              name: "Phased rollout and downgrade defense",
              weak: "Flips writers before mobile clients can read the new format or leaves RSA-OAEP-2048 permanently allowed.",
              adequate:
                "Sequences dual-read before writer cutover across the 9-month tail, without pinning key_id-to-algorithm allowlists.",
              strong:
                "Executes dual-read -> mobile tail cutoff -> writer flip -> background re-wrap -> allowlist retirement, with per-key algorithm pinning blocking downgrades.",
            },
          ],
        },
        practice: {
          id: "sd-l12-hybrid-pqc-crypto-agility-practice",
          prompt:
            "Plan an emergency 72-hour algorithm revocation response for a payment network after a zero-day cryptanalytic break in its primary signing scheme, covering cryptographic inventory discovery, staged dual-signing cutover, and partner fallback controls.",
          thinkAbout: [
            "How do you find every signing key, cert, and verifying partner in hours rather than months?",
            "Why must you ship dual-signing (or verifier allowlist expansion) before cutting over issuers?",
            "How do you handle slow third-party partners who cannot deploy verifier updates within 72 hours?",
          ],
          modelAnswerOutline: [
            "**Hours 0 to 12 (Inventory & blast-radius triage):** Query the live cryptographic inventory (CMDB + TLS/JWT telemetry tagged by `alg_id` and `kid`) to rank surfaces by exploitability: public internet-facing authentication and settlement signatures first, internal mTLS second. Immediately tighten token lifetimes and anomaly detection on affected keys.",
            "**Hours 12 to 36 (Dual-verify & secondary algorithm activation):** Activate the pre-tested backup signing algorithm (maintained in standby inside HSMs and CI pipelines, such as ML-DSA or a distinct curve family). Deploy verifiers to accept both the emergency backup key and legacy keys temporarily, or emit dual signatures in parallel headers where protocols permit.",
            "**Hours 36 to 72 (Cutover, allowlist removal & partner isolation):** Flip internal and compatible external signers to the backup algorithm, monitor signature verification errors in real time, and strip the broken algorithm from default verifier allowlists. Isolate lagging third-party partners behind dedicated compensating controls (mTLS IP allowlists, strict transaction velocity caps, out-of-band confirmation) with a hard forced-deprecation deadline rather than leaving the broken algorithm globally enabled.",
          ],
        },
      },
      {
        id: "sd-l12-cryptographic-failure-modes",
        title: "Production Cryptographic Failure Modes",
        summary:
          "Diagnose five recurring production crypto failures: AES-GCM nonce reuse, CBC padding oracles, JWT key confusion, cross-domain key reuse, and downgrade bugs.",
        estimatedMinutes: 15,
        difficulty: "hard",
        skills: ["aes-gcm", "padding-oracles", "jwt-security", "crypto-auditing"],
        teach: {
          markdown: cryptographicFailureModesTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-cryptographic-failure-modes-apply",
          prompt:
            "Audit the QuickSign specification below, name both cryptographic failure modes it introduces, trace how each breaks in production, and specify the exact fixes.",
          thinkAbout: [
            "What happens to QuickSign's 64-bit per-process counter across 40 stateless containers rotating and restarting every day?",
            "How can an external caller forge an admin callback token against QuickSign's shared JWT middleware?",
            "Why does simply shortening key rotation to monthly fail to eliminate the counter-restart collision?",
          ],
          supplied: {
            label: "QuickSign webhook and token spec",
            body: `**Webhook encryption.** QuickSign delivers 15k encrypted webhook payloads per second from a stateless fleet of 40 containers sharing one yearly AES-256-GCM key. To avoid extra RNG syscalls, each container picks one random 32-bit prefix at boot and appends a 64-bit counter initialized to 0.

**Admin callback auth.** QuickSign's \`CallbackAuth\` middleware verifies incoming JWTs for both internal HS256 jobs and external RS256 webhooks by reading \`header.alg\` from the token and passing the configured key string (either the HMAC secret or the partner's RSA public PEM) into \`jwt.verify(token, key)\`.`,
          },
          modelAnswerOutline: [
            "**Failure 1 (AES-GCM nonce collision):** A 32-bit random boot prefix hits a 50% birthday collision probability after only ~65,536 container boots (`2^16`). Across 40 autoscaling containers restarting for deploys, OOMs, and spot reclamations over a year, two containers will pick the same 32-bit prefix and both start their 64-bit counter at `0`, colliding on identical `(key, nonce)` pairs! That leaks plaintext XORs and exposes the GHASH authentication key, enabling webhook forgery. **Fix:** Derive a fresh per-container subkey via HKDF using 256-bit boot randomness (or switch to XChaCha20-Poly1305 with 192-bit random nonces per message, or KMS envelope encryption with per-delivery DEKs).",
            "**Failure 2 (JWT RS256-to-HS256 key confusion):** Reading `header.alg` from the untrusted token lets an attacker craft an admin JWT with `alg: HS256` and sign it using the partner's publicly known RSA PEM bytes as an HMAC key. Passing that PEM straight into `jwt.verify(token, key)` causes the library to compute HMAC-SHA256 over the public PEM and accept the forged token. **Fix:** Split internal and external verification middleware (or bind every `kid` in a server-side key table to one pinned algorithm), pass an explicit `algorithms: ['RS256']` allowlist per route, and reject `alg: none` and mismatched key types.",
          ],
          rubric: [
            {
              name: "Nonce collision root cause",
              weak: "Treats the 32-bit prefix plus 64-bit counter as collision-free or focuses only on yearly key age.",
              adequate:
                "Flags potential nonce reuse on container restart, without quantifying the 32-bit birthday bound (~65k boots) or GHASH forgery impact.",
              strong:
                "Explains the 32-bit birthday collision across autoscaling QuickSign containers, names plaintext XOR plus GHASH key recovery, and fixes it via per-boot HKDF subkeys or 192-bit XChaCha20-Poly1305.",
            },
            {
              name: "JWT algorithm confusion trace",
              weak: "Misses the CallbackAuth flaw or only recommends rotating the RSA keypair periodically.",
              adequate:
                "Flags trusting header.alg as risky without tracing the exact RS256-to-HS256 public-PEM forgery exploit.",
              strong:
                "Traces how an attacker signs an HS256 token using the RSA public PEM against CallbackAuth and enforces server-side algorithm pinning plus per-kid key typing.",
            },
            {
              name: "Hardened replacement design",
              weak: "Suggests ad-hoc patches like longer random prefixes on the same shared key without fixing middleware separation.",
              adequate:
                "Replaces one of the two primitives cleanly, leaving either nonce safety or JWT route separation incomplete.",
              strong:
                "Delivers clean root fixes for both paths: misuse-resistant nonces or per-instance subkeys for 15k/sec webhooks, and isolated algorithm-pinned verifiers for CallbackAuth.",
            },
          ],
        },
        practice: {
          id: "sd-l12-cryptographic-failure-modes-practice",
          prompt:
            "Critique the supplied VaultPay architecture memo below: uncover every cryptographic failure mode hidden in the design, trace the concrete exploit each one enables, and specify a targeted remediation and key-rotation plan.",
          thinkAbout: [
            "Look closely at how VaultPay constructs AES-256-GCM nonces when a user edits an existing document.",
            "Compare the HTTP status codes on the legacy CSV export endpoint and ask what they reveal to a caller.",
            "Trace what happens when TokenGateway reads header.alg, what vaultpay-master-rsa signs versus wraps, and what is authenticated inside the storage envelope.",
          ],
          supplied: {
            label: "VaultPay auth and secrets architecture memo",
            body: `**Document vault encryption.** VaultPay stores encrypted tax filings in S3 under a long-lived per-tenant AES-256-GCM key (\`k-14\`). To save a database column when users revise filings, the uploader computes a deterministic 96-bit nonce from \`SHA-256(tenant_id || doc_id)[0..12]\` and overwrites the S3 object. Each object is saved as JSON: \`{"alg": "aes-256-gcm", "key_id": "k-14", "tenant_id": "t-99", "ct": "..."}\`. To stay compatible with old exports, the reader checks the JSON \`alg\` field and falls back to \`aes-256-cbc\` whenever specified; only \`ct\` is passed to the cipher.

**Legacy CSV export endpoint.** Bulk exports use AES-256-CBC with PKCS#7 padding and no separate MAC. When a caller downloads an export, the API returns HTTP \`400 Invalid padding\` if decryption padding fails and HTTP \`422 Malformed CSV\` if padding succeeds on corrupted text.

**TokenGateway and master RSA key.** \`TokenGateway\` validates both internal HS256 worker tokens and external RS256 customer tokens in one middleware by inspecting \`header.alg\` and passing the RSA public PEM from \`auth-jwks\` (or the worker secret) into \`verify(token, key)\`. Finally, one 2048-bit keypair (\`vaultpay-master-rsa\`) both signs outgoing payment webhooks and directly wraps tenant DEKs using RSA-PKCS1v1.5.`,
          },
          modelAnswerOutline: [
            "**1. Deterministic AES-256-GCM nonce reuse on document edits:** Computing the 96-bit nonce from `SHA-256(tenant_id || doc_id)` under long-lived key `k-14` means every time a user edits and re-uploads a tax filing, VaultPay encrypts new plaintext under the exact same `(key, nonce)` pair. An attacker observing two S3 versions recovers `P1 XOR P2` and extracts the GHASH authentication key, enabling full ciphertext forgery. **Fix:** Generate a fresh random 192-bit nonce with XChaCha20-Poly1305 (or a fresh 96-bit random nonce stored alongside each version with per-version DEKs or AES-GCM-SIV) and never derive GCM nonces deterministically from mutable document IDs.",
            "**2. Unauthenticated AES-256-CBC padding oracle on CSV exports:** Returning HTTP `400 Invalid padding` versus HTTP `422 Malformed CSV` without a MAC creates a classic Vaudenay padding oracle. Any caller can submit modified ciphertexts and decrypt arbitrary VaultPay bulk exports byte by byte (~128 requests per byte) without the key. **Fix:** Replace raw AES-CBC with an AEAD cipher (AES-256-GCM or ChaCha20-Poly1305) so tampered ciphertexts fail tag verification in constant time before any padding or CSV parsing runs.",
            "**3. JWT RS256-to-HS256 key confusion in TokenGateway:** Trusting attacker-supplied `header.alg` and passing the RSA public PEM from `auth-jwks` into a polymorphic `verify(token, key)` helper lets an attacker forge any customer or admin JWT by setting `alg: HS256` and signing with the public PEM bytes as the HMAC secret (and risks `alg: none` bypass). **Fix:** Split internal and external verification paths, pin an explicit server-side algorithm allowlist per route (`['RS256']` for `auth-jwks` tokens), bind every `kid` to one key type, and reject `alg: none`.",
            "**4. Cross-domain key reuse on vaultpay-master-rsa (plus RSA-PKCS1v1.5):** Using `vaultpay-master-rsa` for both webhook signing and RSA-PKCS1v1.5 DEK wrapping violates key separation and exposes the key to Bleichenbacher padding oracles, where a decryption oracle on DEK unwrapping can be abused to forge webhook signatures or recover wrapped DEKs. **Fix:** Mint separate keys per domain: an Ed25519 (or ECDSA P-256) key dedicated exclusively to webhook signing, and a KMS AES-256 / RSA-OAEP (or hybrid ML-KEM) KEK dedicated solely to DEK wrapping.",
            "**5. Unauthenticated envelope metadata and CBC downgrade:** Storing `alg`, `key_id` (`k-14`), and `tenant_id` (`t-99`) outside AEAD Associated Data while honoring JSON `alg: aes-256-cbc` allows an attacker with storage tampering access to swap ciphertexts across tenants or downgrade an AEAD envelope to the vulnerable CBC path. **Fix:** Bind `version`, `alg`, `key_id`, `tenant_id`, and `doc_id` into AEAD AAD, pin each `key_id` in KMS metadata to exactly one allowed cipher, retire `aes-256-cbc` after migrating legacy exports, and rotate all compromised tenant keys (`k-14`), webhook signing keys, and `vaultpay-master-rsa`.",
          ],
          rubric: [
            {
              name: "Symmetric encryption and oracle flaws",
              weak: "Misses either the deterministic GCM nonce reuse on edits or the HTTP 400 vs 422 CBC padding oracle on CSV exports.",
              adequate:
                "Flags both the deterministic nonce under k-14 and the CBC 400/422 error split, but omits GHASH forgery or byte-by-byte oracle recovery.",
              strong:
                "Traces both plaintext XOR plus GHASH forgery from reusing SHA-256(tenant_id||doc_id) nonces on edits and byte-by-byte decryption via the 400/422 CBC padding oracle.",
            },
            {
              name: "Token verification and key separation",
              weak: "Overlooks TokenGateway's header.alg trust or approves vaultpay-master-rsa handling both webhooks and DEKs.",
              adequate:
                "Flags JWT algorithm confusion and RSA key reuse, without naming the public-PEM HS256 forgery or RSA-PKCS1v1.5 oracle risk.",
              strong:
                "Explains HS256 forging with the auth-jwks RSA public PEM in TokenGateway and separates vaultpay-master-rsa into distinct signing and OAEP/KMS wrapping keys.",
            },
            {
              name: "Envelope binding and downgrade defense",
              weak: "Treats the unauthenticated JSON envelope fields (alg, key_id, tenant_id) as harmless storage metadata.",
              adequate:
                "Recommends authenticating envelope fields in AAD or removing the aes-256-cbc fallback, but misses one of the two risks.",
              strong:
                "Binds alg, key_id (k-14), tenant_id (t-99), and doc_id into AEAD AAD, pins each key_id to one cipher server-side, and blocks fallback to aes-256-cbc.",
            },
            {
              name: "Remediation and key rotation plan",
              weak: "Lists generic fixes without rotating exposed keys or preserving access to legacy exports during cutover.",
              adequate:
                "Proposes valid replacement primitives (AEAD, pinned JWT alg, separate keys) but leaves key rotation and legacy re-encryption unspecified.",
              strong:
                "Sequences dual-read migration, re-encrypts legacy CBC exports and edited k-14 objects under fresh AEAD keys, rotates vaultpay-master-rsa, and retires legacy ciphers.",
            },
          ],
        },
      },
    ],
  },
]
