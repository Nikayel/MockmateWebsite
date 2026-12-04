/**
 * System Design - Level 12: Applied Cryptography & Trust Systems (Part 1: Modules 1-3).
 *
 * Covers Cryptographic Building Blocks (sd-l12-m1), Key Exchange, Protocols & E2EE (sd-l12-m2),
 * and Verifiable Data Structures & Transparency (sd-l12-m3).
 */
import type { DesignModule } from "@/lib/tutorials/types"

const aeadSymmetricTeach = `
## Confidentiality without integrity is broken encryption

A common production bug is treating encryption as a privacy shield while ignoring tampering. Unauthenticated modes like AES-CBC or raw AES-CTR scramble bytes, but an active attacker can flip bits in transit and trigger predictable changes in plaintext or exploit padding oracles to decrypt traffic byte by byte. Modern systems therefore use **AEAD (Authenticated Encryption with Associated Data)**, which binds confidentiality and integrity into one indivisible operation. Every encrypt call produces both ciphertext and a 128-bit authentication tag; decrypt refuses to release a single byte of plaintext unless that tag verifies.

![Envelope encryption: AES-GCM seals plaintext and nonce with a DEK (producing ciphertext plus an auth tag) while KMS wraps the DEK under a KEK](/images/learn/system-design/aead-envelope-crypto.jpg)

Three AEAD constructions dominate engineering practice: **AES-256-GCM** (hardware-accelerated via AES-NI and ARMv8 crypto extensions, reaching multiple GB/s per core), **ChaCha20-Poly1305** (constant-time in pure software and fast on mobile CPUs lacking AES hardware), and **AES-256-GCM-SIV** (nonce-misuse resistant, leaking only whether two plaintexts encrypted under the same nonce are identical rather than collapsing completely).

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Algorithm",
    "Nonce size",
    "Hardware speed",
    "Nonce reuse failure",
    "Best fit"
  ],
  "rows": [
    [
      "AES-256-GCM",
      "96-bit (12 B)",
      "Multi-GB/s with AES-NI",
      "Catastrophic: leaks XOR of plaintexts and GHASH auth key",
      "Servers, TLS 1.3, cloud KMS envelope encryption"
    ],
    [
      "ChaCha20-Poly1305",
      "96-bit (12 B)",
      "Fast in software, no AES-NI needed",
      "Catastrophic: leaks XOR of plaintexts and Poly1305 key",
      "Mobile clients, WireGuard, low-power edge nodes"
    ],
    [
      "XChaCha20-Poly1305",
      "192-bit (24 B)",
      "Fast in software",
      "Random nonces safe past 2^64 messages per key",
      "Stateless distributed writers without central counters"
    ],
    [
      "AES-256-GCM-SIV",
      "96-bit (12 B)",
      "Two-pass, ~1.5-2x slower than GCM",
      "Degrades gracefully: leaks only plaintext equality",
      "High-risk stateless services where nonce bugs are likely"
    ]
  ],
  "highlightCols": [
    "Nonce reuse failure"
  ],
  "caption": "Choosing an AEAD is mainly a nonce-management decision, not a cipher-strength debate. All four deliver 128-bit or better security when used correctly."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "aead-mode-selection",
  "prompt": "A mobile SDK encrypts offline user drafts on budget Android phones that lack AES hardware acceleration, and an auditor rejects raw AES-CTR. Which cipher best fits these constraints?",
  "options": [
    {
      "label": "AES-256-CBC with random IVs per draft",
      "feedback": "Unauthenticated AES-CBC provides no integrity tag, leaving ciphertexts exposed to silent bit-flipping and padding oracle attacks."
    },
    {
      "label": "ChaCha20-Poly1305 for fast, constant-time software AEAD",
      "correct": true,
      "feedback": "Right. ChaCha20-Poly1305 delivers full AEAD integrity and runs fast in constant-time software on mobile CPUs without AES-NI or ARMv8 AES instructions."
    },
    {
      "label": "Raw AES-256-CTR paired with an unkeyed SHA-256 checksum over plaintext",
      "feedback": "An unkeyed SHA-256 hash does not authenticate ciphertexts because any attacker who alters the ciphertext can also recompute a matching public hash."
    }
  ]
}
\`\`\`

## Why nonce reuse destroys AES-GCM

A **nonce** (number used once) is public, not secret, yet reusing a \`(key, nonce)\` pair in AES-GCM or ChaCha20-Poly1305 is fatal. Both ciphers generate a pseudorandom keystream from \`(key, nonce)\` and XOR it with the plaintext. If two messages share a keystream, XORing their ciphertexts cancels the keystream completely and exposes \`P1 XOR P2\`. Worse, in AES-GCM, nonce reuse reveals the secret GHASH authentication key \`H\` via polynomial root finding, letting an attacker forge valid authentication tags for arbitrary messages forever under that key.

Even with a CSPRNG, random 96-bit nonces collide far sooner than intuition suggests because of the **birthday bound**: under a single AES-GCM key, collision probability reaches the NIST SP 800-38D safety threshold (\`2^-32\`) after roughly **\`2^32\` invocations (about 4.3 billion messages)**. High-volume fleets therefore rotate DEKs well before hitting that ceiling, partition deterministic counters per worker, or switch to **XChaCha20-Poly1305** (192-bit nonces) or **AES-GCM-SIV** for stateless writers.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "aead-nonce-birthday",
  "prompt": "A fleet of 50 stateless API workers encrypts rows with one shared AES-256-GCM key and random 96-bit nonces. At roughly what volume under that single key does NIST SP 800-38D require rotating the key?",
  "options": [
    {
      "label": "Around 2^32 encryptions (~4.3 billion rows) under that key",
      "correct": true,
      "feedback": "Right. By the birthday bound on a 96-bit random nonce, collision probability hits NIST's 2^-32 ceiling after 2^32 invocations. Use per-record DEKs, 192-bit XChaCha20 nonces, or deterministic counters partitioned by worker."
    },
    {
      "label": "Around 2^64 encryptions (~18 quintillion rows) under one key",
      "feedback": "Tempting because 96 bits sounds huge, but random collisions scale with the square root of the space (birthday paradox), hitting risk thresholds far below 2^64."
    },
    {
      "label": "Never, since AES-256 keys have a 256-bit space",
      "feedback": "Key size does not protect against nonce collisions. Repeating a 96-bit nonce once under even a 256-bit key breaks confidentiality and tag integrity."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "calc",
  "title": "AES-GCM Random Nonce Rotation Calculator",
  "predictPrompt": {
    "question": "Your API fleet encrypts 10,000 records per second under one shared AES-256-GCM key with random 96-bit nonces and a conservative 25% safety margin (1.07 billion messages). How often must you rotate that key?",
    "options": [
      "Once a year: 96-bit nonces take decades to collide",
      "Roughly once a month, around every 30 days",
      "Every single day, because 10,000 enc/s burns 864M nonces per day"
    ]
  },
  "workedExample": "At the starting rate of 10,000 encryptions per second, the fleet runs 864M encryptions every day. Keeping a conservative 25% margin below NIST's 2^32 (4.29B) random-nonce cap leaves a budget of 1.07B messages, forcing key rotation every 1 day. Even relaxing to 100% of the NIST cap buys only 4 days. Slide the rate up to 50,000 enc/s and a single shared key exhausts its safe budget within hours, which is why high-throughput fleets use per-record DEKs, 192-bit XChaCha20 nonces, or AES-GCM-SIV.",
  "inputs": [
    {
      "kind": "slider",
      "id": "encryptions_per_sec",
      "label": "Fleet encryption rate",
      "min": 100,
      "max": 500000,
      "scale": "log",
      "initial": 10000,
      "unit": "enc/s"
    },
    {
      "kind": "select",
      "id": "safety_margin",
      "label": "Rotation budget (% of 2^32 NIST cap)",
      "options": [
        { "label": "NIST limit (100%)", "value": 1 },
        { "label": "Conservative (25%)", "value": 0.25 },
        { "label": "Strict (10%)", "value": 0.1 }
      ],
      "initial": 1
    }
  ],
  "outputs": [
    {
      "id": "daily_encryptions",
      "label": "Daily encryptions",
      "expr": "encryptions_per_sec * 86400",
      "format": "compact",
      "unit": "/day"
    },
    {
      "id": "max_messages",
      "label": "Safe message budget per key",
      "expr": "round(4294967296 * safety_margin)",
      "format": "compact",
      "unit": "msgs"
    },
    {
      "id": "days_to_rotate",
      "label": "Max key rotation interval",
      "expr": "max(1, floor(max_messages / daily_encryptions))",
      "format": "number",
      "unit": "days",
      "sparkline": { "over": "encryptions_per_sec" }
    }
  ],
  "caption": "Random 96-bit AES-GCM nonces shrink rotation windows from years to days under modest server QPS. Raise throughput or tighten the safety margin to see when a shared DEK stops scaling."
}
\`\`\`

## Binding context with AAD and scaling with envelope encryption

Authenticated encryption alone proves a ciphertext came from your key, not which row or tenant it belongs to. An attacker with database write access can copy the encrypted \`salary\` blob from Tenant A into Tenant B's row (a **confused-deputy swap**), and the database decrypts it cleanly. Pass immutable context as **AAD (Associated Authenticated Data)**, such as \`tenant_id:table:row_id:column_name\`. AAD is stored or reconstructed in plaintext and authenticated inside the tag without being encrypted, so moving a ciphertext to a different record causes decryption to fail immediately.

To avoid calling a hardware KMS on every request (and hitting KMS API quotas or network latency), production systems use **envelope encryption**. Your application requests or generates a unique 256-bit **DEK (Data Encryption Key)** per tenant, object, or batch, encrypts the payload locally with AES-256-GCM, and wraps only the 32-byte DEK with a KMS-resident **KEK (Key Encryption Key)**. The wrapped DEK lives right beside the ciphertext.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Envelope encryption write path",
  "stages": [
    {
      "label": "Request DEK",
      "note": "KMS GenerateDataKey returns plaintext DEK + KMS-wrapped DEK"
    },
    {
      "label": "Encrypt locally",
      "note": "AES-256-GCM(DEK, fresh nonce, plaintext, AAD=tenant:row)"
    },
    {
      "label": "Zero plaintext DEK",
      "note": "Drop raw DEK from memory after sealing the batch"
    },
    {
      "label": "Persist envelope",
      "note": "Store ciphertext, 16-byte tag, nonce, wrapped DEK, key version"
    }
  ],
  "highlight": [
    "Encrypt locally",
    "Persist envelope"
  ],
  "caption": "KMS handles small 32-byte key wraps at low QPS while application nodes handle gigabytes of bulk AEAD encryption locally."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "aead-component-roles",
  "prompt": "Match each component of an envelope-encrypted database record to its cryptographic job.",
  "buckets": [
    "Must stay secret",
    "Public, integrity-checked"
  ],
  "items": [
    {
      "label": "Plaintext Data Encryption Key (DEK)",
      "bucket": "Must stay secret",
      "feedback": "Anyone holding the raw DEK can decrypt the ciphertext and forge tags for that record."
    },
    {
      "label": "96-bit random or counter nonce",
      "bucket": "Public, integrity-checked",
      "feedback": "Nonces are stored beside the ciphertext; they must be unique per key, never secret."
    },
    {
      "label": "AAD string (tenant_id + row_id)",
      "bucket": "Public, integrity-checked",
      "feedback": "AAD stays readable for routing and queries while the AEAD tag prevents silent swapping."
    },
    {
      "label": "KMS-wrapped DEK ciphertext",
      "bucket": "Public, integrity-checked",
      "feedback": "Once encrypted under the KMS KEK, the wrapped blob is safe to store alongside the record."
    }
  ]
}
\`\`\`

**Recap:** always choose an AEAD over unauthenticated modes, guard nonces like a loaded weapon (or choose XChaCha20 / AES-GCM-SIV), bind tenant and record identifiers in AAD to block ciphertext swapping, and use DEK/KEK envelope encryption so KMS never sits on your bulk data path.

**Sources:** [NIST SP 800-38D, AES-GCM](https://csrc.nist.gov/pubs/sp/800/38/d/final) · [RFC 8439, ChaCha20-Poly1305](https://www.rfc-editor.org/rfc/rfc8439.html) · [RFC 8452, AES-GCM-SIV](https://www.rfc-editor.org/rfc/rfc8452.html)
`.trim()

const asymmetricSignaturesTeach = `
## Signatures prove origin without sharing a secret

HMAC authenticates messages between parties that share a secret key, which breaks down the moment you have untrusted verifiers. If 100 microservices verify JWTs signed with a shared HMAC secret, any single compromised service can forge admin tokens for the entire company. **Asymmetric digital signatures** separate the two powers: one isolated issuer holds the private signing key, while every verifier caches only the public key. That single split powers TLS certificates, JWTs, webhook verification, and software supply-chain signing.

Three signature families matter in real architectures: **RSA-PSS** (legacy interoperability and fast verification, huge keys and slow signing), **ECDSA P-256** (ubiquitous in FIPS environments, WebAuthn, and TLS, compact 64-byte signatures, fragile nonce handling), and **Ed25519** (modern default with 32-byte keys, 64-byte signatures, deterministic signing, and strong side-channel resistance). When forced to support RSA for older enterprise clients, require **RSA-PSS** with at least 2048-bit (ideally 3072-bit) keys and never ship raw PKCS#1 v1.5 signing where parsing quirks invite forgery. On high-volume edge proxies or blockchain verifiers, Ed25519 also supports batch verification, checking dozens of signatures in one multi-scalar multiplication far faster than individual calls.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Scheme",
    "Public key",
    "Signature",
    "Relative speed",
    "Key operational risk"
  ],
  "rows": [
    [
      "RSA-2048 (PSS)",
      "256 bytes",
      "256 bytes",
      "Slow sign (~1 ms), fast verify (~0.05 ms)",
      "Legacy PKCS#1 v1.5 padding oracle traps; large keys"
    ],
    [
      "ECDSA P-256",
      "33-65 bytes",
      "64 bytes",
      "Fast sign (~0.05 ms), moderate verify (~0.15 ms)",
      "Catastrophic key leak if signing nonce k repeats or biases"
    ],
    [
      "Ed25519",
      "32 bytes",
      "64 bytes",
      "Very fast sign & verify (~0.04-0.1 ms), batchable",
      "Not in older FIPS-only HSMs; watch strict-verify variants"
    ]
  ],
  "highlightCols": [
    "Key operational risk"
  ],
  "caption": "Ed25519 wins for greenfield APIs and build signing; ECDSA P-256 wins when FIPS 140-3 or hardware enclaves require NIST curves; RSA stays for legacy compatibility."
}
\`\`\`

## Why ECDSA nonce reuse is an instant private-key leak

Every ECDSA signature picks a secret per-message integer \`k\`. If a broken RNG reuses the same \`k\` across two different messages \`m1\` and \`m2\` (famously Sony's PlayStation 3 firmware signer, which hardcoded a constant \`k\`), an attacker needs zero brute force to recover the long-term private key \`d\` using grade-school algebra. Even a tiny few-bit bias in \`k\` across a few hundred signatures enables lattice attacks that extract \`d\`.

\`\`\`cswidget
{
  "type": "steps",
  "title": "How one repeated ECDSA nonce exposes the private key",
  "frames": [
    {
      "note": "An attacker collects two valid ECDSA signatures (r, s1) and (r, s2) produced by the same key. The identical r value immediately signals that both signatures reused the same secret nonce k.",
      "rows": [
        {
          "label": "signature 1",
          "cells": [
            { "text": "r = (k*G).x", "state": "active" },
            { "text": "s1 = (h1 + r*d)/k" }
          ]
        },
        {
          "label": "signature 2",
          "cells": [
            { "text": "r = (k*G).x (same!)", "state": "dropped" },
            { "text": "s2 = (h2 + r*d)/k" }
          ]
        }
      ]
    },
    {
      "note": "Subtracting s1 and s2 cancels the private key term r*d completely, leaving one equation with one unknown: k = (h1 - h2) / (s1 - s2) mod n.",
      "predict": {
        "question": "Both s1 and s2 are public, and message hashes h1 and h2 are public. What does subtracting s1 - s2 immediately reveal?",
        "options": [
          "The secret signing nonce k directly",
          "Only that the two messages were equal",
          "Nothing without factoring the curve order"
        ]
      },
      "rows": [
        {
          "label": "difference",
          "cells": [
            { "text": "s1 - s2 = (h1 - h2)/k", "state": "active" },
            { "text": "k recovered!", "state": "new" }
          ]
        }
      ]
    },
    {
      "note": "With k known, rearranging s1 gives the long-term private key d = (s1*k - h1) / r mod n. The attacker can now forge valid signatures for any message forever.",
      "rows": [
        {
          "label": "key recovery",
          "cells": [
            { "text": "d = (s1*k - h1)/r", "state": "dropped" },
            { "text": "total compromise", "state": "dropped" }
          ]
        },
        {
          "label": "defense",
          "cells": [
            { "text": "RFC 6979 / Ed25519", "state": "new" },
            { "text": "deterministic nonce", "state": "new" }
          ]
        }
      ]
    }
  ],
  "caption": "Never feed ECDSA a hand-rolled PRNG. Use RFC 6979 deterministic ECDSA or Ed25519, where the nonce is derived deterministically from the private key and message hash."
}
\`\`\`

## Production signing patterns: JWTs, webhooks, and artifacts

In distributed systems, signatures fail far more often in the verification wrapper than in the curve math. Three rules prevent real incidents. First, **pin allowed algorithms** on the verifier side: JWT libraries historically suffered algorithm-confusion attacks where an attacker switched \`alg: RS256\` to \`alg: HS256\` and signed a forged token using the server's public RSA key as an HMAC secret. Second, **sign canonical structured payloads with domain separation** (like a timestamp plus raw request body for webhooks, or an explicit prefix like \`myapp-v1-webhook:\`) so a signature issued for one API cannot be replayed in another context. Third, **distribute public keys via versioned \`kid\` headers** (for example a cached JWKS endpoint) so issuers can rotate keys smoothly without invalidating active tokens or artifacts.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "sig-alg-confusion",
  "prompt": "Your auth gateway verifies incoming JWTs using an asymmetric key fetched from a public JWKS endpoint. A developer passes the token's own 'alg' header straight into the verify call without an allowlist. What attack does this unlock?",
  "options": [
    {
      "label": "Attacker signs forged JWTs with HS256 using the public key bytes",
      "correct": true,
      "feedback": "Right. If the verifier trusts the token's alg field, setting alg to HS256 tricks it into verifying an HMAC using the public key bytes everyone already knows. Always pin a strict asymmetric allowlist such as ['EdDSA'] or ['ES256']."
    },
    {
      "label": "Attacker replays an expired token by stripping the exp claim",
      "feedback": "Stripping exp modifies the payload, which breaks any valid signature check. The real flaw here is trusting an attacker-controlled algorithm selector."
    },
    {
      "label": "Attacker recovers the issuer's private signing key from JWKS metadata",
      "feedback": "JWKS exposes only public keys, which cannot be inverted to recover the private key. The bug is verifier confusion, not private-key leakage."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "sig-scheme-selection",
  "prompt": "Assign each production signing scenario to the best-fitting signature primitive.",
  "buckets": [
    "Ed25519",
    "ECDSA P-256",
    "HMAC-SHA256"
  ],
  "items": [
    {
      "label": "Signing release container images for thousands of external clusters",
      "bucket": "Ed25519",
      "feedback": "Public verification with tiny 32-byte keys, fast batch verification, and built-in deterministic nonces make Ed25519 ideal for artifact signing."
    },
    {
      "label": "FIDO2 hardware security keys and FIPS 140-3 compliant cloud HSMs",
      "bucket": "ECDSA P-256",
      "feedback": "NIST P-256 is universally supported across Secure Enclaves, TPMs, WebAuthn, and FIPS-certified HSMs."
    },
    {
      "label": "Signed webhook payload between one SaaS sender and one customer endpoint",
      "bucket": "HMAC-SHA256",
      "feedback": "A bilateral channel with a per-webhook shared secret needs no public-key distribution and runs orders of magnitude faster than asymmetric signing."
    },
    {
      "label": "High-throughput internal JWTs verified by 80 untrusted edge services",
      "bucket": "Ed25519",
      "feedback": "Untrusted verifiers must never hold a signing secret; Ed25519 keeps tokens small and verification fast."
    }
  ]
}
\`\`\`

**Recap:** use asymmetric signatures whenever verifiers should not be able to forge, default to Ed25519 (or RFC 6979 ECDSA P-256 for FIPS/hardware enclaves), pin verifier algorithm allowlists to kill \`alg\` confusion, and include key IDs plus domain separation on every signed envelope.

**Sources:** [RFC 8032, EdDSA and Ed25519](https://www.rfc-editor.org/rfc/rfc8032.html) · [RFC 6979, Deterministic ECDSA](https://www.rfc-editor.org/rfc/rfc6979.html) · [FIPS 186-5, Digital Signature Standard](https://csrc.nist.gov/pubs/fips/186-5/final)
`.trim()

const hashesHmacKdfTeach = `
## Three hash jobs engineers constantly mix up

Cryptographic hash functions look deceptively interchangeable because every one of them takes bytes in and spits fixed-length hex out. In practice, picking the wrong primitive creates subtle breaks. A **plain cryptographic hash** (SHA-256, SHA-3, BLAKE3) gives collision resistance and integrity over public data, nothing more. A **MAC** (HMAC-SHA256, KMAC) proves authenticity between parties sharing a secret key. A **KDF** (HKDF or Argon2id) derives strong cryptographic keys from either high-entropy shared secrets or low-entropy human passwords.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Primitive family",
    "Input entropy",
    "Secret key?",
    "Designed speed",
    "Primary production job"
  ],
  "rows": [
    [
      "SHA-256 / SHA-3 / BLAKE3",
      "Any public data",
      "No",
      "Very fast (GB/s)",
      "Content addressing, Merkle trees, file checksums"
    ],
    [
      "HMAC-SHA256",
      "Message + secret",
      "Yes",
      "Very fast",
      "Webhooks, API request signing, session MACs"
    ],
    [
      "HKDF (RFC 5869)",
      "High-entropy IKM",
      "Optional salt",
      "Very fast",
      "Splitting one shared secret into subkeys with domain labels"
    ],
    [
      "Argon2id / scrypt / bcrypt",
      "Low-entropy password",
      "Per-user salt",
      "Deliberately slow (50-200 ms)",
      "Password verification, passphrase-derived vault keys"
    ]
  ],
  "highlightCols": [
    "Primary production job"
  ],
  "caption": "Match the hash primitive to input entropy and whether a secret key is involved; swapping fast KDFs and password KDFs is one of the highest-impact crypto bugs."
}
\`\`\`

## Length-extension attacks and why HMAC exists

SHA-256 and SHA-512 use the **Merkle-Damgard** construction: they absorb input blocks sequentially and output their final internal compression state directly as the digest. That internal state is all an attacker needs to keep hashing more data. If a naive API authenticates requests with \`SHA256(secret || message)\`, anyone who sees one valid digest and knows the secret's length can append \`&role=admin\` and compute \`SHA256(secret || message || padding || '&role=admin')\` without ever knowing \`secret\`.

**HMAC** defeats length extension structurally by wrapping two nested hash passes with XORed key pads: \`H((K XOR opad) || H((K XOR ipad) || message))\`. The outer hash seals the inner state so it cannot be continued. Newer sponge and tree hashes like **SHA-3 (Keccak)** and **BLAKE3** are immune to length extension natively, and BLAKE3 adds SIMD tree parallelism that hits 3-10 GB/s on modern CPUs plus built-in keyed MAC and KDF modes.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "hash-length-extension",
  "prompt": "A legacy download service signs URLs using SHA-256(secret + query_string). An attacker captures a valid link '?file=report.pdf&role=viewer'. Which vulnerability applies?",
  "options": [
    {
      "label": "Attacker can append extra parameters and forge a valid digest",
      "correct": true,
      "feedback": "Right. SHA-256's Merkle-Damgard structure leaks its internal chaining state in the digest, enabling a length-extension attack that appends '&role=admin' without knowing the secret. Replace with HMAC-SHA256."
    },
    {
      "label": "Attacker can invert SHA-256 to recover the raw secret bytes",
      "feedback": "SHA-256 remains preimage-resistant; length extension does not reveal the secret key itself, yet it still lets attackers forge authenticated suffixes."
    },
    {
      "label": "Attacker can collide two arbitrary PDFs within seconds on a GPU",
      "feedback": "SHA-256 collision resistance requires ~2^128 work and remains unbroken. The bug here is misusing a raw hash as a MAC."
    }
  ]
}
\`\`\`

## High-entropy KDFs vs memory-hard password KDFs

Both **HKDF** and **Argon2id** are called Key Derivation Functions, yet swapping them is a classic security failure. Use **HKDF** when your input key material already has full cryptographic entropy, such as an X25519 Diffie-Hellman shared secret or a 256-bit KMS master key. HKDF runs in two fast stages: **Extract** concentrates uneven entropy (like an elliptic-curve coordinate) into a uniform pseudorandom key using an optional salt, and **Expand** stretches it into multiple independent keys bound to explicit \`info\` context strings (domain separation).

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "HKDF Extract-and-Expand key separation",
  "stages": [
    {
      "label": "High-entropy IKM",
      "note": "e.g., X25519 shared secret or KMS root key"
    },
    {
      "label": "HKDF-Extract",
      "note": "PRK = HMAC(salt, IKM) produces uniform 32-byte key"
    },
    {
      "label": "HKDF-Expand ('enc')",
      "note": "info='v1-aes-gcm-key' -> encryption subkey"
    },
    {
      "label": "HKDF-Expand ('mac')",
      "note": "info='v1-hmac-key' -> independent auth subkey"
    }
  ],
  "highlight": [
    "HKDF-Extract",
    "HKDF-Expand ('enc')",
    "HKDF-Expand ('mac')"
  ],
  "caption": "Never reuse one raw master secret across two algorithms. HKDF-Expand with distinct info labels guarantees cryptographically independent subkeys."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "hash-hkdf-password-trap",
  "prompt": "A backend team hashes user login passwords with HKDF-SHA256 using a fresh 128-bit random salt per user. If the user database leaks, what breaks first?",
  "options": [
    {
      "label": "Per-user salts fail to stop rainbow tables",
      "feedback": "Unique 128-bit salts already defeat precomputed rainbow tables. The real weakness is how fast an attacker can brute-force each salted digest."
    },
    {
      "label": "GPUs test billions of candidate passwords per second offline",
      "correct": true,
      "feedback": "Right. HKDF is built to run at wire speed on high-entropy secrets, not to throttle offline guessing. Human passwords need a deliberately slow, memory-hard KDF like Argon2id."
    },
    {
      "label": "HKDF-Expand exposes the salt in plaintext and triggers length extension",
      "feedback": "HKDF uses HMAC internally, so it is immune to length extension, and salts are always stored in plaintext by design."
    }
  ]
}
\`\`\`

Never feed a user password into HKDF or raw SHA-256. Human passwords have low entropy (often under 40 bits), and GPUs evaluate billions of SHA-256 or HKDF hashes per second. Use a **memory-hard password KDF**, specifically **Argon2id** (RFC 9106), configured with a unique 128-bit random salt per user and tuned for tens of MiB of RAM plus 50-100 ms of latency. Requiring large fast memory starves GPU and ASIC cracking rigs far more effectively than CPU iteration loops like PBKDF2 ever could.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "hash-kdf-matcher",
  "prompt": "Pick the right primitive for each backend requirement.",
  "buckets": [
    "BLAKE3 / SHA-256",
    "HKDF-SHA256",
    "Argon2id"
  ],
  "items": [
    {
      "label": "Deriving an encryption key from a user's master vault passphrase",
      "bucket": "Argon2id",
      "feedback": "Passphrases have low entropy and face offline brute force; memory-hard Argon2id prices every guess."
    },
    {
      "label": "Splitting a TLS Diffie-Hellman secret into client and server traffic keys",
      "bucket": "HKDF-SHA256",
      "feedback": "A DH secret already has high entropy; HKDF quickly extracts uniform randomness and separates subkeys by label."
    },
    {
      "label": "Computing content addresses for 4 GB container image layers",
      "bucket": "BLAKE3 / SHA-256",
      "feedback": "Public content addressing needs fast collision-resistant hashing with no secret key."
    },
    {
      "label": "Deriving per-tenant subkeys from a single 256-bit KMS root key",
      "bucket": "HKDF-SHA256",
      "feedback": "HKDF-Expand with info='tenant:<id>' derives independent tenant keys deterministically and safely."
    }
  ]
}
\`\`\`

**Recap:** never build a MAC with \`SHA256(key || msg)\` (use HMAC or BLAKE3 keyed mode), never feed passwords into fast hashes or HKDF (use Argon2id with per-user salts), and always separate multi-purpose keys with HKDF \`info\` labels.

**Sources:** [RFC 2104, HMAC](https://www.rfc-editor.org/rfc/rfc2104.html) · [RFC 5869, HKDF](https://www.rfc-editor.org/rfc/rfc5869.html) · [BLAKE3 Specification](https://github.com/BLAKE3-team/BLAKE3-specs/blob/master/blake3.pdf)
`.trim()

const randomnessKeyHygieneTeach = `
## Predictable randomness breaks perfect ciphers

Even AES-256 and Ed25519 collapse if the random bits feeding your keys, nonces, session tokens, or password-reset links can be predicted. Non-cryptographic PRNGs like JavaScript's \`Math.random()\` (xorshift128+) or Python's \`random\` (Mersenne Twister) are designed for simulation speed, not unpredictability. Observing just a handful of consecutive outputs lets an attacker reconstruct the entire internal state and predict every past and future token.

Always draw security-sensitive bytes from an OS-backed **CSPRNG (Cryptographically Secure Pseudorandom Number Generator)**: \`/dev/urandom\` or \`getrandom()\` on Linux, \`crypto.randomBytes\` / \`crypto.getRandomValues\` in Node and browsers, or \`secrets.token_bytes\` in Python. On modern Linux kernels, \`getrandom()\` blocks briefly only during early boot until the entropy pool initializes and never depletes afterward, avoiding the legacy \`/dev/random\` stall bug. Watch out for timestamp-bearing IDs too: **UUIDv1** and the timestamp prefix of **UUIDv7** are predictable by design, so use them for database ordering, never as unguessable bearer tokens or password-reset links.

**Interview nuance:** Garbage-collected runtimes (Java, Go, Node, Python) make true memory zeroization tricky because immutable strings are copied during heap compaction. Keep raw keys inside explicit byte arrays (\`Buffer\`, \`Uint8Array\`, \`byte[]\`), overwrite them with zeros in a \`finally\` block, disable core dumps on containers, and never interpolate secrets into structured logs or exception messages.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Hygiene boundary",
    "Unsafe pattern",
    "Safe production pattern",
    "Failure if skipped"
  ],
  "rows": [
    [
      "Random generation",
      "Math.random(), random.randint(), UUIDv1",
      "crypto.getRandomValues, secrets.token_bytes, UUIDv4/v7 + CSPRNG",
      "Attackers predict reset tokens, session IDs, or nonces"
    ],
    [
      "Secret comparison",
      "mac === expectedMac or Buffer.equals()",
      "crypto.timingSafeEqual() after length check / HMAC double-compare",
      "Timing side-channel leaks MAC one byte at a time"
    ],
    [
      "Key reuse",
      "One AES key used for both JWT HMAC and DB encryption",
      "Distinct keys derived via HKDF with purpose-specific info strings",
      "Cross-protocol oracle or blast-radius amplification"
    ],
    [
      "Memory handling",
      "Immutable strings or logged env dumps holding raw keys",
      "Byte buffers zeroized after use; secrets excluded from logs and dumps",
      "Heap dumps, core files, or swap leak raw key material"
    ]
  ],
  "highlightCols": [
    "Safe production pattern"
  ],
  "caption": "Most production cryptographic breaks happen in glue code around the primitives: weak RNGs, early-exit equality checks, reused keys, and leaked memory."
}
\`\`\`

## Constant-time comparisons and timing side-channels

Standard equality operators (\`===\`, \`memcmp\`) return \`false\` on the very first mismatching byte. If an API checks a webhook HMAC or API token with \`===\`, a guess whose first byte matches executes slightly more CPU instructions before rejecting than a guess that fails on byte zero. Over a low-jitter local network (or averaged across thousands of remote requests), an attacker can measure nanosecond-to-microsecond differences and forge a 32-byte MAC in at most \`32 * 256 = 8,192\` guesses instead of \`2^256\`.

Use \`crypto.timingSafeEqual\` (Node), \`hmac.compare_digest\` (Python), or \`subtle.ConstantTimeCompare\` (Go). Better yet, when input lengths could vary (like comparing user-supplied tokens of different lengths), compare \`HMAC(ephemeral_key, user_input)\` against \`HMAC(ephemeral_key, expected)\` in constant time so even the length comparison never leaks secret length.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "hygiene-timing-mac",
  "prompt": "An internal billing service validates a 32-byte webhook signature using 'if (receivedSig !== expectedSig) return 401'. An engineer argues network jitter makes timing attacks impossible. What is the real risk?",
  "options": [
    {
      "label": "Attackers average repeated timings to recover the MAC byte by byte",
      "correct": true,
      "feedback": "Right. Statistical averaging over a few thousand requests cancels network noise, especially from a same-VPC or cloud neighbor. Constant-time comparison costs almost nothing and closes the oracle permanently."
    },
    {
      "label": "Attackers can brute-force the 32-byte HMAC key offline in minutes",
      "feedback": "A timing leak on comparison does not expose the underlying HMAC key offline; it lets an attacker forge a valid signature for one chosen message online."
    },
    {
      "label": "Zero practical risk once requests traverse at least one load balancer",
      "feedback": "Published attacks (Timeless Timing Attacks over HTTP/2 multiplexing) measure sub-microsecond server timing differences even across the public internet."
    }
  ]
}
\`\`\`

## Key separation, zeroization, and zero-downtime key rotation

**Key separation** enforces one key per cryptographic purpose: never share a key between encryption and signing, or between environments (staging and prod). If you derive subkeys from a root secret, bind every key to a unique HKDF label. In memory, hold plaintext DEKs in mutable byte buffers rather than immutable heap strings (which garbage collectors copy and leave behind), wipe them with zeros immediately after use, and disable core dumps in containers handling raw keys.

Finally, design **dual-read key rotation** from day one so rotating a key is a routine config change instead of an outage. Every ciphertext and signed token carries an explicit \`kid\` (key version ID) in its unencrypted header.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Zero-downtime dual-read key rotation lifecycle",
  "stages": [
    {
      "label": "1. Stage v2",
      "note": "Generate kid=v2 and distribute to all verifiers/decryptors"
    },
    {
      "label": "2. Dual-read active",
      "note": "Services accept both v1 and v2; writers still emit v1"
    },
    {
      "label": "3. Flip writers",
      "note": "New encryptions/signatures switch to kid=v2"
    },
    {
      "label": "4. Drain or re-wrap",
      "note": "Wait for v1 tokens to expire or re-wrap stored DEKs to v2"
    },
    {
      "label": "5. Retire v1",
      "note": "Confirm zero v1 reads in telemetry, then disable and destroy v1"
    }
  ],
  "highlight": [
    "2. Dual-read active",
    "3. Flip writers",
    "5. Retire v1"
  ],
  "caption": "Never deploy a new key and switch writers in the same step: readers with stale caches will reject valid traffic until v2 is widely propagated."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "hygiene-rotation-order",
  "prompt": "Separate safe key-hygiene practices from practices that cause breaches or outages.",
  "buckets": [
    "Safe hygiene",
    "Causes breach or outage"
  ],
  "items": [
    {
      "label": "Propagating v2 to all readers before any writer emits v2",
      "bucket": "Safe hygiene",
      "feedback": "Dual-read staging guarantees no service rejects freshly minted v2 tokens or ciphertexts."
    },
    {
      "label": "Deriving session keys with Math.random() seeded by Date.now()",
      "bucket": "Causes breach or outage",
      "feedback": "Timestamps and non-crypto PRNGs make session keys trivially predictable."
    },
    {
      "label": "Tagging every ciphertext envelope with an unencrypted kid header",
      "bucket": "Safe hygiene",
      "feedback": "Explicit key versions let decryptors select the exact key version in O(1) without trial decryption."
    },
    {
      "label": "Deleting v1 immediately after flipping writers to v2",
      "bucket": "Causes breach or outage",
      "feedback": "Existing ciphertexts and in-flight tokens signed under v1 fail instantly until drained or re-wrapped."
    }
  ]
}
\`\`\`

**Recap:** always source keys and tokens from OS CSPRNGs, compare MACs and tokens in constant time, enforce strict one-key-per-purpose separation with buffer zeroization, and embed \`kid\` versions so every rotation follows a calm dual-read lifecycle.

**Sources:** [NIST SP 800-90A Rev. 1, DRBG](https://csrc.nist.gov/pubs/sp/800/90/a/r1/final) · [NIST SP 800-57 Part 1, Key Management](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final) · [Web Crypto API, getRandomValues](https://www.w3.org/TR/WebCryptoAPI/)
`.trim()

const diffieHellmanHandshakeTeach = `
## Ephemeral Diffie-Hellman and why Forward Secrecy matters

To talk privately over an untrusted network, two peers need a shared symmetric key without ever sending that key over the wire. **X25519 Elliptic-Curve Diffie-Hellman (ECDH)** solves this: Alice picks a random 32-byte scalar \`a\` and sends public point \`A = a*G\`; Bob picks \`b\` and sends \`B = b*G\`. Both independently compute the same 32-byte shared secret \`S = a*B = b*A = a*b*G\`, then run HKDF over \`S\` and the handshake transcript to derive AEAD traffic keys.

If Bob reused one static private key for every connection, an adversary could record encrypted traffic for years ("harvest now, decrypt later") and retroactively decrypt every session the day Bob's server key leaks. **Ephemeral Diffie-Hellman (ECDHE)** generates a fresh \`(a, A)\` and \`(b, B)\` per session and erases them once traffic keys are derived. Compromising Bob's long-term identity key tomorrow cannot decrypt yesterday's recordings. That property is **Forward Secrecy (FS)**.

## Authentication stops MitM; TLS 1.3 1-RTT vs 0-RTT

Raw Diffie-Hellman has zero authentication: an active Man-in-the-Middle (MitM) can stand between Alice and Bob, run one ECDH exchange with Alice and another with Bob, and silently read and modify every message. To defeat MitM, peers bind ephemeral public keys to authenticated identities using digital signatures over the entire handshake transcript (in TLS, via an X.509 certificate chain signed by a trusted CA).

**TLS 1.3 (RFC 8446)** trimmed the handshake from 2-RTT to **1-RTT** by sending the client's X25519 key share inside the very first \`ClientHello\`, and dropped static RSA key transport entirely so every TLS 1.3 connection has Forward Secrecy. For repeat visitors, TLS 1.3 also offers **0-RTT Early Data** using a cached Pre-Shared Key (PSK) from a prior session: the client sends application bytes alongside \`ClientHello\`. The catch is brutal: 0-RTT early data lacks Forward Secrecy against **Session Ticket Encryption Key (STEK)** compromise and is **replayable** by any network observer. Even on standard 1-RTT resumption, operators must rotate STEKs in memory every few hours across edge PoPs so a compromised edge server cannot decrypt weeks of resumed sessions retroactively.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "TLS 1.3 1-RTT handshake vs 0-RTT replay hazard",
  "actors": [
    { "id": "client", "label": "Client" },
    { "id": "attacker", "label": "On-path attacker" },
    { "id": "server", "label": "Server" }
  ],
  "toggles": [
    {
      "id": "zeroRtt",
      "label": "Enable 0-RTT early data",
      "description": "Client sends POST /transfer inside flight 1 using a cached PSK"
    }
  ],
  "steps": [
    {
      "from": "client",
      "to": "server",
      "label": "ClientHello + ephemeral X25519 share A",
      "kind": "request",
      "when": "!zeroRtt"
    },
    {
      "from": "server",
      "to": "client",
      "label": "ServerHello (B) + Cert + CertVerify sig + Finished",
      "kind": "response",
      "when": "!zeroRtt",
      "state": { "fs": "yes (ephemeral a*b*G)", "replayable": "no" }
    },
    {
      "from": "client",
      "to": "server",
      "label": "Finished + AEAD HTTP request (1-RTT complete)",
      "kind": "request",
      "when": "!zeroRtt"
    },
    {
      "from": "client",
      "to": "server",
      "label": "ClientHello + PSK + 0-RTT AEAD(POST /transfer $500)",
      "kind": "request",
      "when": "zeroRtt",
      "state": { "fs": "no (PSK-derived)", "replayable": "YES" }
    },
    {
      "from": "attacker",
      "to": "server",
      "label": "Replays captured flight 1 to another edge PoP",
      "kind": "request",
      "status": "error",
      "when": "zeroRtt",
      "predict": {
        "question": "The edge PoP holds the same TLS session ticket key and has no global replay cache. What happens when the attacker replays flight 1?",
        "options": [
          "The server decrypts and executes POST /transfer a second time",
          "The server rejects it because AEAD tags block cross-PoP replays",
          "The server falls back to 1-RTT and drops the early payload"
        ]
      }
    },
    {
      "from": "server",
      "to": "client",
      "label": "Duplicate transfer executes unless endpoint is strictly idempotent",
      "kind": "note",
      "status": "error",
      "when": "zeroRtt"
    }
  ],
  "caption": "Only enable TLS 1.3 0-RTT on strictly idempotent read endpoints (or carry application-level idempotency keys), because replay caches cannot stay synchronized globally across edge PoPs without killing latency."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "dh-0rtt-rule",
  "prompt": "Your CDN edge team proposes turning on TLS 1.3 0-RTT globally across all API routes to cut mobile checkout p50 by 40 ms. Which engineering stance is right?",
  "options": [
    {
      "label": "Allow 0-RTT only on safe, idempotent requests like GET reads",
      "correct": true,
      "feedback": "Right. Early data can be replayed across edge nodes before the handshake finishes. Restrict 0-RTT to safe idempotent routes (or reject non-GET early data with HTTP 425 Too Early) so mutations like POST /checkout always wait for 1-RTT."
    },
    {
      "label": "Enable 0-RTT everywhere since AES-GCM tags stop replayed packets",
      "feedback": "AEAD tags prove the packet came from the client, not that the server has not already processed that same flight on another PoP."
    },
    {
      "label": "Disable TLS 1.3 entirely and downgrade to TLS 1.2 session tickets",
      "feedback": "TLS 1.3 1-RTT is faster and safer than TLS 1.2; you only need to gate 0-RTT early data, not abandon TLS 1.3."
    }
  ]
}
\`\`\`

## The Noise Protocol Framework for non-web protocols

TLS carries decades of ASN.1/X.509 certificate parsing and cipher-suite negotiation baggage. When building VPNs (WireGuard), peer-to-peer transports (libp2p), or messaging channels (WhatsApp), engineers often choose the **Noise Protocol Framework**. Noise composes Diffie-Hellman operations (static \`s\` and ephemeral \`e\`) into small, formally analyzed handshake patterns with zero negotiation complexity.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Handshake",
    "Static keys known upfront?",
    "Round trips",
    "Identity hiding",
    "Typical deployment"
  ],
  "rows": [
    [
      "Noise XX",
      "Neither peer knows the other",
      "1.5 RTT (3 messages)",
      "Mutual static keys encrypted",
      "Dynamic mesh peers, libp2p, first-time pairing"
    ],
    [
      "Noise IK",
      "Initiator knows responder static key",
      "1 RTT (2 messages, 0-RTT payload option)",
      "Initiator identity encrypted to responder",
      "WireGuard VPN, mobile clients calling pinned API server"
    ],
    [
      "TLS 1.3 (1-RTT)",
      "Client trusts CA root store",
      "1 RTT",
      "Server cert encrypted; SNI visible unless ECH used",
      "Public web, browsers, enterprise mTLS"
    ]
  ],
  "highlightCols": [
    "Typical deployment"
  ],
  "caption": "Noise IK is the reason WireGuard fits in ~4,000 lines of kernel code: the client already knows the server's static Curve25519 key, eliminating X.509 parsing entirely."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "dh-protocol-properties",
  "prompt": "Classify each security property by which handshake mechanism actually provides it.",
  "buckets": [
    "Ephemeral ECDH",
    "Signed transcript / static key",
    "Neither (still vulnerable)"
  ],
  "items": [
    {
      "label": "Past sessions stay secret if the server key leaks next month",
      "bucket": "Ephemeral ECDH",
      "feedback": "Forward secrecy comes from generating and erasing fresh ephemeral keys per session."
    },
    {
      "label": "Active network attacker cannot swap ephemeral keys in flight",
      "bucket": "Signed transcript / static key",
      "feedback": "Authenticating the handshake transcript binds the ephemeral keys to a verified peer identity."
    },
    {
      "label": "Preventing replay of TLS 1.3 0-RTT early data across global edge PoPs",
      "bucket": "Neither (still vulnerable)",
      "feedback": "Neither ephemeral DH (not yet completed in flight 1) nor signatures block 0-RTT replay; the application must enforce idempotency or return HTTP 425."
    },
    {
      "label": "WireGuard authenticating both client and server in one round trip",
      "bucket": "Signed transcript / static key",
      "feedback": "Noise IK mixes static-static and ephemeral-static DH values into the chaining key, authenticating both sides without X.509 certificates."
    }
  ]
}
\`\`\`

**Recap:** ephemeral X25519 ECDH buys Forward Secrecy, transcript authentication kills MitM, TLS 1.3 0-RTT must be gated to idempotent routes (or rejected with HTTP 425), and Noise \`IK\`/\`XX\` replaces TLS's PKI overhead when peers manage raw public keys.

**Sources:** [RFC 7748, Elliptic Curves for Security](https://www.rfc-editor.org/rfc/rfc7748.html) · [RFC 8446, TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446.html) · [Noise Protocol Framework](https://noiseprotocol.org/noise.html)
`.trim()

const e2eeSignalDoubleRatchetTeach = `
## Asynchronous session setup with X3DH

TLS assumes both peers are online at the same instant to trade ephemeral keys. Messaging apps cannot assume that: Alice often texts Bob while Bob's phone is in airplane mode. The **Signal Protocol** solves asynchronous key agreement with **X3DH (Extended Triple Diffie-Hellman)**. Before going offline, Bob uploads a public **pre-key bundle** to the untrusted relay server containing three things: his long-term **Identity Key (IK)**, a periodically rotated **Signed Pre-Key (SPK)** signed by IK, and a batch of single-use **One-Time Pre-Keys (OPKs)**.

When Alice writes to Bob, she fetches Bob's bundle, verifies the signature on SPK, and runs three or four DH exchanges combining her Identity Key and a fresh ephemeral key with Bob's IK, SPK, and one popped OPK (the server deletes that OPK immediately so no second caller reuses it). Alice derives the initial root key, encrypts her first message, and sends it to the relay. Even if the server is malicious, it never sees any private key and cannot decrypt the message; the only power it has is omitting an OPK, which degrades initial forward secrecy slightly until Bob replies.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "X3DH pre-key server and Double Ratchet message relay",
  "reveal": "all",
  "nodes": [
    { "id": "alice", "label": "Alice device (IK_A, ratchet state)", "kind": "client" },
    { "id": "prekey", "label": "Pre-key bundle store (IK_B, SPK_B, OPK_B)", "kind": "db" },
    { "id": "relay", "label": "Untrusted message relay (ciphertext only)", "kind": "service" },
    { "id": "bob", "label": "Bob device (deletes used OPK_B)", "kind": "client" }
  ],
  "edges": [
    { "from": "bob", "to": "prekey", "kind": "async", "label": "publishes public pre-key bundle" },
    { "from": "alice", "to": "prekey", "kind": "sync", "label": "fetches bundle + pops 1 OPK" },
    { "from": "alice", "to": "relay", "kind": "async", "label": "X3DH header + ratcheted AEAD msg" },
    { "from": "relay", "to": "bob", "kind": "async", "label": "delivers ciphertext when online" }
  ],
  "caption": "The server stores only public pre-key bundles and opaque ciphertext blobs. Security relies on clients verifying identity keys out of band or via Key Transparency."
}
\`\`\`

## Two ratchets: Forward Secrecy and Post-Compromise Security

Once X3DH establishes a shared **Root Key**, the **Double Ratchet** protects every message in an ongoing conversation by combining two ratchets:

1. **Symmetric KDF chain ratchet (every message):** Each sent message advances a chain key via HMAC/HKDF into \`(next_chain_key, message_key)\`, then immediately deletes the old chain key and message key. If an attacker steals Bob's phone state today, they cannot roll the one-way KDF backward to read older messages (**Forward Secrecy**).
2. **Diffie-Hellman ratchet (every turn change):** Every message header carries the sender's fresh ephemeral DH public key. Whenever the conversation ping-pongs from Alice to Bob and back, both sides run a new X25519 DH step and mix the fresh shared secret into the Root Key. If an attacker stole Alice's entire ratchet state at message 10 (passive compromise), one unanswered turn exchange injects fresh randomness the attacker does not know, locking them out of message 12 onward. That self-healing property is **Post-Compromise Security (PCS)**, also called Future Secrecy.

![End-to-end encrypted messaging with Double Ratchet keys through an untrusted relay](/images/learn/system-design/e2ee-double-ratchet.jpg)

\`\`\`cswidget
{
  "type": "steps",
  "title": "How the Double Ratchet self-heals after a state compromise",
  "frames": [
    {
      "note": "Normal flow: Alice sends msg 1 and msg 2 on her sending chain. Each message derives a unique message key via KDF and deletes the previous key immediately.",
      "rows": [
        {
          "label": "Alice chain",
          "cells": [
            { "text": "CK0 -> MK1", "state": "dim" },
            { "text": "CK1 -> MK2", "state": "active" }
          ]
        },
        {
          "label": "attacker sees",
          "cells": [
            { "text": "opaque ciphertext", "state": "normal" }
          ]
        }
      ]
    },
    {
      "note": "Compromise at msg 2: malware snapshots Alice's RAM, stealing her current Root Key and Chain Key. Because CK0 and MK1 were deleted, msg 1 stays safe (Forward Secrecy), but the attacker can follow Alice's KDF chain for msg 3.",
      "rows": [
        {
          "label": "stolen state",
          "cells": [
            { "text": "RK + CK2 copied", "state": "dropped" },
            { "text": "MK1 already erased", "state": "new" }
          ]
        },
        {
          "label": "attacker can read",
          "cells": [
            { "text": "msg 3 (same chain)", "state": "dropped" }
          ]
        }
      ]
    },
    {
      "note": "Bob replies with a brand-new ephemeral DH public key DH_B2. Both Bob and Alice compute DH(DH_A, DH_B2) using Bob's fresh private scalar that never existed during the snapshot.",
      "predict": {
        "question": "Bob sends a reply carrying a fresh ephemeral DH key DH_B2. Can the passive attacker who snapped Alice's state at msg 2 decrypt Bob's reply?",
        "options": [
          "No, because Bob's fresh ephemeral private key was never in Alice's RAM",
          "Yes, because the attacker still holds the Root Key from message 2",
          "Only if Bob skips uploading a new One-Time Pre-Key to the server"
        ]
      },
      "rows": [
        {
          "label": "DH ratchet step",
          "cells": [
            { "text": "fresh DH(a, b2)", "state": "new" },
            { "text": "new RK2 derived", "state": "new" }
          ]
        },
        {
          "label": "attacker view",
          "cells": [
            { "text": "locked out (PCS!)", "state": "active" }
          ]
        }
      ]
    }
  ],
  "caption": "Symmetric KDF ratcheting heals the past (Forward Secrecy); DH ratcheting on every reply heals the future (Post-Compromise Security)."
}
\`\`\`

## Out-of-order delivery and skipped message keys

Mobile networks drop, duplicate, and reorder packets constantly. If message 5 arrives before message 3, Bob cannot simply advance his chain key past 3 and throw MK3 away, or message 3 becomes permanently unreadable. The Double Ratchet solves this by caching **skipped message keys** in a bounded local dictionary keyed by \`(sender_dh_pub, msg_number)\`. Bob advances the chain to 5, stores MK3 and MK4, decrypts 5 immediately, and deletes MK3 the instant message 3 finally arrives. Bounding the maximum skip count (e.g., 1,000 keys) and expiring old skipped keys prevents a malicious sender from sending \`msg_number = 999,999,999\` to trigger a memory or CPU DoS on Bob's phone.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "signal-skipped-dos",
  "prompt": "A peer sends a Double Ratchet message header claiming message index 5,000,000 on the current chain. What happens if your client derives and caches every skipped key blindly?",
  "options": [
    {
      "label": "The client skips straight to 5,000,000 in O(1) time",
      "feedback": "Symmetric KDF chains are sequential hash steps; you cannot jump to step N without computing every intermediate key."
    },
    {
      "label": "CPU spin and RAM exhaustion trigger a client DoS",
      "correct": true,
      "feedback": "Right. Computing and storing millions of intermediate KDF keys freezes or crashes the receiver. Always enforce a hard MAX_SKIP cap (such as 1,000) and reject headers that jump past it."
    },
    {
      "label": "Post-Compromise Security breaks across the whole conversation",
      "feedback": "PCS depends on DH ratchet steps, not symmetric chain indices; the immediate failure here is resource exhaustion on the receiver."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "signal-key-roles",
  "prompt": "Match each Signal Protocol key to the guarantee or lifecycle role it serves.",
  "buckets": [
    "X3DH offline setup",
    "Double Ratchet ongoing security"
  ],
  "items": [
    {
      "label": "One-Time Pre-Key (OPK) popped once from the relay server",
      "bucket": "X3DH offline setup",
      "feedback": "OPKs give the very first asynchronous message forward secrecy even before the recipient comes online."
    },
    {
      "label": "Bounded dictionary of skipped message keys",
      "bucket": "Double Ratchet ongoing security",
      "feedback": "Skipped keys preserve out-of-order delivery while deleting each key once its delayed packet arrives."
    },
    {
      "label": "Fresh ephemeral DH key attached to each reply header",
      "bucket": "Double Ratchet ongoing security",
      "feedback": "New DH keys on turn switches inject fresh entropy into the root key, driving Post-Compromise Security."
    },
    {
      "label": "Signed Pre-Key (SPK) rotated weekly and signed by Identity Key",
      "bucket": "X3DH offline setup",
      "feedback": "SPK serves as a fallback when a user's OPK pool temporarily empties while still tying the bundle to IK."
    }
  ]
}
\`\`\`

**Recap:** X3DH establishes authenticated E2EE sessions while recipients are offline using IK, SPK, and single-use OPKs; the Double Ratchet pairs per-message KDF steps (Forward Secrecy) with per-reply DH steps (Post-Compromise Security), bounded by a \`MAX_SKIP\` cache for reordered packets.

**Sources:** [Signal X3DH Specification](https://signal.org/docs/specifications/x3dh/) · [Signal Double Ratchet Algorithm](https://signal.org/docs/specifications/doubleratchet/) · [Signal PQXDH Extension](https://signal.org/docs/specifications/pqxdh/)
`.trim()

const groupE2eeMlsTeach = `
## Why pairwise E2EE collapses in large groups

The Double Ratchet is phenomenal for 1:1 chats, and small groups of 5-10 people can run **client-side pairwise fan-out**: Alice maintains N-1 separate Double Ratchet sessions and encrypts every message N-1 times. That simplicity hits a wall fast. In a 1,000-person enterprise channel, sending one 5 MB photo requires encrypting and uploading 999 separate ciphertexts (~5 GB from a single mobile uplink) and maintaining 999 independent ratchet states. Every member addition or removal costs O(N) handshakes, making large corporate or community E2EE groups unusable.

## Sender Keys: fast messaging, expensive removal

WhatsApp and Signal groups originally solved the upload bottleneck with **Sender Keys**. Each sender generates one symmetric chain key (their Sender Key), distributes it once to every group member over their pairwise Double Ratchet channels, and then encrypts each group message **once** under that symmetric chain key (plus a signature). The server fans out that single ciphertext to all N-1 recipients, dropping message send cost from O(N) to **O(1)**.

The hidden cost shows up the second someone leaves or is removed. Because the evicted member still holds everyone's current Sender Keys, every remaining member must re-generate and redistribute a fresh Sender Key to all N-1 others before sending again. In a 5,000-person group with constant churn, every single removal triggers O(N) pairwise re-keying, and an offline member who never sends a message cannot heal a compromised state quickly.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Group E2EE design",
    "Send message cost",
    "Remove member cost",
    "PCS healing",
    "Practical ceiling"
  ],
  "rows": [
    [
      "Pairwise Double Ratchet",
      "O(N) encrypts & uploads",
      "O(1) local drop",
      "Per-pair DH ratchet",
      "~10-50 members"
    ],
    [
      "Sender Keys",
      "O(1) encrypt & upload",
      "O(N) re-key per remaining sender",
      "Only on full O(N) re-distribution",
      "~100-1,000 members"
    ],
    [
      "MLS (RFC 9420 TreeKEM)",
      "O(1) encrypt & upload",
      "O(log N) path update",
      "O(log N) via leaf key update",
      "10,000-50,000+ members"
    ]
  ],
  "highlightCols": [
    "Remove member cost",
    "Practical ceiling"
  ],
  "caption": "MLS bridges the gap between O(1) message fan-out and strong Post-Compromise Security at enterprise group sizes."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "mls-removal-complexity",
  "prompt": "A 4,096-member E2EE engineering org removes one departing employee from its company-wide group. Under RFC 9420 MLS TreeKEM, roughly how many public-key encryptions must the committer perform to rotate the group secret?",
  "options": [
    {
      "label": "About 12 encryptions along the direct path to the tree root",
      "correct": true,
      "feedback": "Right. A binary ratchet tree of 4,096 leaves has height log2(4096) = 12. Updating the path encrypts fresh path secrets to only the 12 copath subtrees, achieving O(log N) re-keying instead of 4,095 pairwise messages."
    },
    {
      "label": "About 4,095 encryptions, one pairwise message per remaining member",
      "feedback": "That is Sender Keys or pairwise fan-out cost. MLS's TreeKEM binary ratchet tree exists specifically to collapse O(N) group re-keying to O(log N)."
    },
    {
      "label": "Zero encryptions because the Delivery Service simply drops them",
      "feedback": "An untrusted Delivery Service cannot enforce cryptographic eviction; the evicted member still holds the old epoch key until remaining members rotate the tree."
    }
  ]
}
\`\`\`

## How RFC 9420 MLS (TreeKEM) achieves O(log N)

**Messaging Layer Security (MLS, RFC 9420)** organizes group members as the leaves of a **binary Ratchet Tree**. Every interior node holds a key pair derived by hashing its child's path secret upward, and the root secret feeds the group's **epoch key schedule** (which derives O(1) symmetric message keys for all members in that epoch).

When Alice removes Bob or rotates her own key for Post-Compromise Security, she blanks Bob's leaf, picks a new leaf secret, hashes upward along her direct path of \`log2(N)\` ancestors, and encrypts each ancestor's new path secret under the public key of its **sibling (copath) subtree**. Every other member belongs to exactly one copath subtree, decrypts that single node's secret, and hashes upward to reach the identical new root secret.

MLS cleanly separates two server roles so the cryptography stays untrusted:
- **Delivery Service (DS):** stores asynchronous **KeyPackages** (like X3DH pre-key bundles), sequences competing **Commit** messages into a single strict epoch order (preventing group state forks), and fans out ciphertexts.
- **Authentication Service (AS):** binds cryptographic credentials to real user identities (certificates or enterprise directory assertions) so the DS cannot silently inject a rogue spy leaf into the tree.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "MLS architecture: untrusted Delivery Service vs Authentication Service",
  "reveal": "all",
  "nodes": [
    { "id": "as", "label": "Authentication Service (identity credentials)", "kind": "service" },
    { "id": "ds", "label": "Delivery Service (epoch sequencer & fan-out)", "kind": "service" },
    { "id": "kp", "label": "KeyPackage store (offline join keys)", "kind": "db" },
    { "id": "members", "label": "Group clients (shared Ratchet Tree, epoch E)", "kind": "client" }
  ],
  "edges": [
    { "from": "as", "to": "members", "kind": "sync", "label": "issues signed identity credentials" },
    { "from": "members", "to": "kp", "kind": "async", "label": "uploads fresh KeyPackages" },
    { "from": "members", "to": "ds", "kind": "sync", "label": "submits O(log N) Commit / O(1) App Msg" },
    { "from": "ds", "to": "members", "kind": "async", "label": "orders epoch E+1 & broadcasts ciphertext" }
  ],
  "caption": "The Delivery Service can drop messages or stall epochs, but it can never decrypt content or forge membership without compromising the Authentication Service."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "mls-component-jobs",
  "prompt": "Sort each responsibility to the MLS component that owns it.",
  "buckets": [
    "Delivery Service (DS)",
    "Authentication Service (AS)",
    "Group Clients (TreeKEM)"
  ],
  "items": [
    {
      "label": "Resolving a race when two admins submit Commits for epoch 42",
      "bucket": "Delivery Service (DS)",
      "feedback": "The DS imposes a single linear order on Commits so the group never forks into two incompatible epoch states."
    },
    {
      "label": "Proving that a newly added leaf key belongs to 'alice@acme.com'",
      "bucket": "Authentication Service (AS)",
      "feedback": "Without an AS verifying leaf credentials, a malicious DS could inject its own key under Alice's name."
    },
    {
      "label": "Encrypting fresh path secrets to log2(N) copath subtrees",
      "bucket": "Group Clients (TreeKEM)",
      "feedback": "All Ratchet Tree math and epoch key derivation happen strictly on endpoints."
    },
    {
      "label": "Storing public KeyPackages so offline users can be added asynchronously",
      "bucket": "Delivery Service (DS)",
      "feedback": "The DS buffers KeyPackages and Welcome messages until offline invitees reconnect."
    }
  ]
}
\`\`\`

**Recap:** pairwise Signal breaks past ~50 users on O(N) uploads, Sender Keys cut sending to O(1) but pay O(N) on every removal, and RFC 9420 MLS uses binary Ratchet Trees plus a sequencing Delivery Service and identity-binding Authentication Service to deliver O(1) sends and O(log N) group key updates for tens of thousands of members.

**Sources:** [RFC 9420, Messaging Layer Security](https://www.rfc-editor.org/rfc/rfc9420.html) · [RFC 9750, MLS Architecture](https://www.rfc-editor.org/rfc/rfc9750.html) · [Signal Sesame and Group Design](https://signal.org/docs/specifications/sesame/)
`.trim()

const e2eeRecoveryMultideviceTeach = `
## The product tension of real-world E2EE

Textbook E2EE is easy when every user owns one phone forever and never forgets a secret. Real users buy a new phone every two years, open chat on a laptop and iPad simultaneously, and drop their only device into a pool. Pure device-only keys mean a lost phone erases ten years of message history forever, driving users back to unencrypted services. Naive cloud backups ("just store a copy of the private key on our server") silently destroy E2EE. Production trust systems live in the narrow band between those two cliffs.

## Multi-device linking without sharing one static identity

When a user links a new laptop to an existing phone, you have two choices: clone the phone's identity key onto the laptop (fragile, breaks per-device revocation and forward secrecy isolation) or give **each device its own identity key pair** and link them via a signed device list (Signal's Sesame model, WhatsApp Multi-Device, and MLS leaf-per-device).

During linking, the laptop displays a QR code containing its fresh public key and a short symmetric secret. The already-authenticated phone scans the QR code, signs an updated device manifest adding the laptop's public key, and optionally transfers recent encrypted chat history over an ephemeral direct or relayed E2EE channel. If the laptop is stolen later, the phone publishes a new signed manifest removing that device key without resetting the user's primary identity.

## Encrypted cloud backups and HSM-throttled PINs

How do you restore encrypted backups on a brand-new phone when the old phone is gone? Requiring every user to print a 256-bit recovery hex key fails in consumer products: most people lose the paper. Letting users protect the backup with a 6-digit PIN fails offline: an attacker who dumps your backup blob store tries all 1,000,000 PINs with Argon2id on GPUs in hours.

The production breakthrough (used by **Apple iCloud Keychain Escrow** and **Signal Secure Value Recovery / SVR**) is **HSM-enforced rate-limiting over a hardware-attested enclave**. The client splits or guards the backup key with a cluster of tamper-resistant HSMs or confidential enclaves (e.g., Intel SGX / custom HSMs) running attested code that enforces a strict global guess counter, such as **10 failed PIN attempts max** before permanently wiping the record. Neither the cloud operator nor a database thief can run offline brute force, because the secret never leaves the attested enclave without the PIN and the enclave enforces the attempt cap.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "HSM-throttled E2EE backup recovery and Key Transparency",
  "reveal": "all",
  "nodes": [
    { "id": "newphone", "label": "New phone (user enters 6-digit PIN)", "kind": "client" },
    { "id": "svr", "label": "Attested HSM / SVR enclave (max 10 tries)", "kind": "service" },
    { "id": "blob", "label": "Encrypted backup blob store (AEAD)", "kind": "db" },
    { "id": "kt", "label": "Key Transparency log (verifiable directory)", "kind": "db" }
  ],
  "edges": [
    { "from": "newphone", "to": "svr", "kind": "sync", "label": "attested channel + PIN proof" },
    { "from": "svr", "to": "newphone", "kind": "feedback", "label": "releases 256-bit backup root key" },
    { "from": "newphone", "to": "blob", "kind": "sync", "label": "downloads AEAD history & decrypts locally" },
    { "from": "newphone", "to": "kt", "kind": "async", "label": "publishes new device key + verifies audit proof" }
  ],
  "caption": "Separating the high-entropy backup blob from an attested attempt-limited enclave turns a human-memorable PIN into an un-bruteforceable recovery factor."
}
\`\`\`

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Recovery method",
    "Survives losing all devices?",
    "Survives server DB dump?",
    "Main operational tradeoff"
  ],
  "rows": [
    [
      "256-bit printed recovery code",
      "Yes, if user kept the code",
      "Yes (full 256-bit entropy)",
      "High user lockout rate when code is misplaced"
    ],
    [
      "HSM / SVR throttled PIN",
      "Yes (human-memorable PIN)",
      "Yes (offline brute force blocked)",
      "Requires attested HSM/TEE fleet and quorum availability"
    ],
    [
      "Passkey with WebAuthn PRF",
      "Yes, if passkey syncs across OS cloud",
      "Yes (high-entropy PRF output)",
      "Shifts backup trust onto OS passkey sync provider"
    ],
    [
      "Password + Argon2id only (no HSM)",
      "Yes",
      "Weak for short PINs or reused passwords",
      "Offline GPU cracking breaks low-entropy secrets"
    ]
  ],
  "highlightCols": [
    "Main operational tradeoff"
  ],
  "caption": "Passkey WebAuthn PRF derives a deterministic high-entropy key from a synced passkey, offering a clean UX alternative when users already trust iCloud or Google Password Manager."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "e2ee-pin-enclave",
  "prompt": "A messaging startup encrypts user chat backups with AES-256-GCM using a key derived via Argon2id from a 6-digit PIN, then stores the encrypted blob in S3 with no HSM or enclave. What breaks if S3 leaks?",
  "options": [
    {
      "label": "Nothing breaks because Argon2id makes brute force impossible",
      "feedback": "Argon2id slows each guess to ~100 ms, not infinity. Only 1,000,000 possible 6-digit PINs exist, so a modest cluster cracks a leaked backup in minutes to hours."
    },
    {
      "label": "Offline attackers exhaust all 1M PINs against the leaked blob",
      "correct": true,
      "feedback": "Right. A 6-digit PIN has under 20 bits of entropy. Without an online attested HSM/enclave enforcing a strict attempt limit (like 10 tries), Argon2id alone cannot defend a 6-digit PIN against an offline dump."
    },
    {
      "label": "AES-256-GCM nonces collide across different users' S3 backup files",
      "feedback": "Different users have different derived keys (via unique salts), so nonce reuse across users is not the failure; low-entropy offline guessing is."
    }
  ]
}
\`\`\`

## Key verification UX: safety numbers and Key Transparency

If a compromised server swaps Bob's public key in the directory during a device change, Alice's app silently encrypts to the attacker. Apps expose **Safety Numbers** (fingerprints of both identity keys), yet fewer than 1% of users ever compare them in person. Modern deployments pair safety numbers with **Key Transparency** (WhatsApp Auditable Key Directory, Apple iMessage Contact Key Verification): every key-directory update is committed to a public append-only verifiable log so clients automatically detect silent server equivocation without interrupting ordinary chats.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "e2ee-recovery-controls",
  "prompt": "Match each E2EE product risk to the architectural defense built to counter it.",
  "buckets": [
    "Per-device signed keys",
    "Attested HSM / SVR",
    "Key Transparency"
  ],
  "items": [
    {
      "label": "Revoking a stolen laptop without resetting the user's phone identity",
      "bucket": "Per-device signed keys",
      "feedback": "Isolating key pairs per device lets the primary device remove one sub-device from the signed manifest."
    },
    {
      "label": "Stopping offline brute force against a user's 6-digit backup PIN",
      "bucket": "Attested HSM / SVR",
      "feedback": "Hardware-enforced try counters wipe the recovery secret after ~10 wrong guesses."
    },
    {
      "label": "Detecting a compromised server that injects a ghost device silently",
      "bucket": "Key Transparency",
      "feedback": "Auditable append-only key logs expose unexpected key changes automatically even when users never check safety numbers."
    },
    {
      "label": "Protecting a backup key across server admins with remote code attestation",
      "bucket": "Attested HSM / SVR",
      "feedback": "Clients verify cryptographic attestation quotes before sending PIN proofs to the recovery enclave."
    }
  ]
}
\`\`\`

**Recap:** use per-device keys linked by signed manifests for multi-device E2EE, guard human-memorable backup PINs behind attested HSM try-counters (or offer 256-bit codes / WebAuthn PRF), and backstop manual safety numbers with automatic Key Transparency.

**Sources:** [Apple iCloud Keychain Escrow Security](https://support.apple.com/guide/security/escrow-security-for-icloud-keychain-sec3e341e75d/web) · [Signal Secure Value Recovery](https://signal.org/blog/secure-value-recovery/) · [W3C WebAuthn PRF Extension](https://www.w3.org/TR/webauthn-3/#prf-extension)
`.trim()

const merkleTreesProofsTeach = `
## From O(N) hash chains to O(log N) Merkle proofs

A linear hash chain (\`H_n = Hash(H_{n-1} || entry_n)\`) makes an audit log tamper-evident, because rewriting entry 5 invalidates every hash from 5 to N. The problem is verification cost: to prove to a light client that entry 5 really leads to today's signed head \`H_1,000,000\`, the client must download and re-hash all 999,995 entries in between. At billions of records, linear chains are unverifiable for mobile or browser clients.

A **binary Merkle tree** arranges N records as leaves and hashes pairs bottom-up until a single 32-byte **Merkle Root** commits to the entire dataset. To prove that leaf L exists in a tree of 1 billion records, the server sends only the \`log2(1,000,000,000) = 30\` sibling hashes along L's path to the root (just 960 bytes total!). The client hashes L upward with those 30 siblings and checks whether the result matches the trusted signed root.

![Append-only Merkle transparency tree with log(N) inclusion proof to a signed root](/images/learn/system-design/merkle-transparency-tree.jpg)

\`\`\`cswidget
{
  "type": "steps",
  "title": "Verifying an O(log N) Merkle inclusion proof for leaf L2",
  "frames": [
    {
      "note": "A 4-leaf Merkle tree commits to leaves L0..L3 under trusted root R. To verify L2 without downloading L0, L1, or L3, the server sends just two sibling hashes: H3 and H01.",
      "rows": [
        {
          "label": "trusted root",
          "cells": [
            { "text": "R = H(0x01 || H01 || H23)", "state": "active" }
          ]
        },
        {
          "label": "proof siblings",
          "cells": [
            { "text": "H3 (level 0)", "state": "new" },
            { "text": "H01 (level 1)", "state": "new" }
          ]
        }
      ]
    },
    {
      "note": "Step 1: the verifier hashes the candidate record with the 0x00 leaf prefix to get H2, then pairs H2 with sibling H3 using the 0x01 interior prefix to compute H23.",
      "predict": {
        "question": "Why does RFC 6962 prepend 0x00 before hashing a leaf and 0x01 before hashing two child digests?",
        "options": [
          "To stop an attacker passing an interior 64-byte node as a forged leaf",
          "To speed up SHA-256 SIMD hashing across multiple CPU lanes",
          "To encrypt the leaf payload before writing it to disk"
        ]
      },
      "rows": [
        {
          "label": "recomputed",
          "cells": [
            { "text": "H2 = H(0x00 || L2)", "state": "new" },
            { "text": "H23 = H(0x01 || H2 || H3)", "state": "active" }
          ]
        }
      ]
    },
    {
      "note": "Step 2: the verifier combines sibling H01 with H23 to compute R_check = H(0x01 || H01 || H23). Exact equality with the signed root R cryptographically proves L2 belongs to the dataset.",
      "rows": [
        {
          "label": "final check",
          "cells": [
            { "text": "R_check == R", "state": "active" },
            { "text": "L2 proven in O(log N)", "state": "new" }
          ]
        }
      ]
    }
  ],
  "caption": "Even with 4 billion records, an inclusion proof needs only 32 hashes (1 KB) and takes microseconds to verify."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "merkle-proof-scaling",
  "prompt": "An audit log grows 1,000x from 1 million entries to 1 billion entries. How does the size of a single SHA-256 Merkle inclusion proof change?",
  "options": [
    {
      "label": "It grows 1,000x larger, matching log size",
      "feedback": "Linear growth is the failure mode of a hash chain, not a binary Merkle tree. Proof size grows logarithmically with entry count."
    },
    {
      "label": "It adds roughly 10 sibling hashes, about 320 bytes",
      "correct": true,
      "feedback": "Right. Multiplying leaves by 1,000 (~2^10) adds only 10 levels to a binary tree, growing the proof from 20 hashes (640 B) to 30 hashes (960 B)."
    },
    {
      "label": "It doubles in size because a binary tree requires two roots per level",
      "feedback": "A binary Merkle tree commits the whole dataset to one 32-byte root, and each extra power of two adds just one sibling hash."
    }
  ]
}
\`\`\`

## Second-preimage attacks and 0x00 vs 0x01 domain separation

Naive Merkle implementations hash leaves and internal nodes with the exact same function: \`H(leaf)\` and \`H(left || right)\`. That invites a classic **second-preimage attack**. If an attacker takes the 64-byte concatenation \`left || right\` of any existing internal node and presents those 64 bytes as a fake leaf record, its hash equals the internal node's hash, and the truncated sibling path still climbs to the identical signed Merkle root!

The fix from **RFC 6962** is one byte of domain separation:
- Leaf hash: \`SHA256(0x00 || leaf_bytes)\`
- Interior node hash: \`SHA256(0x01 || left_hash || right_hash)\`

Because every leaf preimage starts with \`0x00\` and every internal preimage starts with \`0x01\`, no internal node can ever masquerade as a leaf (or vice versa).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "merkle-second-preimage",
  "prompt": "An open-source airdrop verifier builds a binary Merkle tree using raw keccak256(data) for both leaves and parent pairs. A leaf is 64 bytes of packed address and amount. What bug did the team ship?",
  "options": [
    {
      "label": "Any two leaves with identical amounts produce colliding parent roots",
      "feedback": "Identical leaves hash equally, which is normal for deterministic hashing; that alone does not allow forging a new unclaimed entry."
    },
    {
      "label": "Inclusion proofs grow linearly to O(N) instead of O(log N)",
      "feedback": "Missing domain separation does not change tree height or proof size; it breaks cryptographic soundness."
    },
    {
      "label": "Attackers submit an internal 64-byte child pair as a valid fake leaf",
      "correct": true,
      "feedback": "Right. Without 0x00/0x01 domain separation (or distinct leaf lengths), a 64-byte internal concatenation (left_hash || right_hash) hashes identically to a 64-byte leaf, letting an attacker forge an inclusion proof for a bogus claim."
    }
  ]
}
\`\`\`

## Proving absence: Sparse Merkle, Merkle Patricia, and Verkle trees

Standard append-only binary Merkle trees prove **inclusion** cleanly, but cannot easily prove **non-inclusion** ("key X does NOT exist in this map"). To prove absence, key-value state commitments map keys to deterministic positions:
- **Sparse Merkle Trees (SMTs)** define a fixed-depth binary tree of depth 256 where every possible 256-bit key hash occupies a fixed leaf slot. Empty subtrees collapse to precomputed default hashes, so proving key \`K\` is absent simply provides the inclusion proof showing slot \`Hash(K)\` holds the empty sentinel.
- **Merkle Patricia Tries (MPTs)** compress long single-child paths into radix-16 extension nodes (used by Ethereum's execution state) to shrink storage depth, though proofs carry all 15 sibling hashes per level (~3-4 KB per proof).
- **Verkle Trees** replace hash-based siblings with vector commitments (such as KZG or IPA polynomial commitments) over wide 256-way branching nodes, collapsing proof sizes from kilobytes down to ~150-200 bytes for stateless verification.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Structure",
    "Inclusion proof",
    "Non-inclusion proof",
    "Proof size (10M keys)",
    "Primary use case"
  ],
  "rows": [
    [
      "Linear hash chain",
      "O(N)",
      "O(N)",
      "Hundreds of MB",
      "Small local audit logs"
    ],
    [
      "Append-only Binary Merkle",
      "O(log N)",
      "Not supported directly",
      "~768 bytes (24 hashes)",
      "Certificate Transparency, Rekor"
    ],
    [
      "Sparse Merkle Tree (SMT)",
      "O(log N) / 256 max",
      "Yes (empty leaf proof)",
      "~1-2 KB (compressed)",
      "Key Transparency directories, revocations"
    ],
    [
      "Merkle Patricia Trie (MPT)",
      "O(log16 N)",
      "Yes (missing branch)",
      "~3-4 KB (15 siblings/level)",
      "Ethereum historical state trie"
    ],
    [
      "Verkle Tree",
      "O(log256 N)",
      "Yes (vector commitment)",
      "~150-200 bytes",
      "Stateless light clients, rollups"
    ]
  ],
  "highlightCols": [
    "Non-inclusion proof",
    "Proof size (10M keys)"
  ],
  "caption": "Choose append-only binary trees for logs, Sparse Merkle Trees for auditable key-value directories, and Verkle trees when proof bandwidth per verification is the bottleneck."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "merkle-structure-fit",
  "prompt": "Match each verifiable-data requirement to the right tree structure.",
  "buckets": [
    "Append-only Binary Merkle",
    "Sparse Merkle Tree",
    "Verkle Tree"
  ],
  "items": [
    {
      "label": "Proving a user has NO revoked or extra hidden device keys in a directory",
      "bucket": "Sparse Merkle Tree",
      "feedback": "Fixed key-indexed positions let an SMT prove non-inclusion or exact current value for a given user key."
    },
    {
      "label": "Chronological log of every issued TLS certificate with O(log N) audit proofs",
      "bucket": "Append-only Binary Merkle",
      "feedback": "Certificate Transparency only needs append-only inclusion and consistency proofs, where binary Merkle trees excel."
    },
    {
      "label": "Packing hundreds of state proofs into a tiny stateless block witness",
      "bucket": "Verkle Tree",
      "feedback": "Vector commitments eliminate sibling-hash bloat across wide branching factors, cutting proof sizes dramatically."
    },
    {
      "label": "Simple SHA-256-only proofs with zero elliptic-curve pairing assumptions",
      "bucket": "Append-only Binary Merkle",
      "feedback": "Standard Merkle trees rely purely on collision-resistant hashing, making them post-quantum friendly and dead simple to audit."
    }
  ]
}
\`\`\`

**Recap:** binary Merkle trees shrink inclusion proofs from O(N) to O(log N), \`0x00\`/\`0x01\` prefixes eliminate second-preimage leaf forgery, Sparse Merkle Trees add non-inclusion proofs for verifiable key directories, and Verkle trees trade hash simplicity for tiny vector-commitment proofs.

**Sources:** [RFC 6962, Certificate Transparency Merkle Trees](https://www.rfc-editor.org/rfc/rfc6962.html) · [Revocation Transparency, Laurie and Kasper](https://www.links.org/files/RevocationTransparency.pdf) · [Verkle Trees, Kuszmaul](https://math.mit.edu/research/highschool/primes/materials/2018/Kuszmaul.pdf)
`.trim()

const transparencyLogsCtSigstoreTeach = `
## Making central authorities accountable without removing them

Some infrastructure must stay centralized for usability or speed: Certificate Authorities issue TLS certs in seconds, package registries sign releases, and messaging providers serve key directories. Historically, if a CA got compromised (like DigiNotar in 2011) and secretly minted a fraudulent \`*.google.com\` certificate for targeted surveillance, nobody noticed for weeks. **Transparency logs** flip the security model from "blindly trust the authority" to **"detect every misbehavior publicly within minutes."**

A transparency log is an **append-only Merkle tree** that accepts signed entries, returns a cryptographic promise or proof of inclusion, and periodically signs its current tree root and size as a **Signed Tree Head (STH)** (or signed checkpoint). Even if an attacker compromises a CA or release key, browsers and package managers refuse to accept any certificate or artifact that lacks a log entry, forcing the attacker to publish evidence of their own compromise into the public log where domain owners and monitors spot it immediately.

## SCTs, consistency proofs, and real deployments

Three production ecosystems run on this exact pattern:
1. **Certificate Transparency (CT, RFC 9162):** Browsers require at least two **SCTs (Signed Certificate Timestamps)** from independent CT logs embedded inside every TLS certificate. An SCT is a log's signed promise to merge the cert within its Maximum Merge Delay (typically 24 hours).
2. **Sigstore Rekor:** Developers sign container images and packages with short-lived OIDC-backed ephemeral keys (Fulcio) and log every signature into Rekor, an immutable transparency log. Even after the 10-minute certificate expires, Rekor's inclusion proof proves the artifact was signed while the maintainer's identity was valid.
3. **Key Transparency (WhatsApp, Apple iMessage):** Messaging directories commit every user's public-key history into a verifiable tree so clients automatically audit whether a server ever served a fake key for their account.

An inclusion proof only shows an entry is in today's tree; it does not prove the log operator did not silently delete yesterday's rogue entry and rebuild history. That is the job of a **consistency proof**: given an old STH at size \`M\` and a new STH at size \`N > M\`, the log supplies O(log N) hashes proving that the new tree is a strict append-only extension of the old tree with zero edits or deletions.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Proof / Mechanism",
    "Question it answers",
    "Proof size",
    "Attack it catches"
  ],
  "rows": [
    [
      "Inclusion proof",
      "Is entry X inside tree root at size N?",
      "O(log N) hashes",
      "Log claims it accepted an entry (SCT) but omitted it"
    ],
    [
      "Consistency proof",
      "Does tree size N strictly extend tree size M?",
      "O(log N) hashes",
      "Log rewrites or deletes past entries after publishing STH M"
    ],
    [
      "Witness cosigning",
      "Did independent auditors see the exact same STH?",
      "Constant (K signatures)",
      "Split-view attack showing victim and monitors different trees"
    ]
  ],
  "highlightCols": [
    "Attack it catches"
  ],
  "caption": "Inclusion proves presence, consistency proves append-only history, and witness cosigning proves every viewer sees the same single timeline."
}
\`\`\`

## Stopping split-view equivocation with witness cosigning

What if a nation-state compromises both a CA **and** the transparency log operator? The malicious log can mount a **split-view (equivocation) attack**: it shows the global public monitors a clean tree A, while handing one targeted victim a fork B containing the fraudulent certificate. Both trees have valid internal inclusion and consistency proofs on their own!

To defeat split views without forcing every browser to gossip peer-to-peer (which leaks browsing privacy), modern transparency systems (Go Checksum Database, Sigstore, C2SP) use **witness cosigning**. A diverse set of independent **witnesses** (run by different organizations) continually polls the log, verifies a consistency proof from the last checkpoint they saw to the new checkpoint, and countersigns the checkpoint only if it strictly extends their stored state. Clients reject any checkpoint lacking a threshold of witness cosignatures (e.g., 3 of 5 independent witnesses). Since honest witnesses refuse to sign two diverging forks at the same tree size, split-view equivocation becomes cryptographically impossible unless an attacker compromises the threshold of witnesses simultaneously.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Publicly accountable transparency log with witness cosigning",
  "reveal": "all",
  "nodes": [
    { "id": "issuer", "label": "CA or CI Signer (submits entry)", "kind": "service" },
    { "id": "log", "label": "Append-only Transparency Log (CT / Rekor)", "kind": "db" },
    { "id": "witness", "label": "Independent Witnesses (verify consistency & cosign)", "kind": "external" },
    { "id": "monitor", "label": "Domain / Package Monitors (alert on rogue entries)", "kind": "service" },
    { "id": "client", "label": "Browser or CLI (checks inclusion + witness quorum)", "kind": "client" }
  ],
  "edges": [
    { "from": "issuer", "to": "log", "kind": "sync", "label": "appends cert or artifact sig" },
    { "from": "log", "to": "witness", "kind": "sync", "label": "sends new STH + consistency proof" },
    { "from": "log", "to": "monitor", "kind": "async", "label": "streams all logged entries" },
    { "from": "witness", "to": "client", "kind": "async", "label": "cosigned checkpoint bundle" },
    { "from": "log", "to": "client", "kind": "sync", "label": "O(log N) inclusion proof" }
  ],
  "caption": "Transparency logs do not prevent a compromised CA from signing; they guarantee the mis-issuance cannot stay secret and cannot be isolated to a single victim."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "tlog-split-view",
  "prompt": "A compromised transparency log serves an honest append-only tree to public monitors while serving a secret forked tree with a rogue certificate to one targeted journalist. Which single control breaks this attack?",
  "options": [
    {
      "label": "Increasing the log's hash function from SHA-256 to SHA-512",
      "feedback": "Both forks are mathematically valid Merkle trees; a stronger hash function does nothing to prevent a malicious operator from maintaining two separate trees."
    },
    {
      "label": "Shortening the certificate validity window from 90 days to 7 days",
      "feedback": "Shorter lifetimes shrink exposure windows, but the victim still accepts the rogue cert silently if the split view goes undetected."
    },
    {
      "label": "Requiring a quorum of independent witness cosignatures on every checkpoint",
      "correct": true,
      "feedback": "Right. Witnesses verify consistency against their own stored checkpoint before countersigning, so an honest witness will never cosign two diverging forks. Requiring a witness quorum stops split-view equivocation."
    }
  ]
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "tlog-roles-check",
  "prompt": "Match each real-world transparency mechanism to the exact failure it closes.",
  "buckets": [
    "Consistency proof",
    "Sigstore Rekor log",
    "Domain / Package Monitor"
  ],
  "items": [
    {
      "label": "Proving an artifact was signed before an ephemeral OIDC cert expired",
      "bucket": "Sigstore Rekor log",
      "feedback": "Rekor timestamps and permanently logs short-lived Fulcio signing events so verifiers can trust builds long after the 10-minute cert expires."
    },
    {
      "label": "Catching a log operator who silently deletes an embarrassing entry from last week",
      "bucket": "Consistency proof",
      "feedback": "A consistency proof fails the instant any historical leaf is altered or removed between two tree sizes."
    },
    {
      "label": "Paging a security team when an unknown CA mints a cert for their domain",
      "bucket": "Domain / Package Monitor",
      "feedback": "Logs guarantee visibility, while monitors actually scan the log stream and trigger alerts for asset owners."
    },
    {
      "label": "Verifying that tree size 10,000 strictly appends to tree size 5,000",
      "bucket": "Consistency proof",
      "feedback": "Consistency proofs mathematically prove append-only growth in O(log N) hashes."
    }
  ]
}
\`\`\`

**Recap:** transparency logs turn silent authority compromise into publicly observable evidence using O(log N) inclusion proofs, consistency proofs enforce append-only history, monitors alert asset owners, and independent witness cosigning eliminates split-view equivocation.

**Sources:** [RFC 9162, Certificate Transparency 2.0](https://www.rfc-editor.org/rfc/rfc9162.html) · [Sigstore Rekor Architecture](https://docs.sigstore.dev/logging/overview/) · [C2SP Witness Cosigning Spec](https://github.com/C2SP/C2SP/blob/main/tlog-witness.md)
`.trim()

const contentAddressingVerifiableStorageTeach = `
## Naming data by what it is, not where it lives

Traditional storage is **location-addressed**: \`https://cdn.example.com/releases/app-v2.tar.gz\` tells you which server and path to ask, not what bytes you should receive. If the origin is breached, the CDN cache is poisoned, or a disk silently flips a bit, the URL stays identical while the payload changes under your feet.

**Content-addressed storage (CAS)** flips the model: the identifier of an object **is** the cryptographic hash of its contents (for example \`sha256:9f86d08...\`). Complex objects like directories, commits, or container images become **Merkle DAGs (Directed Acyclic Graphs)** where each parent node embeds the hashes of its children. One root digest transitively commits to every byte in the entire graph, giving you three architectural superpowers for free:
1. **Automatic deduplication:** identical blobs or container layers hash to the same digest and are stored once globally.
2. **Untrusted CDN and P2P caching:** you can download a 2 GB layer from any untrusted mirror, edge cache, or peer, hash the bytes on arrival, and know with mathematical certainty they were not tampered with.
3. **Immutable caching forever:** because a digest can never point to different bytes, HTTP responses can ship \`Cache-Control: public, max-age=31536000, immutable\` with zero cache-invalidation bugs.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "System",
    "Content address unit",
    "DAG structure",
    "Mutable pointer layer"
  ],
  "rows": [
    [
      "Git",
      "Blob / tree / commit hash (SHA-1 / SHA-256)",
      "Commit -> Tree -> Blobs + parent commits",
      "Branches and GPG/SSH-signed tags"
    ],
    [
      "OCI Containers",
      "Layer tarballs + config JSON digests",
      "Image Index -> Manifest -> Layer digests",
      "Registry tags (':latest') + Cosign sigs"
    ],
    [
      "IPFS (CIDs)",
      "Self-describing multihash + codec (CIDv1)",
      "IPLD Merkle DAG of chunked blocks",
      "IPNS signed records or DNSLink TXT"
    ],
    [
      "Nix Store",
      "Hash of build inputs and derivation graph",
      "Store paths referencing dependency hashes",
      "System profile symlinks and signed binary caches"
    ]
  ],
  "highlightCols": [
    "Mutable pointer layer"
  ],
  "caption": "Every real content-addressed system pairs an immutable hash-addressed data plane with a tiny mutable (and ideally signed) naming layer on top."
}
\`\`\`

## Verified streaming with BLAKE3 and Bao

Standard SHA-256 hashing has an awkward streaming flaw: to verify a 10 GB video or ML model weights file fetched over a CDN, a client must download all 10 GB first before computing the final digest and discovering whether byte 100 was corrupted or maliciously swapped. If the client starts consuming data early (for example, loading model weights or seeking to minute 40 of a video), it runs on unverified bytes!

**BLAKE3** solves this because its internal structure is already a binary Merkle tree over 1 KiB chunks. **Bao** (BLAKE3 verified streaming) stores or transmits the interior tree nodes (outboard ~6% overhead, or interleaved inline) alongside the data chunks. A client holding only the single 32-byte BLAKE3 root hash can verify **each 1 KiB chunk as it arrives** or jump straight to byte offset 8 GB and verify that slice in O(log N) hashes, rejecting corrupted or tampered chunks instantaneously before passing a single bad byte to the application.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "BLAKE3 Bao verified streaming read path",
  "stages": [
    {
      "label": "Pin 32B root",
      "note": "Client gets trusted BLAKE3 root hash from signed manifest"
    },
    {
      "label": "Fetch slice + outboard",
      "note": "Untrusted CDN serves requested 1 KiB chunk + log(N) parent hashes"
    },
    {
      "label": "Verify on arrival",
      "note": "Client hashes chunk up to root before releasing bytes to app"
    },
    {
      "label": "Stream or abort",
      "note": "Valid bytes flow immediately; any bit flip aborts mid-stream"
    }
  ],
  "highlight": [
    "Verify on arrival",
    "Stream or abort"
  ],
  "caption": "BLAKE3 Bao eliminates the wait-until-EOF verification bottleneck for multi-gigabyte artifacts, ML weights, and seekable media."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "id": "cas-verified-streaming",
  "prompt": "Your inference cluster downloads 40 GB LLM weight shards from regional untrusted caches and wants to begin loading tensors into GPU memory while the download is still streaming. Why does a single whole-file SHA-256 digest fall short?",
  "options": [
    {
      "label": "SHA-256 cannot hash files larger than 4 GB due to counter limits",
      "feedback": "SHA-256 handles inputs up to 2^64 bits (~2 exabytes). The limitation is sequential streaming verification, not max file length."
    },
    {
      "label": "SHA-256 produces larger digests than BLAKE3 for multi-gigabyte blobs",
      "feedback": "Both SHA-256 and BLAKE3 output 32-byte (256-bit) digests by default. Digest size is not the issue."
    },
    {
      "label": "A linear SHA-256 digest cannot verify early bytes before EOF finishes",
      "correct": true,
      "feedback": "Right. Sequential SHA-256 only yields a checkable digest after reading the final byte. A tree hash like BLAKE3 with Bao lets the loader verify each chunk (or random seek range) immediately against one 32-byte root."
    }
  ]
}
\`\`\`

## Why mutability still needs a signed pointer layer

Pure content addressing cannot express "the latest release" or "the current head of \`main\`", because changing one byte changes the root hash. Every practical CAS therefore splits **immutable content** from **mutable pointers**: Git branches, OCI image tags (\`nginx:1.27\`), IPNS records, or a package index JSON. That thin pointer layer is where security lives or dies. If your CI pulls \`myorg/api:latest\` without pinning a \`sha256:\` digest or verifying a signature over the tag-to-digest mapping, an attacker who compromises the mutable tag registry silently swaps the entire immutable DAG underneath you. Pin digests in deployments and sign mutable pointer updates (like TUF metadata or Cosign attestations).

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "id": "cas-layer-responsibilities",
  "prompt": "Separate properties guaranteed by content addressing itself from properties that require a signed mutable pointer layer.",
  "buckets": [
    "Content addressing (hash DAG)",
    "Signed mutable pointer layer"
  ],
  "items": [
    {
      "label": "Detecting a tampered blob served by a compromised CDN edge node",
      "bucket": "Content addressing (hash DAG)",
      "feedback": "Recomputing the content digest against the pinned hash catches any byte modification instantly."
    },
    {
      "label": "Proving that 'v2.4.1' legitimately supersedes 'v2.4.0' without rollback",
      "bucket": "Signed mutable pointer layer",
      "feedback": "Content hashes are unordered and immutable; proving freshness and authorized updates requires signed versioned metadata (like TUF)."
    },
    {
      "label": "Deduplicating identical OS base layers across 10,000 container images",
      "bucket": "Content addressing (hash DAG)",
      "feedback": "Identical byte streams produce identical digests automatically, enabling zero-coordination deduplication."
    },
    {
      "label": "Rotating which root hash a human-readable channel name resolves to",
      "bucket": "Signed mutable pointer layer",
      "feedback": "Mutability lives exclusively in the thin signed indirection layer pointing at immutable content digests."
    }
  ]
}
\`\`\`

**Recap:** content-addressed Merkle DAGs unlock deduplication, untrusted CDN caching, and tamper-proof integrity; BLAKE3 Bao adds incremental chunk-level verified streaming; and a thin signed pointer layer handles mutable names and rollback protection safely.

**Sources:** [OCI Image Specification](https://github.com/opencontainers/image-spec/blob/main/spec.md) · [Bao Verified Streaming Spec](https://github.com/oconnor663/bao/blob/master/docs/spec.md) · [IPFS Content Identifiers Specification](https://github.com/multiformats/cid)
`.trim()

export const level12ModulesPart1: DesignModule[] = [
  {
    id: "sd-l12-m1",
    title: "Cryptographic Building Blocks",
    description:
      "Master the core primitives behind production trust systems: AEAD ciphers and envelope encryption, asymmetric signature trade-offs, hashes versus HMAC and KDFs, and the randomness, constant-time, and rotation hygiene that keeps real deployments intact.",
    lessons: [
      {
        id: "sd-l12-aead-symmetric",
        title: "AEAD Symmetric Encryption & Envelope Keys",
        summary:
          "Why AES-GCM and ChaCha20-Poly1305 fail catastrophically on nonce reuse, how AAD stops record swapping, and how envelope encryption scales with KMS.",
        estimatedMinutes: 12,
        difficulty: "easy",
        skills: ["cryptography", "aead", "envelope-encryption"],
        teach: {
          markdown: aeadSymmetricTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-aead-symmetric-apply",
          prompt:
            "Specify the field-level encryption layer for a multi-tenant HR SaaS storing encrypted salaries and tax IDs across 200 stateless API servers backed by Postgres and AWS KMS.",
          thinkAbout: [
            "How do you prevent 96-bit nonce collisions across 200 stateless API writers?",
            "What exact fields belong in AAD to stop an attacker swapping blobs between tenants or rows?",
            "How does DEK/KEK envelope encryption keep KMS off the hot per-row write path?",
          ],
          modelAnswerOutline: [
            "Assumptions: 200 stateless app instances handling 15,000 encrypted field writes/sec across 50,000 tenants in Postgres, with strict KMS API rate and latency limits (~5-15 ms per KMS RPC).",
            "**Cipher and nonce safety:** Use AES-256-GCM (hardware AES-NI) with a unique per-tenant or per-record DEK, or XChaCha20-Poly1305 / AES-256-GCM-SIV if one DEK encrypts high volumes across stateless workers. Under AES-GCM, either generate a fresh 256-bit DEK per record (zero nonce reuse risk) or rotate cached tenant DEKs well below the 2^32 random-nonce birthday limit (e.g., every 10M encryptions or 24 hours).",
            "**Context binding via AAD:** Pass canonical, immutable identifiers as AAD on every encrypt and decrypt call: `v1|tenant_id|table_name|row_id|column_name`. AAD is not encrypted, so Postgres still indexes `tenant_id` and `row_id`, yet copying Tenant A's encrypted salary blob into Tenant B's row fails tag verification immediately.",
            "**Envelope encryption and caching:** Each tenant has a KMS KEK (or shared KMS KEK with KMS encryption context `tenant_id`). App nodes call KMS `GenerateDataKey` once per tenant/window, hold the plaintext DEK in a short-lived bounded LRU cache (e.g., 5-minute TTL, zeroized on eviction), and store `{ciphertext, tag, nonce, wrapped_dek, key_version, alg_id}` in the column envelope.",
            "**Rotation and crypto-shredding:** Rotating the KMS KEK requires only an async background job re-wrapping the 32-byte `wrapped_dek` blobs via KMS `ReEncrypt` without decrypting or rewriting bulk ciphertext. Deleting a tenant's KEK crypto-shreds their live rows and backups.",
            "Common wrong turn: calling KMS `Encrypt` directly on every database column write (hits KMS QPS throttles and adds ~10 ms per column) or omitting AAD so cross-tenant ciphertext swaps decrypt cleanly.",
          ],
          rubric: [
            {
              name: "Nonce collision prevention",
              weak: "Picks AES-GCM with random nonces under one global static key and never addresses collision limits across stateless workers.",
              adequate:
                "Mentions that nonces must not repeat, but does not quantify the 2^32 birthday bound or explain how stateless servers avoid collisions.",
              strong:
                "Prevents collisions structurally via per-record DEKs, bounded DEK rotation well below 2^32 writes, or 192-bit XChaCha20/GCM-SIV nonces.",
            },
            {
              name: "AAD context binding",
              weak: "Encrypts the sensitive field without binding it to any tenant, table, or row identifier, leaving ciphertext-swap attacks open.",
              adequate:
                "Mentions AAD as a concept without naming the exact immutable fields bound into the authentication tag.",
              strong:
                "Binds canonical immutable identifiers (tenant_id, table, row_id, column) in AAD and states that swapped blobs fail tag verification.",
            },
            {
              name: "Envelope encryption and KMS scaling",
              weak: "Calls KMS directly to encrypt every field or stores one static raw AES key in application environment variables.",
              adequate:
                "Separates DEK and KEK conceptually but omits wrapped-DEK storage shape, caching bounds, or re-wrap rotation.",
              strong:
                "Stores wrapped DEKs alongside ciphertexts, bounds local plaintext DEK caching with zeroization, and supports KEK rotation via DEK re-wrap.",
            },
          ],
        },
        practice: {
          id: "sd-l12-aead-symmetric-practice",
          prompt:
            "Audit an existing payments vault where a 3-node service encrypted 8 billion card tokens under a single AES-256-GCM key using random 96-bit nonces and no AAD. Lay out the exact incident risk, immediate containment, and zero-downtime migration to a safe envelope design.",
          thinkAbout: [
            "Why has 8 billion encryptions under one AES-GCM key already crossed the NIST safety boundary?",
            "Can you safely re-encrypt in place without a dual-read envelope version header?",
            "How do you migrate existing rows to carry AAD (`merchant_id|token_id`) without downtime?",
          ],
          modelAnswerOutline: [
            "Assumptions: 8 billion rows encrypted under one shared key with random 96-bit nonces (~2^33 invocations). By the birthday paradox, expected collision probability is already well past NIST SP 800-38D's 2^-32 ceiling (roughly 1 in 2.5 billion pairs, and growing quadratically with every write).",
            "**Risk assessment:** Even a single repeated `(key, nonce)` pair leaks `P1 XOR P2` and exposes the GHASH authentication key `H`, enabling arbitrary ciphertext forgery across the entire 8B-row table. Missing AAD also allows cross-merchant token swaps if any DB writer is compromised.",
            "**Immediate containment:** Cut over new writes immediately to a versioned `v2` envelope using fresh per-merchant or per-record DEKs (wrapped by KMS KEK) with AAD `v2|merchant_id|token_id` and AES-256-GCM-SIV or per-record DEKs. Deploy dual-read code first so all nodes can read both `v1` (legacy, no AAD) and `v2` (envelope + AAD) rows.",
            "**Background backfill and key retirement:** Run an idempotent batched worker reading `v1` rows, verifying merchant ownership from authoritative metadata, re-encrypting under `v2` with AAD, and writing back with optimistic concurrency checks. Monitor `v1` read metrics until zero `v1` rows remain, then revoke and destroy the legacy `v1` key.",
            "Common wrong turn: rotating only the master key while keeping a single shared global AES-GCM key for the next 8 billion rows, which reproduces the exact same birthday-bound nonce failure.",
          ],
        },
      },
      {
        id: "sd-l12-asymmetric-signatures",
        title: "Digital Signatures: RSA, ECDSA & Ed25519",
        summary:
          "Compare RSA, ECDSA P-256, and Ed25519 across signature size, verification speed, nonce-leak risks, and production signing for JWTs, webhooks, and builds.",
        estimatedMinutes: 12,
        difficulty: "easy",
        skills: ["cryptography", "digital-signatures", "ed25519"],
        teach: {
          markdown: asymmetricSignaturesTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-asymmetric-signatures-apply",
          prompt:
            "Specify the signing architecture for an API platform that issues short-lived session JWTs verified by 120 microservices, signs release binaries for external customers, and sends outbound webhooks to customer endpoints.",
          thinkAbout: [
            "Which of the three channels needs asymmetric signatures versus bilateral HMAC?",
            "How do you choose between Ed25519 and ECDSA P-256 for FIPS vs non-FIPS environments?",
            "What verifier checks stop JWT alg-confusion and cross-channel signature replay?",
          ],
          modelAnswerOutline: [
            "Assumptions: 120 internal services verify JWTs at 100k RPS, external customers verify release binaries offline, and thousands of customers receive outbound HTTPS webhooks.",
            "**Session JWTs (asymmetric, Ed25519 or ES256):** Never use shared HS256 across 120 microservices because any compromised service could mint admin tokens. Issue JWTs from a dedicated Auth Service holding the private key inside a KMS/HSM, signing with Ed25519 (or RFC 6979 ECDSA P-256 if FIPS 140-3 is mandated). Publish public keys via a cached JWKS endpoint keyed by `kid`.",
            "**Strict verifier hardening:** Every service pins an explicit algorithm allowlist (`['EdDSA']` or `['ES256']`), ignoring any untrusted `alg` header (preventing RS256-to-HS256 confusion), validates `iss`, `aud`, and `exp`, and refreshes JWKS on unknown `kid` with rate limiting to prevent cache-busting DoS.",
            "**Release binaries (asymmetric + domain separation):** Sign SHA-256 artifact digests with an offline/HSM-protected Ed25519 release key (separate from the JWT key) using an explicit domain prefix (`release-v1:`). Compact 32-byte public keys and 64-byte signatures embed cleanly in release manifests and support fast verification.",
            "**Outbound webhooks (bilateral HMAC-SHA256):** Each customer webhook subscription gets a unique per-endpoint shared secret, signing `timestamp + '.' + raw_body` with HMAC-SHA256. Customers verify timestamps within +/- 5 minutes (blocking replay) using constant-time equality. Asymmetric signing is unnecessary here unless customers refuse to store shared secrets.",
            "Common wrong turn: reusing the same signing key across JWTs and release artifacts, or allowing HS256 inside a verifier that fetches public keys from JWKS.",
          ],
          rubric: [
            {
              name: "Primitive choice per trust model",
              weak: "Uses shared HMAC across all 120 microservices or uses RSA-4096 everywhere without distinguishing trust boundaries.",
              adequate:
                "Separates asymmetric JWT/artifact signing from HMAC webhooks but does not justify Ed25519 vs ECDSA P-256 trade-offs.",
              strong:
                "Matches Ed25519/ES256 to public-verifier channels and per-endpoint HMAC to bilateral webhooks, citing key separation and FIPS/nonce trade-offs.",
            },
            {
              name: "Verifier attack defenses",
              weak: "Passes incoming tokens straight to a verify function without pinning algorithms, claims, or replay windows.",
              adequate:
                "Mentions checking token expiry or webhook timestamps but misses JWT alg-confusion or domain separation.",
              strong:
                "Pins strict algorithm allowlists against alg-confusion, validates iss/aud/exp, uses domain prefixes, and enforces webhook timestamp windows.",
            },
            {
              name: "Key distribution and nonce safety",
              weak: "Distributes static public keys via manual deploys and ignores ECDSA nonce failure modes.",
              adequate:
                "Uses JWKS with kid for distribution but omits rate-limited refresh or deterministic signing requirements.",
              strong:
                "Uses versioned JWKS with rate-limited kid refresh, isolates signing keys per purpose in HSM/KMS, and requires Ed25519 or RFC 6979 nonces.",
            },
          ],
        },
        practice: {
          id: "sd-l12-asymmetric-signatures-practice",
          prompt:
            "Diagnose a security report showing two ECDSA P-256 firmware signatures issued by your IoT signing service share the exact same `r` coordinate. Explain what has been compromised, how to verify the blast radius, and how to recover safely across 500,000 deployed devices.",
          thinkAbout: [
            "What can an attacker compute offline from two signatures sharing `r`?",
            "Why is patching the RNG alone insufficient without revoking the signing key?",
            "How do you rotate firmware trust anchors on 500,000 fielded IoT devices without bricking them?",
          ],
          modelAnswerOutline: [
            "Assumptions: 500,000 deployed IoT devices verify firmware updates against a baked-in ECDSA P-256 public key. Two public firmware signatures share `r`.",
            "**Immediate diagnosis:** Matching `r` values prove the signer reused the same secret nonce `k` across two distinct firmware hashes. Any observer holding those two public signatures can algebraically solve for `k` and then compute the exact private signing key `d` in milliseconds. Treat the private key as publicly disclosed.",
            "**Root cause and signer fix:** Eliminate external RNG dependence in signing entirely by migrating to Ed25519 or RFC 6979 deterministic ECDSA inside an HSM where raw key material never exits hardware.",
            "**Staged device key rotation:** Because devices currently trust only the compromised root key, ship a signed transition update (if devices support dual-key trust stores or a pre-provisioned backup root/intermediate hierarchy) that installs the new HSM-backed public key and revokes the old key ID. Where a separate offline root key exists, revoke only the compromised online intermediate signing cert via an updated revocation list.",
            "**Blast radius and forensics:** Audit every firmware release signed since the buggy RNG deployed, publish signed checksums via a transparency log so anomalous binaries are detected, and notify enterprise fleet operators to pin verified hashes during the transition window.",
            "Common wrong turn: assuming only those two firmware images are affected and keeping the same ECDSA key pair after fixing the RNG. Once `k` repeats once, `d` is permanently burned.",
          ],
        },
      },
      {
        id: "sd-l12-hashes-hmac-kdf",
        title: "Cryptographic Hashes, HMAC & Key Derivation",
        summary:
          "Choose between SHA-256, SHA-3, BLAKE3, HMAC, HKDF, and Argon2id by matching threat model, entropy level, length-extension resistance, and domain separation.",
        estimatedMinutes: 12,
        difficulty: "easy",
        skills: ["cryptography", "hmac", "kdf"],
        teach: {
          markdown: hashesHmacKdfTeach,
          demoCode: `import hashlib
import hmac

def hkdf_extract(salt: bytes, ikm: bytes) -> bytes:
    return hmac.new(salt or b"\\x00" * 32, ikm, hashlib.sha256).digest()

def hkdf_expand(prk: bytes, info: bytes, length: int = 32) -> bytes:
    okm, prev, counter = b"", b"", 1
    while len(okm) < length:
        prev = hmac.new(prk, prev + info + bytes([counter]), hashlib.sha256).digest()
        okm += prev
        counter += 1
    return okm[:length]

ikm = hashlib.sha256(b"x25519-shared-secret").digest()
prk = hkdf_extract(b"prod-salt-2026", ikm)
enc_key = hkdf_expand(prk, b"billing-enc-v1")
mac_key = hkdf_expand(prk, b"session-mac-v1")
print("billing-enc-v1 :", enc_key.hex()[:32] + "...")
print("session-mac-v1 :", mac_key.hex()[:32] + "...")
print("keys distinct  :", enc_key != mac_key)

payload = b"invoice=4821&amount=9900"
sig = hmac.new(mac_key, payload, hashlib.sha256).digest()
good = hmac.new(mac_key, payload, hashlib.sha256).digest()
bad = hmac.new(mac_key, payload + b"&role=admin", hashlib.sha256).digest()
print("valid verify   :", hmac.compare_digest(sig, good))
print("tampered verify:", hmac.compare_digest(sig, bad))
stretched = hashlib.pbkdf2_hmac("sha256", b"user-passphrase", b"u42-salt", 100_000, dklen=32)
print("PBKDF2 (100k)  :", stretched.hex()[:32] + "...")`,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-hashes-hmac-kdf-apply",
          prompt:
            "Specify the hashing and key-derivation layer for an encrypted cloud note-taking app that supports password login, end-to-end encrypted notes derived from a user passphrase, signed share URLs, and deduplicated attachment storage.",
          thinkAbout: [
            "Which primitive handles low-entropy user passphrases versus high-entropy derived master keys?",
            "How do you avoid using the exact same derived key for both server login and local note decryption?",
            "How do you prevent length-extension forgery on signed share URLs?",
          ],
          modelAnswerOutline: [
            "Assumptions: users sign in with a passphrase, notes are E2EE locally before upload, share links grant time-limited read access to unencrypted public exports, and large attachments need fast deduplication.",
            "**Passphrase stretching (Argon2id):** On the client, run Argon2id (e.g., 64 MiB memory, 3 iterations, parallelism 1, unique 16-byte per-user salt fetched pre-login) over the user's passphrase to derive a 32-byte `master_secret`. Slow memory-hard hashing protects against offline GPU brute force if the database leaks.",
            "**Strict key separation (HKDF-Expand):** Never send `master_secret` to the server. Run `HKDF-Expand(master_secret, info='vault-enc-v1')` locally to derive the note AEAD encryption key, and `HKDF-Expand(master_secret, info='auth-verifier-v1')` to derive an authentication token sent to the server. The server hashes that auth token again with Argon2id + server salt (plus optional KMS pepper) before storing it, so a server breach yields neither the passphrase nor the note key.",
            "**Signed share URLs (HMAC-SHA256):** Authenticate canonicalized URL query strings (including expiry timestamp and resource ID) using HMAC-SHA256 under a dedicated server signing key, eliminating SHA-256 length-extension forgery. Verify with constant-time comparison.",
            "**Attachment integrity and dedup (BLAKE3 or SHA-256):** Hash public or per-user blobs with BLAKE3 (multi-GB/s SIMD speed) or SHA-256 for fast checksums. Note: do not deduplicate encrypted E2EE attachments globally across users by plaintext hash, as that leaks confirmation-of-a-file attacks.",
            "Common wrong turn: using HKDF directly on the user's passphrase (instantly crackable on GPUs) or sending the raw Argon2id output to the server as both password verifier and encryption key.",
          ],
          rubric: [
            {
              name: "Low-entropy vs high-entropy KDF split",
              weak: "Feeds user passphrases directly into SHA-256 or HKDF, or runs Argon2id repeatedly on every high-entropy subkey.",
              adequate:
                "Selects Argon2id for the user passphrase but does not separate the authentication verifier from the note encryption key.",
              strong:
                "Stretches the passphrase once with salted Argon2id, then uses HKDF-Expand with distinct domain info labels to isolate auth and encryption keys.",
            },
            {
              name: "Authenticated URL design",
              weak: "Signs share URLs with raw SHA-256(secret + path), leaving length-extension forgery open.",
              adequate:
                "Uses HMAC-SHA256 for share links but omits expiry binding, canonical parameter ordering, or constant-time verification.",
              strong:
                "Uses HMAC-SHA256 (or keyed BLAKE3) over canonical path + expiry + resource scope with dedicated key separation and constant-time checks.",
            },
            {
              name: "Hashing and privacy boundaries",
              weak: "Conflates content hashing with message authentication or deduplicates E2EE user files globally by plaintext hash.",
              adequate:
                "Picks SHA-256 or BLAKE3 for fast attachment hashing without noting cross-user E2EE deduplication leakage.",
              strong:
                "Uses BLAKE3/SHA-256 for fast integrity checks and restricts deduplication to per-user scope on encrypted payloads.",
            },
          ],
        },
        practice: {
          id: "sd-l12-hashes-hmac-kdf-practice",
          prompt:
            "Evaluate a proposal from a backend team to speed up login latency by replacing Argon2id with HKDF-SHA256 over `password + user_salt`, and to replace HMAC-SHA256 on internal RPCs with `SHA256(secret || body)`. Explain the exact mathematical and operational impact of each change and propose a safe way to scale login CPU.",
          thinkAbout: [
            "How many guesses per second can a GPU run against HKDF-SHA256 compared to Argon2id?",
            "How can an attacker exploit `SHA256(secret || body)` on an internal RPC?",
            "How do you handle high login QPS safely without weakening the password KDF?",
          ],
          modelAnswerOutline: [
            "Assumptions: high-traffic consumer auth service seeing 2,000 logins/sec at peak; team wants lower p99 CPU latency.",
            "**Why HKDF-SHA256 fails for passwords:** HKDF is a fast single-pass HMAC wrapper designed exclusively for high-entropy inputs. Against low-entropy passwords, a multi-GPU rig runs tens of billions of SHA-256/HKDF evaluations per second, cracking a leaked database table in hours. Argon2id's memory-hardness is mandatory to price offline attacks.",
            "**Why `SHA256(secret || body)` fails for RPC auth:** SHA-256's Merkle-Damgard chaining leaks internal state in the output digest, enabling length-extension attacks that append attacker-controlled fields to a valid RPC payload without knowing `secret`. Furthermore, HMAC-SHA256 costs only one extra 64-byte compression block (~nanoseconds), so removing it saves virtually zero CPU.",
            "**Scaling login CPU safely:** Keep Argon2id (tuned to ~19-46 MiB RAM and ~50-80 ms per verify), isolate password verification onto a dedicated autoscaling auth-worker pool with strict per-IP/per-account rate limiting so credential-stuffing spikes cannot starve core APIs, issue longer-lived refresh tokens backed by fast session lookups so active users rarely re-run Argon2id, and promote passkeys (WebAuthn) where verification is a sub-millisecond ECDSA/Ed25519 check.",
            "Common wrong turn: trying to compensate for fast hashing by running 100 rounds of SHA-256; even 100 rounds stays orders of magnitude cheaper for GPUs than memory-hard Argon2id.",
          ],
        },
      },
      {
        id: "sd-l12-randomness-key-hygiene",
        title: "CSPRNGs, Timing Attacks & Key Hygiene",
        summary:
          "Why Math.random breaks security tokens, how timing side-channels leak MAC bytes, and how key separation, zeroization, and dual-read rotation stay safe.",
        estimatedMinutes: 12,
        difficulty: "medium",
        skills: ["cryptography", "csprng", "key-rotation"],
        teach: {
          markdown: randomnessKeyHygieneTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-randomness-key-hygiene-apply",
          prompt:
            "Architect the token-generation, validation, and quarterly key-rotation workflow for an API-key and webhook-signing platform serving 50,000 developer accounts with zero downtime.",
          thinkAbout: [
            "How many bits of CSPRNG entropy should API keys and webhook secrets carry?",
            "How do you validate variable-length user-supplied tokens without leaking timing or length?",
            "What exact state transitions prevent outages during quarterly HMAC key rotation?",
          ],
          modelAnswerOutline: [
            "Assumptions: 50,000 tenants with active API keys and outbound webhooks running 24/7 across multiple regions; rotating keys cannot break live integrations.",
            "**CSPRNG token generation:** Generate 256-bit (32-byte) tokens exclusively via OS CSPRNG (`crypto.randomBytes(32)` / `secrets.token_bytes(32)`), formatted with an identifiable non-secret prefix (e.g., `sk_live_<key_id>_<base64url>`) so secret scanners catch accidental Git leaks and lookups index on `<key_id>`.",
            "**Storage and constant-time validation:** Never store raw API keys in Postgres. Store `key_id` plus `HMAC-SHA256(server_pepper, raw_secret)` (high-entropy 256-bit tokens do not need Argon2id). On request, look up by `key_id`, compute the HMAC, and compare with `crypto.timingSafeEqual`. For arbitrary user-supplied webhook signatures of unknown length, compute `HMAC(ephemeral_nonce_key, received)` vs `HMAC(ephemeral_nonce_key, expected)` in constant time so neither byte content nor length leaks via timing.",
            "**Key separation and memory hygiene:** Use distinct KMS-managed root keys for API key peppering, webhook encryption-at-rest, and internal JWT signing (or HKDF-separated subkeys). Hold plaintext keys in mutable `Buffer`/`Uint8Array` instances zeroized after use, disable container core dumps, and redact Authorization/signature headers in structured logs.",
            "**Dual-read quarterly rotation:** Every signed payload carries `kid` (or webhook header includes both `v1` and `v2` signatures during an overlap window). Sequence: (1) stage `v2` into all verifier nodes and confirm propagation via metrics; (2) enable dual-read acceptance of `v1` and `v2`; (3) flip signers to emit `v2`; (4) drain TTLs or migrate tenant webhook endpoints; (5) verify zero `v1` hits in telemetry before disabling and destroying `v1`.",
            "Common wrong turn: using `Math.random()` or UUIDv1 for tokens, comparing hex signatures with `===`, or swapping `v1` to `v2` atomically in one deploy, causing instant 401 storms.",
          ],
          rubric: [
            {
              name: "Entropy source and token storage",
              weak: "Generates tokens with non-crypto PRNGs or timestamps, or stores raw API secrets in plaintext in the database.",
              adequate:
                "Uses a CSPRNG for token generation but omits storage hashing or structured key-ID prefixes for safe lookup.",
              strong:
                "Generates 256-bit CSPRNG tokens with non-secret lookup prefixes and stores keyed digests rather than plaintext secrets.",
            },
            {
              name: "Constant-time verification and hygiene",
              weak: "Compares tokens or MACs using standard string equality and ignores key separation or log/memory exposure.",
              adequate:
                "Calls timingSafeEqual on fixed-length MACs but omits length-hiding, key separation, or buffer/log hygiene.",
              strong:
                "Uses constant-time comparison (including length protection), enforces one-key-per-purpose separation, and prevents secret leaks in logs or memory.",
            },
            {
              name: "Zero-downtime dual-read rotation",
              weak: "Replaces the active key in a single step, breaking in-flight tokens and active webhooks.",
              adequate:
                "Mentions keeping old and new keys temporarily without specifying the staged sequence or telemetry gate before retirement.",
              strong:
                "Sequences stage-to-readers, dual-read overlap, writer flip, drain/re-wrap, and telemetry-verified retirement of the old key version.",
            },
          ],
        },
        practice: {
          id: "sd-l12-randomness-key-hygiene-practice",
          prompt:
            "Audit a password-reset microservice where engineers used `Math.random().toString(36).slice(2)` for 10-character reset codes, checked codes with `code === dbRow.code`, and shared the database encryption key as the JWT signing key. Rank the three vulnerabilities by exploitability and design the clean remediation plan.",
          thinkAbout: [
            "How can an attacker predict another user's reset link after requesting a few reset links for their own account?",
            "Why does sharing one key between DB AES-GCM and JWT HMAC expand blast radius?",
            "How do you roll out new reset tokens and separate keys without invalidating every active user session at once?",
          ],
          modelAnswerOutline: [
            "Assumptions: single-region Node.js service with 2M active users; reset codes expire in 15 minutes.",
            "**Vulnerability ranking:** (1) Critical/Immediate: `Math.random()` xorshift128+ state recovery lets an attacker request 3-5 reset links for their own account, solve the PRNG state with Z3/solver in milliseconds, and predict the exact reset token minted for a victim seconds later. (2) High: Key reuse between DB encryption and JWT signing couples two trust boundaries; any service needing JWT verification now holds the DB encryption key, and rotating one forces rotating both. (3) Medium-High: Non-constant-time `===` comparison leaks prefix matches on reset codes over repeated guesses (especially without strict rate limits).",
            "**Remediation for reset tokens:** Switch immediately to 256-bit CSPRNG tokens (`crypto.randomBytes(32).toString('base64url')`), store only `SHA-256(token)` in Postgres (high-entropy single-use token, 15-min TTL), enforce single-use atomic consumption + strict per-account/per-IP throttling, and verify digests via `crypto.timingSafeEqual`.",
            "**Remediation for key separation:** Provision a brand-new asymmetric Ed25519 key pair (or isolated HMAC key) exclusively for JWTs in KMS/Secrets Manager. Roll out dual-read JWT verification (accepting both the legacy shared key and new `kid=jwt-v2`), flip JWT issuance to `jwt-v2`, wait for the max session TTL to drain, remove legacy key verification from JWTs, and then rotate the DB encryption key independently.",
            "Common wrong turn: trying to harden `Math.random()` by hashing its output with SHA-256; hashing a predictable PRNG state only adds one deterministic step that the attacker computes too.",
          ],
        },
      },
    ],
  },
  {
    id: "sd-l12-m2",
    title: "Key Exchange, Protocols & E2EE",
    description:
      "Build secure channels over hostile networks: ephemeral Diffie-Hellman, TLS 1.3 1-RTT/0-RTT and Noise handshakes, asynchronous Signal X3DH and Double Ratchet E2EE, O(log N) group messaging with MLS TreeKEM, and survivable multi-device recovery.",
    lessons: [
      {
        id: "sd-l12-diffie-hellman-handshake",
        title: "Diffie-Hellman, TLS 1.3 & Noise Handshakes",
        summary:
          "How X25519 ephemeral exchanges deliver forward secrecy, why authentication stops MitM, and how TLS 1.3 0-RTT and Noise IK/XX trade latency against replay.",
        estimatedMinutes: 14,
        difficulty: "medium",
        skills: ["cryptography", "tls", "noise-protocol"],
        teach: {
          markdown: diffieHellmanHandshakeTeach,
          estimatedMinutes: 8,
        },
        apply: {
          id: "sd-l12-diffie-hellman-handshake-apply",
          prompt:
            "Specify the transport security protocol for a global financial mobile app communicating with multi-region edge gateways, plus a low-latency internal tunnel connecting 500 regional compute nodes.",
          thinkAbout: [
            "Where does TLS 1.3 fit versus a Noise IK tunnel, and why?",
            "How do you handle TLS 1.3 0-RTT across multiple edge PoPs without enabling duplicate transfers?",
            "How do you guarantee Forward Secrecy and MitM protection on both links?",
          ],
          modelAnswerOutline: [
            "Assumptions: mobile clients connect over high-latency cellular networks to 30 global edge PoPs (executing both read-only balance fetches and state-mutating wire transfers), while 500 internal compute nodes sync state over a mesh tunnel.",
            "**Mobile-to-edge (TLS 1.3):** Enforce TLS 1.3 with X25519 ephemeral ECDHE and AES-256-GCM / ChaCha20-Poly1305 (mobile-friendly on non-AES hardware). Server certificates signed by public CA (with Certificate Transparency) authenticate the handshake transcript against MitM, while ephemeral X25519 keys guarantee Forward Secrecy.",
            "**Safe 0-RTT policy:** Allow 0-RTT early data strictly on safe, idempotent `GET` read endpoints (e.g., portfolio feed, quotes) to save 1 RTT on mobile wake-up. At the edge gateway, reject any non-GET (`POST`/`PUT`/`DELETE`) request arriving in 0-RTT early data with `HTTP 425 Too Early` so the client retries after the 1-RTT handshake completes (and enforce application-level idempotency keys on all payment mutations regardless). Never rely on a global cross-PoP 0-RTT replay cache.",
            "**Internal node-to-node tunnel (Noise IK / WireGuard):** Because all 500 compute nodes belong to one controlled fleet, an orchestration plane distributes each node's static Curve25519 public key (no X.509/ASN.1 parsing bloat). Use Noise IK (as in WireGuard): 1-RTT mutual authentication, identity hiding, per-session ephemeral ECDH keys rotated every ~2 minutes for Forward Secrecy, and stateless cookie defense against UDP DoS.",
            "**Key lifecycle:** Rotate TLS session ticket encryption keys (STEKs) frequently (every few hours) in memory across PoPs so leaked ticket keys cannot compromise 0-RTT PSKs long-term, and rotate Noise static node keys via the control plane.",
            "Common wrong turn: turning on TLS 1.3 0-RTT across all routes including `POST /transfer` under the belief that AES-GCM stops replays, or building raw unauthenticated ECDH without transcript signatures.",
          ],
          rubric: [
            {
              name: "Forward secrecy and MitM defense",
              weak: "Uses static key exchange or raw unauthenticated Diffie-Hellman without explaining how active MitM is stopped.",
              adequate:
                "Names ephemeral ECDH and certificates but does not explain transcript binding or session ticket key rotation.",
              strong:
                "Pairs ephemeral X25519 keys for Forward Secrecy with signed handshake transcripts (or Noise static keys) and rotates session ticket keys.",
            },
            {
              name: "TLS 1.3 0-RTT replay boundary",
              weak: "Enables 0-RTT globally on payment mutations or claims AEAD tags prevent cross-PoP early-data replay.",
              adequate:
                "Notes 0-RTT replay risk and disables 0-RTT entirely without explaining HTTP 425 or safe read-only gating.",
              strong:
                "Restricts 0-RTT to idempotent GET routes, rejects early mutations with HTTP 425 Too Early, and avoids fragile global replay caches.",
            },
            {
              name: "TLS vs Noise protocol selection",
              weak: "Forces custom unverified handshakes on browsers or full X.509 PKI everywhere without weighing operational complexity.",
              adequate:
                "Separates public mobile TLS from internal tunnels but does not name Noise IK/XX properties or key distribution.",
              strong:
                "Selects TLS 1.3 for public mobile edges and Noise IK (WireGuard-style) with control-plane key distribution for internal compute tunnels.",
            },
          ],
        },
        practice: {
          id: "sd-l12-diffie-hellman-handshake-practice",
          prompt:
            "Diagnose why a newly launched IoT fleet running a custom TCP protocol using Noise `XX` experiences failed handshakes after firmware updates and evaluate whether switching to Noise `IK` improves latency and security.",
          thinkAbout: [
            "What identity assumption separates Noise `XX` from Noise `IK`?",
            "How does `IK` behave if the server rotates its static Curve25519 key while devices are offline?",
            "What happens to device identity privacy under `XX` versus `IK`?",
          ],
          modelAnswerOutline: [
            "Assumptions: 100,000 constrained IoT sensors connecting over lossy cellular links to a cloud ingestion gateway.",
            "**Why `XX` vs `IK` differs:** Noise `XX` requires 1.5 RTT (3 messages) and works when neither side knows the other's static key upfront, encrypting both static public keys during the handshake and validating them via signed credentials/allowlists. Noise `IK` cuts setup to 1 RTT (with an optional 0-RTT encrypted payload in message 1) because the device already pins the server's static public key.",
            "**Diagnosing firmware update failures:** In `XX`, handshake breaks after firmware updates typically stem from mismatched prologue/protocol-name strings, unpinned or changed peer static-key verification allowlists, or lost non-volatile device static keys after flash wipes.",
            "**Switching to `IK` trade-offs:** `IK` saves 1 round trip and protects the device's static identity under the server's static key in message 1, but introduces a key-pinning operational risk: if the gateway rotates its static Curve25519 key, offline devices pinned to the old static key cannot connect unless the gateway runs dual static keys during transition or falls back to `XX` / Noise `XXfallback`.",
            "**0-RTT warning on `IK`:** The first message payload in `IK` has neither Forward Secrecy (compromise of server static key decrypts message 1) nor replay resistance, so devices should send only idempotent telemetry or wait for message 2 before sending commands.",
            "Common wrong turn: switching blindly to `IK` with a single hardcoded server static key and no fallback or dual-key rotation plan, stranding offline devices the first time the server key rotates.",
          ],
        },
      },
      {
        id: "sd-l12-e2ee-signal-double-ratchet",
        title: "E2EE Messaging: X3DH & the Double Ratchet",
        summary:
          "How X3DH pre-key bundles establish offline sessions and how the Double Ratchet combines symmetric KDF chains with DH steps for self-healing security.",
        estimatedMinutes: 15,
        difficulty: "hard",
        skills: ["e2ee", "signal-protocol", "double-ratchet"],
        teach: {
          markdown: e2eeSignalDoubleRatchetTeach,
          estimatedMinutes: 8,
        },
        apply: {
          id: "sd-l12-e2ee-signal-double-ratchet-apply",
          prompt:
            "Architect the end-to-end encrypted 1:1 messaging protocol and relay backend for a consumer chat app where recipients are frequently offline and cellular networks regularly reorder packets.",
          thinkAbout: [
            "What exact keys does the server store per user so senders can start E2EE sessions offline?",
            "How do symmetric chain ratchets and DH ratchets separate Forward Secrecy from Post-Compromise Security?",
            "How does the client handle out-of-order messages without opening a memory or CPU DoS vector?",
          ],
          modelAnswerOutline: [
            "Assumptions: 10M users on iOS/Android, untrusted cloud relay handling message queuing and push notifications, frequent airplane-mode offline periods and UDP/cellular packet reordering.",
            "**Pre-key directory (X3DH):** Each user generates a long-term Identity Key (IK), a weekly-rotated Signed Pre-Key (SPK + signature by IK), and a pool of ~100 single-use One-Time Pre-Keys (OPKs), uploading only the public halves to the relay's Pre-Key Service. When Alice starts a chat with offline Bob, the server atomically pops and deletes one OPK (falling back to IK + SPK only if the OPK pool is temporarily empty and prompting Bob to replenish).",
            "**Initial handshake and session start:** Alice verifies Bob's SPK signature under Bob's IK, computes 3 or 4 X25519 DH shared secrets (IK_A/EK_A with IK_B/SPK_B/OPK_B), derives the initial Root Key via HKDF, and sends her first ratcheted AEAD message alongside the X3DH header (IK_A, EK_A, used OPK_id).",
            "**Ongoing messaging (Double Ratchet):** Every sent message steps the symmetric KDF sending chain `(CK -> next_CK, MK)` and deletes old keys immediately for per-message Forward Secrecy. Every reply includes a fresh ephemeral X25519 public key in the header; on turn change, both peers perform a DH ratchet step mixing fresh shared entropy into the Root Key for Post-Compromise Security (self-healing after passive state theft).",
            "**Out-of-order delivery and DoS caps:** Clients maintain a bounded local dictionary of skipped message keys keyed by `(dh_pub, msg_index)`. Enforce a strict `MAX_SKIP` limit (e.g., 1,000 keys per chain and 2,000 total) plus TTL eviction (e.g., 7 days) so a hostile header claiming index 10,000,000 is rejected immediately instead of spinning CPU/RAM. Delete each skipped key the instant its delayed message decrypts.",
            "Common wrong turn: letting the relay server keep or reuse OPKs across multiple callers (weakens initial Forward Secrecy) or trusting an unauthenticated pre-key directory without safety numbers / Key Transparency.",
          ],
          rubric: [
            {
              name: "Asynchronous X3DH pre-key lifecycle",
              weak: "Requires both users to be online for a TLS-style handshake or stores user private keys on the relay server.",
              adequate:
                "Names pre-key bundles (IK, SPK, OPK) but omits SPK signature verification, atomic OPK deletion, or empty-pool fallback.",
              strong:
                "Specifies IK, signed SPK, and atomically popped OPKs with SPK signature checks, replenishment triggers, and empty-OPK fallback behavior.",
            },
            {
              name: "Forward Secrecy vs Post-Compromise Security",
              weak: "Treats one static session key or a single hash chain as sufficient for both past and future compromise protection.",
              adequate:
                "Names both KDF and DH ratchets without clearly distinguishing which protects past messages versus healing future messages.",
              strong:
                "Separates per-message KDF chain deletion (Forward Secrecy) from per-turn DH ratchet steps (Post-Compromise Security self-healing).",
            },
            {
              name: "Out-of-order delivery and DoS bounds",
              weak: "Assumes strictly ordered delivery or caches unlimited skipped message keys without eviction or index bounds.",
              adequate:
                "Caches skipped message keys for delayed packets but omits a hard MAX_SKIP bound or expiry policy.",
              strong:
                "Maintains a bounded skipped-key map with strict MAX_SKIP caps, TTL eviction, and immediate deletion upon decrypting delayed messages.",
            },
          ],
        },
        practice: {
          id: "sd-l12-e2ee-signal-double-ratchet-practice",
          prompt:
            "Investigate an incident where an attacker compromised a chat relay server for 48 hours, stripped all One-Time Pre-Keys from served X3DH bundles, and logged every encrypted ciphertext. Determine what the attacker can and cannot decrypt, and specify how to upgrade the protocol against future harvest-now-decrypt-later quantum threats.",
          thinkAbout: [
            "What exact property is weakened when the server omits OPKs from X3DH bundles?",
            "Can the relay decrypt messages if it never obtained Bob's SPK private key?",
            "How does PQXDH (hybrid X25519 + ML-KEM) close the harvest-now-decrypt-later window?",
          ],
          modelAnswerOutline: [
            "Assumptions: passive-plus-omission relay compromise for 48 hours; attacker recorded all ciphertexts and withheld OPKs from new session setups, but did not compromise client devices or substitute Identity Keys (assuming verified safety numbers/Key Transparency).",
            "**Impact of OPK stripping:** Omitting OPKs forces new sessions to run 3-DH instead of 4-DH (relying on Bob's weekly Signed Pre-Key). The relay STILL cannot decrypt any recorded traffic on its own because it lacks both Alice's ephemeral private key and Bob's SPK/IK private keys. The degraded property is initial Forward Secrecy: if the attacker ALSO later steals Bob's phone before Bob rotates and deletes that SPK, they could decrypt the initial messages sent before Bob's first DH ratchet reply.",
            "**Immediate incident response:** Force all clients to rotate their Signed Pre-Keys immediately and delete old SPK private keys from devices, replenish OPK pools on a clean server, and audit whether any Identity Keys were substituted (which requires active MitM detection via safety numbers or Key Transparency).",
            "**Upgrading against quantum harvest-now-decrypt-later (PQXDH):** Recorded classical X25519 handshakes could be decrypted years later by a cryptographically relevant quantum computer. Upgrade X3DH to **PQXDH**: add post-quantum **ML-KEM-1024 (Kyber)** one-time and last-resort signed pre-keys to every bundle, encapsulating a post-quantum shared secret and concatenating it with the X25519 DH outputs inside HKDF. Hybrid classical + PQ ensures security holds as long as either primitive remains unbroken.",
            "Common wrong turn: claiming OPK stripping lets the relay read messages immediately (it does not without Bob's private keys) or replacing X25519 entirely with ML-KEM instead of using a hybrid construction.",
          ],
        },
      },
      {
        id: "sd-l12-group-e2ee-mls",
        title: "Group E2EE at Scale: Sender Keys & MLS",
        summary:
          "Why pairwise fan-out breaks large encrypted groups, where Sender Keys leak on removal, and how RFC 9420 MLS TreeKEM achieves O(log N) group key updates.",
        estimatedMinutes: 15,
        difficulty: "hard",
        skills: ["e2ee", "mls", "group-cryptography"],
        teach: {
          markdown: groupE2eeMlsTeach,
          estimatedMinutes: 8,
        },
        apply: {
          id: "sd-l12-group-e2ee-mls-apply",
          prompt:
            "Architect the end-to-end encrypted group messaging subsystem for an enterprise collaboration platform supporting channels from 5 people up to 25,000 employees with daily join/leave churn.",
          thinkAbout: [
            "Why do pairwise Signal fan-out and Sender Keys break at 25,000 members with daily removals?",
            "How do MLS Ratchet Trees, Delivery Service epoch sequencing, and Authentication Service credentials fit together?",
            "How do you handle concurrent commits and offline members joining a 25,000-member group?",
          ],
          modelAnswerOutline: [
            "Assumptions: enterprise workspace channels up to 25,000 members (~50,000 devices), ~100 joins/removals per day, mobile and desktop clients frequently offline.",
            "**Why MLS (RFC 9420) is required:** Pairwise Double Ratchet costs O(N) uploads per message (~25k encrypts per photo). Sender Keys drop sends to O(1), but every single employee termination forces all 24,999 remaining members to perform O(N) pairwise Sender Key rotations (hundreds of millions of key distributions daily). MLS TreeKEM achieves O(1) symmetric message sends and O(log2 N) (~15 copath encryptions) per member removal or PCS key rotation.",
            "**Core server separation:** Run an untrusted **Delivery Service (DS)** that stores each device's pre-uploaded **KeyPackages**, enforces a single strict linear order over group **Commit** operations (using compare-and-swap on `epoch` so competing commits never fork tree state), and fans out single encrypted application messages and Commit broadcasts. Run an **Authentication Service (AS)** tied to the enterprise IdP/OIDC directory issuing short-lived signed credentials bound to each device leaf, preventing a compromised DS from injecting a ghost leaf.",
            "**Membership operations and offline joins:** To add an offline employee, an admin fetches their KeyPackage from the DS, creates a Commit advancing `epoch E -> E+1`, sends a `Welcome` message (carrying the encrypted group tree/epoch secret) to the new member, and broadcasts the small O(log N) Commit to existing members. To remove a terminated employee (triggered automatically by SCIM offboarding), a designated admin/bot or active client blanks their leaf and commits a fresh copath update so the departing device immediately loses access to epoch `E+1`.",
            "**Handling commit races and large trees:** Under high churn, batch multiple `Proposal` messages (adds/removes/updates) into a single periodic `Commit` (e.g., every few seconds or per admin action) so clients do not thrash rejecting stale commits. Store the public Ratchet Tree externally on the DS (referenced by tree hash inside Commits) so Welcome messages stay compact.",
            "Common wrong turn: trying to scale Sender Keys to 25,000 members, omitting an Authentication Service (letting the Delivery Service add itself silently to the group), or allowing two unsequenced Commits to fork the group into permanently split epochs.",
          ],
          rubric: [
            {
              name: "Scaling diagnosis and protocol choice",
              weak: "Proposes pairwise Signal encryption or unrotated Sender Keys for 25,000 members without noticing O(N) failure.",
              adequate:
                "Selects MLS for large groups but does not contrast O(N) Sender Keys removal churn against MLS O(log N) TreeKEM updates.",
              strong:
                "Quantifies why pairwise O(N) sends and Sender Keys O(N) removal storms fail at 25k scale, and chooses RFC 9420 MLS for O(1) sends and O(log N) updates.",
            },
            {
              name: "DS vs AS trust separation",
              weak: "Combines message delivery, key storage, and identity verification into one trusted server or omits identity verification.",
              adequate:
                "Names Delivery Service and Authentication Service without explaining commit ordering or ghost-leaf prevention.",
              strong:
                "Uses DS for linear epoch sequencing and KeyPackage fan-out while binding leaf credentials via an enterprise AS to block rogue leaf injection.",
            },
            {
              name: "Churn, commit races, and offline joins",
              weak: "Assumes single-threaded updates with all 25,000 devices online at once.",
              adequate:
                "Mentions KeyPackages or Commits without addressing concurrent commit contention or tree size in Welcome messages.",
              strong:
                "Batches Proposals into ordered Commits via epoch CAS, uses KeyPackages plus Welcome messages for offline adds, and offloads public tree fetches.",
            },
          ],
        },
        practice: {
          id: "sd-l12-group-e2ee-mls-practice",
          prompt:
            "Diagnose why a 10,000-member MLS group suffers frequent 'blank node degradation' where commit sizes silently swell from ~14 encryptions toward hundreds, and design the tree-maintenance policy that restores O(log N) efficiency without weakening Post-Compromise Security.",
          thinkAbout: [
            "What happens to an MLS binary Ratchet Tree when many leaves are removed (blanked) and few active members commit updates?",
            "Why does a blank parent node force a committer to encrypt to its non-blank children instead?",
            "How do lazy self-updates and tree pruning keep resolution sizes small?",
          ],
          modelAnswerOutline: [
            "Assumptions: a 10,000-member broadcast-heavy MLS group where ~20 admins post frequently, thousands of passive readers never send messages, and 3,000 members have churned over 6 months.",
            "**Root cause (blank node resolution blow-up):** When a member is removed, their leaf and its direct ancestor nodes are blanked because the evicted member knew those intermediate secrets. Until a surviving member inside that subtree commits an Update path, those ancestors stay blank. When someone else later commits, MLS must compute the **resolution** of each blank copath node (recursively descending until hitting non-blank descendants), multiplying the number of public-key encryptions from 1 per level to dozens or hundreds.",
            "**Why passive readers worsen it:** In an announcement-style group, passive leaves never send Commits, so blanked subtrees remain unhealed for months and stale leaves also delay Post-Compromise Security healing.",
            "**Remediation policy:** (1) Enforce periodic **leaf Update rotation** (e.g., clients submit a lightweight Update Proposal every 7-14 days or upon reconnect) and let committers merge pending Update Proposals opportunistically; (2) trigger **targeted re-key / active-member commits** from subtrees whose blank-node ratio exceeds a threshold (tracked via tree-shape metrics on clients or DS); (3) **truncate trailing blank leaves** on the right edge of the tree (built into RFC 9420) and reuse blank leaf slots when adding new members instead of always appending to the right.",
            "Common wrong turn: trying to let the Delivery Service re-populate blank interior keys itself; only leaf members holding private keys can populate Ratchet Tree secrets without breaking E2EE.",
          ],
        },
      },
      {
        id: "sd-l12-e2ee-recovery-multidevice",
        title: "E2EE Multi-Device Sync, Backups & Recovery",
        summary:
          "Design E2EE device linking, HSM-throttled encrypted cloud backups, passkey PRF recovery, and key verification UX without silently weakening zero-knowledge.",
        estimatedMinutes: 14,
        difficulty: "hard",
        skills: ["e2ee", "key-recovery", "key-transparency"],
        teach: {
          markdown: e2eeRecoveryMultideviceTeach,
          estimatedMinutes: 8,
        },
        apply: {
          id: "sd-l12-e2ee-recovery-multidevice-apply",
          prompt:
            "Architect the multi-device linking, encrypted cloud backup recovery, and identity verification architecture for a consumer E2EE messenger targeting 50M non-technical users who routinely lose phones.",
          thinkAbout: [
            "How do you link a new laptop without cloning the phone's private identity key?",
            "How do you let users recover history with a 6-digit PIN without exposing backups to offline GPU brute force?",
            "How do you verify contact key changes automatically when 99% of users ignore QR safety numbers?",
          ],
          modelAnswerOutline: [
            "Assumptions: 50M everyday consumers on phones, tablets, and desktops; ~15% replace or lose their primary phone each year; strict zero-knowledge promise that company admins and legal subpoenas cannot read message history.",
            "**Multi-device linking (per-device keys):** Give every device its own independent identity key pair. When linking a laptop, the laptop displays a QR code with its fresh public key and a short-lived ephemeral pairing key. The trusted phone scans the QR, signs an updated device list adding the laptop's public key, uploads the signed manifest, and streams recent history over a fresh E2EE channel. Stolen devices are revoked individually by publishing a new signed device manifest.",
            "**Encrypted cloud backup + HSM-throttled recovery:** Generate a random 256-bit `BackupRootKey` on device to AEAD-encrypt incremental history snapshots stored in cheap object storage (S3/GCS). Offer two recovery paths for `BackupRootKey`: (1) primary consumer UX: guard `BackupRootKey` inside a hardware-attested HSM/TEE cluster (Signal SVR / Apple Escrow pattern) unlocked by a user PIN/passphrase with a hard hardware-enforced limit of **10 wrong attempts** before permanent erasure (and client verification of enclave remote attestation before sending PIN proofs); (2) advanced/opt-in alternative: a printed 256-bit recovery key or synced Passkey with WebAuthn PRF (explicitly noting the OS cloud sync trust shift).",
            "**Key verification UX (Key Transparency + Safety Numbers):** Commit every user's signed device manifest into an append-only **Key Transparency** verifiable tree (backed by a Sparse Merkle Tree + witness cosigning). Clients automatically check inclusion and consistency proofs in the background; normal phone upgrades match the user's own recovery flow, while an unexplained silent key injection triggers an explicit high-signal warning banner. Keep QR safety numbers available for high-risk journalists/activists.",
            "Common wrong turn: encrypting S3 backups directly with `Argon2id(6_digit_PIN)` without an attested attempt-limited HSM (trivially cracked offline in hours if S3 leaks) or storing the backup key in standard cloud KMS (gives server operators plaintext access, breaking E2EE).",
          ],
          rubric: [
            {
              name: "Multi-device key isolation",
              weak: "Clones one private identity key across phone and laptop or relays unencrypted history through the server.",
              adequate:
                "Gives each device a separate key pair via QR pairing but omits signed device manifests or individual device revocation.",
              strong:
                "Issues per-device key pairs authorized via QR-verified signed manifests, transfers history E2EE, and revokes stolen devices individually.",
            },
            {
              name: "Offline-resistant backup recovery",
              weak: "Stores backup keys in standard server KMS or derives backup keys from a 6-digit PIN with Argon2id alone.",
              adequate:
                "Uses an HSM or recovery code for backups without detailing attestation verification, attempt caps, or Passkey PRF trade-offs.",
              strong:
                "Guards a 256-bit backup root key behind attested HSM/SVR enclaves enforcing strict attempt caps (~10 tries) alongside optional 256-bit codes or PRF.",
            },
            {
              name: "Silent key-swap detection",
              weak: "Relies solely on users manually scanning safety numbers or trusts the server's key directory blindly.",
              adequate:
                "Mentions safety numbers and alerts on key changes without addressing alert fatigue or server equivocation.",
              strong:
                "Pairs optional safety numbers with automatic background Key Transparency proofs so unauthorized server key injections are caught reliably.",
            },
          ],
        },
        practice: {
          id: "sd-l12-e2ee-recovery-multidevice-practice",
          prompt:
            "Evaluate the security and availability risks of running an HSM-backed PIN recovery cluster (like Signal SVR) in a single cloud region with 3 enclaves, and design a threshold quorum architecture that survives both a single-enclave compromise and a full regional outage.",
          thinkAbout: [
            "What happens to offline brute-force resistance if one enclave is compromised or rolled back to an older snapshot?",
            "How does Shamir secret sharing or threshold cryptography split a backup key across independent HSM/TEE operators?",
            "Why does state rollback protection matter for an attempt counter?",
          ],
          modelAnswerOutline: [
            "Assumptions: 50M users rely on PIN recovery; threat model includes both a single compromised/buggy TEE hardware enclave (side-channel extraction or VM snapshot rollback) and an entire cloud region outage.",
            "**Failure modes of single-region / single-enclave trust:** (1) Rollback attack: if a malicious host snapshots an enclave's sealed disk before 10 failed PIN guesses and restores the snapshot repeatedly, the 10-try limit evaporates and offline brute force returns. (2) Hardware flaw: one side-channel bug in a single TEE vendor extracts every user's recovery secret. (3) Availability: a regional outage blocks all phone restorations.",
            "**Threshold quorum across heterogeneous regions/HSMs:** Split each user's 256-bit recovery secret using **t-of-n secret sharing** (e.g., 3-of-5 shards) across 5 independent HSM/TEE nodes spread across distinct regions and ideally distinct hardware/cloud boundaries. Each shard node independently verifies the user's PIN proof and decrements its own monotonic hardware-backed counter before releasing its share.",
            "**Surviving compromise and outages:** With a 3-of-5 threshold, compromising 1 or 2 enclaves yields zero bits of the recovery secret, and losing an entire region (1 or 2 nodes) still leaves 3 healthy nodes to serve legitimate recoveries. Anti-rollback counters backed by tamper-resistant HSM NVRAM or cross-node consensus prevent snapshot replay.",
            "**Operational hygiene:** Support seamless proactive share refresh and hardware fleet migration so retiring an old HSM generation re-shares secrets onto new hardware without asking 50M users to re-enter their PINs.",
            "Common wrong turn: replicating the exact same full recovery key across 3 regions for availability; that triples the compromise surface instead of using threshold secret sharing.",
          ],
        },
      },
    ],
  },
  {
    id: "sd-l12-m3",
    title: "Verifiable Data Structures & Transparency",
    description:
      "Make large datasets and powerful authorities mathematically accountable: O(log N) Merkle inclusion and Sparse Merkle non-inclusion proofs, public transparency logs with witness cosigning, and content-addressed storage with verified streaming.",
    lessons: [
      {
        id: "sd-l12-merkle-trees-proofs",
        title: "Merkle Trees, Inclusion & Non-Inclusion Proofs",
        summary:
          "Move from O(N) hash chains to O(log N) Merkle proofs, block second-preimage attacks with 0x00/0x01 prefixes, and weigh Sparse Merkle vs Verkle trees.",
        estimatedMinutes: 13,
        difficulty: "medium",
        skills: ["merkle-trees", "verifiable-data", "cryptography"],
        teach: {
          markdown: merkleTreesProofsTeach,
          demoCode: `import hashlib
import math

def h_leaf(data: bytes) -> bytes:
    return hashlib.sha256(b"\\x00" + data).digest()

def h_node(left: bytes, right: bytes) -> bytes:
    return hashlib.sha256(b"\\x01" + left + right).digest()

records = [f"tx-{i}:amount={100 + i * 25}".encode() for i in range(8)]
levels = [[h_leaf(r) for r in records]]
while len(levels[-1]) > 1:
    cur = levels[-1]
    levels.append([h_node(cur[i], cur[i + 1]) for i in range(0, len(cur), 2)])

def make_proof(idx: int) -> list[tuple[bytes, bool]]:
    return [(layer[(idx >> d) ^ 1], ((idx >> d) & 1) == 0) for d, layer in enumerate(levels[:-1])]

def verify(record: bytes, proof: list[tuple[bytes, bool]], root: bytes) -> bool:
    cur = h_leaf(record)
    for sib, on_right in proof:
        cur = h_node(cur, sib) if on_right else h_node(sib, cur)
    return cur == root

root, proof = levels[-1][0], make_proof(5)
print(f"Root: {root.hex()[:20]}... | proof: {len(proof)} siblings ({len(proof) * 32} B)")
print(f"Valid tx-5: {verify(records[5], proof, root)} | Tampered: {verify(b'tx-5:fake', proof, root)}")
for n in (8, 1_000_000, 1_000_000_000):
    k = math.ceil(math.log2(n))
    print(f"N={n:>13,d} -> {k:>2} siblings ({k * 32:>3} bytes)")`,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-merkle-trees-proofs-apply",
          prompt:
            "Specify the verifiable proof-of-reserves and user-balance audit tree for a financial custodian holding 50 million user accounts so any user can verify their exact balance is included (or confirm an account is absent) in under 2 KB of proof data.",
          thinkAbout: [
            "Why does a linear hash chain fail for 50 million users verifying independently?",
            "How do you prevent second-preimage forgery and hidden negative-balance manipulation?",
            "Should you use a plain binary Merkle tree, a Sparse Merkle Tree, or a Merkle Sum Tree?",
          ],
          modelAnswerOutline: [
            "Assumptions: 50 million user accounts (~2^26 leaves), periodic hourly/daily signed root commitments published publicly, light mobile clients verifying proofs in under 2 KB.",
            "**Tree construction (Merkle Sum / Sparse Merkle hybrid):** A linear hash chain requires O(N) downloads (~gigabytes), whereas a binary Merkle tree of 50M leaves has height 26, needing just `26 * 32 = 832 bytes` of sibling hashes per proof. To prove total liabilities honestly, store `(hash, balance_sum)` at every node (**Merkle Sum Tree**) so each parent commits to `left.sum + right.sum`, while enforcing non-negative leaf balances (or zero-knowledge range proofs) so the custodian cannot inject a negative fake account to offset missing funds.",
            "**Domain separation and privacy:** Prepend `0x00` to every leaf preimage (`H(0x00 || user_id_hash || balance || per_user_salt)`) and `0x01` to every internal node (`H(0x01 || left_hash || left_sum || right_hash || right_sum)`). This blocks second-preimage attacks where a 64-byte internal concatenation masquerades as a leaf, and per-user blinding salts stop sibling nodes from leaking neighboring users' raw balances.",
            "**Proving non-inclusion (absence):** If auditors also need compact proofs that an account ID has zero balance / is absent, index leaves by `Hash(account_id)` inside a **Sparse Merkle Tree** with precomputed empty-subtree hashes (compressing empty sibling runs with a 256-bit bitmap so proofs stay ~1 KB).",
            "**Verification flow:** The custodian signs `(root_hash, total_sum, timestamp)` and publishes it to an external witness/transparency log. A user's app fetches their 26-hash proof (~1 KB), recomputes the path to the root in <1 ms, and confirms exact equality against the signed root.",
            "Common wrong turn: omitting `0x00`/`0x01` domain separation (opening leaf forgery), exposing raw neighbor balances inside sibling proofs, or building a plain binary Merkle tree without balance sums (proving inclusion without proving total solvency).",
          ],
          rubric: [
            {
              name: "Proof size and tree choice",
              weak: "Proposes a linear hash chain or full table download, failing the sub-2 KB verification budget at 50M accounts.",
              adequate:
                "Chooses a binary Merkle tree (~26 hashes) for inclusion without addressing balance summation or non-inclusion queries.",
              strong:
                "Quantifies O(log N) proof size (~832 B - 1.5 KB for 50M users) and pairs Merkle Sum / Sparse Merkle properties to support balance and absence proofs.",
            },
            {
              name: "Second-preimage defense",
              weak: "Hashes leaves and internal nodes with the same raw hash function, leaving leaf-vs-interior forgery open.",
              adequate:
                "Mentions preventing forged proofs but does not specify distinct leaf and interior domain-separation prefixes.",
              strong:
                "Enforces explicit 0x00 leaf and 0x01 interior prefixes (RFC 6962 style) and explains how they defeat internal-node-as-leaf substitution.",
            },
            {
              name: "Account privacy and root integrity",
              weak: "Leaks neighbor balances in plain sibling records or trusts an unsigned root fetched from the custodian alone.",
              adequate:
                "Salts user leaves or signs the root hash but leaves either neighbor privacy or equivocation checks unaddressed.",
              strong:
                "Salts leaf commitments to protect neighbor balances and publishes signed roots with total liabilities to an external auditable log.",
            },
          ],
        },
        practice: {
          id: "sd-l12-merkle-trees-proofs-practice",
          prompt:
            "Compare migrating a 100-million-key verifiable state directory from a Merkle Patricia Trie (MPT) to either a Sparse Merkle Tree (SMT) or a Verkle Tree for a stateless network where every block must carry 500 state proofs within a 256 KB network budget.",
          thinkAbout: [
            "How big are 500 proofs under an MPT versus a compressed SMT versus a Verkle Tree?",
            "What cryptographic assumptions and update-time trade-offs does a Verkle Tree introduce compared to hash-only trees?",
            "How does proof deduplication (multiproofs) narrow the gap?",
          ],
          modelAnswerOutline: [
            "Assumptions: 100M keys, 500 random keys accessed per block, hard 256 KB total witness budget (~512 bytes average per proof), stateless verifiers holding only the previous state root.",
            "**Why MPT and plain SMT exceed the budget:** A hexary (radix-16) MPT over 100M keys has depth ~7-8 and carries up to 15 sibling hashes per level (~3-4 KB per proof), so 500 proofs total ~1.5-2.0 MB (even with shared-prefix multiproof dedup, ~600-900 KB, well over 256 KB). A binary SMT has depth ~27 active levels (~864 B per proof -> ~430 KB raw, borderline ~250-350 KB even when deduplicating upper tree levels).",
            "**Why Verkle Trees fit easily:** With branching factor 256 (depth ~3-4 for 100M keys) and vector/polynomial commitments (KZG or IPA), Verkle nodes drop the 255 sibling hashes completely, collapsing each opening to ~150-200 bytes and folding all 500 openings into one batched multiproof of ~50-100 KB, comfortably inside the 256 KB budget.",
            "**Trade-offs to surface honestly:** Hash-only trees (SMT/MPT) rely purely on collision-resistant hashing (post-quantum friendly, trivial SHA-256/BLAKE3 update speeds). Verkle Trees introduce elliptic-curve cryptography (non-post-quantum), slower prover update cost (elliptic curve scalar multiplications per state write), and for KZG specifically, a one-time trusted setup ceremony (whereas IPA avoids trusted setup at a slight verification cost).",
            "Common wrong turn: quoting Verkle's tiny proof size while ignoring prover write-amplification latency and quantum-migration risk, or assuming SMT proofs always carry 256 uncompressed hashes (forgetting default empty-subtree compression).",
          ],
        },
      },
      {
        id: "sd-l12-transparency-logs-ct-sigstore",
        title: "Transparency Logs: CT, Sigstore & Witnesses",
        summary:
          "Hold central authorities accountable with append-only logs, SCTs, consistency proofs, Sigstore Rekor, Key Transparency, and witness cosigning.",
        estimatedMinutes: 14,
        difficulty: "hard",
        skills: ["transparency-logs", "sigstore", "supply-chain"],
        teach: {
          markdown: transparencyLogsCtSigstoreTeach,
          estimatedMinutes: 8,
        },
        apply: {
          id: "sd-l12-transparency-logs-ct-sigstore-apply",
          prompt:
            "Propose a public software-release transparency architecture for a package registry serving 500,000 open-source packages so a compromised registry or maintainer key cannot silently ship a backdoored release to a single targeted enterprise.",
          thinkAbout: [
            "How do ephemeral OIDC signing (Sigstore style) and an append-only transparency log work together?",
            "What stops the package registry from deleting a rogue entry or showing a targeted company a forked split-view log?",
            "What runs continuously to catch unauthorized releases once they enter the log?",
          ],
          modelAnswerOutline: [
            "Assumptions: 500k packages, millions of CI/developer installs daily; threat model includes a compromised maintainer CI token, a compromised package registry database, and even a coerced transparency log operator attempting a targeted split-view attack.",
            "**Short-lived keyless signing + immutable log (Sigstore pattern):** CI pipelines authenticate via OIDC (GitHub Actions / GitLab workload identity) to a short-lived certificate authority (Fulcio-style) that mints a 10-minute code-signing cert bound to `(repo, workflow, commit_sha)`. The build signs the package digest and submits the signature + cert to an append-only **Transparency Log (Rekor-style)**, receiving a signed checkpoint and an O(log N) inclusion proof bundled with the package. Verifiers trust the signature forever even after the 10-minute cert expires because the log proves it was issued while the cert was valid.",
            "**Append-only consistency + witness cosigning:** Independent **Witnesses** (operated by 5+ distinct organizations, e.g., cloud vendors, foundations, universities) continuously poll the log, verify an O(log N) **consistency proof** from their last stored checkpoint to the new Signed Tree Head (STH), and countersign only if history strictly appended. Package manager CLIs ship with the witness public keys and reject any release whose inclusion proof does not anchor to a checkpoint carrying a threshold (e.g., 3-of-5) of witness cosignatures. This structurally defeats split-view equivocation without privacy-leaking client gossip.",
            "**Continuous monitoring and alerting:** Package owners and enterprise security teams run **Monitors** streaming all new log entries, alerting within minutes whenever an unexpected workflow, repository, or signer publishes an entry for their package name.",
            "**Offline verification bundle:** Ship the package alongside an offline verification bundle (`signature + short-lived cert + O(log N) inclusion proof + cosigned checkpoint`) so air-gapped or high-QPS CI installers verify everything locally in milliseconds with zero live calls to the log.",
            "Common wrong turn: trusting only a TLS connection to the package registry (offers zero defense if the registry is compromised) or deploying a transparency log with no witness cosigning (leaves targeted split-view attacks wide open).",
          ],
          rubric: [
            {
              name: "Append-only log and inclusion flow",
              weak: "Signs packages with static keys and skips an append-only log, leaving silent targeted backdoors undetected.",
              adequate:
                "Logs package signatures in a Merkle transparency log but omits inclusion bundles or how short-lived certs verify after expiry.",
              strong:
                "Combines short-lived OIDC-backed signing with an append-only log and bundles offline O(log N) inclusion proofs for client verification.",
            },
            {
              name: "Consistency and split-view defense",
              weak: "Assumes the transparency log operator is fully honest and never addresses history rewrites or forked views.",
              adequate:
                "Names consistency proofs against log tampering but does not defend against a compromised log serving a split view to one victim.",
              strong:
                "Pairs O(log N) consistency proofs with an independent threshold witness cosigning quorum (e.g., 3-of-5) that clients enforce locally.",
            },
            {
              name: "Detection and operational monitoring",
              weak: "Treats logging alone as prevention without mentioning monitors or response when a rogue entry appears.",
              adequate:
                "Mentions that the log is public without specifying automated monitors or enterprise alerting workflows.",
              strong:
                "Deploys automated monitors over the log stream to alert maintainers on unauthorized repo/workflow signers within minutes.",
            },
          ],
        },
        practice: {
          id: "sd-l12-transparency-logs-ct-sigstore-practice",
          prompt:
            "Specify the client verification and privacy architecture for an enterprise mobile OS adopting Certificate Transparency (CT) and Key Transparency (KT) across 1 billion devices without leaking users' browsing histories or contact graphs to log operators.",
          thinkAbout: [
            "Why would a browser querying a CT log live during every TLS handshake be both a latency disaster and a privacy catastrophe?",
            "How do stapled SCTs / inclusion proofs and witness-cosigned checkpoints let clients verify offline?",
            "How does Key Transparency prevent a directory from telling an auditor who Alice messages?",
          ],
          modelAnswerOutline: [
            "Assumptions: 1 billion mobile devices validating thousands of TLS connections and E2EE contact lookups daily; log operators and witnesses must never learn which domains a user visits or who they text.",
            "**Zero-query verification via stapling:** Clients NEVER call CT logs live during TLS handshakes (which would reveal every visited domain to the log operator and create a global availability bottleneck). Instead, servers staple SCTs (or O(log N) inclusion proofs via TLS extension / X.509 extension) directly inside the TLS handshake. OS background updates distribute compact witness-cosigned checkpoints (a few hundred bytes periodically) so devices verify stapled inclusion proofs completely offline.",
            "**Handling SCTs prior to merge:** For freshly issued certs carrying only SCTs (not yet merged into the latest checkpoint), clients verify the SCT signatures from at least two independent CT logs (operated by different organizations) using baked-in log public keys, while asynchronous anonymized/batched auditing (or Privacy Pass / OHTTP relays) checks that promised SCTs actually merged within the Maximum Merge Delay.",
            "**Privacy in Key Transparency:** A naive public KT log listing `(alice@example.com -> pubkey)` leaks the entire user directory and social graph. Use **verifiable random functions (VRFs)** to map `user_id` to an unpredictable opaque tree index: only someone who already knows Alice's username and queries the directory receives the VRF proof and leaf opening for Alice, while observers scanning the log see only opaque commitments and blinded leaves.",
            "**Witness cosigning over client gossip:** Instead of peer-to-peer client gossip (which leaks which logs/certs a user encountered), verify witness-cosigned checkpoints delivered uniformly to all 1B devices via OS CDN updates.",
            "Common wrong turn: having browsers query CT logs synchronously per TLS connection (leaks full browsing history and puts the log on the critical path of the entire web) or storing plaintext usernames as Key Transparency leaves.",
          ],
        },
      },
      {
        id: "sd-l12-content-addressing-verifiable-storage",
        title: "Content-Addressed Storage & Verified Streaming",
        summary:
          "Use cryptographic hashes as storage addresses for Git, OCI layers, IPFS, and Nix, stream chunks securely with BLAKE3 Bao, and layer signed mutable pointers.",
        estimatedMinutes: 12,
        difficulty: "medium",
        skills: ["content-addressing", "blake3", "verifiable-storage"],
        teach: {
          markdown: contentAddressingVerifiableStorageTeach,
          estimatedMinutes: 7,
        },
        apply: {
          id: "sd-l12-content-addressing-verifiable-storage-apply",
          prompt:
            "Propose the artifact distribution and caching platform for an AI infrastructure company distributing 50 GB container images and ML model weight shards across untrusted third-party regional CDNs and peer-to-peer cluster caches.",
          thinkAbout: [
            "How does content addressing unlock deduplication and aggressive immutable CDN caching?",
            "How does BLAKE3 Bao let GPU workers start loading 50 GB weights safely before the full download finishes?",
            "How do you secure mutable model tags like `llama-prod:latest` against rollback or swap attacks?",
          ],
          modelAnswerOutline: [
            "Assumptions: 50 GB model weight files and multi-GB OCI container layers pulled by thousands of GPU workers across regions; third-party CDNs and local peer caches are treated as untrusted for integrity.",
            "**Content-addressed DAG data plane:** Split OCI images into content-addressed layers and store model shards keyed by their 32-byte **BLAKE3** root digest. Identical base OS layers and shared tokenizer/adapter blobs deduplicate automatically across builds. Serve all immutable content blobs from regional CDNs with `Cache-Control: public, max-age=31536000, immutable` and allow cluster peers to exchange blobs directly over LAN without trusting peer identity for data integrity.",
            "**Verified streaming with BLAKE3 Bao:** Generate a compact Bao outboard Merkle tree (~6% overhead, or inline interleaved chunks) alongside every 50 GB shard at publish time. Each GPU worker receives only the 32-byte root hash from the manifest, fetches 1 KiB-64 KiB ranges plus O(log N) Bao parent hashes from the nearest untrusted CDN or peer, and verifies every chunk immediately on arrival before copying tensors into VRAM. Corrupted or poisoned chunks abort instantaneously rather than waiting 50 GB for EOF.",
            "**Signed mutable pointer layer (TUF / Cosign style):** Human-readable channels like `model-v3:stable` live in a thin metadata service mapping tag names to exact immutable BLAKE3/SHA-256 root digests. Sign every tag update with an HSM/KMS release key, include a strictly monotonic version number and short expiry timestamp (following **The Update Framework / TUF** snapshot + timestamp roles) to block freeze and rollback attacks, and log pointer updates to a transparency log.",
            "**Deployment pinning:** Production inference manifests pin exact immutable digests (`@blake3:...`) resolved at release time rather than floating `:latest` tags.",
            "Common wrong turn: relying on whole-file SHA-256 while streaming weights directly into GPU memory (leaves workers executing unverified bytes until EOF) or leaving mutable tags unsigned so a compromised CDN/registry silently swaps the target hash.",
          ],
          rubric: [
            {
              name: "Content-addressed caching and dedup",
              weak: "Uses mutable location URLs over CDNs with TLS-only trust and re-uploads duplicate layers on every release.",
              adequate:
                "Addresses blobs by SHA-256 digest for dedup and CDN caching without explaining Merkle DAG manifests or untrusted peers.",
              strong:
                "Addresses immutable DAGs and shards by cryptographic digest, enabling global dedup, immutable CDN headers, and untrusted P2P caching.",
            },
            {
              name: "Incremental verified streaming",
              weak: "Streams 50 GB model weights straight to GPU memory and checks one whole-file SHA-256 digest only after EOF.",
              adequate:
                "Splits files into fixed chunks with a manifest of chunk hashes, without contrasting against BLAKE3 Bao tree streaming.",
              strong:
                "Uses BLAKE3 Bao (outboard or interleaved tree hashes) to verify every streamed chunk or random byte range against one 32-byte root.",
            },
            {
              name: "Signed mutable pointers and rollback",
              weak: "Allows floating ':latest' tags without signatures, version monotonicity, or digest pinning in production.",
              adequate:
                "Signs tag-to-digest manifests with an asymmetric key but omits expiry/version anti-rollback protections.",
              strong:
                "Separates immutable digests from a TUF-style signed pointer layer with monotonic versions, short-lived timestamps, and pinned deploys.",
            },
          ],
        },
        practice: {
          id: "sd-l12-content-addressing-verifiable-storage-practice",
          prompt:
            "Diagnose how an attacker could execute a rollback attack against an auto-updating desktop client that verifies every downloaded binary against a content-addressed SHA-256 hash inside a signed `release.json` manifest, and redesign the pointer metadata to close freeze, rollback, and mix-and-match attacks.",
          thinkAbout: [
            "Why does signing `release.json` alone not stop an active network attacker from replaying last year's genuinely signed `release.json`?",
            "What distinguishes a rollback attack, a freeze attack, and a mix-and-match attack across multiple artifacts?",
            "How does TUF's separation of root, targets, snapshot, and timestamp roles stop all three?",
          ],
          modelAnswerOutline: [
            "Assumptions: millions of desktop clients poll an untrusted CDN mirror for `release.json` (carrying `{version, binary_sha256}`) signed by one long-lived release key.",
            "**Why a single signed manifest fails:** (1) **Rollback attack:** an active mirror/CDN attacker replays last year's legitimately signed `release.json` containing a known-vulnerable v1.2 binary; the signature is valid and the SHA-256 matches, so the client downgrades into a CVE. (2) **Freeze attack:** the mirror keeps serving last month's valid `release.json` forever so the client never sees today's urgent security patch. (3) **Mix-and-match attack:** if dependencies or plugins have separately signed manifests, the mirror serves a mismatched combination of old plugin + new core binary.",
            "**Redesign with TUF-style metadata roles:**",
            "(1) **Monotonic version floor (anti-rollback):** clients persist the highest seen `version` locally and refuse any manifest with `version < current_version`. (2) **Short-lived Timestamp metadata (anti-freeze):** an automated online key signs a tiny `timestamp.json` every few hours with a short expiry (e.g., 24 hours) committing to the latest `snapshot.json` hash; an attacker cannot freeze clients past the expiry window without compromising the online key. (3) **Snapshot metadata (anti-mix-and-match):** `snapshot.json` commits atomically to the exact versions and hashes of every target metadata file released together. (4) **Offline Root + Targets keys:** high-value signing keys stay offline/HSM-held, so compromising the online timestamp key alone cannot forge binaries.",
            "Common wrong turn: assuming HTTPS + a valid signature on `release.json` prevents downgrades. If the CDN or mirror is compromised, TLS faithfully delivers the attacker's valid, signed, year-old `release.json`.",
          ],
        },
      },
    ],
  },
]
