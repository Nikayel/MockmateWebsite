import type { SystemDesignScenario } from "../types"

export const e2eeChatScenario: SystemDesignScenario = {
  id: "system-design-e2ee-chat",
  title: "Design an End-to-End Encrypted Messenger",
  type: "system-design",
  difficulty: "hard",
  companies: ["Meta", "Apple", "Google", "Discord", "Slack"],
  roles: ["senior", "swe", "fdse"],
  description:
    "Design a zero-knowledge end-to-end encrypted messenger like Signal or WhatsApp with X3DH, Double Ratchet, multi-device sync, and group E2EE",
  tags: ["system-design", "cryptography", "e2ee", "security", "messaging"],
  estimatedTime: 50,
  problemStatement: `Design an end-to-end encrypted (E2EE) messaging service like Signal or WhatsApp where the messaging servers relay ciphertext and deliver push notifications but can never read message contents or attachments.

The system must support asynchronous offline session setup, forward secrecy, post-compromise security, small-to-medium encrypted groups, multi-device users, and key verification against a compromised server.`,
  functionalRequirements: [
    "1:1 end-to-end encrypted messaging with asynchronous delivery when the recipient is offline",
    "Forward secrecy (compromised current keys cannot decrypt past messages) and post-compromise security (sessions heal after a key leak)",
    "Encrypted media attachments (images, audio, files) without the storage server seeing plaintext",
    "Group E2EE messaging for groups up to 256 members with membership add/remove",
    "Multi-device support (primary phone plus linked desktop/tablet) and key-change verification (safety numbers)",
    "Optional encrypted backup and account recovery without granting the server plaintext access",
  ],
  nonFunctionalRequirements: [
    "Server compromise resistance: full database and relay compromise must not reveal historical message plaintext",
    "Low delivery latency (< 500 ms p95 for online recipients)",
    "High availability (99.99% uptime) for message relay and prekey directory",
    "Support 50M daily active users and 5B encrypted envelopes per day",
    "Minimal metadata retention on servers (delete queued envelopes after delivery ACK)",
  ],
  constraints: [
    "Servers are untrusted for confidentiality and must be detectable if they attempt key-substitution MITM",
    "Offline recipients may stay disconnected for up to 30 days",
    "Clients run on mobile devices with flaky connectivity and out-of-order message arrival",
    "Average encrypted text envelope is ~1 KB; media attachments up to 100 MB",
    "Group membership changes must prevent removed members from decrypting future messages",
  ],
  keyComponents: [
    "Key Directory & Prekey Bundle Service (Identity Key, Signed Prekey, One-Time Prekeys)",
    "Key Transparency Log (Auditable Merkle Tree for Identity Keys)",
    "Stateless WebSocket Gateway & Ciphertext Relay Service",
    "Ephemeral Undelivered Envelope Queue (Deleted on Client ACK)",
    "Encrypted Media Blob Store (S3 + CDN storing AEAD-encrypted blobs)",
    "Push Notification Service (Wake-only payloads with no plaintext)",
    "Client Cryptographic Engine (X3DH / PQXDH, Double Ratchet, Sender Keys or MLS)",
  ],
  hints: [
    "Separate the client-side cryptographic protocol (X3DH + Double Ratchet) from the dumb server-side relay and prekey directory",
    "Explain why one-time prekeys (OPKs) are consumed once and how clients replenish them before exhaustion",
    "For attachments, encrypt the blob client-side with a fresh random AEAD key and send the URL, key, and SHA-256 digest inside the E2EE message",
    "Compare pairwise fan-out, Sender Keys, and MLS (TreeKEM) for group E2EE and member removal",
    "Explain how Safety Numbers and Key Transparency prevent a malicious server from silently substituting a recipient's identity key",
  ],
  evaluationCriteria: [
    {
      category: "Threat Model & Trust Boundaries",
      description:
        "Explicitly defined what the server sees vs cannot see, including metadata limits",
      weight: 15,
    },
    {
      category: "Asynchronous Handshake & Ratcheting",
      description:
        "Designed X3DH/PQXDH offline setup and Double Ratchet forward/post-compromise secrecy",
      weight: 25,
    },
    {
      category: "Group E2EE & Multi-Device",
      description: "Addressed Sender Keys vs MLS member removal and per-device key fan-out",
      weight: 20,
    },
    {
      category: "Encrypted Media & Relay Architecture",
      description:
        "Designed ciphertext-only blob storage, ephemeral offline queues, and wake-only push",
      weight: 20,
    },
    {
      category: "Verification, Recovery & Trade-offs",
      description:
        "Covered key transparency/safety numbers, backup trade-offs, and abuse reporting",
      weight: 20,
    },
  ],
  exampleSolution: {
    overview:
      "A zero-knowledge messaging platform where clients perform X3DH (or hybrid PQXDH) against server-hosted public prekey bundles to establish Double Ratchet sessions, exchange AEAD-encrypted envelopes through a stateless relay, store client-encrypted attachments in object storage, and verify identity keys via Safety Numbers and Key Transparency.",
    architecture: [
      "Client Crypto Core: Generates long-term Identity Key (Ed25519/X25519), rotating Signed Prekey, and batches of One-Time Prekeys; runs Double Ratchet per peer device",
      "Key Directory Service: Stores public prekey bundles per (user_id, device_id) and atomically pops one OPK per new session initiation",
      "Key Transparency Service: Appends identity-key bindings to a verifiable Merkle log so silent server MITM key swaps are detectable",
      "WebSocket Relay & Ephemeral Mailbox: Delivers opaque ciphertext envelopes to connected devices or queues them with a 30-day TTL until ACKed",
      "Encrypted Blob Storage (S3 + CDN): Stores client-encrypted attachment ciphertext; server never receives the per-file symmetric key",
      "Push Gateway: Sends silent or generic wake-up pushes so mobile OS wakes the app to fetch and decrypt locally",
    ],
    dataModel: [
      "device_keys: { user_id, device_id, identity_pub_key, signed_prekey_pub, signed_prekey_sig, registration_id, updated_at }",
      "one_time_prekeys: { user_id, device_id, prekey_id, pub_key } (atomically popped on GET bundle)",
      "pending_envelopes: { recipient_user_id, recipient_device_id, envelope_id, ciphertext_blob, created_at, ttl }",
      "kt_epochs: { epoch_id, merkle_root, signed_tree_head, timestamp } for public key auditing",
    ],
    apiDesign: [
      "PUT /v1/keys/bundle - Upload device identity key, signed prekey, signature, and batch of 100 one-time prekeys",
      "GET /v1/keys/bundle/{userId}/{deviceId} - Fetch public bundle and atomically pop one OPK (plus KT inclusion proof)",
      "POST /v1/messages/send - Submit per-device sealed ciphertext envelopes for recipient devices and sender's linked devices",
      "WS /v1/relay - Stream pending envelopes to online client; client sends ACK { envelopeId } to trigger immediate server deletion",
      "POST /v1/attachments/upload-url - Return presigned S3 upload URL for opaque encrypted blob",
    ],
    scalability: [
      "Shard pending_envelopes and device_keys by recipient_user_id so delivery stays single-shard",
      "Use Sender Keys or MLS (TreeKEM) for groups so sending a message costs O(1) upload bandwidth instead of O(N) ciphertexts",
      "Monitor OPK pool depth per device and nudge clients via silent push to top up prekeys when remaining count drops below threshold",
      "Serve encrypted attachments over CDN with aggressive caching; clients verify SHA-256 digest and AEAD tag after download",
      "Use Sealed Sender certificates so relay servers can route envelopes without logging plaintext sender identity on every hop",
    ],
    tradeoffs: [
      "Sender Keys vs MLS for groups: Sender Keys is simpler with O(1) send but requires full O(N) rekey on member removal; MLS gives O(log N) updates and stronger PCS at higher state complexity",
      "Client-side multi-device fan-out vs shared device key: per-device sessions preserve isolation when one device is stolen, at the cost of encrypting once per linked device",
      "Zero-knowledge backups (passphrase/HSM PIN via Argon2id + OPRF) vs server-escrowed backups: zero-knowledge protects against server compromise but risks permanent user data loss if the recovery secret is forgotten",
      "Metadata minimization vs abuse prevention: strict E2EE blocks server-side content scanning, shifting moderation to user-initiated message franking (cryptographically verifiable reports)",
    ],
  },
  discussionPoints: [
    "Why is a single static Diffie-Hellman shared secret insufficient for chat, and what does the Double Ratchet add?",
    "What happens when a popular user runs out of One-Time Prekeys while offline?",
    "How do you guarantee a removed group member cannot read future messages without trusting the server to drop packets?",
    "How could a compromised server perform a man-in-the-middle attack during session setup, and how do Safety Numbers and Key Transparency stop it?",
    "How do push notifications show message previews on iOS/Android without leaking plaintext to APNs or FCM?",
    "How does cryptographic message franking let a user report abusive content without breaking E2EE for everyone else?",
  ],
}
