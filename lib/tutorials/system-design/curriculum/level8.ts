/**
 * System Design — Level 8: Security, Privacy & Multi-tenancy.
 *
 * Authored by AGENT-2 from `docs/system-design-curriculum/content/sd-l8-m*.md` with lesson ids
 * verbatim from `docs/system-design-curriculum/curriculum-map.json` §L8. 16 lessons across 5
 * modules (sd-l8-m1..m5). Same lesson shape as the earlier levels: `apply` and `practice` are
 * both required by `TutorialLesson<E>`; the player completes them together (one design write per
 * lesson), with `practice` authored as a harder real-world variant.
 */
import type { DesignLevel } from "@/lib/tutorials/types"

const authCredentialsTeach = `
## Authentication proves identity; the test is the morning after a dump

Authentication answers one question: who is this request from? Keep it strictly separate from authorization (what may they do), because conflating them is how systems end up trusting a valid-but-under-privileged token to do admin work. This lesson is about proving identity and, critically, about what your storage looks like the morning after an attacker copies your entire user table.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An attacker copies your entire 100M-row user table, backups included. Which way of storing passwords leaves them with nothing usable?",
  "options": [
    {
      "label": "Encrypt each password with AES under a strong key",
      "feedback": "Tempting because encryption sounds like the serious option, but encryption is reversible by design and the key usually lives near the data. You never need to read a password back, so reversibility is pure downside."
    },
    {
      "label": "Hash each password with SHA-256",
      "feedback": "Tempting because SHA-256 really is one-way, but it is built for speed: GPUs test tens of billions per GPU, and hundreds of billions on a multi-GPU rig of SHA-256 guesses per second, so the dumped table is crackable offline in days."
    },
    {
      "label": "Hash each password with argon2id and a per-user salt",
      "correct": true,
      "feedback": "Right. argon2id is a slow, memory-hard key derivation function, so tuning it to cost 50 to 100 ms per guess makes offline cracking economically hopeless, and a unique per-user salt means no single prebuilt table of hashes can be reused against every account at once. Add a pepper, one more secret that lives outside the database, and the dump alone can never be cracked."
    }
  ]
}
\`\`\`

## Store a verifier you cannot reverse

The core rule: never store a password, store a verifier you cannot reverse. Use a memory-hard key derivation function: argon2id (preferred today), scrypt, or bcrypt. These are slow and memory-heavy on purpose so an attacker with your hashes cannot brute force billions of guesses per second on a GPU. A fast hash like MD5 or SHA-256 is the classic disqualifying answer: SHA-256 is designed to be fast, so a leaked SHA-256 table of 100M users is cracked at tens of billions per GPU, and hundreds of billions on a multi-GPU rig of guesses per second. Tune argon2id to something like 19 MiB memory, 2 iterations, parallelism 1, then raise it until a single verify costs roughly 50 to 100 ms on your hardware. That latency is invisible per login but murders offline cracking.

Every password gets a unique random per-user salt, stored alongside the hash. Salt defeats precomputed rainbow tables (giant prebuilt lookup tables that map a hash straight back to the password that produced it, so the attacker looks the answer up instead of guessing) and means two users with the same password get different hashes. A pepper is an optional secret added to every hash that lives outside the database, in a KMS (a key management service: a separate hardened service that holds keys and secrets so a copy of the database never contains them, and which [secrets and key management](/learn/system-design/security-privacy/sd-l8-secrets-kms) covers later in this level) or app config, so a database-only dump still lacks the pepper needed to crack anything. Salt is per-user and public; pepper is global and secret.

\`\`\`cswidget
{
  "type": "steps",
  "title": "What each storage choice leaves an attacker holding",
  "frames": [
    {
      "note": "The stolen table, worst case first. Three users, and two of them happened to pick the same password. Stored as plaintext the breach is total and instant, which everyone already knows. The next option is closer to this than people expect.",
      "rows": [
        {
          "label": "ada",
          "cells": [
            {
              "text": "hunter2",
              "state": "dropped"
            },
            {
              "text": "taken instantly",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "bo",
          "cells": [
            {
              "text": "hunter2",
              "state": "dropped"
            },
            {
              "text": "taken instantly",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "cy",
          "cells": [
            {
              "text": "correct horse",
              "state": "dropped"
            },
            {
              "text": "taken instantly",
              "state": "dropped"
            }
          ]
        }
      ]
    },
    {
      "note": "Now stored as unsalted SHA-256. It really is one-way, so nothing here reverses. Read the stored column and ask what it hands over anyway, before a single guess is made.",
      "predict": {
        "question": "Ada and Bo happen to have chosen the same password. What does an unsalted hash column give the attacker for free?",
        "options": [
          "Nothing at all: a one-way hash reveals nothing about its input",
          "That Ada and Bo share a password, since equal inputs hash equal",
          "Ada's password directly, because SHA-256 can be reversed"
        ]
      },
      "rows": [
        {
          "label": "ada",
          "cells": [
            {
              "text": "sha256 f52fc0d1",
              "state": "active"
            }
          ]
        },
        {
          "label": "bo",
          "cells": [
            {
              "text": "sha256 f52fc0d1",
              "state": "active"
            }
          ]
        },
        {
          "label": "cy",
          "cells": [
            {
              "text": "sha256 9b7423ae"
            }
          ]
        }
      ]
    },
    {
      "note": "Two identical digests leak that Ada and Bo share a password, and one precomputed rainbow-table lookup maps that digest to hunter2 for both accounts at once. One lookup, two accounts taken, no guessing at all.",
      "rows": [
        {
          "label": "ada",
          "cells": [
            {
              "text": "sha256 f52fc0d1",
              "state": "active"
            },
            {
              "text": "rainbow table: hunter2",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "bo",
          "cells": [
            {
              "text": "sha256 f52fc0d1",
              "state": "active"
            },
            {
              "text": "rainbow table: hunter2",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "cy",
          "cells": [
            {
              "text": "sha256 9b7423ae"
            },
            {
              "text": "rainbow table: no hit yet"
            }
          ]
        }
      ]
    },
    {
      "note": "Add a unique random salt per user, stored in the clear right beside the hash. Ada and Bo now hold different digests for the same password, so the equality leak is gone and no precomputed table can cover every possible salt.",
      "rows": [
        {
          "label": "ada",
          "cells": [
            {
              "text": "salt 7q2v, hash 1ac9",
              "state": "new"
            },
            {
              "text": "must be attacked alone",
              "state": "new"
            }
          ]
        },
        {
          "label": "bo",
          "cells": [
            {
              "text": "salt k83m, hash e410",
              "state": "new"
            },
            {
              "text": "must be attacked alone",
              "state": "new"
            }
          ]
        },
        {
          "label": "cy",
          "cells": [
            {
              "text": "salt z0rt, hash 55bd",
              "state": "new"
            },
            {
              "text": "must be attacked alone",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Salt kills precomputation, not brute force, and SHA-256 is fast enough to brute force each user separately. argon2id tuned to 50 to 100 ms per verify is what prices every single guess, and a pepper held in a KMS means the dumped table on its own cannot even start.",
      "rows": [
        {
          "label": "in the dump",
          "cells": [
            {
              "text": "argon2id hash"
            },
            {
              "text": "per-user salt"
            }
          ]
        },
        {
          "label": "NOT in the dump",
          "cells": [
            {
              "text": "the pepper, held in a KMS",
              "state": "new"
            }
          ]
        },
        {
          "label": "attacker rate",
          "cells": [
            {
              "text": "one guess per verify, per user",
              "state": "active"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Three controls, three different jobs: the salt kills precomputation, the memory-hard KDF prices each guess, and the pepper is the piece a database-only dump does not contain. Naming all three is what survives a database dump means."
}
\`\`\`

**Interview nuance:** "Survives a database dump" is the phrase to earn. It means: memory-hard KDF, per-user salt, and ideally a pepper held in a KMS the DB backup does not contain. If your answer is "we encrypt the passwords," that is wrong, passwords are hashed not encrypted, because you never need to reverse them.

## MFA and the recovery attack surface

MFA adds a second factor so a leaked password alone is not enough. Ranked by strength: hardware security keys and passkeys (phishing-resistant) > TOTP authenticator apps (RFC 6238, 30-second codes) > push approvals (watch for MFA-fatigue bombing) > SMS one-time codes. SMS is the weak one: SIM-swap attacks let an attacker port the victim's number and receive the code. Offer TOTP or keys as the default and treat SMS as a last resort. Use risk-based step-up: do not prompt MFA on a known device from a known location, do prompt on a new device, a new country, or a sensitive action like changing the recovery email.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort these second factors: which ones survive a determined phishing attempt, and which can still be captured or coerced out of the user?",
  "buckets": [
    "Phishing-resistant",
    "Still stealable"
  ],
  "items": [
    {
      "label": "Hardware security key",
      "bucket": "Phishing-resistant",
      "feedback": "The credential is origin-bound cryptography; there is no code for a fake site to capture."
    },
    {
      "label": "Passkey",
      "bucket": "Phishing-resistant",
      "feedback": "Same public-key model as a hardware key: nothing readable crosses the wire, so there is nothing to relay to a fake site."
    },
    {
      "label": "TOTP authenticator app code",
      "bucket": "Still stealable",
      "feedback": "Tempting to rank it with keys because there is no SMS to intercept, but it is still a number the user can type into a fake site, and a real-time proxy relays it within the 30-second window."
    },
    {
      "label": "SMS one-time code",
      "bucket": "Still stealable",
      "feedback": "Weakest of all: SIM-swap lets an attacker receive it directly, and it is phishable like any typed code."
    },
    {
      "label": "Push approval tap",
      "bucket": "Still stealable",
      "feedback": "MFA-fatigue bombing works precisely because a tired user can be pushed into tapping approve; nothing binds the tap to the real login attempt."
    }
  ]
}
\`\`\`

## Number matching is what binds an approval to a login

Push bombing works because a tap is one bit and that bit carries no information about where the attempt came from. The attacker already has the password, so they replay the login at 02:00 over and over until a half-asleep user taps approve to stop the buzzing. The fix is to make completing the prompt require something only the real login screen shows: **number matching**. The server picks a short code, renders it on the screen that started the attempt, and the phone asks the user to type that code instead of offering an approve button. Walk both flows through the same attack and the difference is mechanical, not a matter of user education.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "What happens",
    "Tap-to-approve",
    "Number matching"
  ],
  "rows": [
    [
      "Attacker submits the stolen password at 02:00",
      "Server pushes 'Approve sign-in?' to the user's phone",
      "Server generates the code 42, renders it on the login screen that made the request (the attacker's screen), and pushes a numeric prompt to the phone"
    ],
    [
      "What the phone shows",
      "Two buttons, Approve and Deny",
      "A number pad and the instruction 'type the code shown on your screen'"
    ],
    [
      "What the user can do with it",
      "Approve, with nothing to check it against",
      "Nothing: they are not looking at any login screen, so they hold no code to type"
    ],
    [
      "Attacker repeats the login 30 times",
      "The 30th prompt gets tapped and a session is issued",
      "Thirty numeric prompts, still no code in the user's hands, no button to tap by mistake"
    ],
    [
      "The real user signs in",
      "Taps approve, byte-for-byte the same event as the attacker's",
      "Reads 42 off their own login screen, types 42, approved"
    ]
  ],
  "highlightCols": [
    "Number matching"
  ],
  "caption": "The attacker sees the code, since it renders on the screen they are driving, and that is exactly the point: they cannot get it to the victim. Completing the prompt now proves the approver is looking at the screen that started the attempt, which is the binding a tap never had. Rate-limit the challenges as well, for example three outstanding prompts per account per hour, then stop sending and raise an alert, so the bombing cannot run long enough to wear anyone down."
}
\`\`\`

The uncomfortable truth: account recovery is the real attack surface. Attackers rarely crack a good hash; they take over the reset flow. A "forgot password" email link, an SMS code, or a support agent who can be socially engineered is often weaker than the login itself. Recovery must be as strong as the primary factor: signed single-use tokens with short expiry, rate limits, and re-verification of a second factor before letting anyone change the password or MFA settings.

## Stop credential stuffing without leaking who exists

Defend against credential stuffing (attackers replaying passwords leaked from other sites) without leaking who exists. Check new passwords against known-breached lists using the Have I Been Pwned k-anonymity API: you send a 5-char hash prefix and never the password itself, so your query looks identical to every other query sharing that prefix and the service cannot tell which password you asked about (the general form of that trick, hiding a row in a crowd of at least k lookalikes, is [k-anonymity](/learn/system-design/security-privacy/sd-l8-pii-dsar-privacy), later in this level). Throttle and add exponential backoff per account and per IP, add CAPTCHA on suspicious volume, and return the exact same generic error and timing for "wrong password" and "no such user." Any difference in message, status code, or response time is a user-enumeration oracle. Use a constant-time comparison for tokens and codes, meaning one that always checks every character instead of stopping at the first wrong one. A naive comparison bails out the moment it hits a mismatch, so a guess that gets four characters right takes measurably longer to be rejected than one that gets none, and an attacker can rebuild the token one character at a time from the timing alone.

**Recap:** hash passwords with a memory-hard KDF plus per-user salt (and a KMS pepper) so a DB dump is useless, layer MFA with SMS as the weak factor, harden account recovery because it is the real attack surface, and stop credential stuffing with breach checks and throttling while never revealing whether an account exists.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You are about to design the login service. A login request arrives for an email that has no account. What should the response be?",
  "options": [
    {
      "label": "A clear 'no account with that email' message, because it is better UX",
      "feedback": "Tempting because it genuinely helps confused users, but it hands attackers an oracle for which emails have accounts, feeding credential-stuffing lists and targeted phishing."
    },
    {
      "label": "A 404 for missing accounts and a 401 for wrong passwords",
      "feedback": "Tempting because distinct status codes feel like clean API design, but different codes are the loudest enumeration oracle of all; a script does not even need to parse the body."
    },
    {
      "label": "The same generic error, status code, and timing",
      "correct": true,
      "feedback": "Right. Any observable difference in message, status code, or response time tells an attacker whether the account exists, so all three have to match the wrong-password path exactly. Pair that with per-account and per-IP throttling, breached-password checks, and constant-time comparison so timing does not leak either."
    }
  ],
  "reveal": "In your design write, cover the full survivability stack the recap names: argon2id with per-user salt and a KMS pepper so the dump is dead, phishing-resistant MFA with SMS demoted to last resort, recovery flows as strong as the login itself, and enumeration-safe errors with throttling and breach checks."
}
\`\`\`

**Sources:** [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [RFC 9106, Argon2](https://www.rfc-editor.org/rfc/rfc9106.html) · [NIST SP 800-63B](https://pages.nist.gov/800-63-3/sp800-63b.html)
`.trim()

const passkeysWebauthnTeach = `
## Passkeys replace shared secrets with a device-held private key

Passkeys are the industry's shift away from shared secrets. A password is a secret both you and the server know, which means the server can leak it and a phishing site can capture it. A passkey is a public-key credential: your device generates a key pair, keeps the private key, and hands the server only the public key. That single change eliminates two of the biggest classes of attack.

## How it works

During registration (WebAuthn \`navigator.credentials.create\`), the authenticator (your phone's secure enclave, a laptop's TPM, or a hardware key like a YubiKey) generates a key pair scoped to the site's origin. The server stores the public key and a credential ID against the user account. During login (\`navigator.credentials.get\`), the server sends a random challenge; the authenticator signs it with the private key after a local user gesture (Face ID, fingerprint, PIN), and the server verifies the signature against the stored public key. The private key never leaves the device and is never transmitted.

**Interview nuance:** "Breach-proof on the server" is the phrase that lands. A stolen user table full of public keys is worthless to an attacker, because a public key cannot be used to authenticate, only to verify. Compare that to a password hash dump, which is crackable offline. There is simply nothing secret to steal on the server side.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An attacker runs a perfect real-time phishing proxy: the victim interacts with a fake login page and every message is relayed instantly to the real site. This reliably defeats TOTP codes. Does it defeat a passkey?",
  "options": [
    {
      "label": "Yes. If the proxy relays everything, it can relay the passkey exchange too",
      "feedback": "Tempting because instant relay beats every code-based factor, but the browser will not even offer the credential on the wrong origin, so there is nothing for the proxy to relay."
    },
    {
      "label": "Yes, as long as the victim approves with Face ID on the fake page",
      "feedback": "Tempting because the user gesture happens locally either way, but the gesture only unlocks a credential the browser is willing to use, and the browser refuses to use the real site's credential on any other origin."
    },
    {
      "label": "No. The browser will not offer it on the wrong origin",
      "correct": true,
      "feedback": "Right. The credential is cryptographically bound to the exact origin, and the browser refuses to use it anywhere else, so the fake domain never sees a signature at all. Any signature it did somehow obtain is over a challenge tied to a specific origin and cannot be replayed. This is what phishing-resistant actually means."
    }
  ]
}
\`\`\`

## Phishing resistance from origin binding

The credential is cryptographically tied to the exact origin (say \`accounts.google.com\`). The browser will only offer and use that credential for that origin. If a victim lands on \`accounts-google.evil.com\`, the browser refuses to produce the credential, so there is nothing to phish. Contrast this with a TOTP code or an SMS OTP: those are just numbers the user reads and can be tricked into typing into a fake site, and a real-time phishing proxy relays them to the real site within the 30-second window. Passkeys close that hole because the signed challenge is bound to the origin and cannot be replayed elsewhere.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "A passkey, and what actually crosses the wire",
  "nodes": [
    {
      "id": "authenticator",
      "label": "Authenticator (secure enclave, TPM, or security key)",
      "kind": "external"
    },
    {
      "id": "browser",
      "label": "Browser (WebAuthn API, enforces origin binding)",
      "kind": "client"
    },
    {
      "id": "rp",
      "label": "Relying party server",
      "kind": "service"
    },
    {
      "id": "creds",
      "label": "Credential store: public key + credential_id",
      "kind": "db"
    },
    {
      "id": "phish",
      "label": "Real-time phishing proxy on accounts-google.evil.com",
      "kind": "external"
    }
  ],
  "edges": [
    {
      "from": "authenticator",
      "to": "browser",
      "kind": "sync",
      "label": "registration: keypair scoped to the origin, public key only"
    },
    {
      "from": "browser",
      "to": "rp",
      "kind": "sync",
      "label": "public key + credential_id, then the signed assertion at login"
    },
    {
      "from": "rp",
      "to": "creds",
      "kind": "sync",
      "label": "store the public key, read it back to verify the signature"
    },
    {
      "from": "rp",
      "to": "browser",
      "kind": "feedback",
      "label": "login: a fresh random challenge"
    },
    {
      "from": "browser",
      "to": "authenticator",
      "kind": "feedback",
      "label": "sign the challenge after Face ID, fingerprint, or PIN"
    },
    {
      "from": "phish",
      "to": "browser",
      "kind": "sync",
      "label": "asks for the credential and gets nothing: wrong origin"
    }
  ],
  "stages": [
    {
      "adds": [
        "authenticator",
        "browser"
      ],
      "note": "Registration starts on the device. The authenticator generates a keypair scoped to this exact origin, and the browser is the only thing that will ever offer it. The requirement driving this is that the secret must have no existence off the device."
    },
    {
      "adds": [
        "rp",
        "creds"
      ],
      "note": "The server receives a public key and a credential id, and that is all it ever stores. This is the breach requirement: a dumped credential table holds material that can verify a signature and nothing that can produce one."
    },
    {
      "adds": [
        "phish"
      ],
      "note": "Origin binding is the phishing requirement. A perfect relay proxy defeats any typed code, but the browser refuses to produce this credential on a different origin, so there is never a signature for the proxy to relay."
    }
  ],
  "caption": "The private key never leaves the authenticator and nothing replayable crosses the wire, which is why a server breach yields only public keys."
}
\`\`\`

## Authenticator types, sync, and attestation

Platform authenticators are built into the device (Touch ID, Windows Hello). Roaming authenticators are removable (USB/NFC security keys) and work across machines. Modern passkeys are usually synced: Apple's iCloud Keychain and Google Password Manager back the private key up to the cloud (end-to-end encrypted) and sync it across your devices, so losing one phone does not lose the passkey. Device-bound passkeys (typically on hardware keys) never leave that device, which is more secure but has no built-in recovery. For consumer products, synced passkeys win on usability; for high-assurance enterprise, device-bound keys plus attestation are common. Attestation is an optional signed statement about what kind of authenticator was used, letting an enterprise require, say, only certified hardware keys. Most consumer sites skip attestation to avoid a privacy and friction cost.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Synced or device-bound? Match each property to the passkey flavor it belongs to.",
  "buckets": [
    "Synced passkey",
    "Device-bound passkey"
  ],
  "items": [
    {
      "label": "Losing your phone does not lose the credential",
      "bucket": "Synced passkey",
      "feedback": "iCloud Keychain or Google Password Manager backs the private key up end-to-end encrypted and restores it on a new device."
    },
    {
      "label": "The private key can never exist anywhere but one authenticator",
      "bucket": "Device-bound passkey",
      "feedback": "Typical of hardware keys: stronger assurance, but no built-in recovery if the key is lost, so users must enroll a backup."
    },
    {
      "label": "The right default for a consumer product",
      "bucket": "Synced passkey",
      "feedback": "Consumers lose and replace devices constantly, so recovery through sync wins on usability."
    },
    {
      "label": "Pairs with attestation when an enterprise requires certified hardware",
      "bucket": "Device-bound passkey",
      "feedback": "Attestation proves what kind of authenticator produced the credential, which matters exactly when policy demands certified device-bound hardware."
    }
  ]
}
\`\`\`

## Device loss and coexistence

If a passkey is device-bound and the device is gone, the user is locked out unless they enrolled a second authenticator. Practical designs require enrolling at least two passkeys (phone plus a backup key), or fall back to another enrolled factor. Rolling out passkeys onto an existing password base uses progressive enrollment: keep passwords working, prompt users to add a passkey after a successful login, and over time let passkey-only users disable their password. Do not force a hard cutover; you will lock out the users whose only device just broke.

## The enterprise lifecycle, including the account you hope never to use

Two enrolled authenticators is the consumer answer to device loss. An enterprise has to answer a harder version of the same question, because the accounts are not owned by the people holding them and there is nobody above an admin to reset them at 03:00. Walk the credential through the whole employment lifecycle and a fourth path appears that consumer designs never need.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Path",
    "How the credential moves",
    "What makes it safe"
  ],
  "rows": [
    [
      "Joiner: new hire, day one",
      "HR creates the record, SCIM (the automated provisioning protocol covered in the next lesson) pushes the account into the IdP, and at desk setup the employee enrolls a platform passkey plus a roaming hardware key",
      "Two authenticators from the first login, so the single-credential window never exists"
    ],
    [
      "Leaver: offboarded Friday",
      "HR marks them terminated and SCIM deprovisions the account across every connected app in one push, so the enrolled credentials still exist on their devices but no account will accept them",
      "Revocation is central and automatic. Chasing per-app accounts by hand is how orphaned access survives an offboarding."
    ],
    [
      "Privileged user loses their hardware key",
      "They sign in with the second enrolled authenticator, enroll a replacement, and the lost credential_id is deleted from the credentials table",
      "The two-authenticator rule for admins is why this is a Tuesday and not an incident"
    ],
    [
      "Nobody can get in: the IdP is misconfigured, or the last super admin left",
      "Use the break-glass account: a standing, never-used-in-anger admin identity whose hardware key sits in a sealed, numbered envelope in a physical safe, deliberately excluded from SCIM and from conditional-access policy so a broken policy cannot lock it out",
      "Physical custody plus an alarm on use. Opening the envelope is logged, authenticating pages the security team immediately, every action in the session is reviewed afterwards, and the key is re-sealed and rotated once the incident closes."
    ]
  ],
  "highlightCols": [
    "What makes it safe"
  ],
  "caption": "The break-glass account inverts the usual controls on purpose: it is exempt from the automation precisely so the automation cannot lock it out, and its compensating control is not prevention but detection. That is the trade to say out loud, because a standing admin credential outside policy is a real risk you are accepting in exchange for never being locked out of your own identity provider."
}
\`\`\`

**Recap:** passkeys replace shared secrets with a device-held private key so the server stores only a useless-to-steal public key, origin binding makes them phishing-resistant where OTP and SMS are not, synced passkeys solve device loss for consumers while device-bound plus attestation suits enterprise, and you roll them out via progressive enrollment alongside passwords.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You are adding passkeys to a site with 20M existing password users. Which rollout do you write down?",
  "options": [
    {
      "label": "Hard cutover: passwords stop working the day passkeys launch",
      "feedback": "Tempting because the password is the weak link you want dead, but a hard cutover locks out every user whose only device just broke or who never enrolled; device loss needs a second enrolled authenticator or a fallback factor first."
    },
    {
      "label": "Progressive enrollment alongside the existing password",
      "correct": true,
      "feedback": "Right. Prompt users to add a passkey after a successful login, keep passwords working, and let passkey-only users disable their password later. Enrollment rides on an already-authenticated session, nobody gets stranded, and the phishable credential is retired account by account instead of all at once."
    },
    {
      "label": "Keep the password as the primary credential and use the passkey only as a second factor forever",
      "feedback": "Tempting because layering feels safest, but it keeps a phishable shared secret as the anchor credential forever; the point of passkeys is to replace the password, not decorate it."
    }
  ],
  "reveal": "In the design write, name the moving parts: public-key credentials so the server holds nothing stealable, origin binding for phishing resistance, synced passkeys plus a required second authenticator for device loss, and progressive enrollment as the migration path off passwords."
}
\`\`\`

**Sources:** [W3C WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/) · [FIDO Alliance specifications](https://fidoalliance.org/specifications/) · [NIST SP 800-63B](https://pages.nist.gov/800-63-3/sp800-63b.html)
`.trim()

const oauthOidcTeach = `
## OAuth authorizes, OIDC authenticates

OAuth and OIDC are the most commonly muddled pair in interviews, so nail the distinction first. OAuth 2.0/2.1 is an authorization framework: it lets a user grant an application limited access to their resources on another service without sharing a password. The output is an access token that says "this app may call these APIs on this user's behalf." OpenID Connect (OIDC) is a thin authentication layer built on top of OAuth: it adds an ID token (a signed JWT) that proves who the user is. Shorthand: OAuth is "may this app do X," OIDC is "who is this user." "Sign in with Google" is OIDC; "let this app read your Google Drive" is OAuth.

The four roles: the resource owner (the user), the client (the app requesting access), the authorization server or AS (issues tokens, e.g. Google's identity service), and the resource server or RS (the API that accepts the token). Keep these straight and the flows make sense.

![OAuth 2.1 Authorization Code with PKCE and OpenID Connect: the auth server exchanges code plus verifier for an OAuth access token to call APIs and an OIDC ID token proving user identity](/images/learn/system-design/oauth-pkce-auth-flow.svg)

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A teammate says: users sign in with Google, so we use OAuth for login. What is off about that sentence?",
  "options": [
    {
      "label": "Nothing. OAuth issues tokens, and presenting a token proves who you are",
      "feedback": "Tempting because an access token feels like identity, but it only says what an app may do on someone's behalf; it does not prove who the user is. That proof is the OIDC ID token's job."
    },
    {
      "label": "Login is authentication, which is OIDC's ID token; OAuth by itself only authorizes",
      "correct": true,
      "feedback": "Right. OAuth answers 'may this app do X', OIDC answers 'who is this user'. Sign in with Google is OIDC layered on top of OAuth."
    },
    {
      "label": "It should say SAML, because OAuth is only for mobile apps",
      "feedback": "Tempting because SAML also does sign-in, but SAML is simply the older enterprise equivalent of OIDC; the real imprecision here is confusing authorization with authentication, not the protocol vintage."
    }
  ]
}
\`\`\`

**Interview nuance:** saying "we use OAuth to log users in" is imprecise and interviewers notice. OAuth alone authorizes; you log users in with OIDC's ID token. And never say "we use OAuth" without naming a grant, that is the tell of someone who has not implemented it.

## OAuth 2.1 removed the footguns

- Authorization Code flow with PKCE is now required for all clients, including confidential ones. PKCE (Proof Key for Code Exchange) has the client send a hashed random \`code_verifier\` up front and reveal it at token exchange, so an intercepted authorization code is useless to an attacker who lacks the verifier.
- The Implicit grant (tokens returned directly in the URL fragment) is removed. It leaked tokens in browser history and referrers.
- The Resource Owner Password Credentials grant (app collects the user's password) is removed. It defeats the entire point of delegation.
- Exact redirect-URI string matching is required, closing open-redirect and token-theft holes, with one carve-out: a loopback redirect for a native or CLI client matches exactly except for the port, which the client picks at runtime.

\`\`\`cswidget
{
  "type": "sequence",
  "title": "Authorization Code + PKCE",
  "actors": [
    {
      "id": "browser",
      "label": "Browser"
    },
    {
      "id": "app",
      "label": "App (SPA)"
    },
    {
      "id": "as",
      "label": "Auth Server (AS)"
    },
    {
      "id": "api",
      "label": "Resource API"
    },
    {
      "id": "attacker",
      "label": "Attacker"
    }
  ],
  "toggles": [
    {
      "id": "stolenCode",
      "label": "Attacker steals the code",
      "description": "An attacker intercepts the authorization code from the redirect and replays it at the token endpoint."
    }
  ],
  "steps": [
    {
      "from": "app",
      "to": "browser",
      "kind": "event",
      "label": "Redirect to auth server"
    },
    {
      "from": "browser",
      "to": "as",
      "kind": "request",
      "label": "Authorize + 'code_challenge'"
    },
    {
      "from": "browser",
      "to": "as",
      "kind": "event",
      "label": "User logs in and consents"
    },
    {
      "from": "as",
      "to": "browser",
      "kind": "response",
      "label": "Code via exact redirect_uri"
    },
    {
      "from": "attacker",
      "kind": "note",
      "label": "Snoops code off the wire",
      "when": "stolenCode"
    },
    {
      "from": "browser",
      "to": "app",
      "kind": "event",
      "label": "Redirect delivers the code"
    },
    {
      "from": "app",
      "to": "as",
      "kind": "request",
      "label": "POST code + 'code_verifier'"
    },
    {
      "from": "as",
      "to": "app",
      "kind": "response",
      "label": "'access_token' + 'id_token'"
    },
    {
      "from": "attacker",
      "to": "as",
      "kind": "request",
      "label": "POST stolen code, no verifier",
      "when": "stolenCode",
      "predict": {
        "question": "The attacker replays the intercepted code at the token endpoint. What does the AS do?",
        "options": [
          "Issues tokens: holding the code is enough",
          "Rejects it: no 'code_verifier' matches the 'code_challenge'",
          "Asks the user to log in and consent again"
        ]
      }
    },
    {
      "from": "as",
      "to": "attacker",
      "kind": "response",
      "label": "Error: no 'code_verifier'",
      "status": "error",
      "when": "stolenCode"
    },
    {
      "from": "app",
      "to": "api",
      "kind": "request",
      "label": "API call with access token"
    },
    {
      "from": "api",
      "to": "app",
      "kind": "response",
      "label": "200, scoped data"
    }
  ],
  "caption": "PKCE binds the code to the client: the 'code_verifier' never crossed the wire, so an intercepted code is useless. Toggle the theft to watch the exchange fail."
}
\`\`\`

## Grant selection, the thing you must get right

- Web apps, single-page apps, and mobile/native apps: Authorization Code + PKCE. SPAs and mobile are public clients (they cannot hold a secret), so PKCE is what protects them.
- Machine-to-machine (a backend service calling an API with no user present): Client Credentials grant. The service authenticates with its own client ID and secret (or mTLS, mutual TLS, where both ends of the connection present a certificate so each one proves who it is instead of only the server proving it, taken apart in [encryption in transit and mTLS](/learn/system-design/security-privacy/sd-l8-encryption-transit-mtls) later in this level) and gets a token representing itself.
- Input-constrained devices (smart TVs, CLIs, IoT): Device Authorization grant. The device shows a code and URL, the user approves on their phone, and the device polls for the token.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Grant selection is the part interviewers check. Match each client to the grant it should use.",
  "buckets": [
    "Authorization Code + PKCE",
    "Client Credentials",
    "Device Authorization"
  ],
  "items": [
    {
      "label": "A single-page app signing a user in",
      "bucket": "Authorization Code + PKCE",
      "feedback": "A SPA is a public client that cannot hold a secret, which is exactly the gap PKCE closes."
    },
    {
      "label": "A native mobile app acting for a user",
      "bucket": "Authorization Code + PKCE",
      "feedback": "Mobile apps are public clients too; auth code plus PKCE is the one user-facing flow OAuth 2.1 keeps."
    },
    {
      "label": "A nightly backend job calling a partner API with no user in the loop",
      "bucket": "Client Credentials",
      "feedback": "No resource owner is present, so the service authenticates as itself with its own client ID and secret or mTLS."
    },
    {
      "label": "A smart TV where typing a password with a remote is painful",
      "bucket": "Device Authorization",
      "feedback": "The TV shows a short code and URL, the user approves on their phone, and the TV polls for the token."
    },
    {
      "label": "A CLI tool authorizing against your SaaS from a terminal",
      "bucket": "Device Authorization",
      "feedback": "Input-constrained is not just TVs: CLIs use the same show-a-code, approve-elsewhere, poll-for-token dance."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "The four OAuth roles in the Authorization Code + PKCE exchange",
  "reveal": "all",
  "nodes": [
    {
      "id": "owner",
      "label": "Resource owner (the user)",
      "kind": "client"
    },
    {
      "id": "client",
      "label": "Client (SPA, mobile, or web app)",
      "kind": "client"
    },
    {
      "id": "as",
      "label": "Authorization server (issues the tokens)",
      "kind": "external"
    },
    {
      "id": "rs",
      "label": "Resource server (the API that accepts the token)",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "owner",
      "to": "client",
      "kind": "sync",
      "label": "uses the app, and never types a password into it"
    },
    {
      "from": "owner",
      "to": "as",
      "kind": "sync",
      "label": "authenticates and consents at the AS itself"
    },
    {
      "from": "client",
      "to": "as",
      "kind": "sync",
      "label": "auth request + code_challenge, then code + code_verifier at the token endpoint"
    },
    {
      "from": "as",
      "to": "client",
      "kind": "feedback",
      "label": "authorization code via the exact redirect_uri, then access_token (plus id_token for OIDC and refresh_token)"
    },
    {
      "from": "client",
      "to": "rs",
      "kind": "sync",
      "label": "access_token, bounded by scope and audience"
    }
  ],
  "caption": "PKCE is why an intercepted code is worthless: the code_verifier is revealed only at the token exchange. OIDC adds the id_token, which is the part that turns this authorization flow into a login."
}
\`\`\`

## Hardening tokens

Security parameters: \`scope\` limits what the token can do (least privilege: request \`read:contacts\`, not \`full_access\`). \`audience\` names which RS the token is for, so a token minted for API A cannot be replayed at API B. Consent screens make the grant explicit to the user. \`state\` protects the redirect against CSRF, and OIDC's \`nonce\` plus PKCE protect against replay and the confused-deputy problem.

Verifying the ID token: which key, and which algorithm. The ID token is a signed JWT, which raises a question the flow above does not answer. You did not generate the provider's signing key, and the provider rotates it without asking you, so the key cannot be a constant in your config. Every OIDC provider publishes its current public keys at a **JWKS endpoint** (JSON Web Key Set), advertised in its \`/.well-known/openid-configuration\` document. Each key in the set carries a \`kid\`, each JWT header names the \`kid\` it was signed under, and you cache the set and refetch only when an unfamiliar \`kid\` shows up. That indirection is exactly what lets a provider rotate signing keys without a deploy on your side.

The catch is that the JWT header is attacker-supplied input. It rides inside the token you have not verified yet, so any decision you take from it is a decision an attacker made for you. Run the validation in this order.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Validating a provider-signed ID token",
  "stages": [
    {
      "label": "Read the header",
      "note": "it carries alg and kid, and both are attacker-controlled at this point"
    },
    {
      "label": "Pin the algorithm",
      "note": "compare alg against the single value you expect, say RS256, and reject everything else including 'none', before any key is fetched"
    },
    {
      "label": "Resolve the key by kid",
      "note": "look up kid in the cached JWKS, refetching the set only when the kid is genuinely unknown"
    },
    {
      "label": "Verify the signature",
      "note": "with that public key. On failure stop: every claim below is unverified text until this passes"
    },
    {
      "label": "Check iss and aud",
      "note": "iss is the provider you expected, aud is your own client_id, so a token minted for a different app is refused"
    },
    {
      "label": "Check exp and nonce",
      "note": "exp still in the future, and nonce equal to the one you put in the auth request, which is what makes a replayed id_token fail"
    }
  ],
  "highlight": [
    "Pin the algorithm"
  ],
  "caption": "Two attacks make that second step load-bearing. An 'alg: none' token declares in its own header that it is unsigned, and a verifier that obeys the header will cheerfully check it against nothing, letting anyone mint an id_token for any user. Algorithm confusion swaps RS256 for HS256: the verifier reads HS256 from the header and validates an HMAC keyed by the provider's public key, which the attacker downloaded from the very JWKS endpoint you just fetched. Both attacks die the moment you decide the algorithm yourself rather than reading it out of the token."
}
\`\`\`

Bearer vs sender-constrained tokens. A bearer token is like cash: whoever holds it can use it, so a leaked bearer token is fully usable. Sender-constrained tokens bind the token to a client key so a thief cannot use it: DPoP (a per-request proof signed by a key the client holds) or mTLS-bound tokens (bound to the client's TLS certificate). High-value APIs should prefer sender-constrained tokens.

Enterprise SSO: SAML is the older XML-based standard still dominant in enterprise; OIDC is the modern JSON/JWT equivalent and is preferred for new integrations. Pair either with SCIM for automated user provisioning and deprovisioning so that when HR offboards someone, access is revoked everywhere.

**Recap:** OAuth authorizes and OIDC (ID token) authenticates, OAuth 2.1 makes Authorization Code + PKCE mandatory and deletes implicit and password grants, you pick auth-code+PKCE for user apps, client-credentials for M2M, and device flow for TVs/CLIs, and you harden tokens with scopes, audience, state/nonce, and optionally DPoP/mTLS.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A plain bearer access token for a high-value API leaks into a log an attacker can read. What is true?",
  "options": [
    {
      "label": "It is useless without the user's session cookie",
      "feedback": "Tempting because it feels like the token must be tied to a session somewhere, but bearer means exactly what it says: whoever holds the token can spend it, like cash. Nothing else is checked."
    },
    {
      "label": "It is harmless as long as it was scoped with least privilege",
      "feedback": "Tempting because scope really does bound the blast radius, but the attacker can still do everything the scope allows until expiry. Scope narrows the damage; it does not prevent use."
    },
    {
      "label": "Anyone holding it can use it until it expires",
      "correct": true,
      "feedback": "Right. Bearer means exactly that, so the leaked token works for whoever presents it until expiry. Sender-constrained tokens, DPoP or mTLS-bound, are what make a stolen token useless: binding it to a key the client holds means a thief has the token but cannot produce the per-request proof, which is why high-value APIs prefer them."
    }
  ],
  "reveal": "In the design write, be the candidate who names things: the four roles, a specific grant per client type (auth code plus PKCE for user apps, client credentials for M2M, device flow for TVs and CLIs), and the hardening set of scope, audience, state and nonce, exact redirect URIs, and DPoP or mTLS for high-value tokens."
}
\`\`\`

**Sources:** [OAuth 2.1 draft](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1) · [RFC 7636, PKCE](https://www.rfc-editor.org/rfc/rfc7636.html) · [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
`.trim()

const sessionsTokensTeach = `
## Sessions trade scale against revocation

Once a user has authenticated, you need to remember them across requests without re-checking their password every time. That remembered state is a session, and the whole design question is a tradeoff between scale and revocation: how cheaply can you check a session, versus how fast can you kill one when a token leaks.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An attacker steals a user's stateless signed token (a JWT) with 45 minutes left before expiry. The user notices and clicks logout. What happens when the attacker keeps using the token?",
  "options": [
    {
      "label": "It is rejected: logout invalidated it",
      "feedback": "Tempting because that is exactly how opaque server-side sessions behave, but a stateless JWT is verified by signature alone with no lookup; there is no server-side record for logout to delete."
    },
    {
      "label": "It keeps working until it expires, 45 minutes from now",
      "correct": true,
      "feedback": "Right. A pure stateless JWT cannot be un-issued: it stays valid until 'exp' no matter what the server wishes, because verification is a signature check with no lookup to delete. That is the revocation half of the scale-versus-revocation tradeoff this lesson resolves."
    },
    {
      "label": "It works only from the victim's original IP address",
      "feedback": "Tempting because binding to the client sounds like a sane default, but a plain JWT carries no such binding; whoever presents it wins. That is what bearer means."
    }
  ]
}
\`\`\`

Two ends of the spectrum. A stateful (opaque) session is a random ID stored server-side (in Redis or a database) and handed to the client in a cookie. Every request looks it up. Revocation is trivial: delete the row and the session is dead instantly. The cost is a lookup per request and shared session storage, though Redis makes that a sub-millisecond hop. A stateless JWT carries the claims (user ID, roles, expiry) signed by the server, so any service can verify it with the public key and no lookup. That scales beautifully across many services, but it has a fatal weakness: you cannot un-issue it. A JWT is valid until it expires, so a stolen JWT with a 1-hour TTL is usable for up to an hour no matter what you do.

## The hybrid: short JWT + revocable refresh token

The standard resolution is a hybrid: a short-lived access token (JWT, 5 to 15 minutes) plus a long-lived refresh token (opaque, stored server-side). Services validate the JWT statelessly for speed; the short TTL bounds the blast radius of a leak; and the refresh token, which is stateful, gives you a revocation and rotation point. When the access token expires, the client exchanges the refresh token for a new one.

Refresh-token rotation with reuse detection is the key mechanism. Each time a refresh token is used, the server issues a new refresh token and invalidates the old one. The tokens form a "family" descended from the original login. If an old, already-used refresh token is ever presented again, that means someone has a copy they should not, so the server invalidates the entire family, forcing re-authentication. This detects token theft: the attacker and the legitimate user cannot both keep rotating; the second use of a spent token trips the alarm.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An attacker steals refresh token RT2 and uses it before the real user does. Later the real user presents RT2. What should the server do?",
  "options": [
    {
      "label": "Accept it: the legitimate user should not be punished for the theft",
      "feedback": "Tempting because the honest user is standing right there, but the server cannot tell attacker from owner at this moment, and honoring the replay leaves the attacker's stolen chain alive."
    },
    {
      "label": "Reject just this stale token and move on",
      "feedback": "Tempting as the minimal response, but the attacker already rotated onward and is holding a live RT3; rejecting one spent token does nothing to that branch."
    },
    {
      "label": "Invalidate the whole token family and re-login",
      "correct": true,
      "feedback": "Right. Reuse of a spent token is treated as proof of theft, because two parties cannot both keep rotating one family, so a second use of a spent token is the alarm. Killing the family cuts off the attacker's live RT3 as well, and the real user just signs in again."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "Refresh-token rotation with reuse detection",
  "stages": [
    {
      "label": "Login issues RT1",
      "note": "the root of one token family"
    },
    {
      "label": "RT1 spent",
      "note": "server returns a fresh access token plus RT2, and RT1 is now invalid"
    },
    {
      "label": "RT2 spent",
      "note": "same again: a new access token plus RT3, and RT2 is now invalid"
    },
    {
      "label": "Stolen RT2 replayed",
      "note": "a token that was already spent is presented a second time"
    },
    {
      "label": "Whole family killed",
      "note": "reuse is treated as proof of theft, so RT3 dies too and the real user signs in again"
    }
  ],
  "highlight": [
    "Whole family killed"
  ],
  "caption": "Two parties cannot both keep rotating one family, so the second use of a spent token is the alarm. Rejecting only the stale token would leave the attacker holding a live RT3."
}
\`\`\`

**Interview nuance:** "JWTs everywhere with no revocation story" is the classic wrong turn. If the interviewer asks "a token just leaked, how do you kill it right now," pure long-lived JWTs have no good answer. The strong answer is short access-token TTL plus a stateful refresh token you can revoke, or a denylist keyed by token ID checked at the edge.

## Where tokens live

Store session/refresh tokens in HttpOnly, Secure, SameSite cookies. HttpOnly means JavaScript cannot read the cookie, so an XSS bug cannot exfiltrate it. Secure means HTTPS-only. SameSite (Lax or Strict) blocks the cookie from being sent on cross-site requests, which mitigates CSRF; for state-changing requests also use an anti-CSRF token or the double-submit pattern. Never store tokens in localStorage: it is readable by any script on the page, so one XSS turns into full account takeover. The Backend-for-Frontend (BFF) pattern takes this further: the browser only ever holds a session cookie, and the server-side BFF holds the real OAuth tokens and attaches them to API calls, keeping tokens entirely out of the browser.

JWT validation hygiene: verify the signature and pin the algorithm, explicitly rejecting \`alg: none\` and preventing algorithm confusion (an attacker swapping RS256 for HS256 to sign with the public key). Check \`aud\` (this token is for me), \`iss\`, and \`exp\`. Rotate signing keys and publish them via JWKS so verifiers pick up new keys without a deploy. For logout and revocation, either rely on the short TTL plus refresh revocation, or maintain a denylist of revoked token IDs (jti) with entries expiring at the token's natural expiry so the list stays small.

## Killing every session for one user: the per-user epoch

Notice what the three revocation tools so far can and cannot do. A short TTL bounds a leak but never ends one on demand. Refresh revocation stops renewal but leaves the current access token alive until it expires. A \`jti\` denylist kills a token you can name, which means it can only reach the tokens you recorded when you issued them. None of the three answers "terminate every session for this one user, right now," which is a question regulators, support desks, and your own incident runbook all ask.

The mechanism that does answer it is a **per-user revocation epoch**: one stored timestamp per user, meaning "sessions issued before this instant are dead." Every access token already carries an issued-at claim (\`iat\`), so the gateway gains one comparison, \`iat >= epoch\`, and revoking every session for a user becomes a single write.

\`\`\`cswidget
{
  "type": "steps",
  "title": "One write kills every session: epoch versus jti denylist",
  "frames": [
    {
      "note": "User u_42 has three live access tokens: their laptop, their phone, and one an attacker lifted. All three are inside their 5-minute TTL, so all three verify. The stored epoch says sessions issued at or after 09:00 are good.",
      "rows": [
        {
          "label": "u_42 epoch",
          "cells": [
            {
              "text": "valid_after = 09:00"
            }
          ]
        },
        {
          "label": "laptop token",
          "cells": [
            {
              "text": "iat 09:05"
            },
            {
              "text": "09:05 >= 09:00, accepted"
            }
          ]
        },
        {
          "label": "phone token",
          "cells": [
            {
              "text": "iat 09:12"
            },
            {
              "text": "09:12 >= 09:00, accepted"
            }
          ]
        },
        {
          "label": "attacker token",
          "cells": [
            {
              "text": "iat 09:20"
            },
            {
              "text": "09:20 >= 09:00, accepted"
            }
          ]
        }
      ]
    },
    {
      "note": "09:30, the compromise is reported. Try the denylist first. It denies a jti you can name, and stateless issuance means the gateway recorded only the one token it happened to mint a row for.",
      "predict": {
        "question": "Support needs every session for u_42 dead now. What does a per-token jti denylist require before it can do that?",
        "options": [
          "Nothing extra: denying the user id covers all their tokens",
          "The jti of every outstanding token, so you must have stored a row per issued token",
          "Only the newest jti, because older tokens have already expired"
        ]
      },
      "rows": [
        {
          "label": "denylist",
          "cells": [
            {
              "text": "jti a1b2 added",
              "state": "new"
            }
          ]
        },
        {
          "label": "laptop token a1b2",
          "cells": [
            {
              "text": "on the list, rejected",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "phone token c3d4",
          "cells": [
            {
              "text": "jti never recorded",
              "state": "active"
            },
            {
              "text": "still accepted",
              "state": "active"
            }
          ]
        },
        {
          "label": "attacker token e5f6",
          "cells": [
            {
              "text": "jti never recorded",
              "state": "active"
            },
            {
              "text": "still accepted",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "Now the epoch instead. One write: set u_42's valid_after to 09:30. Nothing is enumerated, nothing per-token is stored, and the gateway's next check on each token fails the comparison it was already making.",
      "rows": [
        {
          "label": "u_42 epoch",
          "cells": [
            {
              "text": "valid_after = 09:30",
              "state": "new"
            }
          ]
        },
        {
          "label": "laptop token",
          "cells": [
            {
              "text": "iat 09:05 < 09:30"
            },
            {
              "text": "rejected",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "phone token",
          "cells": [
            {
              "text": "iat 09:12 < 09:30"
            },
            {
              "text": "rejected",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "attacker token",
          "cells": [
            {
              "text": "iat 09:20 < 09:30"
            },
            {
              "text": "rejected",
              "state": "dropped"
            }
          ]
        }
      ]
    },
    {
      "note": "The real user signs in again at 09:31. The fresh token's iat is at or after the epoch, so it passes with no cleanup step and no un-blocking. The epoch is a high-water mark, not a list that grows.",
      "rows": [
        {
          "label": "u_42 epoch",
          "cells": [
            {
              "text": "valid_after = 09:30"
            }
          ]
        },
        {
          "label": "fresh token",
          "cells": [
            {
              "text": "iat 09:31 >= 09:30",
              "state": "new"
            },
            {
              "text": "accepted",
              "state": "new"
            }
          ]
        },
        {
          "label": "storage cost",
          "cells": [
            {
              "text": "one row per user",
              "state": "active"
            },
            {
              "text": "not one per issued token",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "The price is honesty about statelessness: the gateway now reads something per request. Keep epochs in a fast store replicated to every region and cache each one briefly at the edge, which makes the cache TTL your worst-case kill latency.",
      "rows": [
        {
          "label": "epoch store",
          "cells": [
            {
              "text": "Redis or DynamoDB, all regions"
            },
            {
              "text": "cached ~5s per gateway",
              "state": "active"
            }
          ]
        },
        {
          "label": "kill latency",
          "cells": [
            {
              "text": "one write, then the cache TTL",
              "state": "active"
            }
          ]
        },
        {
          "label": "still needed",
          "cells": [
            {
              "text": "purge refresh families too"
            },
            {
              "text": "or the user renews back in",
              "state": "dropped"
            }
          ]
        }
      ]
    }
  ],
  "caption": "A denylist is keyed by token, so it reaches only the tokens you enumerated. An epoch is keyed by user, so one write reaches every token that user will ever hold from before that instant. They solve different problems: the denylist kills one leaked token without disturbing the user's other sessions, the epoch is the sign-out-everywhere switch. The cost of the epoch is that verification is no longer a pure signature check."
}
\`\`\`

**Recap:** pick opaque sessions when instant revocation matters and stateless JWTs when cross-service scale matters, then use the hybrid (short JWT + revocable refresh token) with rotation and reuse detection to kill stolen tokens, keep tokens somewhere injected script cannot reach, never localStorage, and validate JWTs strictly (no alg:none, check aud/iss/exp, rotate via JWKS).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Last call before the design write: your SPA needs somewhere to keep tokens, and a teammate proposes localStorage because cookies feel old. What is the strong answer?",
  "options": [
    {
      "label": "localStorage is fine if the access token only lives 10 minutes",
      "feedback": "Tempting because a short TTL really does bound each individual leak, but a live XSS script reads every fresh token as it arrives, refresh flow included. TTL does not fix script-readable storage."
    },
    {
      "label": "Either works as long as the site is HTTPS everywhere",
      "feedback": "Tempting because TLS is necessary, but it only protects the wire; XSS runs inside the page after TLS ends, where localStorage is an open drawer for any injected script."
    },
    {
      "label": "HttpOnly, Secure, SameSite cookies, or a BFF",
      "correct": true,
      "feedback": "Right, and never localStorage. HttpOnly puts the token beyond the reach of injected script, Secure keeps it on HTTPS, SameSite plus an anti-CSRF token covers cross-site requests, and a BFF removes the question entirely by keeping the OAuth tokens server-side so the browser holds only a session cookie."
    }
  ],
  "reveal": "Your design write should state the hybrid explicitly: 5 to 15 minute JWTs verified statelessly, an opaque rotating refresh token with reuse detection as the kill switch, cookie or BFF storage, and strict validation: pin the algorithm, reject 'alg: none', and check 'aud', 'iss', and 'exp'."
}
\`\`\`
`.trim()

const authzRbacRebacTeach = `
## Authorization is per-object, and getting it wrong tops OWASP

Authentication answers "who are you"; authorization answers "are you allowed to do this to *this specific object*." Getting authorization wrong is the number one item on the OWASP API Security Top 10 (Broken Object Level Authorization, aka BOLA/IDOR), so interviewers probe it hard. The first decision is which model expresses your permissions.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A logged-in user edits the URL from '/docs/4821' to '/docs/4822'. The route checks that they are authenticated, then the handler fetches the doc by id. What happens?",
  "options": [
    {
      "label": "The auth middleware blocks it",
      "feedback": "Tempting because middleware really did verify the user, but authentication only established who they are; nothing anywhere asked whether this user may see that particular document."
    },
    {
      "label": "It fails because document ids are not guessable",
      "feedback": "Tempting when ids look random, but sequential and enumerable ids are everywhere, and obscurity is not access control; this exact pattern is trivially scripted."
    },
    {
      "label": "They read someone else's document. Authenticated is not authorized",
      "correct": true,
      "feedback": "Right. This is IDOR/BOLA, the number one item on the OWASP API Top 10. The fix is a per-object check on every access, not a login gate at the front door."
    }
  ]
}
\`\`\`

## RBAC, ABAC, ReBAC

**RBAC (Role-Based Access Control)** assigns users to roles (admin, editor, viewer) and roles to permissions. It is simple, auditable, and correct for coarse, org-wide access. Its failure mode is **role explosion**: the moment permissions depend on *which* object, you start minting roles like \`editor-of-folder-4821\`, and a company with a million folders needs a million roles. RBAC has no notion of "editor of *that* document."

**ABAC (Attribute-Based Access Control)** decides from attributes of the subject, resource, action, and environment ("allow if \`user.department == doc.department\` and \`time < 18:00\`"). It is expressive and great for compliance rules, but policies get hard to reason about and hard to answer the reverse question "who can see this doc?" because there is no stored relationship, just a function evaluated at request time.

**ReBAC (Relationship-Based Access Control)** models permissions as a graph of relationships between objects and users. This is what Google's **Zanzibar** paper formalized and what powers Drive, Docs, Calendar, and YouTube. Permissions are stored as **relation tuples**: \`object#relation@user\`, for example \`doc:readme#viewer@user:alice\` or \`doc:readme#parent@folder:eng\`. Relations compose: a folder's \`viewer\` can be *inherited* by every child doc via a userset rewrite ("a doc's viewer = its own viewers UNION its parent folder's viewers"). Groups are just more tuples: \`group:eng#member@user:alice\`, and \`doc:readme#viewer@group:eng#member\` grants the whole group. This naturally expresses sharing, nested folders, and org roles without role explosion. Open-source implementations are **OpenFGA**, **SpiceDB** (both Zanzibar-modeled), and AWS **Cedar**.

Put numbers on role explosion, because the two models fail at very different sizes. Take a workspace with 1,000,000 folders, each shared with 3 people on average. Under RBAC you mint a role per folder per permission level, so the model itself grows to roughly 1,000,000 roles carrying 3,000,000 assignments, and every one of those roles is an object a human has to name, review in an access audit, and eventually delete. Under ReBAC the model does not grow at all: it stays at the one line saying a doc's viewers are its own viewers plus its parent folder's viewers, and the same 3,000,000 grants are simply 3,000,000 relation tuples, rows the share button writes. Both stores hold about the same number of grant rows. The difference is where the growth lands: RBAC pays for per-object sharing in hand-maintained schema, ReBAC pays for it in data. That is the whole reason per-object sharing with nesting goes to ReBAC while coarse org-wide access happily stays on three roles.

A Zanzibar-style system answers two query shapes: **Check** ("can alice view doc:readme?") walks the relationship graph, and **Expand / reverse-index** ("list every doc alice can view" or "list every user who can view this doc") which powers search filtering and share dialogs. It must return decisions in single-digit milliseconds because every request blocks on it.

![Coarse RBAC role matrix versus Zanzibar ReBAC relationship graph: RBAC suffers per-document role explosion while ReBAC traverses user-group-folder-doc tuples guarded by a Zookie consistency token](/images/learn/system-design/authz-rbac-rebac-graph.svg)

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You just met three authorization models. Match each statement to its model.",
  "buckets": [
    "RBAC",
    "ABAC",
    "ReBAC"
  ],
  "items": [
    {
      "label": "Three org-wide roles: admin, editor, viewer",
      "bucket": "RBAC",
      "feedback": "Coarse, auditable, org-level access is exactly what roles are for."
    },
    {
      "label": "Breaks down by minting a role per folder until roles explode",
      "bucket": "RBAC",
      "feedback": "Role explosion is RBAC's failure mode the moment permissions become per-object."
    },
    {
      "label": "Allow if the user's department equals the document's department and it is before 18:00",
      "bucket": "ABAC",
      "feedback": "A rule over subject, resource, and environment attributes, evaluated at request time."
    },
    {
      "label": "Struggles to answer 'who can see this doc' because nothing is stored, only a function",
      "bucket": "ABAC",
      "feedback": "With no stored relationships, the reverse question means evaluating the policy against every user, which is why ABAC is weak for share dialogs and search filtering."
    },
    {
      "label": "A doc is viewable by anyone who can view its parent folder",
      "bucket": "ReBAC",
      "feedback": "That is a userset rewrite over relation tuples: inheritance expressed through the relationship graph."
    },
    {
      "label": "What Google Drive sharing runs on, per the Zanzibar paper",
      "bucket": "ReBAC",
      "feedback": "Zanzibar stores relation tuples and walks the graph; OpenFGA and SpiceDB are the open-source implementations."
    }
  ]
}
\`\`\`

## Separate the PDP from the PEP

Whatever model you pick, separate the **Policy Decision Point (PDP)** from the **Policy Enforcement Point (PEP)**. The PEP lives in each service or gateway and asks the PDP "allowed?"; the PDP (OPA, Cedar, OpenFGA) owns the policy logic. Externalizing authz means one place to audit and change rules instead of \`if user.isAdmin\` scattered across 50 services.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Externalized authorization: the PEP asks, the PDP decides",
  "reveal": "all",
  "nodes": [
    {
      "id": "request",
      "label": "Incoming request",
      "kind": "client"
    },
    {
      "id": "pep",
      "label": "PEP: policy enforcement point (in the service or gateway)",
      "kind": "service"
    },
    {
      "id": "pdp",
      "label": "PDP: policy decision point (OpenFGA, OPA, or Cedar)",
      "kind": "service"
    },
    {
      "id": "tuples",
      "label": "Relation tuples and policy graph",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "request",
      "to": "pep",
      "kind": "sync",
      "label": "every trust boundary, every object, not once at the front door"
    },
    {
      "from": "pep",
      "to": "pdp",
      "kind": "sync",
      "label": "check(user, action, object)"
    },
    {
      "from": "pdp",
      "to": "tuples",
      "kind": "sync",
      "label": "walk the relationship graph, or evaluate the policy"
    },
    {
      "from": "pdp",
      "to": "pep",
      "kind": "feedback",
      "label": "allow or deny, and unreachable means deny (fail closed)"
    }
  ],
  "caption": "Policy logic lives in one auditable place instead of an isAdmin check scattered across fifty services, and the per-object check on the way in is what makes IDOR structurally impossible."
}
\`\`\`

Non-negotiable enforcement principles: **deny by default**, **least privilege**, **fail closed** (if the PDP is unreachable, reject, do not wave the request through). And enforce at **every trust boundary and every object**, not once at the front door.

**Interview nuance:** the classic wrong turn is treating authz as a single gate. A route checks \`user.isLoggedIn\`, then the handler does \`SELECT * FROM docs WHERE id = :id\` with the id straight from the URL, never checking that *this* user may see *that* doc. That is IDOR/BOLA. The fix is a per-object check on every access: \`check(user, "view", doc)\` before returning it. Zanzibar also has a subtle consistency problem, the **"new enemy"** problem: if you remove someone's access and then change the object, a stale cache could let the just-removed user read the new content. Zanzibar solves it with **zookies**, opaque consistency tokens that pin a check to a snapshot at or after the ACL change.

**Recap:** use RBAC for coarse org roles, ReBAC/Zanzibar (relation tuples, graph checks, reverse indexes via OpenFGA/SpiceDB) when permissions are per-object with sharing and nesting; split PDP from PEP, deny by default and fail closed, and enforce a per-object check on every request to kill IDOR.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your central policy decision point goes unreachable for 90 seconds. What should every enforcement point do with requests in that window?",
  "options": [
    {
      "label": "Let requests through: a brief authz outage should not take the whole product down",
      "feedback": "Tempting because failing closed looks like an outage amplifier, but waving requests through converts a hiccup into a platform-wide authorization bypass. Deny by default, fail closed."
    },
    {
      "label": "Serve every decision from the local permissions cache, however old it is",
      "feedback": "Tempting as a middle ground, but an unboundedly stale cache is exactly the new-enemy problem: a user whose access was just revoked keeps reading new content. Caches need consistency tokens like zookies, not blind trust."
    },
    {
      "label": "Reject the requests: fail closed",
      "correct": true,
      "feedback": "Right. Availability of the authz path is an engineering problem you solve with replication and latency budgets, never by defaulting to allow."
    }
  ],
  "reveal": "For the design write, pick the model by shape (RBAC for coarse org roles, ReBAC with relation tuples when permissions are per-object with sharing and nesting), split the PDP from the PEP so policy lives in one auditable place, and enforce check(user, action, object) on every single access so IDOR is structurally impossible."
}
\`\`\`
`.trim()

const multiTenancyTeach = `
## Multi-tenancy: share infra cheaply, isolate data absolutely

Multi-tenancy is running many customers (tenants) on one platform. The whole game is making it economically cheap to share infrastructure while guaranteeing tenant A can *never* see tenant B's data. The core spectrum is **silo vs pool vs bridge**.

**Silo** gives each tenant dedicated infrastructure: their own database, sometimes their own cluster or even their own cloud account. Strongest isolation, easiest compliance story ("your data is in your own database"), simplest blast radius, but expensive and operationally heavy (you now patch and migrate N databases). **Pool** shares everything: one database, one schema, rows from all tenants in the same tables distinguished by a \`tenant_id\` column. Cheapest and most scalable, but isolation now depends entirely on your code and query discipline, one missing \`WHERE tenant_id = ?\` leaks everyone. **Bridge** is the middle: shared database, separate schema (or separate table set) per tenant. More isolation than pool, cheaper than silo, but schema-per-tenant stops scaling past a few thousand tenants (migrations across 5,000 schemas hurt).

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Model",
    "Infrastructure",
    "Isolation",
    "Cost and operational load"
  ],
  "rows": [
    [
      "Silo",
      "Dedicated database, cluster, sometimes a whole cloud account, per tenant",
      "Strongest: separation is physical, and the compliance story writes itself",
      "Highest cost, and you now patch and migrate N databases"
    ],
    [
      "Bridge",
      "Shared database, one schema (or table set) per tenant",
      "Middle ground: a query cannot reach across schemas by accident",
      "Cheaper than silo, but migrations across 5,000 schemas stop scaling"
    ],
    [
      "Pool",
      "Shared schema, every tenant's rows in the same tables behind a tenant_id column",
      "Code-enforced only: one missing WHERE tenant_id leaks everyone",
      "Cheapest and most scalable"
    ]
  ],
  "highlightCols": [
    "Isolation"
  ],
  "caption": "The third column is the decision. Silo and bridge make a cross-tenant read structurally impossible; pool makes it one missing predicate away, which is why pool needs the discipline the other two get for free."
}
\`\`\`

\`\`\`cswidget
{
  "type": "calc",
  "title": "What siloing everybody actually costs",
  "predictPrompt": {
    "question": "You have 5,000 tenants and you give every one of them a dedicated database, because isolation is worth paying for. A schema migration now has to run against each database, five minutes of engineer time apiece. How long is that one migration?",
    "options": [
      "Under an hour",
      "About half a working day",
      "About ten working weeks",
      "Zero, because migrations are automated"
    ]
  },
  "workedExample": "At the initial settings every one of the 5,000 tenants is siloed: 5,000 dedicated databases at 400 USD a month is 2,000,000 USD a month, and one schema migration at five minutes each is 416.67 engineer-hours, which is roughly ten working weeks of one person's time for a single migration. Now drag the dedicated share down to 2 percent, the regulated slice that actually asked for it, and the same three readings become 100 databases, 40,000 USD a month, and 8.33 hours. Nothing about the isolation guarantee changed for those 100 tenants; what changed is who is paying for it.",
  "inputs": [
    {
      "kind": "slider",
      "id": "tenants",
      "label": "Tenants on the platform",
      "min": 10,
      "max": 50000,
      "scale": "log",
      "initial": 5000,
      "unit": "tenants"
    },
    {
      "kind": "slider",
      "id": "dedicated_pct",
      "label": "Share you give a dedicated database",
      "min": 0,
      "max": 100,
      "scale": "linear",
      "step": 1,
      "initial": 100,
      "unit": "percent"
    },
    {
      "kind": "slider",
      "id": "db_cost",
      "label": "Monthly cost of one dedicated database",
      "min": 50,
      "max": 2000,
      "scale": "linear",
      "step": 50,
      "initial": 400,
      "unit": "USD"
    },
    {
      "kind": "slider",
      "id": "migrate_min",
      "label": "Engineer minutes per database, per schema migration",
      "min": 1,
      "max": 60,
      "scale": "linear",
      "step": 1,
      "initial": 5,
      "unit": "min"
    }
  ],
  "outputs": [
    {
      "id": "siloed",
      "label": "Databases you now operate",
      "expr": "ceil(tenants * dedicated_pct / 100)",
      "format": "number",
      "unit": "databases"
    },
    {
      "id": "monthly",
      "label": "Infrastructure cost of the isolation",
      "expr": "siloed * db_cost",
      "format": "compact",
      "unit": "USD per month",
      "sparkline": {
        "over": "dedicated_pct"
      }
    },
    {
      "id": "migration",
      "label": "One schema migration",
      "expr": "siloed * migrate_min / 60",
      "format": "number",
      "unit": "engineer-hours"
    }
  ],
  "caption": "Silo isolation is bought, not declared. The third reading is the one that surprises people: the cost of the silo posture is paid again on every migration, forever, which is why the answer is tiered rather than uniform."
}
\`\`\`

The senior move is **tiered isolation**: pool your thousands of small self-serve SMB customers for cost efficiency, and silo your regulated enterprise customers (health, finance, government, data-residency requirements) into dedicated databases or accounts. One product, two isolation postures, sold as a premium tier.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Silo, bridge, or pool? Match each statement to the tenancy model it describes.",
  "buckets": [
    "Silo",
    "Bridge",
    "Pool"
  ],
  "items": [
    {
      "label": "Every tenant's rows share one table, told apart by a tenant_id column",
      "bucket": "Pool",
      "feedback": "One schema for everyone: cheapest and most scalable, with isolation living entirely in your code and queries."
    },
    {
      "label": "Each tenant gets a dedicated database, sometimes a whole cloud account",
      "bucket": "Silo",
      "feedback": "Strongest isolation and the simplest compliance story, paid for in cost and in operating N databases."
    },
    {
      "label": "One shared database with a separate schema per tenant",
      "bucket": "Bridge",
      "feedback": "The middle ground: more isolation than pool, cheaper than silo."
    },
    {
      "label": "Cheapest to run, and one missing WHERE clause leaks everyone",
      "bucket": "Pool",
      "feedback": "Pool's isolation is code-enforced, which is exactly why the next section pushes enforcement down into the data layer."
    },
    {
      "label": "The premium tier you sell to regulated enterprise customers",
      "bucket": "Silo",
      "feedback": "Tiered isolation in action: dedicated infrastructure is the easy answer to health, finance, and data-residency requirements."
    },
    {
      "label": "Migrations start to hurt at a few thousand tenants",
      "bucket": "Bridge",
      "feedback": "Schema-per-tenant means running every migration once per schema, which stops scaling around a few thousand tenants."
    }
  ]
}
\`\`\`

## Enforce at the data layer, resolve context early

Wherever tenants share, isolation must be **enforced at the data layer, not just the app layer**, because app-layer checks are one forgotten \`WHERE\` clause from a breach. **Postgres Row-Level Security (RLS)** is the workhorse: you set \`current_setting('app.tenant_id')\` at the start of each request's transaction, and a policy \`USING (tenant_id = current_setting('app.tenant_id')::uuid)\` makes the database itself refuse to return other tenants' rows even if application SQL forgets the filter. Combine with per-tenant encryption keys (crypto-isolation) and connection/schema routing where the tenant maps to a database.

That phrase "per-tenant encryption keys" is doing a lot of work, so unpack it. The structure is **envelope encryption**: the tenant's data is encrypted under a symmetric **DEK** (data encryption key) that is itself stored encrypted, wrapped by a **KEK** (key encryption key) that lives in a KMS and never comes out. Two layers, and the second one is where tenancy becomes cryptographic, because the KEK can belong to somebody other than you. An enterprise customer on **BYOK** (bring your own key) keeps the KEK in their own cloud KMS account and grants your service permission to call unwrap. Follow one tenant's data through that and see what each party actually holds.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Layer",
    "Where it lives in your pooled system",
    "What happens when acme revokes their KEK"
  ],
  "rows": [
    [
      "Message rows for acme and globex",
      "Interleaved in the same pooled table, each row's body encrypted under its own tenant's DEK",
      "acme's rows decrypt to noise. globex's rows are untouched, because they were never under acme's key"
    ],
    [
      "acme's DEK",
      "Stored wrapped, right beside acme's ciphertext",
      "Still sitting there, still wrapped, and now permanently unwrappable"
    ],
    [
      "acme's KEK",
      "In acme's own KMS account. You hold a grant to call unwrap; you do not hold the key",
      "The grant is gone, so your unwrap call returns access denied. No amount of access to your own infrastructure changes that"
    ],
    [
      "Backups, read replicas, the search index snapshot",
      "Every copy carries the same ciphertext and the same wrapped DEK",
      "All unreadable too, without editing a single immutable file. That is crypto-shredding: erase the key, not the copies"
    ],
    [
      "The isolation claim you can make in the contract",
      "Without this: our WHERE clauses are correct and RLS backs them up",
      "With this: we cannot read your data even if we wanted to, and you hold the key that makes that true"
    ]
  ],
  "highlightCols": [
    "What happens when acme revokes their KEK"
  ],
  "caption": "The split between the two layers is the entire mechanism. The DEK is per tenant and travels with the data, so co-mingled storage is still cryptographically separated. The KEK travels with nobody, so whoever holds it decides whether the data is readable at all. Pay for it honestly: every read path needs an unwrap, so unwrapped DEKs get cached in memory under a short TTL, and a customer who revokes has deliberately bricked their own tenancy, which means revocation needs to be as hard to do by accident as it is easy to do on purpose."
}
\`\`\`

**Interview nuance:** the deciding detail is *where and when tenant context is resolved*. It must be established on **every request, before any business logic runs**, from a trusted source: the JWT/session claim or a subdomain (\`acme.app.com\`), never from a request body field the client can set. Then \`tenant_id\` propagates through the entire call chain (into the DB session var, into cache keys, into async job payloads, into log fields). If tenant context is derived late or from untrusted input, everything downstream is exploitable.

## The non-obvious leakage vectors

The part that separates a strong answer is where real multi-tenant breaches happen even when the primary DB path is perfect:

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your database isolation is airtight: RLS on every table, verified. The app also caches rendered profiles under the key 'user:profile:42'. Tenant A requests profile 42. Where is the leak?",
  "options": [
    {
      "label": "There is no leak: RLS filtered the data before it was cached",
      "feedback": "Tempting because the data really was tenant-scoped when it was written, but ids collide across tenants and cache reads never touch the database, so RLS gets no vote on the way out."
    },
    {
      "label": "The cache key carries no tenant prefix",
      "correct": true,
      "feedback": "Right, so tenant A can be served tenant B's cached object. A shared cache is a second data path with none of your database's guarantees, and ids collide across tenants. Every key needs the tenant id in it, and the same logic applies to search indexes, job payloads, and log fields."
    },
    {
      "label": "Only if the cache is replicated across regions",
      "feedback": "Tempting to blame topology, but geography is irrelevant: any shared cache with unprefixed keys leaks, even a single in-process one."
    }
  ]
}
\`\`\`

- **Caches:** a cache key of \`user:profile:42\` with no tenant prefix serves tenant B's cached object to tenant A. Every cache key must include \`tenant_id\`.
- **Search indexes:** Elasticsearch/OpenSearch queries need a tenant filter (or per-tenant index); a global search that forgets it returns everyone's documents.
- **Background jobs / async workers:** a job dequeued without its tenant context runs with ambient or wrong tenant, and RLS silently returns nothing or the wrong rows. Carry \`tenant_id\` in the job payload and re-establish context on pickup.
- **Shared/sequential IDs:** guessable global ids invite IDOR across tenants.
- **Log and metrics aggregation:** dumping raw payloads into a shared logging pipeline can expose tenant B's PII to tenant A's support view.

Finally, shared infra creates the **noisy neighbor** problem: one tenant's traffic spike starves everyone. Enforce **per-tenant quotas and rate limits** so tenants get fair-share isolation of *capacity*, not just data.

**Recap:** choose silo/pool/bridge per the cost-versus-isolation tradeoff (tier it: pool SMB, silo regulated); resolve tenant context from a trusted source on every request and propagate \`tenant_id\` everywhere; enforce at the data layer with Postgres RLS or per-tenant keys/routing; add per-tenant quotas for noisy neighbors; and hunt the non-obvious leaks in caches, search indexes, async jobs, ids, and logs.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Final design decision: where does the tenant id come from on each request, and what enforces the isolation?",
  "options": [
    {
      "label": "A tenantId field in the request body, with each handler adding its own WHERE clause",
      "feedback": "Tempting because it is the easiest thing to wire, but the client controls the body, so any caller can claim any tenant, and hand-written WHERE discipline is one forgotten clause away from a cross-tenant breach."
    },
    {
      "label": "The JWT claim or the subdomain, enforced by RLS",
      "correct": true,
      "feedback": "Right. Both are trusted sources the client cannot forge, and context is resolved from them before any business logic runs. It is then propagated into the DB session variable, cache keys, job payloads, and log fields, with row-level security in the data layer as the backstop when application code forgets a filter."
    },
    {
      "label": "The connection string: every tenant has their own database, so context is implicit",
      "feedback": "Tempting because it is genuinely true in silo, but your SMB tier is pooled; the pooled path still needs trusted context plus data-layer enforcement, and even silo needs tenant-aware caches and queues."
    }
  ],
  "reveal": "Your design write should walk the whole surface: silo/pool/bridge tiered by customer segment, tenant context from a trusted source on every request, RLS as the data-layer backstop, per-tenant quotas for noisy neighbors, and a sweep of the non-obvious leaks in caches, search indexes, async jobs, ids, and logs."
}
\`\`\`
`.trim()

const encryptionTransitMtlsTeach = `
## TLS 1.3 is the baseline

Encryption in transit protects data on every network hop against eavesdropping (confidentiality) and silent modification (integrity). The baseline is **TLS 1.3**. It matters because it dropped the insecure cruft that plagued TLS 1.2: no RSA key exchange, no static Diffie-Hellman, no CBC-mode ciphers, no renegotiation. Every 1.3 handshake uses ephemeral (Elliptic-Curve) Diffie-Hellman, which gives **forward secrecy**: even if an attacker records ciphertext today and steals your server private key next year, past sessions stay unreadable because the session keys were ephemeral and thrown away. The 1.3 handshake is also one round trip instead of two, which cuts connection latency noticeably at p99.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An attacker quietly records your TLS 1.3 traffic for a year, then steals the server's private key. Can they now decrypt the recorded sessions?",
  "options": [
    {
      "label": "Yes. With the private key they can decrypt anything that was encrypted to it.",
      "feedback": "Tempting, and it was true under the old RSA key exchange in TLS 1.2 and earlier. In TLS 1.3 the server key only authenticates the handshake; session keys come from ephemeral Diffie-Hellman and are thrown away, so recorded ciphertext stays unreadable."
    },
    {
      "label": "No. Forward secrecy means the past session keys were ephemeral and are gone.",
      "correct": true,
      "feedback": "Right. Every TLS 1.3 handshake uses ephemeral Diffie-Hellman, so the stolen long-term key cannot reconstruct past session keys. Only future sessions are at risk, until the cert rotates."
    },
    {
      "label": "Only sessions from the last 90 days, matching the cert lifetime.",
      "feedback": "Cert lifetime bounds how long a stolen key is useful going forward, not what it unlocks backward. Forward secrecy protects all past sessions regardless of the cert's lifetime."
    }
  ]
}
\`\`\`

On top of the protocol you need cert hygiene. Serve a modern cipher suite only (AES-GCM or ChaCha20-Poly1305, both authenticated), send **HSTS** so browsers refuse to downgrade to plaintext HTTP, and automate issuance and rotation with **ACME** (Let's Encrypt or an internal ACME CA). Manual cert renewal is how you get a 3 a.m. outage when a wildcard expires. Short lifetimes (90 days publicly, hours internally) shrink the damage window of a leaked key.

## mTLS gives every workload an identity

For **service-to-service** calls, ordinary TLS only proves the server's identity to the client. **Mutual TLS (mTLS)** makes both sides present certificates, so each workload cryptographically proves who it is. That cert becomes a portable **workload identity**: instead of "requests from inside the VPC are trusted," you get "this call came from the \`payments\` service, signed by our CA, cert not expired." A service mesh (Istio, Linkerd) typically issues short-lived certs (often 24 hours or less, in the form of a SPIFFE SVID: a certificate whose subject names the workload itself rather than a hostname, which [secrets and key management](/learn/system-design/security-privacy/sd-l8-secrets-kms) picks up later in this module) and rotates them automatically through the proxy it puts beside each workload, so revocation is rarely needed because certs expire faster than you would notice a compromise.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Two traffic planes, two TLS jobs",
  "reveal": "all",
  "nodes": [
    {
      "id": "client",
      "label": "Browser or mobile client",
      "kind": "client"
    },
    {
      "id": "edge",
      "label": "Edge LB or CDN (TLS terminates here)",
      "kind": "lb"
    },
    {
      "id": "svc_a",
      "label": "Service A, the origin (presents its own cert)",
      "kind": "service"
    },
    {
      "id": "svc_b",
      "label": "Service B (verifies A against the CA)",
      "kind": "service"
    }
  ],
  "edges": [
    {
      "from": "client",
      "to": "edge",
      "kind": "sync",
      "label": "TLS 1.3: forward secrecy, downgrade protection, HSTS"
    },
    {
      "from": "edge",
      "to": "svc_a",
      "kind": "sync",
      "label": "re-encrypt on a new connection, so plaintext never crosses an untrusted segment"
    },
    {
      "from": "svc_a",
      "to": "svc_b",
      "kind": "sync",
      "label": "mTLS: both present short-lived certs, both verify against the CA"
    }
  ],
  "groups": [
    {
      "id": "ns",
      "label": "North-south: client to edge",
      "nodes": [
        "client",
        "edge"
      ]
    },
    {
      "id": "ew",
      "label": "East-west: service to service",
      "nodes": [
        "svc_a",
        "svc_b"
      ]
    }
  ],
  "caption": "Terminating at the edge buys inspection, routing, and caching; the price is that the hop to the origin is in the clear unless you re-encrypt. Inside the mesh every hop is mTLS, so identity replaces network location."
}
\`\`\`

## Termination vs re-encryption

Terminating TLS at the edge load balancer or CDN lets it inspect, route, and cache, but the hop from the LB to your origin is now in the clear unless you re-encrypt. For sensitive data you terminate at the edge and open a **new TLS (or mTLS) connection** to the backend, so plaintext never crosses an untrusted segment. Inside a mesh, every pod-to-pod hop is re-encrypted with mTLS.

**Interview nuance:** revocation is the hard part of PKI. OCSP and CRLs scale poorly and can fail open, so the industry answer is **short-lived certificates** (expire before revocation would matter) rather than relying on revocation lists. Certificate pinning stops a rogue CA but is operationally brittle: pin the wrong cert or forget to rotate the pin and you brick your own clients, which is why mobile teams pin to a CA or backup key, not a single leaf.

**Recap:** baseline on TLS 1.3 for forward secrecy and downgrade protection, automate cert issuance and rotation, and use mTLS with short-lived certs to give every service a verifiable identity so you never trust the network alone.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each design element into the traffic plane it belongs to.",
  "buckets": [
    "North-south (client to edge)",
    "East-west (service to service)"
  ],
  "items": [
    {
      "label": "ACME-automated public certs with 90-day lifetimes",
      "bucket": "North-south (client to edge)",
      "feedback": "Public browser-facing certs come from an ACME CA like Let's Encrypt and renew automatically, so no 3 a.m. expiry outage."
    },
    {
      "label": "Both sides present certificates and verify against the CA",
      "bucket": "East-west (service to service)",
      "feedback": "That is mTLS: mutual proof of identity for internal service-to-service calls."
    },
    {
      "label": "HSTS so browsers refuse to downgrade to plaintext",
      "bucket": "North-south (client to edge)",
      "feedback": "HSTS is an instruction to browsers, so it only makes sense on the public edge."
    },
    {
      "label": "Short-lived SPIFFE certs rotated by the mesh every 24 hours",
      "bucket": "East-west (service to service)",
      "feedback": "Mesh-issued workload certs are the internal identity story, expiring faster than revocation could ever catch up."
    },
    {
      "label": "Terminate at the edge, then re-encrypt to the origin",
      "bucket": "North-south (client to edge)",
      "feedback": "Termination lets the edge inspect, route, and cache; re-encrypting keeps the edge-to-origin hop off plaintext."
    }
  ],
  "reveal": "When you write your design, cover both planes explicitly: TLS 1.3 with HSTS and automated ACME certs for north-south, and mesh-issued short-lived mTLS identities for east-west. Then name the PKI tradeoff you are committing to: short lifetimes instead of revocation lists."
}
\`\`\`
`.trim()

const encryptionRestFieldTeach = `
## Encryption at rest makes stolen storage useless

Encryption at rest exists to make stolen storage useless: a lost disk, a leaked backup, or an exfiltrated database snapshot should decrypt to nothing. The critical design lever is **granularity**, because it decides how much a single breach exposes and what you can still do with the data.

## Envelope encryption is the engine

You do not encrypt terabytes directly with a master key. Instead a **Data Encryption Key (DEK)** encrypts the actual data, and a **Key Encryption Key (KEK)** living in a KMS or HSM wraps (encrypts) the DEK. You store the wrapped DEK next to the ciphertext; to read, you send the wrapped DEK to KMS, which unwraps it (the KEK never leaves the HSM), and you decrypt locally. This gives cheap key rotation (re-wrap DEKs, no data rewrite), a hardware-guarded root of trust, and per-tenant or per-record DEKs so one leaked DEK exposes one tenant, not everyone.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The wrapped DEK sits right next to the ciphertext it protects. An attacker steals the whole database snapshot. Do they have everything they need to decrypt?",
  "options": [
    {
      "label": "Yes. The key is stored with the data, so the snapshot decrypts itself.",
      "feedback": "Tempting, because storing a key next to data sounds like leaving the key in the lock. But the DEK is itself encrypted (wrapped) by the KEK, and the KEK never leaves the HSM, so the snapshot holds only ciphertext plus a locked key."
    },
    {
      "label": "No. The DEK is wrapped by a KEK that exists only inside the KMS or HSM.",
      "correct": true,
      "feedback": "Right. Unwrapping requires a live, authorized call to the KMS, which a stolen snapshot cannot make. Ciphertext plus a wrapped DEK without the KEK is useless."
    },
    {
      "label": "Only if the snapshot also includes the application servers.",
      "feedback": "Close, but even the app does not hold the KEK. A running compromised app can ask KMS to unwrap DEKs, which is a real threat with a different fix, but the stolen snapshot alone stays unreadable."
    }
  ]
}
\`\`\`

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Envelope encryption, and where the breach boundary falls",
  "reveal": "all",
  "nodes": [
    {
      "id": "app",
      "label": "Application (encrypts and decrypts locally)",
      "kind": "service"
    },
    {
      "id": "ciphertext",
      "label": "Ciphertext (AES-256-GCM under the DEK)",
      "kind": "db"
    },
    {
      "id": "wrapped",
      "label": "Wrapped DEK, one per tenant or per user",
      "kind": "db"
    },
    {
      "id": "kms",
      "label": "KMS or HSM (the root of trust)",
      "kind": "external"
    }
  ],
  "edges": [
    {
      "from": "app",
      "to": "ciphertext",
      "kind": "sync",
      "label": "AES-256-GCM(DEK) on write"
    },
    {
      "from": "app",
      "to": "wrapped",
      "kind": "sync",
      "label": "the DEK is stored beside the data it protects, wrapped by the KEK"
    },
    {
      "from": "app",
      "to": "kms",
      "kind": "sync",
      "label": "unwrap(wrapped DEK): a live, authorized, audited call"
    },
    {
      "from": "kms",
      "to": "app",
      "kind": "feedback",
      "label": "the plaintext DEK, in memory only"
    }
  ],
  "groups": [
    {
      "id": "storage",
      "label": "Storage: everything a stolen snapshot contains",
      "nodes": [
        "ciphertext",
        "wrapped"
      ]
    },
    {
      "id": "hardware",
      "label": "Hardware boundary: the KEK never leaves it",
      "nodes": [
        "kms"
      ]
    }
  ],
  "caption": "A storage breach yields ciphertext plus a wrapped DEK and no KEK, so the snapshot is noise. Read the same picture backwards and it is your erasure story: destroy one per-user DEK and every copy of that user, backups included, becomes unrecoverable."
}
\`\`\`

![Envelope encryption: AES-GCM seals plaintext and nonce with a DEK (producing ciphertext plus an auth tag) while KMS wraps the DEK under a KEK](/images/learn/system-design/aead-envelope-crypto.jpg)

For deeper AEAD mechanics including nonce uniqueness, AES-256-GCM authentication tags, and binding row context via AAD, see [Symmetric Encryption & AEAD](/learn/system-design/applied-cryptography/sd-l12-aead-symmetric).

## Why not just call the KMS on every row

"You do not encrypt terabytes directly with a master key" is the sentence everyone repeats, and it is worth an interview point only if you can say what the alternative costs. Two approximate figures decide it: a cloud KMS charges on the order of 3 cents per 10,000 requests, and a region's KMS request quota is measured in tens of thousands of operations a second shared across every service you run. Treat both as magnitudes rather than quotes, because the digits drift and the ratio does not.

\`\`\`
Direct KMS call per row, at 20,000 reads/sec:
  20,000 x 86,400              = 1.73B KMS requests per day
  1.73B / 10,000 x 0.03 USD    = about 5,200 USD per day, roughly 155,000 USD per month
  20,000 ops/sec               = most of a region's shared KMS budget, spent by one read path
  plus one network round trip on the critical path of every single row read

Envelope, one DEK per tenant, unwrapped once and cached in memory for 5 minutes:
  5,000 tenants every 5 min    = about 1.4M unwraps per day
  1.4M / 10,000 x 0.03 USD     = about 4 USD per day
  the AES-256-GCM itself       = local CPU with AES-NI, gigabytes per second per core, unmetered
\`\`\`

That is more than a thousandfold on the bill, and the bill is the less interesting half. The direct design also puts a network round trip in front of every row and eats a region's key-operation budget for one workload, so it does not merely cost more, it stops working first. That is what the envelope buys: KMS calls scale with the number of *keys* you touch rather than the number of *rows*.

Read the same arithmetic downward and it flips. A service encrypting a few thousand records a day pays cents either way, so it should call the KMS per record and skip the DEK cache entirely, because holding plaintext DEKs in process memory is a genuine exposure (a heap dump, a core file, a debug endpoint) and you should not buy that exposure without a bill that justifies it. The cache TTL is the dial: shorter means more unwraps and a narrower window in which stolen memory is useful.

## The granularity ladder

- **Full-disk / volume encryption** (LUKS, cloud EBS encryption). Protects a physically stolen disk. But a running app and anyone with DB access see full plaintext, so it does nothing against a compromised app or a leaked query result. Zero searchability cost.
- **Database TDE (Transparent Data Encryption).** The DB encrypts files/pages. Same weakness: it is transparent, so a valid connection reads plaintext. Protects backups and stolen data files. Full query/index functionality preserved.
- **Application / field-level encryption.** Your app encrypts specific columns (SSN, card number) before writing, so the DB only ever holds ciphertext. A stolen snapshot **and** a compromised DB both reveal nothing for those fields. The cost is **searchability**: you cannot do \`WHERE ssn = ?\` or range queries on a randomized-encrypted column.
- **Client-side / end-to-end (E2EE).** The client encrypts so the server never sees plaintext at all (Signal, WhatsApp, 1Password). Maximum protection, maximum functional cost: the server cannot search, index, or process the data, and you must solve key distribution and recovery.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "For each threat, pick the weakest encryption tier that actually stops it.",
  "buckets": [
    "Full-disk or TDE is enough",
    "Needs app field-level encryption",
    "Only client-side E2EE stops it"
  ],
  "items": [
    {
      "label": "A drive is pulled out of the datacenter",
      "bucket": "Full-disk or TDE is enough",
      "feedback": "Physical theft of storage is exactly what disk-level encryption exists for."
    },
    {
      "label": "A database backup file leaks from object storage",
      "bucket": "Full-disk or TDE is enough",
      "feedback": "TDE encrypts the data files and backups, so the leaked file is ciphertext."
    },
    {
      "label": "A rogue DBA runs 'SELECT ssn FROM users'",
      "bucket": "Needs app field-level encryption",
      "feedback": "Disk encryption and TDE are transparent: any valid DB connection reads plaintext. Only ciphertext written by the app defeats an insider with query access."
    },
    {
      "label": "An attacker with a live DB connection dumps query results",
      "bucket": "Needs app field-level encryption",
      "feedback": "Same transparency problem: the DB happily decrypts for anyone who can query it, so sensitive columns must arrive already encrypted."
    },
    {
      "label": "A subpoena demands plaintext the server can produce",
      "bucket": "Only client-side E2EE stops it",
      "feedback": "If the server can ever see plaintext, it can be compelled to hand it over. Only client-held keys remove that ability."
    },
    {
      "label": "Your own compromised app server reads what it stored",
      "bucket": "Only client-side E2EE stops it",
      "feedback": "App field-level encryption fails here because the compromised app holds or can request the keys. E2EE keeps plaintext off the server entirely."
    }
  ]
}
\`\`\`

The searchability tradeoff has a nuance: **deterministic** encryption (same plaintext to same ciphertext) allows equality lookups and joins but leaks which rows share a value and enables frequency analysis; **randomized** encryption (fresh nonce each time, the AES-256-**GCM** default) leaks nothing but kills search. Real systems use randomized for most fields and reach for deterministic, blind indexes, or dedicated searchable-encryption schemes only where lookup is required, accepting the leakage.

**Interview nuance:** "crypto-shredding" is how encryption meets **GDPR erasure and retention**. If each user's data is encrypted under a per-user DEK, deleting that one key makes all their data unrecoverable instantly, even copies sitting in backups, replicas, and archives you cannot practically hard-delete. So a per-tenant/per-user key hierarchy is not just breach isolation, it is your "right to be forgotten" mechanism. And remember to encrypt **backups and logs** too; a plaintext backup or a log line full of PII is the most commonly forgotten copy.

**Recap:** use envelope encryption with per-tenant/per-user DEKs wrapped by an HSM-held KEK, pick granularity (disk, TDE, field, E2E) by how much breach exposure and searchability you can trade, and design keys so crypto-shredding gives you instant, backup-proof erasure.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A GDPR erasure request lands. The user's data lives in the primary DB, five replicas, a WAL archive, and 90 days of backups. What is the fastest complete erasure?",
  "options": [
    {
      "label": "Hard-delete the rows everywhere, including restoring and scrubbing each backup.",
      "feedback": "Tempting because it feels thorough, but rewriting immutable backups and archives is slow, error-prone, and often practically impossible. That gap is exactly what crypto-shredding closes."
    },
    {
      "label": "Delete that user's per-user DEK.",
      "correct": true,
      "feedback": "Right. If everything of theirs was encrypted under one per-user DEK, destroying that key renders every copy unreadable at once: replicas, WAL, and backups included. The key hierarchy is the erasure mechanism."
    },
    {
      "label": "Delete the KEK in the KMS.",
      "feedback": "That shreds every user at once, not one. The KEK wraps all the DEKs, so destroying it is a platform-wide data-loss event, which is why erasure keys must be per-user."
    }
  ],
  "reveal": "This is your design write in miniature: choose envelope encryption with per-user DEKs under an HSM-held KEK, push crown-jewel fields to app-level encryption, allow deterministic encryption or blind indexes only where lookup is required and you accept the leakage, and let key deletion carry your erasure story. State each choice and its searchability cost explicitly."
}
\`\`\`
`.trim()

const secretsKmsTeach = `
## Secrets unlock everything else

Secrets (DB passwords, API keys, signing keys, TLS private keys) are the credentials that unlock everything else, so how you store, distribute, and rotate them is a top-tier design problem. The failure everyone starts with is secrets in **env vars, config files, or source control**. Those leak through git history, CI logs, crash dumps, \`/proc\`, and container images, and they cannot be rotated or audited. The first principle is a **dedicated secret store**: HashiCorp Vault, AWS/GCP Secrets Manager, or a cloud KMS.

## KMS vs HSM

A **KMS** is a managed key service with an API for encrypt/decrypt/sign where keys never leave the service. An **HSM** is the tamper-resistant hardware (often **FIPS 140-3 Level 3** certified, the standard that superseded FIPS 140-2, whose certificates move to NIST's historical list in September 2026) that actually holds the root keys; managed KMS is usually HSM-backed. The pattern is a **key hierarchy** with a hardware-backed **root of trust**: the HSM holds the root KEK, which wraps intermediate keys, which wrap DEKs. Nothing sensitive exists in plaintext outside the hardware boundary, and you get a single audited choke point for every key operation.

## Rent or meter: what the dedicated hardware actually costs

"HSM-backed" and "your own HSM" are different purchases, and which one you should want is settled by numbers rather than by how serious the requirement sounds. A dedicated single-tenant HSM rents for roughly 1.50 dollars an hour, and one device is not a deployment: losing the only HSM loses the keys, so availability means at least two per region. A shared managed KMS charges roughly 1 dollar per key-month plus a per-operation fee, on the order of 10 cents per 10,000 asymmetric sign or verify requests. Both figures are approximate and both will drift, so carry the shape rather than the digits: one price is rent, the other is a meter.

\`\`\`
Dedicated HSMs, 2 per region for availability, across 3 regions:
  6 x 1.50 USD/hr x 730 hr          = about 6,600 USD per month, flat
                                      whether you sign once that month or a billion times

Managed KMS asymmetric signing, at 50M signatures per day:
  50M x 30                          = 1.5B signatures per month
  1.5B / 10,000 x 0.10 USD          = about 15,000 USD per month, and every new signature adds to it

Where rent and meter cross:
  6,600 USD / (0.10 USD / 10,000)   = 660M signatures per month, roughly 22M per day
\`\`\`

The crossover is the decision. Below a few million signatures a day the meter is cheaper than the rent, and it also saves you the key ceremony, the officer quorum, the spare device, and the on-call rotation that owns them, which is headcount rather than a line item. Past roughly twenty million a day the rent wins and keeps winning, because rent is flat and a meter is not, so at fifty million signatures a day the dedicated cluster costs under half of the metered one.

Cost is the second reason to own the hardware, though, and it only gets a vote when the first one is silent. A managed KMS is usually HSM-backed and FIPS-validated too, so what a dedicated cluster really buys is **single tenancy and custody**: no other customer's workload shares the device, and nobody operates your root without your officers. When a regulator or a contract names that, the arithmetic above never runs, and you pay the flat rent even in the regions whose volume would never have justified it.

## How a root key is operated: split control and the key ceremony

The hierarchy tells you what the root is for. It does not tell you who is allowed to touch it, and that is a separate design decision with a name. Every key below the root is operated by software: a service calls the KMS, policy says yes, and a DEK is wrapped. Nobody would accept that for the root, because the root's authority is total and any single administrator who can invoke it is a single point of compromise. So the root is put under **split control**, enforced as an **M-of-N quorum**: the HSM is configured so a root operation requires authorization from at least M of N designated key officers, each holding their own credential, and no single officer can act alone. Five officers with a quorum of three is a common shape: it survives two people being unreachable and still needs three to collude.

The session in which those officers gather and perform the operation is a **key ceremony**. It is scripted in advance, run in one room, and recorded, because the whole point is that the event is reviewable afterwards.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "One key ceremony: creating a new root under a 3-of-5 quorum",
  "stages": [
    {
      "label": "Script and schedule",
      "note": "the exact commands are written and reviewed beforehand, because nothing is improvised at the console"
    },
    {
      "label": "Quorum assembles",
      "note": "3 of the 5 key officers attend in person with their own credentials, plus a witness and a scribe"
    },
    {
      "label": "HSM demands M credentials",
      "note": "the device refuses the root operation until 3 distinct officer credentials have authorized it"
    },
    {
      "label": "Root generated in hardware",
      "note": "the new root key material is created inside the HSM and never exists outside it"
    },
    {
      "label": "Root certifies intermediates",
      "note": "the one thing the root is used for, and the last time it is touched for months"
    },
    {
      "label": "Ceremony record signed",
      "note": "attendees, commands, and HSM audit output are signed off, which is the artifact an auditor asks for"
    }
  ],
  "highlight": [
    "HSM demands M credentials"
  ],
  "caption": "Contrast this with everything below the root. An intermediate is rotated by a scheduled job and a DEK is wrapped thousands of times a second, both under automated policy with no human in the loop. The root is the one key whose operation is deliberately slow, human, and plural. That is precisely why the hierarchy exists: keep the root cold and quorum-protected, and do the high-volume work with intermediates that are cheap to rotate."
}
\`\`\`

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Time to rotate the production DB password. The plan: change it in the database, update the secret store, restart services as they notice. Predict what happens.",
  "options": [
    {
      "label": "Nothing dramatic. Clients fail one request, re-fetch the secret, and recover.",
      "feedback": "Tempting, but only true if every client re-fetches on failure and does so instantly. In practice connection pools and cached configs keep presenting the dead credential, and errors pile up until every consumer restarts."
    },
    {
      "label": "An outage window until every consumer catches up",
      "correct": true,
      "feedback": "Right. Every consumer still holding the old password fails, because the old credential dies before all clients switch, so rotation becomes a synchronized-restart event. The fix, coming next, is versioned secrets with an overlap window where old and new both work."
    },
    {
      "label": "The secret store blocks the rotation because consumers are still attached.",
      "feedback": "Secret stores do not track live consumers of a static password; nothing stops you from cutting the credential out from under them."
    }
  ]
}
\`\`\`

## Rotation without downtime

Naive rotation ("change the password, restart everything") causes an outage the moment the old credential dies before every client picks up the new one. The fix is **versioned secrets with a dual-secret (overlap) window**: create version N+1 while N still works, roll consumers over gradually, confirm nothing uses N, then revoke N. For encryption keys, decrypt with old-or-new during the window and re-encrypt lazily. This turns rotation from a risky event into a routine, reversible rollout.

## The "secret zero" problem

If every secret lives in Vault, the app needs a credential to authenticate to Vault, so what protects *that* credential? Bootstrapping trust with a long-lived static token just moves the problem and recreates the thing you were avoiding. The modern answer is **workload identity**: the platform vouches for the workload so no pre-placed secret is needed.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Which bootstrap approaches actually solve secret zero, and which just move it?",
  "buckets": [
    "Recreates secret zero",
    "Solves it with workload identity"
  ],
  "items": [
    {
      "label": "A long-lived Vault token baked into the container image",
      "bucket": "Recreates secret zero",
      "feedback": "Anyone who pulls the image has the token. You have rebuilt a static pre-placed secret, now with wider distribution."
    },
    {
      "label": "A Vault token injected as an env var by the CI pipeline",
      "bucket": "Recreates secret zero",
      "feedback": "Env vars leak through crash dumps, logs, and process inspection, and now CI holds the secret that protects all secrets."
    },
    {
      "label": "The pod's Kubernetes ServiceAccount JWT, verified against the cluster's OIDC issuer",
      "bucket": "Solves it with workload identity",
      "feedback": "The platform itself vouches for the workload with a short-lived signed token; nothing static is ever placed on the box."
    },
    {
      "label": "A SPIFFE/SPIRE SVID attesting the workload's identity",
      "bucket": "Solves it with workload identity",
      "feedback": "Same principle: a cryptographic identity issued by attestation, not a pre-placed credential."
    }
  ]
}
\`\`\`

- On Kubernetes / cloud, the workload gets a **short-lived OIDC/JWT identity token** from the platform (IRSA on EKS, GKE Workload Identity), and the secret store trusts that issuer. No static credential is ever placed on the box.
- **SPIFFE/SPIRE** issues a cryptographic **SVID** (an X.509 cert or JWT) that attests the workload's identity, which Vault or a mesh accepts.

The workload then fetches **dynamic, short-lived secrets**: instead of a shared static DB password, Vault generates a unique DB credential that lives 1 hour and is auto-revoked. A leak is self-limiting, and every credential is traceable to one workload.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Solving secret zero with workload identity",
  "nodes": [
    {
      "id": "platform",
      "label": "Platform (Kubernetes or cloud) as identity issuer",
      "kind": "external"
    },
    {
      "id": "pod",
      "label": "Pod (no static credential is ever written to it)",
      "kind": "service"
    },
    {
      "id": "vault",
      "label": "Vault or secret store (trusts the platform's OIDC issuer)",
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
      "from": "platform",
      "to": "pod",
      "kind": "sync",
      "label": "signs a short-lived OIDC token or SPIFFE SVID"
    },
    {
      "from": "pod",
      "to": "vault",
      "kind": "sync",
      "label": "presents that identity, because it has no pre-placed secret to present instead"
    },
    {
      "from": "vault",
      "to": "pod",
      "kind": "feedback",
      "label": "dynamic DB credential: unique to this pod, TTL 1 hour, auto-revoked"
    },
    {
      "from": "pod",
      "to": "db",
      "kind": "sync",
      "label": "connects with a credential that expires on its own"
    }
  ],
  "stages": [
    {
      "adds": [
        "platform"
      ],
      "note": "Secret zero is the requirement. If every secret lives in Vault, something must authenticate the pod to Vault, and a long-lived static token just recreates the problem you were avoiding. The platform is the only party that already knows which workload is which."
    },
    {
      "adds": [
        "pod"
      ],
      "note": "So the platform signs a short-lived identity for the pod (IRSA on EKS, GKE Workload Identity, or a SPIFFE SVID). Nothing static is written to the box, which removes the file that otherwise leaks through git history, CI logs, crash dumps, and container images."
    },
    {
      "adds": [
        "vault"
      ],
      "note": "Vault verifies the issuer rather than checking a password, so this is the one audited choke point where least-privilege policy decides which secrets this workload may read and every read is logged."
    },
    {
      "adds": [
        "db"
      ],
      "note": "The credential handed back is dynamic: unique to this pod and dead within the hour. That is what makes the blast-radius question answerable, one pod, one hour, one audit trail."
    }
  ],
  "caption": "No static credential ever reaches the pod, so the leak that does happen is bounded by a TTL and traceable to a single workload."
}
\`\`\`

**Interview nuance:** rotation and dynamic secrets are useless without **least-privilege policies and per-access audit logging**. Every secret read should be logged (who, which workload, when) so a leak has a blast-radius answer, and policies should scope each workload to only the secrets it needs. Pair this with **leaked-credential scanning** (pre-commit hooks, GitHub secret scanning) to catch the static keys that inevitably slip through, and auto-revoke on detection.

**Recap:** put secrets in a dedicated store rooted in an HSM-backed KMS, rotate with versioned dual-secret windows so there is no downtime, solve secret zero with platform-issued workload identity that hands out short-lived dynamic secrets, and log every access under least-privilege policies.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An interviewer probes your secrets platform: 'A dynamic DB credential just leaked from one pod. Walk me through the blast radius.' What is the strong answer?",
  "options": [
    {
      "label": "Treat it like any DB password leak: rotate everything and audit every service.",
      "feedback": "Tempting, because that is the right playbook for a shared static password. But it throws away exactly what dynamic secrets bought you: per-workload uniqueness and self-expiry."
    },
    {
      "label": "Bounded and traceable: one pod, one hour, one audit trail",
      "correct": true,
      "feedback": "Right. The credential dies within its 1-hour TTL, it is unique to that one pod, and the per-access audit log pins down exactly what it touched. Short TTL limits the window, per-workload uniqueness limits the scope, and audit logging answers the blast-radius question in minutes. Revoke early and move on."
    },
    {
      "label": "Zero impact: dynamic secrets cannot be abused from outside the cluster.",
      "feedback": "A leaked credential works from wherever the database is reachable until it expires or is revoked. Dynamic secrets shrink the damage window; they do not make leaks harmless."
    }
  ],
  "reveal": "That answer strings the whole lesson together: a dedicated store rooted in an HSM-backed KMS, workload identity instead of secret zero, dynamic short-lived credentials, dual-secret rotation windows, least-privilege policies, and per-access audit. Your design write should walk the same chain and say what breaks if any link is missing."
}
\`\`\`
`.trim()

const ddosRateAbuseTeach = `
## DDoS is at least two problems at two layers

The mistake juniors make is treating "DDoS" as one problem with one fix. It is at least two problems that live at different layers and need different defenses.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A 400 Gbps UDP reflection flood is aimed at your API. You have a well-tuned WAF and generous rate limits at the origin. Are you protected?",
  "options": [
    {
      "label": "Yes. The WAF inspects and drops the malicious traffic before it reaches the app.",
      "feedback": "Tempting, but a WAF works on HTTP requests and this flood never becomes HTTP. It saturates your network pipes upstream of anything you run, so your origin defenses never even see it."
    },
    {
      "label": "No. The flood saturates the pipes upstream of your origin.",
      "correct": true,
      "feedback": "Right, so no origin defense ever runs. Volumetric L3/L4 attacks are won or lost in the network, which is why the answer is anycast plus upstream scrubbing: spread the load across hundreds of edge PoPs and filter it in scrubbing centers before it ever converges on you."
    },
    {
      "label": "Yes, as long as autoscaling adds instances fast enough.",
      "feedback": "More instances do not widen the network links in front of them. And scaling into an attack is its own trap, which this lesson names later: denial of wallet."
    }
  ]
}
\`\`\`

## L3/L4 volumetric attacks

These try to saturate your pipes or your connection tables: UDP reflection/amplification (DNS, NTP, memcached, giving 50x to 50000x amplification), SYN floods, ACK floods. Measured in Gbps and Mpps (millions of packets per second), a large one is hundreds of Gbps to multiple Tbps. You cannot absorb that on your origin. The defense is upstream and distributed: **anycast** advertises the same IP from hundreds of edge PoPs so an attack is split across the whole global network instead of hitting one datacenter, a **CDN/scrubbing center** (Cloudflare, AWS Shield Advanced, Akamai) filters malformed and reflected packets before they reach you, and for on-prem you can use **BGP flowspec** or a scrubbing provider to divert and clean traffic. SYN floods are handled with SYN cookies so no state is allocated until the handshake completes.

## L7 application floods

The sneaky ones: valid-looking HTTP requests that each cost you a database query or an expensive render. A few thousand well-chosen requests per second to a search endpoint can take you down while looking like normal traffic at the network layer. Here you need a **WAF** (rule and signature matching, OWASP core ruleset), **behavioral rate limits** per identity, IP reputation and ASN blocking, and a **graduated challenge**: suspicious clients get a JS challenge or a managed CAPTCHA, and truly abusive ones get proof-of-work (make the client burn CPU before you spend a query). The graduated response matters because you do not want to CAPTCHA your real users.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Sort each defense by the attack layer it actually addresses.",
  "buckets": [
    "L3/L4 volumetric flood",
    "L7 application flood"
  ],
  "items": [
    {
      "label": "Anycast spreading one IP across hundreds of PoPs",
      "bucket": "L3/L4 volumetric flood",
      "feedback": "Anycast dilutes raw packet volume across the globe; it does nothing about requests that are cheap to deliver but expensive to serve."
    },
    {
      "label": "SYN cookies",
      "bucket": "L3/L4 volumetric flood",
      "feedback": "SYN cookies stop connection-table exhaustion during SYN floods, a transport-layer problem."
    },
    {
      "label": "WAF with the OWASP core ruleset",
      "bucket": "L7 application flood",
      "feedback": "A WAF reads HTTP, so it only helps once traffic is well-formed enough to parse."
    },
    {
      "label": "Graduated JS challenge, then CAPTCHA, then proof-of-work",
      "bucket": "L7 application flood",
      "feedback": "Challenges make each request cost the client something, which matters when single requests are cheap for the attacker and expensive for you."
    },
    {
      "label": "BGP flowspec diversion to a scrubbing center",
      "bucket": "L3/L4 volumetric flood",
      "feedback": "Diverting and cleaning traffic upstream is how on-prem networks survive floods bigger than their own pipes."
    },
    {
      "label": "Behavioral rate limits per API key and per user",
      "bucket": "L7 application flood",
      "feedback": "Per-identity limits catch valid-looking requests arriving faster than any human would send them."
    }
  ]
}
\`\`\`

## Rate-limiting algorithms

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Algorithm",
    "How it counts",
    "What it does with a burst",
    "Cost"
  ],
  "rows": [
    [
      "Token bucket",
      "Refills R tokens per second into a bucket of capacity B",
      "Allows a burst up to B, then smooths to R",
      "One counter per identity; the usual default"
    ],
    [
      "Sliding window",
      "Counts the requests in the trailing T seconds",
      "Holds the cap exactly, wherever the burst lands",
      "Accurate, but more memory per identity"
    ],
    [
      "Fixed window",
      "Counts per calendar minute",
      "Admits about 2x the limit across a window boundary",
      "Cheapest"
    ]
  ],
  "highlightCols": [
    "What it does with a burst"
  ],
  "caption": "Counters live in Redis behind atomic Lua scripts, so a check is one round trip. The fixed-window boundary leak in the third row is what the simulation below makes visible."
}
\`\`\`

Token bucket is the usual default (bursty but bounded). Apply limits on multiple **dimensions**: per API key, per user, per IP, per endpoint, and offer **tiered quotas** (free 100 req/min, pro 10k req/min). Store counters in Redis with atomic Lua scripts so the check is one round trip.

\`\`\`cswidget
{
  "type": "rate-limiter",
  "title": "Attack wave at the window boundary",
  "predictPrompt": {
    "question": "Baseline traffic stays under the limit of 10 per 10-tick window. Then an L7 attack wave of 24 requests slams ticks 28 to 32, straddling the tick-30 window boundary. How many requests can the fixed-window limiter admit in a single 10-tick span?",
    "options": [
      "10, the limit always holds",
      "About 19, nearly double the limit",
      "All 24 attack requests get through",
      "0, the wave is rejected outright"
    ]
  },
  "workedExample": "At the initial settings the limiter is fixed window with the attack wave off: 30 legitimate requests spread over 60 ticks never exceed 10 in any 10-tick window, so all 30 are admitted and the worst trailing window holds exactly 10. Toggle the attack wave and 24 flood requests pile onto ticks 28 to 32, straddling the tick-30 boundary: fixed window admits 19 requests in a single trailing 10-tick span, nearly 2x the limit of 10, because the counter resets at tick 30 and each side of the boundary gets a fresh budget. Switch to sliding window and the worst span holds at exactly 10, shedding 20 of the 54 requests instead of fixed window's 12.",
  "algorithms": [
    "fixed-window",
    "sliding-window"
  ],
  "limit": 10,
  "windowSize": 10,
  "seed": "flood-wave",
  "requests": 30,
  "horizon": 60,
  "burstAt": 30,
  "burstSize": 24,
  "caption": "A scaled-down L7 flood against a behavioral per-identity limit. Fixed window is cheap but leaks about 2x through a window boundary; a sliding window holds the cap and the excess is shed with 429s before it costs you a database query."
}
\`\`\`

## Fail-open vs fail-closed

If your Redis limiter store is down, do you allow all traffic (fail-open, availability first, risk letting an attack through) or block all traffic (fail-closed, safety first, risk a self-inflicted outage from a Redis blip)? For a general public API you usually fail-open with a conservative local fallback limit so a limiter outage does not become a total outage; for a login or payment endpoint you fail-closed because letting abuse through is worse.

**Interview nuance:** name **economic denial-of-service (denial of wallet)**. If your response to load is to autoscale, an attacker who cannot take you down can still make you spend: they drive traffic, you scale to 500 instances, and the bill (or your serverless invocation count) explodes. Cap autoscaling, put a cache/CDN in front to shed load cheaply, and set billing alarms.

**Recap:** split defenses into L3/L4 volumetric (anycast, CDN/scrubbing, SYN cookies, BGP) and L7 application (WAF, behavioral limits, graduated challenges); rate-limit with token bucket on multiple dimensions and tiered quotas in Redis; return 429 with Retry-After; decide fail-open vs fail-closed per endpoint; and cap autoscaling so you do not denial-of-wallet yourself.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your API sits behind a big CDN with anycast, a WAF, and aggressive autoscaling. An attacker concedes they cannot take you down. Is the design finished?",
  "options": [
    {
      "label": "Yes. Availability is protected at both layers, which is the goal of DDoS defense.",
      "feedback": "Tempting, because the availability story really is solid. But an attacker who cannot cause an outage can still make you pay for one: drive load, watch you autoscale, and let the invoice do the damage."
    },
    {
      "label": "No. Uncapped autoscaling turns the attack into denial of wallet.",
      "correct": true,
      "feedback": "Right. Economic denial of service is the attack that survives good availability engineering: they drive load, you scale, and the invoice does the damage. Cap the autoscaler, shed load cheaply at the CDN so a flood hits edge capacity rather than your origin, and set billing alarms."
    },
    {
      "label": "No. You still need to fail-closed everywhere so no attack traffic ever gets through.",
      "feedback": "Fail-closed everywhere is a self-inflicted outage waiting for a Redis blip. The lesson's answer is per-endpoint judgment: fail-open with a local fallback for public reads, fail-closed for login and payments."
    }
  ],
  "reveal": "The design write wants the full split: name the layer (L3/L4 vs L7), pick the matching defense, choose token bucket with limits on multiple dimensions and tiered quotas, decide fail-open vs fail-closed per endpoint, and close with the denial-of-wallet cap. Interviewers listen for that last part because juniors stop at 'we autoscale'."
}
\`\`\`
`.trim()

const botFraudAtoTeach = `
## Intent hiding inside legitimate-looking traffic

DDoS is about volume. This lesson is about **intent hiding inside legitimate-looking traffic**: an attacker doing exactly what a real user does, just automated and at scale. Rate limits alone will not catch it because each individual request looks fine.

## Credential stuffing and account takeover

Attackers take username/password pairs leaked from other breaches (billions are public) and replay them against your login, because people reuse passwords. A few percent succeed. Defenses stack:

- **Breached-password checks** at login and signup (check against a corpus like Have I Been Pwned's k-anonymity API) so a known-leaked password is rejected or force-reset.
- **MFA**, ideally phishing-resistant (WebAuthn/passkeys, TOTP over SMS). This is the single highest-leverage control against ATO.
- **Velocity and impossible-travel checks.** Track login attempts per account, per IP, and per device. "Failed logins across 5000 accounts from one IP in a minute" is stuffing. "Login from New York, then London 20 minutes later" is impossible travel and a hijack signal.

## Bot management, Sybil, and card testing

**Bot management** is detecting automation itself. Signals: **device fingerprinting** (a TLS handshake fingerprint, JA3, which hashes the exact set and order of options a client offers when it opens a connection, so one bot toolkit looks identical across every IP address it rents, plus browser and header entropy and canvas fingerprint), **behavioral signals** (mouse movement, typing cadence, time-on-form, since bots fill a form in 50 ms), and **invisible challenges** that run before you ever show a CAPTCHA. These feed a **risk score**, not a binary verdict.

**Fake-account / Sybil defense.** One attacker creating thousands of accounts to farm signup bonuses, post spam, or launder fraud. You cannot stop account creation, so you raise its cost and reduce its value: **phone/email verification** (a phone number costs more to acquire than an email), **per-identity and per-device velocity limits** (N accounts per device per day), **reputation and aging** (new accounts have limited privileges until they build trust), and rejecting disposable-email and VOIP-number ranges.

**Card testing** on checkout: fraudsters validate stolen card numbers by running many tiny authorizations. Defend with velocity limits counted per card, per issuing bank (the BIN, the leading six to eight digits that say which bank issued the card, so a whole batch of stolen numbers from one bank is throttled together), and per device, plus 3-D Secure step-up and blocking the classic "many $1 auths, high decline rate" pattern.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Match each traffic pattern to the abuse it signals.",
  "buckets": [
    "Credential stuffing / ATO",
    "Sybil / fake accounts",
    "Card testing"
  ],
  "items": [
    {
      "label": "Failed logins across 5000 different accounts from one IP in a minute",
      "bucket": "Credential stuffing / ATO",
      "feedback": "One source replaying leaked username/password pairs across many accounts is the stuffing signature."
    },
    {
      "label": "Login from New York, then London 20 minutes later",
      "bucket": "Credential stuffing / ATO",
      "feedback": "Impossible travel: the account is probably being driven by a hijacker, not its owner."
    },
    {
      "label": "Hundreds of signups from one device fingerprint chasing a referral bonus",
      "bucket": "Sybil / fake accounts",
      "feedback": "One attacker, many identities. Per-device velocity limits and phone verification raise the cost of each fake."
    },
    {
      "label": "A wave of disposable-email accounts that post spam on day one",
      "bucket": "Sybil / fake accounts",
      "feedback": "New, unaged, throwaway identities acting at scale is the fake-account pattern; reputation and account aging limit their value."
    },
    {
      "label": "Many tiny authorizations on different cards with a high decline rate",
      "bucket": "Card testing",
      "feedback": "Fraudsters validating stolen numbers make many small auths and eat the declines. Velocity limits per card and BIN plus 3-D Secure step-up break it."
    }
  ]
}
\`\`\`

## Graduated, risk-based response

The unifying idea is that every event gets a risk score from a pipeline of **features + rules + ML**. Low risk passes silently. Medium risk triggers **step-up auth** (MFA challenge, email verification, 3DS). High risk gets blocked or sent to a **manual-review queue**. Make every action **auditable and reversible** (you will have false positives and must be able to unblock a real user fast) and build a **feedback loop** so confirmed fraud and confirmed false positives retrain the model.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Team A hard-blocks every signup and login their model scores above low risk. Team B sends that ambiguous middle a step-up challenge instead. Six months later, what do you expect?",
  "options": [
    {
      "label": "Team A has less fraud and roughly the same signups, since real users rarely look suspicious.",
      "feedback": "Tempting, but real users trip risk signals constantly: VPNs, shared devices, travel, privacy browsers. Hard-blocking the ambiguous middle blocks them too."
    },
    {
      "label": "Team A killed conversion; Team B caught comparable fraud",
      "correct": true,
      "feedback": "Right. Team A also drowned support in false-positive tickets, and Team B got its result with a fraction of that damage, because the ambiguous middle is mostly legitimate. Step-up friction lets real users through with one extra step while still stopping automation, which is why the metric is fraud caught per unit of legitimate-user friction."
    },
    {
      "label": "Team B gets overrun, because challenged bots simply solve the challenge and continue.",
      "feedback": "Some do, which is why challenges are one rung on a ladder that ends in hard blocks and manual review for high-confidence abuse. But treating every medium score as high-confidence abuse is the costlier error."
    }
  ]
}
\`\`\`

**Interview nuance:** the tradeoff to name explicitly is **friction versus conversion**. A hard block on anything suspicious kills signups and revenue and generates support tickets from real users. The senior move is graduated friction: invisible checks for the 95% who are clearly fine, a light challenge for the ambiguous middle, hard action only for high-confidence abuse. State the metric: you are optimizing fraud caught per unit of legitimate-user friction, not fraud caught in isolation.

Run that metric once and the gap is not a matter of taste. Say 100,000 signups a day, 3 percent of them fraudulent, and a model that puts 12 percent of all sessions (12,000) in the ambiguous middle band, which is where 2,400 of the 3,000 fraudulent signups land alongside 9,600 real people:

\`\`\`
Hard-block the whole band:  2,400 fraud stopped, 9,600 real signups lost
                            = 0.25 fraud stopped per real signup lost

Challenge the whole band:   85% of the 9,600 real users finish the challenge  -> 1,440 lost
                            5% of the 2,400 bots finish it                    -> 2,280 stopped
                            = 1.58 fraud stopped per real signup lost
\`\`\`

The challenge stops 95 percent as much fraud (2,280 against 2,400) while costing 15 percent as many real signups (1,440 against 9,600), which is a 6x better number on the metric you just named. Notice the honest part: 120 bots got through. Graduated friction is not the strongest filter available, it is the one whose collateral damage is small enough to leave on by default, with hard blocks and manual review kept for the high-confidence tail.

## When the abuse is a race: admission control at the edge

Everything above assumes you have time to score a session before it does damage. Some abuse denies you that time. A limited-inventory drop (concert tickets, a sneaker release, a vaccine slot) is a race in which the entire contest is decided in the first few seconds, and a bot's advantage there is not volume, it is latency: it submits in 40 ms while a human is still reading the page. Scoring that never gets to run is not a defense.

The control that changes the shape of the problem is a **virtual waiting room**, an admission queue at the edge (Queue-it and similar vendors sell one; a homegrown one is a signed-token queue in front of your CDN origin). Every arriving session is parked in the queue and released to the buy flow at a rate you choose. Walk one on-sale both ways and the difference is not marginal.

\`\`\`cswidget
{
  "type": "steps",
  "title": "One on-sale, with and without an admission queue",
  "frames": [
    {
      "note": "10:00:00 exactly. 20k tickets, 200k real fans, and 50k automated sessions all arrive in the same second. Checkout can hold about 2k concurrent sessions. Nothing is admitting or ordering anyone.",
      "rows": [
        {
          "label": "arrivals at t=0",
          "cells": [
            {
              "text": "200k fans + 50k bot sessions"
            }
          ]
        },
        {
          "label": "checkout capacity",
          "cells": [
            {
              "text": "~2k concurrent sessions"
            }
          ]
        },
        {
          "label": "admission rule",
          "cells": [
            {
              "text": "first request served wins",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "A bot posts to the buy endpoint about 40 ms after the clock flips. A human has to see the page render, read it, and click, which is several seconds at best.",
      "predict": {
        "question": "Bots are 20 percent of sessions but submit 100x faster. With no admission control, how much of the 20k inventory do they hold at t=9s?",
        "options": [
          "Roughly 20 percent, in proportion to their share of sessions",
          "Nearly all of it: when the only rule is who arrives first, the fastest client takes every contested seat",
          "None: the site is overloaded, so every request fails equally"
        ]
      },
      "rows": [
        {
          "label": "bot session",
          "cells": [
            {
              "text": "POST /buy at t+40ms",
              "state": "active"
            },
            {
              "text": "seat held"
            }
          ]
        },
        {
          "label": "fan session",
          "cells": [
            {
              "text": "POST /buy at t+6s"
            },
            {
              "text": "sold out",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "inventory",
          "cells": [
            {
              "text": "20k gone by t+9s",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "risk scoring",
          "cells": [
            {
              "text": "never got to run",
              "state": "dropped"
            }
          ]
        }
      ]
    },
    {
      "note": "Now put the queue in front. Every session hits the edge and is parked with a position. The buy flow is not merely slow to reach, it is unreachable without a release token, so arriving 40 ms early buys a slightly better position and nothing else.",
      "rows": [
        {
          "label": "edge queue",
          "cells": [
            {
              "text": "250k sessions holding position",
              "state": "new"
            }
          ]
        },
        {
          "label": "buy flow",
          "cells": [
            {
              "text": "rejects anyone without a token",
              "state": "active"
            }
          ]
        },
        {
          "label": "release rate",
          "cells": [
            {
              "text": "1.5k sessions per minute",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "The position is a signed token bound to the session, so it cannot be minted or edited. Opening 500 tabs still costs 500 positions from one device, which is now 500 linked entries rather than 500 anonymous racers.",
      "rows": [
        {
          "label": "queue token",
          "cells": [
            {
              "text": "signed: position, issued_at, sid",
              "state": "new"
            }
          ]
        },
        {
          "label": "forged position",
          "cells": [
            {
              "text": "signature check fails",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "500 tabs, one device",
          "cells": [
            {
              "text": "500 positions, all linked",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "The second thing the queue buys is the one people miss. A session now waits minutes between arriving and being able to spend, and that wait is exactly the window in which fingerprinting and behavioral scoring have time to reach a verdict.",
      "rows": [
        {
          "label": "while waiting",
          "cells": [
            {
              "text": "session is fingerprinted, scored",
              "state": "new"
            }
          ]
        },
        {
          "label": "high-risk session",
          "cells": [
            {
              "text": "released slower or shadow-queued",
              "state": "active"
            }
          ]
        },
        {
          "label": "checkout load",
          "cells": [
            {
              "text": "1.5k/min, a number you chose",
              "state": "new"
            }
          ]
        },
        {
          "label": "fastest bot wins",
          "cells": [
            {
              "text": "no longer a strategy",
              "state": "dropped"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Two effects, and name both. Controlled release turns an unbounded arrival spike into a throughput you picked, and the wait inserts time between arrival and purchase, which is the only reason scoring gets to happen before inventory is spent. The costs are real too: every fan waits, the queue itself has to survive the spike the origin was going to receive, and the release rate becomes a business decision about how fast the inventory drains."
}
\`\`\`

**Recap:** layer breached-password checks, MFA, and velocity/impossible-travel against credential stuffing and ATO; use fingerprinting, behavioral signals, and invisible challenges for bots; raise cost and lower value (phone verification, per-device limits, reputation) against Sybil/fake accounts; score every event with features+rules+ML and respond with graduated, auditable, reversible step-up friction instead of blunt blocks; and when the abuse is a race for limited inventory, put a signed-token admission queue in front so releases happen at a rate you choose and scoring has time to run.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "You get one control to cut account takeover the most before your design review. Which do you pick?",
  "options": [
    {
      "label": "CAPTCHA on every login",
      "feedback": "Tempting and common, but it taxes every real user on every login, and stuffing operations farm CAPTCHAs out cheaply. It is one rung of graduated friction, not the backbone."
    },
    {
      "label": "Phishing-resistant MFA such as passkeys",
      "correct": true,
      "feedback": "Right. MFA is the single highest-leverage ATO control: a replayed breach password stops working without the second factor, and WebAuthn passkeys resist phishing too."
    },
    {
      "label": "Blocklists of known bad IPs",
      "feedback": "Attackers rotate through residential proxies faster than lists update. IP reputation is a useful feature in the risk score, not a control that stands alone."
    }
  ],
  "reveal": "Now stack the rest for the design write: breached-password checks, velocity and impossible-travel signals, and device fingerprinting feed a features-plus-rules-plus-ML risk score, and the response is graduated, auditable, and reversible. Say the tradeoff out loud: you optimize fraud caught per unit of legitimate-user friction, not fraud caught in isolation."
}
\`\`\`
`.trim()

const threatModelingZerotrustTeach = `
## Threat modeling and zero-trust are complementary

The two skills here are complementary: **threat modeling** is how you reason about attackers before you build, and **zero-trust** is the architecture you arrive at when you take the conclusions seriously.

## Threat modeling with STRIDE

You draw a **data-flow diagram** with **trust boundaries** (where data crosses from less-trusted to more-trusted, for example browser to API, API to database, your service to a third-party processor), then walk each element and each boundary crossing against the STRIDE categories:

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "STRIDE category",
    "The threat",
    "The defense property it demands"
  ],
  "rows": [
    [
      "S: Spoofing",
      "Pretending to be another identity",
      "Authentication, and binding the token to its holder"
    ],
    [
      "T: Tampering",
      "Modifying data or code, in transit or at rest",
      "Integrity: signing, hashes, TLS"
    ],
    [
      "R: Repudiation",
      "Denying an action you took",
      "Audit logging and non-repudiation"
    ],
    [
      "I: Information disclosure",
      "Leaking data to someone who should not see it",
      "Encryption and access control"
    ],
    [
      "D: Denial of service",
      "Degrading availability",
      "Rate limits, quotas, redundancy"
    ],
    [
      "E: Elevation of privilege",
      "Gaining rights you should not have",
      "Authorization and least privilege"
    ]
  ],
  "highlightCols": [
    "The defense property it demands"
  ],
  "caption": "Walk every element and every trust-boundary crossing of the data-flow diagram against all six. The third column is why the exercise surfaces gaps systematically instead of relying on whoever remembers to think about security."
}
\`\`\`

Each STRIDE category maps to a defense property, so the exercise systematically surfaces gaps instead of relying on whoever remembers to think about security. You prioritize the resulting threats (likelihood x impact, or DREAD, which scores each threat on damage, reproducibility, exploitability, affected users, and discoverability) and only mitigate what matters.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You are walking a data-flow diagram. Classify each threat by its STRIDE category, which tells you the defense it demands.",
  "buckets": [
    "Spoofing (authentication)",
    "Tampering (integrity)",
    "Elevation of privilege (authorization)"
  ],
  "items": [
    {
      "label": "A client replays another user's session token",
      "bucket": "Spoofing (authentication)",
      "feedback": "Pretending to be a different identity is spoofing; the mapped defense is stronger authentication and token binding."
    },
    {
      "label": "A price field is modified between the cart service and checkout",
      "bucket": "Tampering (integrity)",
      "feedback": "Data changed in transit is tampering; the answer is TLS on the hop plus signing or hashing the payload."
    },
    {
      "label": "A regular user calls an admin-only endpoint and it works",
      "bucket": "Elevation of privilege (authorization)",
      "feedback": "Gaining rights you should not have is elevation; the defense is authorization checks and least privilege on every path."
    },
    {
      "label": "A service presents a forged internal identity certificate",
      "bucket": "Spoofing (authentication)",
      "feedback": "Workload impersonation is spoofing at a service boundary, which is exactly what CA-verified mTLS identities prevent."
    },
    {
      "label": "An attacker edits a stored invoice record they were only meant to read",
      "bucket": "Tampering (integrity)",
      "feedback": "Modification at rest is still tampering; integrity controls like signatures and append-only audit records catch it."
    }
  ]
}
\`\`\`

## Secure-design principles

The principles you apply to the mitigations: **least privilege** (each component gets the minimum access it needs), **defense in depth** (layered controls so one failure is not fatal), **fail secure** (on error, deny rather than allow), **complete mediation** (check authorization on every access, not once at the start), **secure defaults** (safe out of the box, opt into risk), and **assume breach** (design as if the attacker is already inside).

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An employee laptop connects through the corporate VPN and then gets phished. In the classic perimeter model, what can the attacker now reach?",
  "options": [
    {
      "label": "Just that laptop and the handful of internal apps the employee uses.",
      "feedback": "Tempting, because that is what the model promises on paper. But the perimeter model authenticates once at the edge and then trusts network location, so nothing re-checks the attacker on the inside."
    },
    {
      "label": "Essentially the whole internal network, by moving laterally from the laptop",
      "correct": true,
      "feedback": "Right. Hard perimeter, soft interior: once inside, traffic is implicitly trusted, so one phished laptop becomes a beachhead and the blast radius is the entire flat network."
    },
    {
      "label": "Nothing extra: the firewall still filters everything the laptop sends.",
      "feedback": "The firewall guards the boundary between inside and outside. The laptop is already inside, which is precisely the case perimeter defenses do not cover."
    }
  ]
}
\`\`\`

## Zero-trust

The old model was a hard perimeter with a soft interior: get past the VPN/firewall and the internal network trusts you. That fails because one phished laptop or one compromised service inside the perimeter can then talk freely to everything (**lateral movement**), and the blast radius is the whole network. Zero-trust, popularized by Google's **BeyondCorp**, flips it: **never trust, always verify**. There is no privileged network location. Every request, including internal east-west service-to-service traffic, is authenticated and authorized on its own merits.

Concretely for microservices: give every workload a cryptographic **identity** (**SPIFFE/SPIRE**, or cloud IAM roles), and enforce **mTLS** for all service-to-service calls via a **service mesh** (Istio, Linkerd, Consul) so both sides prove who they are and traffic is encrypted and its identity is verified. Replace the VPN with an **identity-aware proxy** (BeyondCorp-style, or Cloudflare Access / Google IAP) that authenticates the user and device on every request to internal apps. Add **micro-segmentation**: default-deny network policy so service A can reach only the specific services it needs, not the whole subnet.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Zero-trust redesign: verify every hop, contain the blast radius",
  "nodes": [
    {
      "id": "laptop",
      "label": "Phished laptop",
      "kind": "client"
    },
    {
      "id": "iap",
      "label": "Identity-aware proxy",
      "kind": "lb"
    },
    {
      "id": "svc_a",
      "label": "Service A",
      "kind": "service"
    },
    {
      "id": "svc_b",
      "label": "Service B",
      "kind": "service"
    },
    {
      "id": "payments_db",
      "label": "Payments DB",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "laptop",
      "to": "iap",
      "kind": "sync",
      "label": "user + device verified per request"
    },
    {
      "from": "iap",
      "to": "svc_a",
      "kind": "sync",
      "label": "authorized request"
    },
    {
      "from": "svc_a",
      "to": "svc_b",
      "kind": "sync",
      "label": "mTLS + workload identity"
    },
    {
      "from": "svc_b",
      "to": "payments_db",
      "kind": "sync",
      "label": "only allowed path (default-deny)"
    }
  ],
  "stages": [
    {
      "adds": [
        "laptop"
      ],
      "note": "Start with the perimeter model's failure: one phished laptop behind the VPN was implicitly trusted, so lateral movement reached the whole flat network."
    },
    {
      "adds": [
        "iap"
      ],
      "note": "Never trust, always verify: an identity-aware proxy (BeyondCorp-style, Cloudflare Access or Google IAP) replaces the VPN and authenticates the user and device on every request. No privileged network location."
    },
    {
      "adds": [
        "svc_a",
        "svc_b"
      ],
      "note": "Every workload gets a cryptographic identity (SPIFFE/SPIRE) and all east-west calls run over mTLS via the service mesh, so both sides prove who they are on every hop."
    },
    {
      "adds": [
        "payments_db"
      ],
      "note": "Micro-segmentation: default-deny policy means Service B alone reaches the payments database. A compromised Service A holds a narrow identity and every call it tries is authenticated and logged, so lateral movement is slow, loud, and bounded."
    }
  ],
  "caption": "In the old flat network the phished laptop reached everything; here every hop re-verifies identity, so the blast radius stays contained."
}
\`\`\`

The payoff is **blast-radius containment**. If one service is compromised, it holds a narrowly scoped identity, can reach only its explicit dependencies, and every call it tries is authenticated and logged, so lateral movement is slow, loud, and bounded instead of instant and silent.

## The mesh has two enforcement modes, and one of them is an instrument

Turning on mTLS is not a single switch. A service mesh sets an enforcement mode per destination, and it has two settings worth knowing by name. **Strict** means the destination's sidecar refuses any inbound connection that is not mutually authenticated. **Permissive** means the same sidecar accepts both plaintext and mTLS on the same port, and tags every connection in its telemetry with which of the two it was, plus the peer's workload identity when there is one.

That second mode is easy to read as a weaker posture you settle for. It is better understood as a measuring device. While it is on, the mesh reports, for every source and destination pair carrying real production traffic, whether that call is already mutually authenticated. Look at what a single destination's telemetry says after a week in permissive mode.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Inbound caller of payments-api",
    "What permissive mode does and reports",
    "What strict mode would have done"
  ],
  "rows": [
    [
      "checkout-svc, sidecar injected",
      "Accepted. Tagged mTLS, peer identity spiffe://prod/ns/shop/sa/checkout-svc",
      "Accepted, identically"
    ],
    [
      "search-svc, sidecar injected last month",
      "Accepted. Tagged mTLS, peer identity resolved",
      "Accepted, identically"
    ],
    [
      "settlement-batch, a VM outside the mesh",
      "Accepted. Tagged PLAINTEXT, no peer identity, and now it is on the list",
      "Connection refused. The nightly settlement job fails, and nobody predicted it because this caller appears in no architecture diagram"
    ],
    [
      "an unowned cron job on a build host",
      "Accepted. Tagged PLAINTEXT, and its existence is now a fact rather than a rumor",
      "Connection refused, and you find out what it did from whoever complains"
    ]
  ],
  "highlightCols": [
    "What permissive mode does and reports"
  ],
  "caption": "The plaintext rows are the point. They exist in production either way; permissive mode is what makes them visible before they become an outage, because a caller has to be accepted in order to be observed. The real call graph, as opposed to the documented one, is a byproduct of running this mode under live traffic. The price is honest too: while a destination is permissive, an unauthenticated caller is still getting in, so this mode buys information by deferring enforcement."
}
\`\`\`

**Interview nuance:** the classic wrong turn is **bolting security on at the end** ("we will add auth before launch"). Threat modeling is valuable precisely because it is done at design time, when changing a trust boundary is a diagram edit rather than a rewrite. And the classic zero-trust misconception is that it is a product you buy; it is an architecture principle (verify every request, no implicit network trust) that mTLS, identity-aware proxies, and micro-segmentation implement.

**Recap:** STRIDE walks a data-flow diagram's trust boundaries to surface spoofing/tampering/repudiation/info-disclosure/DoS/elevation threats, each mapping to a defense; apply least privilege, defense in depth, fail secure, complete mediation, secure defaults, and assume-breach; and implement zero-trust (never trust, always verify) with workload identity, mTLS via a service mesh, identity-aware proxies replacing VPNs, and micro-segmentation to contain lateral movement and blast radius.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Last pass before your design write: which model does each statement describe?",
  "buckets": [
    "Perimeter model",
    "Zero-trust"
  ],
  "items": [
    {
      "label": "Trust derives from network location: inside means trusted",
      "bucket": "Perimeter model",
      "feedback": "That implicit trust is the core failure: it makes lateral movement free."
    },
    {
      "label": "Every east-west call presents a verified workload identity over mTLS",
      "bucket": "Zero-trust",
      "feedback": "Never trust, always verify, applied to service-to-service traffic via SPIFFE identities and a mesh."
    },
    {
      "label": "A VPN login grants broad reach to internal apps",
      "bucket": "Perimeter model",
      "feedback": "One credential at the edge unlocking everything inside is the pattern identity-aware proxies replace."
    },
    {
      "label": "Default-deny networking: each service reaches only its explicit dependencies",
      "bucket": "Zero-trust",
      "feedback": "Micro-segmentation is least privilege at the network layer, so a compromised service cannot scan the subnet."
    },
    {
      "label": "A single compromised host makes lateral movement fast and silent",
      "bucket": "Perimeter model",
      "feedback": "With no internal verification, nothing slows the attacker down or logs their movement."
    },
    {
      "label": "A compromised service stays bounded, and every call it attempts is authenticated and logged",
      "bucket": "Zero-trust",
      "feedback": "Blast-radius containment: movement becomes slow, loud, and bounded."
    }
  ],
  "reveal": "In the design write, do these in order: draw the data-flow diagram, mark the trust boundaries, run STRIDE at each crossing, then justify the zero-trust controls (workload identity, mTLS, identity-aware proxy, micro-segmentation) as mitigations for the threats you found. And dodge the two trap answers: security bolted on at the end, and zero-trust as a product you buy."
}
\`\`\`
`.trim()

const complianceFrameworksTeach = `
## Every framework is a list of architectural constraints

Compliance frameworks feel like legal noise until you realize each one is really a list of architectural constraints. The senior move is to map every framework to the concrete controls it forces, then notice how much they overlap so you build one control set that satisfies several regimes.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Framework",
    "What it protects",
    "Core demand on your architecture"
  ],
  "rows": [
    [
      "GDPR and CCPA",
      "EU and California personal data",
      "Data-subject rights (access, erasure, portability), a lawful basis, and residency"
    ],
    [
      "SOC 2",
      "Customer trust",
      "Trust Services Criteria, with controls that demonstrably operate over a period and leave evidence"
    ],
    [
      "HIPAA",
      "US health data (PHI)",
      "Safeguards for PHI, a signed BAA with every processor that touches it, and audit controls"
    ],
    [
      "PCI-DSS",
      "Cardholder data",
      "Isolate and encrypt the PAN, segment the network, and reduce scope"
    ],
    [
      "PSD2",
      "EU payment initiation",
      "Strong Customer Authentication (SCA) on EU payments: two of knowledge, possession, and inherence, satisfied in practice by 3-D Secure"
    ]
  ],
  "highlightCols": [
    "Core demand on your architecture"
  ],
  "caption": "Read the third column as a build list. The shared baseline (TLS, KMS-managed encryption at rest, least-privilege access, central logging, tested backups, vendor and change management) satisfies most of all five, and then each framework layers one non-negotiable on top. Note that PSD2's demand is the only one that reaches into a user-facing flow rather than into storage or process: it changes what checkout does, not merely how the data behind it is held."
}
\`\`\`

PSD2 is the European payment-services regulation, and the row above is the part of it that shows up in an architecture. **Strong Customer Authentication** requires an EU payment to be authenticated with two independent factors drawn from three categories: knowledge (a password or PIN), possession (a phone or a card), and inherence (a fingerprint or a face). That is the same factor taxonomy as MFA, applied to the payment rather than to the login, which is why a valid session is not sufficient: the transaction itself has to be authenticated. In practice card payments satisfy it through **3-D Secure**, the step in checkout that hands the shopper to their bank to confirm the specific amount and merchant before the authorization completes. Exemptions exist (low-value transactions, merchants the customer has allowlisted, low-risk transactions under a provider's fraud rate) so the design question is where the SCA step-up sits in the checkout flow and which payments skip it, not whether to authenticate at all.

## The shared baseline

Encryption in transit (TLS 1.2+) and at rest (AES-256 with KMS-managed keys), least-privilege access control (RBAC/ABAC with MFA), centralized logging and monitoring, tested backups and DR, vendor/processor management, and change management show up in every one of the data-protection regimes above. Build those once and you have cleared most of the surface area. Then you layer the framework-specific non-negotiables: GDPR needs a lawful basis and honored data-subject rights; HIPAA needs a signed BAA (Business Associate Agreement) with every subprocessor that touches PHI; PCI needs network segmentation isolating the cardholder data environment; SOC 2 needs the controls to demonstrably operate over a period, not just exist on audit day; PSD2 needs an SCA step-up wired into the EU payment flow itself.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Your EU users live in a globally-replicated database table, and your CDN terminates TLS and writes access logs in the US. The privacy policy promises that EU data stays in the EU. Where does GDPR residency actually stand?",
  "options": [
    {
      "label": "Compliant: the privacy policy plus Standard Contractual Clauses cover the transfers",
      "feedback": "Tempting, because SCCs are a real transfer mechanism. But a legal mechanism only works when the architecture can keep data regional, and a globally-replicated table has already copied EU rows to US regions before any clause applies."
    },
    {
      "label": "Broken: the architecture is silently exporting EU personal data no matter what the policy says",
      "correct": true,
      "feedback": "Right. Residency is a sharding decision, not a checkbox. A global table and a US-terminating CDN scatter EU data across continents, and no policy document undoes that."
    },
    {
      "label": "Compliant as long as the data is encrypted in transit and at rest",
      "feedback": "Encryption is part of the shared baseline, but it changes who can read the data, not where it lives. Encrypted EU data sitting in us-east-1 is still exported EU data."
    }
  ]
}
\`\`\`

## Data residency is the load-bearing requirement

The single most architecturally load-bearing requirement is **data residency**. GDPR restricts moving EU personal data outside approved regions. This is not a config checkbox, it is a sharding decision. It forces you to region-pin storage and processing so EU user data lives in eu-central-1 and never silently replicates to us-east-1. Cross-border transfer needs a legal mechanism (Standard Contractual Clauses, or an adequacy decision like the EU-US Data Privacy Framework), and that legal mechanism only works if your architecture can actually keep the data regional. Teams that treat residency as a checkbox discover it late, when a global DynamoDB table or a CDN log has already scattered EU data across continents.

**Interview nuance:** the sharpest scope-reduction lever is **tokenization**. If you never store the raw card number (PAN), and instead hand it to a PCI-certified provider (Stripe, Adyen) that returns a token, then most of your systems fall out of PCI scope entirely. Your database holds \`tok_1a2b\`, not a card. The same idea reduces GDPR and HIPAA blast radius: the less sensitive data you hold, the fewer systems the auditor examines. Data minimization is a security control, not just a privacy nicety.

"Falls out of scope" is worth pricing, because scope is the unit the audit bills in. Every system that stores, processes, or transmits a raw card number has to be segmented off, logged, access-reviewed, vulnerability-scanned quarterly, and evidenced for the assessor, and that work repeats every year for every system in the set. So a payments flow spread across 40 services that can each see a PAN is a 40-system assessment. Hand the card straight to the provider's hosted field instead and only the checkout page and the token callback ever touch a real number, which is a 2-system assessment for the same product.

\`\`\`cswidget
{
  "type": "calc",
  "title": "What tokenization actually removes from the audit",
  "predictPrompt": {
    "question": "Forty services in your payments flow can each see a raw card number today. You switch to the provider's hosted field, so only the checkout page and the token callback ever touch a real number. How many systems does the assessor still examine?",
    "options": [
      "Still about 40, because the payment still flows through them",
      "About 20, roughly half",
      "A couple",
      "Zero, because tokenization removes PCI scope entirely"
    ]
  },
  "workedExample": "At the starting settings nothing is tokenized: all 40 services can see a PAN, and together with the checkout page and the token callback that never leave scope the assessment covers 42 systems, 630,000 USD a year to keep them audit-ready, and 126 engineer-days of evidence gathering per cycle. Now drag the tokenized share to 100 percent. The same product is 2 systems, 30,000 USD, and 6 engineer-days. Nothing about the product changed; what changed is how many machines a real card number was ever allowed to touch.",
  "inputs": [
    {
      "kind": "slider",
      "id": "services",
      "label": "Services in the payment flow",
      "min": 2,
      "max": 200,
      "scale": "linear",
      "step": 1,
      "initial": 40,
      "unit": "services"
    },
    {
      "kind": "slider",
      "id": "tokenized_pct",
      "label": "Share of the card-number flow handed straight to the provider",
      "min": 0,
      "max": 100,
      "scale": "linear",
      "step": 1,
      "initial": 0,
      "unit": "percent"
    },
    {
      "kind": "slider",
      "id": "cost_per",
      "label": "Yearly cost of keeping one system audit-ready",
      "min": 2000,
      "max": 50000,
      "scale": "linear",
      "step": 1000,
      "initial": 15000,
      "unit": "USD"
    }
  ],
  "outputs": [
    {
      "id": "in_scope",
      "label": "Systems the assessor examines",
      "expr": "ceil(services * (100 - tokenized_pct) / 100) + 2",
      "format": "number",
      "unit": "systems"
    },
    {
      "id": "annual",
      "label": "Cost of keeping them audit-ready",
      "expr": "in_scope * cost_per",
      "format": "compact",
      "unit": "USD per year",
      "sparkline": {
        "over": "tokenized_pct"
      }
    },
    {
      "id": "evidence",
      "label": "Evidence gathering, one audit cycle",
      "expr": "in_scope * 3",
      "format": "number",
      "unit": "engineer-days"
    }
  ],
  "caption": "Scope is a count of systems, which is why tokenization is an architecture move that deletes rows from that count rather than a control you bolt onto each one. Watch the floor of 2: the page that collects the card and the callback that receives the token stay in scope forever, so tokenization shrinks the assessment hard and never to zero."
}
\`\`\`

Rounding it out: DPAs (Data Processing Agreements) govern each processor, DPIAs (Data Protection Impact Assessments) are required before high-risk processing, and SOC 2 evidence means access reviews, change tickets, and log retention you can produce on demand.

**Recap:** build the shared baseline (encryption, access control, logging, backups) once, layer framework-specific non-negotiables on top, treat data residency as a regional-sharding driver rather than a checkbox, and use tokenization to pull whole systems out of PCI/PHI scope.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "You are about to design for GDPR, SOC 2, HIPAA, and PCI at once. Sort each control: part of the shared baseline you build once, or a framework-specific add-on you layer on top?",
  "buckets": [
    "Shared baseline, build once",
    "Framework-specific add-on"
  ],
  "items": [
    {
      "label": "TLS everywhere plus AES-256 at rest with KMS-managed keys",
      "bucket": "Shared baseline, build once",
      "feedback": "Every framework demands encryption, so it belongs in the one control set that clears surface area for all four."
    },
    {
      "label": "Centralized logging, monitoring, and tested backups",
      "bucket": "Shared baseline, build once",
      "feedback": "All four regimes expect these to exist and to keep operating, so build them once."
    },
    {
      "label": "A signed BAA with every subprocessor that touches PHI",
      "bucket": "Framework-specific add-on",
      "feedback": "That is HIPAA's non-negotiable; the other frameworks do not ask for it."
    },
    {
      "label": "DSAR and erasure workflows for data-subject rights",
      "bucket": "Framework-specific add-on",
      "feedback": "Data-subject rights are the GDPR layer on top of the baseline."
    },
    {
      "label": "Network segmentation isolating the cardholder data environment",
      "bucket": "Framework-specific add-on",
      "feedback": "This is PCI's demand, and tokenization can shrink how much of your system it touches."
    },
    {
      "label": "RBAC/ABAC with MFA and least privilege",
      "bucket": "Shared baseline, build once",
      "feedback": "Access control shows up in all four frameworks, so it is baseline."
    }
  ],
  "reveal": "The pattern for your design answer: one shared baseline satisfies most of every framework, then GDPR adds rights and residency, HIPAA adds BAAs, PCI adds segmentation that tokenization can mostly scope away, and SOC 2 adds evidence that the controls operate over time. Structure your write-up as build-once, then layer."
}
\`\`\`
`.trim()

const piiDsarPrivacyTeach = `
## Erasure is hard because PII is never in one place

GDPR gives users the right to see their data and the right to be forgotten. Honoring the second one, erasure within 30 days across every store, is one of the hardest data-engineering problems most companies quietly fail at, because a user's PII is never in one place.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An erasure request arrives. You run 'DELETE FROM users WHERE id = 123' on the primary database and close the ticket. Is user 123 erased?",
  "options": [
    {
      "label": "Yes: the primary is the system of record, so deleting there is deletion",
      "feedback": "Tempting, because the primary is authoritative for reads and writes. But the user still exists in read replicas, caches, search indexes, the analytics lake, queues, logs, backups, and at third-party processors."
    },
    {
      "label": "No: copies survive in replicas, caches, search, the lake, logs, backups, and vendors",
      "correct": true,
      "feedback": "Right. PII is never in one place, which is why erasure is an orchestration problem across every store, not a single SQL statement."
    },
    {
      "label": "Mostly: only encrypted backups remain, and encryption makes those not count",
      "feedback": "Backups are one gap, but far from the only one, and ordinary encryption does not neutralize them because the company still holds the key. Something stronger is needed there, as this lesson shows."
    }
  ]
}
\`\`\`

## Step one: know where it lives

You cannot delete what you cannot find. This demands a data inventory and classification: a catalog (DataHub, Amundsen, AWS Glue Data Catalog, or a home-grown registry) that tags every field as PII, sensitive, or non-sensitive, and records which datastore, table, and column holds it. Without this, "delete the user" is a guess. Mature teams enforce classification at write time so new PII columns cannot appear uncatalogued.

## Step two: the rights machinery

Beyond access (DSAR) and erasure, GDPR grants rectification (fix wrong data), portability (export in a machine-readable format), and consent withdrawal. Model these as an orchestrated workflow keyed on a stable \`user_id\`, with a queue that fans a request out to every system of record and tracks completion, because a 30-day legal deadline needs a status you can audit, not an email thread.

## Step three: delete every copy (the hard part)

A single user lives in the primary DB, read replicas, Redis caches, an Elasticsearch/OpenSearch index, the analytics lake (S3/Parquet), message queues, application logs, and third-party processors (Stripe, Segment, your email provider). Erasure has to reach all of them. Live stores you delete directly. Search indexes you re-index or delete by query. Third parties you call their deletion API and record the confirmation.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "Live stores are handled. Now the three-week-old Postgres backup snapshot: how do you erase user 123 from it?",
  "options": [
    {
      "label": "Restore the snapshot, delete the rows, and back it up again",
      "feedback": "Tempting, but you cannot surgically edit immutable snapshots, and rewriting every backup for every erasure request never scales past a handful of users."
    },
    {
      "label": "Delete the whole backup",
      "feedback": "That erases the user, but it also destroys your disaster-recovery and ransomware protection for every other user. Immutable backups exist for a reason."
    },
    {
      "label": "Destroy the user's per-user encryption key",
      "correct": true,
      "feedback": "Right, and the backup copy becomes unrecoverable. This is crypto-shredding: encrypt each user's data with a per-user key, and erase by destroying that key. The ciphertext frozen in old backups becomes noise, the snapshot stays immutable for disaster recovery, and regulators accept it as effective erasure."
    }
  ]
}
\`\`\`

Backups are the killer. You cannot surgically edit a Postgres snapshot from three weeks ago, and you should not (immutable backups are a ransomware defense). The answer is **crypto-shredding**: encrypt each user's data with a per-user data key, store those keys in a KMS, and to "erase" the user, destroy their key. The ciphertext still sits in old backups but is now unrecoverable noise, which regulators accept as effective erasure. This is the single most important pattern in this lesson.

\`\`\`csdiagram
{
  "type": "topology",
  "title": "Where one erasure request has to reach",
  "nodes": [
    {
      "id": "request",
      "label": "Erasure request, keyed on a stable user_id",
      "kind": "client"
    },
    {
      "id": "orchestrator",
      "label": "Rights orchestrator: a queue that fans out and tracks completion",
      "kind": "service"
    },
    {
      "id": "live",
      "label": "Primary DB and read replicas",
      "kind": "db"
    },
    {
      "id": "cache",
      "label": "Redis caches",
      "kind": "cache"
    },
    {
      "id": "search",
      "label": "OpenSearch index",
      "kind": "db"
    },
    {
      "id": "lake",
      "label": "Analytics lake (S3, Parquet)",
      "kind": "db"
    },
    {
      "id": "vendors",
      "label": "Third-party processors (Stripe, Segment, email)",
      "kind": "external"
    },
    {
      "id": "backups",
      "label": "Immutable, object-locked backups",
      "kind": "db"
    }
  ],
  "edges": [
    {
      "from": "request",
      "to": "orchestrator",
      "kind": "sync",
      "label": "the 30-day clock starts here"
    },
    {
      "from": "orchestrator",
      "to": "live",
      "kind": "async",
      "label": "DELETE the rows"
    },
    {
      "from": "orchestrator",
      "to": "cache",
      "kind": "async",
      "label": "evict the keys"
    },
    {
      "from": "orchestrator",
      "to": "search",
      "kind": "async",
      "label": "delete by query, or re-index"
    },
    {
      "from": "orchestrator",
      "to": "lake",
      "kind": "async",
      "label": "tombstone, then a compaction rewrite"
    },
    {
      "from": "orchestrator",
      "to": "vendors",
      "kind": "async",
      "label": "call their deletion API, store the receipt"
    },
    {
      "from": "orchestrator",
      "to": "backups",
      "kind": "async",
      "label": "destroy the per-user KMS key: crypto-shred"
    }
  ],
  "stages": [
    {
      "adds": [
        "request",
        "orchestrator"
      ],
      "note": "A 30-day legal deadline needs a status you can audit, not an email thread. So the request is keyed on a stable user_id and fanned out by a workflow that tracks per-store completion."
    },
    {
      "adds": [
        "live",
        "cache",
        "search"
      ],
      "note": "The easy half: stores you own and can write to. This is where teams stop, and it is exactly why the user survives the ticket being closed."
    },
    {
      "adds": [
        "lake",
        "vendors"
      ],
      "note": "Copies you do not fully control. Columnar lake files are immutable, so erasure means a tombstone plus a compaction rewrite, and a processor needs its deletion API called and the confirmation kept as evidence."
    },
    {
      "adds": [
        "backups"
      ],
      "note": "The killer, and the requirement that decides your key design. An immutable snapshot is a ransomware defense you must not edit, so the only workable erasure is destroying that user's key and letting every frozen copy become noise."
    }
  ],
  "caption": "PII is never in one place, so erasure is an orchestration problem across every copy. Retention conflicts are settled per field: erase the marketing profile, keep the legally mandated financial record, and document the lawful basis for what stays."
}
\`\`\`

**Retention conflicts** are real: tax law may require keeping transaction records for 7 years even after an erasure request. You cannot honor both blindly, so policy is per-field. You erase the marketing profile and contact info while retaining the legally-mandated financial record (often pseudonymized), and you document the lawful basis for what you keep.

**Interview nuance:** know the three de-identification tiers precisely. **Anonymization** is irreversible: strip identifiers so no one can re-link (truly anonymized data leaves GDPR scope). **Pseudonymization** replaces identifiers with a reversible token, key held separately, still personal data under GDPR. **Tokenization** is a form of pseudonymization for a specific field. For sharing analytics safely, add **k-anonymity** (each row indistinguishable from at least k-1 others) or **differential privacy** (inject calibrated noise so no individual's presence changes an aggregate). Aggregates alone are not safe: a single-row group re-identifies instantly.

**Recap:** catalog every copy first, orchestrate rights on a stable user_id, delete across all live stores plus third parties, crypto-shred to handle backups, resolve retention conflicts per-field, and pick anonymization vs pseudonymization deliberately with k-anonymity or differential privacy for shared analytics.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "One user, one 30-day clock. For each copy of their data, pick the move that actually completes the erasure.",
  "buckets": [
    "Delete or evict directly",
    "Crypto-shred the per-user key",
    "Retain with a documented lawful basis"
  ],
  "items": [
    {
      "label": "Rows in the primary database and its read replicas",
      "bucket": "Delete or evict directly",
      "feedback": "Live stores you delete directly, and you verify replication carried the delete through."
    },
    {
      "label": "Cached entries in Redis and documents in OpenSearch",
      "bucket": "Delete or evict directly",
      "feedback": "Evict the keys and delete by query; both are live stores you control."
    },
    {
      "label": "The user's data frozen inside immutable backup snapshots",
      "bucket": "Crypto-shred the per-user key",
      "feedback": "You cannot edit immutable backups and should not delete them; destroying the per-user key makes those copies unrecoverable."
    },
    {
      "label": "Seven years of transaction records that tax law requires you to keep",
      "bucket": "Retain with a documented lawful basis",
      "feedback": "Retention conflicts are resolved per-field: keep the legally mandated financial record, often pseudonymized, and document why."
    },
    {
      "label": "Copies held by Stripe, Segment, and your email provider",
      "bucket": "Delete or evict directly",
      "feedback": "Call each vendor's deletion API and store the confirmation receipt; third-party processors are inside your erasure obligation."
    }
  ],
  "reveal": "This is the shape of your design answer: a catalog so you can find every copy, an orchestrator keyed on user_id fanning out to live stores and vendors, crypto-shredding for backups, and per-field retention for legal conflicts. Reach for k-anonymity or differential privacy when the ask is sharing analytics rather than erasing."
}
\`\`\`
`.trim()

const auditSupplychainTeach = `
## Prove what happened, block the obvious, trust nothing you did not build

Three defenses that share a theme: prove what happened, block the obvious attacks, and trust nothing you did not build yourself.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "An attacker gains an admin credential. Your audit events live in the same log cluster as application logs, writable and deletable by that same admin role. What are those audit logs worth in the investigation?",
  "options": [
    {
      "label": "Full value: the attacker's actions were logged as they happened",
      "feedback": "They were logged, but an admin who can rewrite or delete entries can erase their own trail afterward. Evidence you cannot trust is not evidence."
    },
    {
      "label": "Little to none: an admin can rewrite the trail",
      "correct": true,
      "feedback": "Right. An admin-level attacker can quietly rewrite or delete the history you would investigate with, and evidence you cannot trust is not evidence. The whole value of an audit log is that nobody, including an insider with admin, can silently alter it, which is why it must be separate from application logs and tamper-evident."
    },
    {
      "label": "Full value as long as the log entries are encrypted",
      "feedback": "Encryption stops reading, not rewriting or deleting. Tamper evidence takes different machinery, which this lesson covers next."
    }
  ]
}
\`\`\`

## Tamper-evident audit logging

An audit log records who did what to which resource when, and its whole value is that it cannot be quietly altered after the fact, including by an insider or an attacker who gained admin. So it must be separate from application logs and tamper-evident. Two techniques: **hash chaining**, where each entry stores a hash of its contents plus the previous entry's hash, so altering or removing any record breaks the chain and is detectable (the same idea a blockchain uses); and **WORM storage** (write-once-read-many, for example S3 Object Lock in compliance mode), which the storage layer itself refuses to overwrite or delete before a retention date. Combine them: write to WORM and chain the hashes.

What to capture per event: actor (user or service identity), action, resource, timestamp, source IP/session, and result (success or failure). Critically, keep PII and secrets **out** of the audit log. The log is widely readable for investigations and retained for years, so a password or SSN in it is a second breach waiting to happen. Log that user 123 viewed record 456, not the record's contents.

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "The tamper-evident audit write path",
  "stages": [
    {
      "label": "Event record",
      "note": "ts, actor, action, resource, source_ip, result. No PII and no secrets: this log is widely readable and kept for years"
    },
    {
      "label": "Append-only stream",
      "note": "separate from application logs, so an insider who gains admin on the app cannot quietly edit it"
    },
    {
      "label": "WORM store, plus a hash chain",
      "note": "S3 Object Lock refuses to overwrite or delete before the retention date, and each entry carries prev_hash so removing any record breaks the chain"
    }
  ],
  "highlight": [
    "WORM store, plus a hash chain"
  ],
  "caption": "Log that user 123 viewed record 456, never the record's contents. The two techniques compose: WORM stops the edit, the hash chain proves none happened."
}
\`\`\`

\`\`\`cswidget
{
  "type": "steps",
  "title": "Editing one line of a hash-chained audit log",
  "frames": [
    {
      "note": "Every entry stores a hash over its own contents plus the previous entry's hash, so the log is a chain rather than a pile. Entry 2 is the one an insider would rather nobody saw.",
      "rows": [
        {
          "label": "entry 1",
          "cells": [
            {
              "text": "user 42 read invoice 900"
            },
            {
              "text": "prev 0000"
            },
            {
              "text": "hash a17c"
            }
          ]
        },
        {
          "label": "entry 2",
          "cells": [
            {
              "text": "admin 7 DELETED invoice 901"
            },
            {
              "text": "prev a17c"
            },
            {
              "text": "hash b93e"
            }
          ]
        },
        {
          "label": "entry 3",
          "cells": [
            {
              "text": "user 42 read invoice 902"
            },
            {
              "text": "prev b93e"
            },
            {
              "text": "hash c04f"
            }
          ]
        },
        {
          "label": "entry 4",
          "cells": [
            {
              "text": "user 91 read invoice 903"
            },
            {
              "text": "prev c04f"
            },
            {
              "text": "hash d55a"
            }
          ]
        }
      ]
    },
    {
      "note": "Admin 7 has write access to the store and rewrites entry 2 in place, changing DELETED to read. The contents changed, so the hash computed over those contents changes with them.",
      "predict": {
        "question": "Entry 2 has just been rewritten in place. What does the rest of the chain do about it?",
        "options": [
          "Nothing: entry 2 still stores the same prev value it always did",
          "Entry 3 now points at a hash no entry produces, so the break is visible",
          "The later hashes recompute silently, so the edit leaves no trace"
        ]
      },
      "rows": [
        {
          "label": "entry 1",
          "cells": [
            {
              "text": "user 42 read invoice 900",
              "state": "dim"
            },
            {
              "text": "prev 0000",
              "state": "dim"
            },
            {
              "text": "hash a17c",
              "state": "dim"
            }
          ]
        },
        {
          "label": "entry 2",
          "cells": [
            {
              "text": "admin 7 read invoice 901",
              "state": "active"
            },
            {
              "text": "prev a17c"
            },
            {
              "text": "hash 6e21",
              "state": "active"
            }
          ]
        },
        {
          "label": "entry 3",
          "cells": [
            {
              "text": "user 42 read invoice 902"
            },
            {
              "text": "prev b93e"
            },
            {
              "text": "hash c04f"
            }
          ]
        },
        {
          "label": "entry 4",
          "cells": [
            {
              "text": "user 91 read invoice 903",
              "state": "dim"
            },
            {
              "text": "prev c04f",
              "state": "dim"
            },
            {
              "text": "hash d55a",
              "state": "dim"
            }
          ]
        }
      ]
    },
    {
      "note": "Entry 3 still stores prev b93e and nothing in the log hashes to b93e any more. The break is both detectable and located: everything from entry 2 onward is provably downstream of a tampered record.",
      "rows": [
        {
          "label": "entry 2",
          "cells": [
            {
              "text": "admin 7 read invoice 901",
              "state": "active"
            },
            {
              "text": "hash is now 6e21",
              "state": "active"
            }
          ]
        },
        {
          "label": "entry 3",
          "cells": [
            {
              "text": "prev b93e: matches nothing",
              "state": "dropped"
            },
            {
              "text": "chain breaks here",
              "state": "dropped"
            }
          ]
        }
      ]
    },
    {
      "note": "Removing the entry instead of editing it fails the same way. Entry 3 still points at b93e and no entry now produces it, so a hole in the chain is exactly as loud as an edit.",
      "rows": [
        {
          "label": "entry 2",
          "cells": [
            {
              "text": "deleted outright",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "entry 3",
          "cells": [
            {
              "text": "prev b93e: matches nothing",
              "state": "dropped"
            },
            {
              "text": "chain breaks here",
              "state": "dropped"
            }
          ]
        }
      ]
    },
    {
      "note": "Chaining makes tampering detectable after the fact. WORM makes it impossible in the first place: S3 Object Lock in compliance mode refuses both writes until the retention date passes. Combine them, which is why the write path goes to WORM and chains the hashes.",
      "rows": [
        {
          "label": "S3 Object Lock",
          "cells": [
            {
              "text": "overwrite entry 2: REFUSED",
              "state": "dropped"
            },
            {
              "text": "delete entry 2: REFUSED",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "hash chain",
          "cells": [
            {
              "text": "verifies end to end",
              "state": "new"
            }
          ]
        }
      ]
    }
  ],
  "caption": "This is what tamper-evident buys you and what it does not: the chain proves an edit happened and says where, and the WORM store is what stops it landing at all."
}
\`\`\`

## Seven years of trail, priced

"Retained for years" is where audit logging stops being a mechanism question and becomes a budget one, and the budget then picks the architecture. Take an EHR-scale platform emitting 2,000 auditable events a second, each about 500 bytes once you have kept the identifiers and left out the record contents, under the six-to-seven-year retention these regimes tend to land on. The figures below are approximate and it is the ratio between the tiers that stays true: a hot, indexed, replicated search tier runs on the order of 250 dollars per TB-month once the index and the replica are counted, plain object storage is nearer 23, and an Object-Locked archive tier is around 1.

\`\`\`
Volume:
  2,000 events/sec x 86,400     = 173M events per day
  173M x 500 B                  = about 86 GB per day, about 31 TB per year
  x 7 years                     = about 220 TB you are required to still have

Keep all of it hot and searchable:
  220 TB x 250 USD/TB-month     = about 55,000 USD per month

Keep 90 days hot, seal the rest into Object-Locked archive:
  7.8 TB x 250 USD/TB-month     = about 1,950 USD per month (hot)
  212 TB x 1 USD/TB-month       = about 210 USD per month (archive, restore in hours)
                                = about 2,200 USD per month, roughly 25x cheaper
\`\`\`

Notice what did not change: Object Lock is itself the WORM tier, so the cold half is if anything harder to alter than the hot half. What changed is which questions you can ask and how fast, and that forces three decisions.

First, the hot window is a requirement rather than a budget line. It is set by how far back an investigation or an anomaly detector must run in seconds, so ask for that number and size the hot tier from it, instead of picking 90 days because it sounds like a quarter.

Second, the chain has to stay verifiable without restoring the archive. Seal it into segments (an hour or a day each), keep every segment's head hash in the hot tier, and chain the heads to each other. A hash is 32 bytes, so seven years of hourly segments is a couple of megabytes: you verify the whole trail end to end by reading megabytes, and restore only the segment whose head does not match.

Third, bytes per event multiply through everything above. Going from 500 bytes to 1 KB doubles both columns, so "log that user 123 viewed record 456, not the record's contents" is the cheap answer as well as the safe one, and a debug field someone quietly added to the audit event gets paid for once per event for seven years.

## OWASP application defenses at the gateway

The OWASP API Security Top 10 is the standard checklist. The one interviewers hammer is **BOLA (Broken Object Level Authorization)**, also called IDOR: the server returns object 456 because the URL asked for it, without checking that this caller owns 456. The fix is an authorization check on every object access, \`caller owns resource\`, never trusting an ID from the client. Others: input validation and parameterized queries (SQL injection), blocking **SSRF** (validate and allowlist any URL the server fetches, or an attacker pivots to your cloud metadata endpoint), and **mass assignment** (never bind a request body straight onto a model, or a user sets \`isAdmin=true\`). Centralize what you can at the API gateway (schema validation, rate limits, auth) but object-level authorization has to live in the service that knows ownership.

**Interview nuance:** BOLA is the number-one API risk precisely because it is invisible in a happy-path demo. It only appears when you ask "what if I change the ID in the URL to someone else's?" Say that sentence in an interview.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "A service authenticates every caller at the gateway, validates schemas, rate limits, and uses parameterized queries everywhere. You log in as tenant A and request '/api/invoices/789', an invoice that belongs to tenant B. What comes back?",
  "options": [
    {
      "label": "A 403: the gateway's authentication layer blocks cross-tenant access",
      "feedback": "Tempting, because auth at the gateway feels like the access check. But authentication proves who you are, not what you own, and the gateway does not know invoice ownership."
    },
    {
      "label": "Nothing: parameterized queries prevent this class of attack",
      "feedback": "Parameterized queries stop SQL injection. This request is perfectly well-formed; the flaw is missing authorization, not malicious input."
    },
    {
      "label": "Tenant B's invoice, unless the service itself checks that the caller owns object 789",
      "correct": true,
      "feedback": "Right. This is BOLA, the number-one API risk, and the happy-path demo looks secure. Object-level ownership checks have to live in the service that knows who owns what."
    }
  ]
}
\`\`\`

## When denial is the wrong answer: break-the-glass

The BOLA fix above expresses complete mediation as a hard denial: if the caller does not own the resource, refuse. That is correct for an invoice. It is dangerous in a domain where the person being refused might be trying to keep someone alive. An emergency-room clinician meets an unconscious patient whose chart belongs to another hospital's care team. No care relationship exists in the system, so \`caller owns resource\` says deny, and deny is the outcome nobody actually wants.

The pattern for that case is **break-the-glass**: an access the policy is willing to permit, but only down a separate and deliberately conspicuous path. The control moves from prevention to accountability. Compare the two designs on the same request.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Design question",
    "Hard denial, the BOLA default",
    "Break-the-glass path"
  ],
  "rows": [
    [
      "What the policy engine returns",
      "403, and the chart is unreachable from inside the product",
      "Permit, tagged emergency_override, which is a different event type from a routine read"
    ],
    [
      "What the clinician sees",
      "Access denied, with no way forward",
      "An interstitial naming the patient, requiring a typed reason and a declared relationship, and stating that this access will be reviewed by name"
    ],
    [
      "What lands in the audit log",
      "A denial event. If the clinician then phones a colleague with wider access and has the chart read aloud, nothing lands at all",
      "Actor, patient, timestamp, typed reason, and the override flag, appended to the same WORM hash-chained store as every other access"
    ],
    [
      "Who reads it afterwards",
      "Nobody, because there is nothing to read",
      "A named reviewer against an SLA, and the review outcome is itself an audit event"
    ],
    [
      "How the curious insider is caught",
      "They are not: they use whichever path is not blocked",
      "Overrides are rare by construction, so 40 in a month from one clinician, or a burst against one VIP chart, stands out against a near-zero baseline"
    ],
    [
      "What it costs you",
      "Denied care in exactly the situation the ownership rule failed to anticipate",
      "A real accepted risk: the access does happen, and the deterrent is worth nothing if the reviews do not actually get done"
    ]
  ],
  "highlightCols": [
    "Break-the-glass path"
  ],
  "caption": "Read the left column's third row first, because it is why this pattern exists. A hard denial in an emergency does not prevent the access, it relocates it to a path with no record: a shared login, a borrowed badge, a colleague reading the chart down the phone. Break-the-glass keeps the access inside the system where it can be attributed to one person and one stated reason. It only counts as a control while the reviews are real, and rare-by-construction is what keeps reviewing them affordable."
}
\`\`\`

## Supply-chain security

Most of your running code is dependencies, so you must secure what you did not write. **SBOM** (Software Bill of Materials, SPDX or CycloneDX) inventories every component so when the next Log4Shell drops you can answer "are we affected?" in minutes. **SCA scanning** flags known-vulnerable dependencies in CI. **Artifact/image signing** with Sigstore/cosign lets deploys verify an image was built by your pipeline, not swapped by an attacker, and **SLSA provenance** attests how and from what source an artifact was built.

**Workload identity kills long-lived secrets.** Instead of a static API key in an env var (which leaks, never rotates, and grants standing access), services get short-lived credentials from their identity. **SPIFFE/SPIRE** issues cryptographic service identities, and cloud **OIDC federation** lets a GitHub Actions job or a pod exchange its identity for a 15-minute cloud credential. No static key to steal.

**Recap:** make audit logs separate, append-only, hash-chained and WORM-stored with actor/action/resource but no PII; defend BOLA/injection/SSRF/mass-assignment (BOLA first); and secure the supply chain with SBOM, SCA, signing, SLSA provenance, and workload identity for short-lived creds.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Final pass before you design: match each control to the defense layer it belongs to.",
  "buckets": [
    "Tamper-evident audit trail",
    "OWASP request defense",
    "Supply-chain security"
  ],
  "items": [
    {
      "label": "Hash-chained events written to S3 Object Lock in compliance mode",
      "bucket": "Tamper-evident audit trail",
      "feedback": "Chaining makes tampering detectable and WORM storage makes rewriting impossible; use both together."
    },
    {
      "label": "Keeping PII and secrets out of widely-readable, long-retention logs",
      "bucket": "Tamper-evident audit trail",
      "feedback": "A password or SSN in a log retained for years is a second breach waiting to happen."
    },
    {
      "label": "An ownership check on every object access, never trusting an ID from the client",
      "bucket": "OWASP request defense",
      "feedback": "That is the BOLA fix, and it lives in the service, not the gateway."
    },
    {
      "label": "Allowlisting every URL the server fetches on a client's behalf",
      "bucket": "OWASP request defense",
      "feedback": "That blocks SSRF pivots toward your cloud metadata endpoint."
    },
    {
      "label": "SBOM generation and SCA scanning on every CI build",
      "bucket": "Supply-chain security",
      "feedback": "The inventory that answers 'are we affected?' in minutes when the next Log4Shell lands."
    },
    {
      "label": "Cosign signatures plus SLSA provenance verified by the admission controller",
      "bucket": "Supply-chain security",
      "feedback": "Deploys refuse any image your pipeline did not verifiably build, so a swapped image cannot run."
    }
  ],
  "reveal": "Your design write should show all three layers: an audit service that proves what happened, object-level authorization that blocks the obvious, and a signed, attested pipeline with workload identity so there is no standing secret to steal."
}
\`\`\`
`.trim()

const incidentBreachResponseTeach = `
## Panic causes two classic mistakes

When a key or credential is compromised, panic causes two classic mistakes: wiping systems immediately (destroying the evidence you need) and doing a hard key cutover (logging every user out). A senior responder runs a disciplined loop instead.

## The NIST-style loop

\`\`\`csdiagram
{
  "type": "pipeline",
  "title": "The NIST-style incident loop",
  "stages": [
    {
      "label": "Detection",
      "note": "the SIEM flags anomalous key use, a honeytoken fires, or an outsider tells you first"
    },
    {
      "label": "Containment",
      "note": "pull hosts from the load balancer, cut egress, revoke sessions. Stop the bleeding without destroying evidence"
    },
    {
      "label": "Eradication",
      "note": "remove the foothold and rotate every potentially exposed secret, only once evidence is preserved"
    },
    {
      "label": "Recovery",
      "note": "restore from a known-good, object-locked backup and watch closely for reinfection"
    },
    {
      "label": "Lessons",
      "note": "blameless postmortem, then actually fix the root cause"
    }
  ],
  "highlight": [
    "Containment"
  ],
  "caption": "Two things run in parallel with the whole loop from hour zero: forensic preservation with chain of custody, and the GDPR 72-hour notification clock. Wiping first feels decisive and destroys both."
}
\`\`\`

**Detection.** Feed everything into centralized logging or a SIEM (Splunk, Elastic, a cloud-native equivalent) and alert on anomalous key usage: geo-velocity impossibilities (the key signs from two continents a minute apart), unusual volume, or calls at odd hours. Seed **honeytokens** (a fake credential that should never be used, so any use is a certain intrusion signal). And plan for the humbling reality that an outside party (a researcher, a customer, law enforcement) often notifies you first, so build an intake path for external reports.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The SIEM confirms a signing-key compromise. Your on-call wants to wipe and reimage every affected host right now, to be safe. What does that decisiveness cost?",
  "options": [
    {
      "label": "Nothing: removing the attacker fast is always the top priority",
      "feedback": "Tempting, because eradication feels like the decisive move. But wiping first destroys the disk images and logs that tell you how the attacker got in and what they touched, and forensics cannot be redone."
    },
    {
      "label": "The forensic evidence: you erase the record of the intrusion before anyone preserves it",
      "correct": true,
      "feedback": "Right. Containment comes before eradication precisely so you can isolate systems and snapshot evidence first. Wipe only after preservation."
    },
    {
      "label": "A little time: you can reconstruct what happened later from backups",
      "feedback": "Backups hold your data, not the attacker's artifacts. Memory, temp files, and recent logs on the compromised hosts vanish on reimage and cannot be reconstructed."
    }
  ]
}
\`\`\`

**Containment without destroying evidence.** Isolate affected systems (pull them from the load balancer, cut network egress) and revoke active sessions, but do not wipe yet. This is the phase where the discipline matters most.

\`\`\`cswidget
{
  "type": "check",
  "kind": "predict",
  "prompt": "The compromised key signs every session token in the product. The fastest fix on the table: delete it from the key set immediately. What happens the moment you do?",
  "options": [
    {
      "label": "Attacker-minted tokens die and legitimate sessions keep working",
      "feedback": "Tempting, but verifiers cannot tell attacker-minted tokens from legitimate ones. Both were signed by the same key, and both fail verification the instant that key disappears."
    },
    {
      "label": "Every user is logged out at once",
      "correct": true,
      "feedback": "Right, so you have added a self-inflicted outage on top of the breach. A hard cutover invalidates every valid token simultaneously, because verifiers cannot tell attacker-minted tokens from legitimate ones. The fix is overlapping validity: add the new key to the JWKS, flip signing to it, shrink TTLs so old tokens age out fast, then pull the compromised 'kid'."
    },
    {
      "label": "Nothing changes until the tokens expire on their own",
      "feedback": "Backwards: tokens are verified against the published key set on every request, so removing the key rejects them immediately, not at expiry."
    }
  ]
}
\`\`\`

## Rotate a widely-used key without downtime

If one signing key protects every session and you just delete it, every valid token instantly becomes invalid and the whole userbase is logged out. The answer is to design for **overlapping key validity** ahead of time. Publish keys via a **JWKS** (JSON Web Key Set) endpoint with a key id (\`kid\`) in each token header. To rotate: (1) add the new key to the JWKS so verifiers accept both old and new, (2) flip signing to the new key, (3) after tokens signed with the old key have expired, remove the old key. Because verifiers trust both during the overlap, nobody is logged out. Under compromise you compress this: shrink token TTLs immediately so old tokens age out fast, force re-authentication for genuinely affected sessions, and pull the compromised \`kid\` from the JWKS. Short-lived credentials from a secrets manager (Vault, cloud KMS) make this routine rather than heroic.

\`\`\`cswidget
{
  "type": "steps",
  "title": "Rotating a compromised signing key without logging everyone out",
  "frames": [
    {
      "note": "One key, kid k1, signs every session token, and the JWKS endpoint publishes it. Verifiers fetch that set and check each token against it on every single request.",
      "rows": [
        {
          "label": "JWKS publishes",
          "cells": [
            {
              "text": "k1"
            }
          ]
        },
        {
          "label": "Signing with",
          "cells": [
            {
              "text": "k1"
            }
          ]
        },
        {
          "label": "4M live tokens",
          "cells": [
            {
              "text": "kid k1: verify OK"
            }
          ]
        }
      ]
    },
    {
      "note": "The SIEM confirms k1 is compromised. The instinct under pressure is to pull it from the JWKS immediately, right now, before the attacker mints anything else.",
      "predict": {
        "question": "You delete k1 from the JWKS this second. What happens to the four million live sessions signed with it?",
        "options": [
          "They keep working until each token's own exp passes",
          "Every one of them is rejected on its next request",
          "Only sessions created after the deletion are affected"
        ]
      },
      "rows": [
        {
          "label": "JWKS publishes",
          "cells": [
            {
              "text": "k1 removed",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "Signing with",
          "cells": [
            {
              "text": "k1",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "4M live tokens",
          "cells": [
            {
              "text": "kid k1: checked against what?",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "Verification is a lookup against the published set on every request, so removing k1 rejects all four million at once. That is a self-inflicted outage stacked on top of the breach, which is the second panic mistake this lesson opened with.",
      "rows": [
        {
          "label": "JWKS publishes",
          "cells": [
            {
              "text": "nothing",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "4M live tokens",
          "cells": [
            {
              "text": "all rejected",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "Consequence",
          "cells": [
            {
              "text": "every user logged out at once",
              "state": "active"
            }
          ]
        }
      ]
    },
    {
      "note": "The designed-for path instead. Step one: add k2 to the JWKS. Verifiers now accept either key and nothing has changed for anybody yet, which is the point.",
      "rows": [
        {
          "label": "JWKS publishes",
          "cells": [
            {
              "text": "k1"
            },
            {
              "text": "k2",
              "state": "new"
            }
          ]
        },
        {
          "label": "Signing with",
          "cells": [
            {
              "text": "k1"
            }
          ]
        },
        {
          "label": "4M live tokens",
          "cells": [
            {
              "text": "kid k1: verify OK"
            }
          ]
        }
      ]
    },
    {
      "note": "Step two: flip signing to k2. New tokens carry kid k2, and the old k1 tokens still verify because k1 is still published. This overlap window is a design decision made before the incident, not during it.",
      "rows": [
        {
          "label": "JWKS publishes",
          "cells": [
            {
              "text": "k1"
            },
            {
              "text": "k2"
            }
          ]
        },
        {
          "label": "Signing with",
          "cells": [
            {
              "text": "k2",
              "state": "active"
            }
          ]
        },
        {
          "label": "Live tokens",
          "cells": [
            {
              "text": "kid k1: verify OK"
            },
            {
              "text": "kid k2: verify OK",
              "state": "new"
            }
          ]
        }
      ]
    },
    {
      "note": "Step three: once every k1 token has aged past its exp, drop k1. Nobody was logged out. Under compromise you compress the window by shrinking token TTLs first and forcing re-auth on the sessions you believe are affected.",
      "rows": [
        {
          "label": "JWKS publishes",
          "cells": [
            {
              "text": "k2"
            },
            {
              "text": "k1 removed",
              "state": "dropped"
            }
          ]
        },
        {
          "label": "Signing with",
          "cells": [
            {
              "text": "k2"
            }
          ]
        },
        {
          "label": "Live tokens",
          "cells": [
            {
              "text": "kid k2: verify OK"
            }
          ]
        }
      ]
    }
  ],
  "caption": "Overlapping validity has to exist before you need it. Short-lived credentials from a secrets manager make this routine; one long-lived signing key makes every rotation an outage."
}
\`\`\`

## The same principle one level harder: rotating a trust anchor

A JWKS key is easy to overlap because verifiers fetch the key set at runtime, so "trust both for a while" is a publish. A **root CA** is the hard version: it is a trust anchor baked into every service's local trust store, and nothing fetches it at runtime. There are exactly two ways to make clients accept certificates under a new root, and knowing which one a compromise allows is the whole question.

\`\`\`csdiagram
{
  "type": "table",
  "columns": [
    "Question",
    "Cross-signing",
    "Trust-bundle overlap"
  ],
  "rows": [
    [
      "What you actually produce",
      "A cross-certificate: the NEW root's public key and subject, signed by the OLD root's private key. The new root now appears as a link inside a chain that terminates at the old one",
      "No certificate at all. You edit configuration, so every service's trust store lists the new root alongside the old"
    ],
    [
      "A client that trusts only the old root meets a leaf issued under the new root",
      "It validates: leaf, intermediate, new root (via the cross-certificate), old root, which it already trusts. Nothing on the client changed",
      "It rejects the leaf, until that client's own trust bundle has been updated"
    ],
    [
      "What has to reach every machine",
      "Nothing, and that is the entire appeal. It works on clients you do not control and cannot reconfigure",
      "A config change on each of thousands of services, plus telemetry proving each one landed"
    ],
    [
      "Where the trust ultimately terminates",
      "At the OLD root. The chain is worth exactly as much as the key that signed the cross-certificate",
      "At whichever roots the bundle lists, each standing on its own"
    ],
    [
      "Usable when the old root's private key is the compromised thing?",
      "No. The attacker holds that key too, so they can mint their own cross-certificates and their own leaves, and every chain you build still terminates at a key you are trying to stop trusting",
      "Yes. Distributing both roots is what creates the overlap, and removing the compromised root from the bundles is what finally ends it"
    ]
  ],
  "highlightCols": [
    "Trust-bundle overlap"
  ],
  "caption": "Cross-signing is the standard move for a NEW root that nobody trusts yet: a healthy, widely-deployed old root vouches for it so existing clients validate immediately, which is how Let's Encrypt's root reached a browser population it could not update. It is the wrong tool the moment the old root's key is the thing that leaked, because a chain terminating at a stolen key is a chain the attacker can build too. That leaves the slower path: get the new root into every trust store, reissue underneath it, and remove the old root last. Same overlapping-validity principle as the JWKS rotation above, paid for in a config rollout instead of a signature."
}
\`\`\`

**Eradication and recovery.** Remove the attacker's foothold, rotate all potentially-exposed secrets, then restore from a known-good state and watch closely for reinfection. This is where **immutable, object-locked backups** pay off: if the attacker also ran ransomware, a ransomware-resistant backup is your clean recovery path.

## Forensics and the legal clock, in parallel

The instant you suspect a breach, evidence preservation starts: snapshot affected volumes and preserve immutable logs **before** you clean anything, and maintain chain of custody so the evidence holds up later. Simultaneously the regulatory clock starts: **GDPR requires notifying the supervisory authority within 72 hours** of becoming aware of a qualifying breach, and affected users without undue delay if there is high risk. So legal and comms are named roles in the runbook, activated at hour zero, not consulted after cleanup.

**Interview nuance:** the trap is optimizing for "fix it fast." Wiping and rebuilding immediately feels decisive but destroys forensics and, with a hard key cutover, causes a self-inflicted outage on top of the breach. The strong answer sequences containment before eradication, rotates keys via overlapping validity, and runs forensics and the 72-hour legal clock in parallel from the start.

**Recap:** run detection, containment, eradication, recovery, lessons in order; rotate the compromised key via overlapping JWKS validity plus shortened TTLs so nobody is logged out; preserve evidence before cleanup with chain of custody; and start the GDPR 72-hour notification clock the moment you become aware.

\`\`\`cswidget
{
  "type": "check",
  "kind": "classify",
  "prompt": "Hour zero of a confirmed breach. Sort each action: does it start now, in parallel with everything else, or only after evidence is preserved?",
  "buckets": [
    "Start at hour zero, in parallel",
    "Only after evidence is preserved"
  ],
  "items": [
    {
      "label": "Snapshot affected volumes and lock down the logs",
      "bucket": "Start at hour zero, in parallel",
      "feedback": "Evidence preservation starts the instant you suspect a breach, with chain of custody from the first snapshot."
    },
    {
      "label": "Activate legal and start the GDPR 72-hour notification clock",
      "bucket": "Start at hour zero, in parallel",
      "feedback": "The clock starts when you become aware, not when the investigation finishes, so legal is a named hour-zero role."
    },
    {
      "label": "Pull affected systems from the load balancer and cut egress",
      "bucket": "Start at hour zero, in parallel",
      "feedback": "That is containment: stop the bleeding without destroying anything."
    },
    {
      "label": "Add the new signing key to the JWKS and shrink token TTLs",
      "bucket": "Start at hour zero, in parallel",
      "feedback": "Overlapping-validity rotation is safe to begin immediately and closes the attacker's window without logging anyone out."
    },
    {
      "label": "Wipe compromised hosts and restore from known-good state",
      "bucket": "Only after evidence is preserved",
      "feedback": "Eradication and recovery are sequenced after containment and preservation, or you destroy the forensics."
    }
  ],
  "reveal": "That ordering is the skeleton of your design answer: detect, contain, and preserve in parallel with the legal clock, rotate keys with overlapping validity so nobody is logged out, and only then eradicate and recover. Run the loop in order and the two panic mistakes never happen."
}
\`\`\`
`.trim()

export const systemDesignLevel8: DesignLevel = {
  id: 8,
  slug: "security-privacy",
  title: "Level 8: Security, Privacy & Multi-tenancy",
  tagline:
    "Authentication and identity, authorization and tenancy, encryption and secrets, abuse and perimeter defense, and privacy, compliance, and audit.",
  estimatedHours: 8,
  modules: [
    {
      id: "sd-l8-m1",
      title: "Authentication & Identity",
      description:
        "Design an identity service that survives a full database dump, add phishing-resistant passkeys to an existing password login, pick the correct OAuth 2.1 grant for web, mobile, machine-to-machine, and device clients, and design a session and token lifecycle where a stolen credential can actually be revoked before it does damage.",
      lessons: [
        {
          id: "sd-l8-auth-credentials",
          title: "Authentication Fundamentals & Credential Handling",
          summary:
            "Why only a memory-hard KDF with a per-user salt survives a stolen user table, and why account recovery is the weaker door attackers actually use.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["authentication", "password-hashing", "mfa"],
          teach: {
            markdown: authCredentialsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-auth-credentials-apply",
            prompt:
              "Design a login/identity service for 100M users that supports password + MFA and survives a database dump without exposing usable credentials.",
            thinkAbout: [
              "Which password hashing and salting choices survive a breach?",
              "Why is account recovery the real attack surface?",
              "How do you defend against credential stuffing without user enumeration?",
            ],
            modelAnswerOutline: [
              "Assumptions: 100M accounts, peak maybe 5k logins/sec, web and mobile clients, and the threat model explicitly includes a full offline copy of the users table plus its backups.",
              "**Storage:** a `users` table with `(id, email_normalized UNIQUE, password_hash, mfa_secret_encrypted, created_at)`. `password_hash` is argon2id tuned to about 50 to 100 ms per verify with a unique 16-byte per-user salt encoded in the hash string. Add a global pepper stored in a KMS (AWS KMS or Vault), not in the database, so a stolen table plus stolen backups still cannot crack a single password. Never store plaintext, and never 'encrypt' passwords; hashing is one-way by design.",
              "**Login flow:** normalize the email, look up the user, and run a constant-time argon2id verify. Return an identical generic error and near-identical timing whether the user is missing or the password is wrong, to kill enumeration. On success, if MFA is enrolled, require the second factor. Default MFA to TOTP or a hardware key or passkey; offer SMS only as a fallback and flag it as weaker due to SIM-swap. Use risk-based step-up so a trusted device is not prompted every time but a new device, new geo, or sensitive change is.",
              "**Credential-stuffing defense:** on signup and password change, reject known-breached passwords via the HIBP k-anonymity range API (only a hash prefix leaves your system). Rate-limit per account and per source IP with exponential backoff, add a device/behavior risk score, and trigger CAPTCHA on anomalous volume. Log auth events for anomaly detection.",
              "**Account recovery, the real weak link:** reset uses a single-use, signed, 15-minute token delivered to a verified channel, is rate-limited, and re-verifies a second factor before allowing password or MFA changes. Support-driven recovery requires identity proofing, not just 'I forgot,' because social engineering of support is a top real-world compromise path.",
              "Common wrong turn: reaching for MD5 or SHA-256 'because it is a hash,' or returning 'no such user' on login. Both are instant disqualifiers: fast hashes make a dump crackable, and distinct errors hand attackers a valid-account oracle.",
            ],
            rubric: [
              {
                name: "Password hashing and pepper",
                weak: "Uses fast hashes like SHA-256, encrypts passwords reversibly, or omits per-user random salts.",
                adequate:
                  "Hashes passwords with bcrypt or argon2id and unique salts without isolating a KMS-backed pepper outside the DB.",
                strong:
                  "Uses tuned argon2id with 16-byte per-user salts plus a KMS-held pepper so an offline database dump remains uncrackable.",
              },
              {
                name: "Login enumeration and stuffing",
                weak: "Returns distinct 'unknown user' errors or omits rate limits and breached-password checks.",
                adequate:
                  "Returns generic login errors and rate-limits IPs without timing parity or k-anonymity breached-password screening.",
                strong:
                  "Prevents enumeration with uniform errors and timing, pairs per-account/IP rate limits with HIBP k-anonymity screening.",
              },
              {
                name: "MFA and account recovery",
                weak: "Defaults to SMS OTP alone or leaves password reset and support recovery unguarded.",
                adequate:
                  "Adds TOTP or passkey MFA without hardening single-use reset tokens or support-driven recovery checks.",
                strong:
                  "Defaults to phishing-resistant passkeys or TOTP, flags SMS SIM-swap risk, and locks recovery behind short single-use tokens and proofing.",
              },
            ],
          },
          practice: {
            id: "sd-l8-auth-credentials-practice",
            prompt:
              "Design the credential and MFA layer for a crypto exchange like Coinbase where a single account compromise can drain irreversible funds, at 50M users, and specify how you defend against MFA-fatigue and SIM-swap attacks on the highest-value accounts.",
            thinkAbout: [
              "Why is authentication necessary but not sufficient for irreversible actions?",
              "How do number-matching prompts and banning SMS defeat MFA-fatigue and SIM-swap?",
              "What time-delay and out-of-band controls sit on top of strong factors?",
            ],
            modelAnswerOutline: [
              "Assumptions: irreversible on-chain withdrawals, so account takeover equals permanent loss, and high-value accounts are actively targeted. The correctness bar is much higher than a typical consumer app.",
              "**Credentials:** argon2id at an aggressive cost (target 100 ms+), unique per-user salt, and a pepper in an HSM-backed KMS. Because withdrawals are irreversible, treat authentication as necessary but not sufficient: bind sensitive actions to a second gate.",
              "**MFA:** default to hardware security keys or device-bound passkeys (phishing-resistant, no shared secret to steal). Support TOTP as second choice. Ban SMS entirely for withdrawal authorization; if allowed for login at all, block SIM-swap by not permitting SMS as the factor that authorizes moving money. Defeat MFA-fatigue push bombing by using number-matching prompts (the user types a code shown on the login screen) instead of tap-to-approve, and rate-limit push challenges.",
              "**Defense in depth for money movement:** a withdrawal requires step-up re-authentication with the strongest enrolled factor, plus an address allowlist with a 24 to 48 hour hold on newly added addresses, plus an out-of-band notification on every change. New-device logins trigger a cooling-off period before withdrawals are allowed. Even a full credential and session compromise cannot instantly drain funds; the attacker still has to beat the withdrawal-time controls and the time delay, during which the real user gets alerted.",
              "**Recovery is locked down hardest:** no support agent can reset MFA on a high-value account without multi-step identity proofing and a mandatory delay, because support social engineering is the documented path used to drain exchange accounts. The theme: authentication strength scales with the blast radius of the action, and irreversible actions get time delays and out-of-band confirmation on top of strong factors. Common wrong turn: treating MFA as a single on/off switch and accepting SMS OTP for high-value withdrawals, which leaves SIM-swap and support-desk reset as an unguarded path straight to irreversible funds.",
            ],
          },
        },
        {
          id: "sd-l8-passkeys-webauthn",
          title: "Passwordless, Passkeys & WebAuthn/FIDO2",
          summary:
            "How passkeys end phishing by binding a device-held private key to one origin, and how to migrate password users across without locking anyone out.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["passkeys", "webauthn", "fido2"],
          teach: {
            markdown: passkeysWebauthnTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-passkeys-webauthn-apply",
            prompt:
              "Add passkey (WebAuthn) sign-in to an existing password system and design the fallback, device-loss, and cross-device sync story.",
            thinkAbout: [
              "Why is the public-key credential model breach-proof on the server?",
              "How does origin binding make passkeys phishing-resistant?",
              "How do you handle device loss and recovery?",
            ],
            modelAnswerOutline: [
              "Assumptions: an existing username/password base of, say, 20M users, web plus iOS and Android clients, and a goal of reducing account-takeover and phishing while not locking anyone out during the transition.",
              "**Data model:** add a `credentials` table `(id, user_id, credential_id, public_key, sign_count, transports, aaguid, created_at, last_used)`. A user can have many passkeys. Keep the existing `password_hash` column; passkeys coexist rather than replace on day one.",
              "**Registration flow:** after a normal login, prompt 'add a passkey.' Call WebAuthn `create` with a server-generated challenge, the relying-party ID (your domain), and a user handle. Store the returned public key and credential ID. The private key stays in the device's secure enclave and syncs via iCloud Keychain or Google Password Manager if the platform supports it. This is breach-proof server-side: even a full dump of the credentials table only exposes public keys, which cannot authenticate.",
              "**Login flow:** server issues a random challenge, the browser prompts the user's local gesture, the device returns a signed assertion, and the server verifies the signature against the stored public key and checks the origin. Because the credential is origin-bound, a phishing site cannot elicit or replay it, which defeats the real-time proxy attacks that beat TOTP and SMS.",
              "**Device loss and recovery, the crux:** encourage enrolling at least two passkeys (primary device plus a roaming hardware key or a second device). Synced passkeys survive a lost phone automatically because the private key is restored from the cloud on a new device. For users who lose everything, fall back to the existing account-recovery flow (verified email plus a second factor), then let them enroll a fresh passkey. Never make a device-bound passkey the only credential without a backup, or you manufacture permanent lockouts.",
              "**Transition:** progressive enrollment. Keep passwords valid, nudge passkey adoption, and once a user has two working passkeys let them optionally remove the password. Common wrong turn: calling SMS OTP 'MFA' and stopping there, without acknowledging that OTP and SMS are phishable and SIM-swappable, exactly the weakness passkeys remove.",
            ],
          },
          practice: {
            id: "sd-l8-passkeys-webauthn-practice",
            prompt:
              "Design passkey rollout for a large enterprise SSO (like Okta or Microsoft Entra) serving 5,000 corporate customers, where IT admins must enforce phishing-resistant auth for privileged roles but many employees share kiosk machines and some are contractors on unmanaged devices.",
            thinkAbout: [
              "Why does authenticator choice depend on device class (managed, kiosk, unmanaged)?",
              "Where does attestation earn its keep in an enterprise?",
              "How do SCIM provisioning and break-glass accounts fit the lifecycle?",
            ],
            modelAnswerOutline: [
              "Assumptions: B2B identity provider, per-tenant policy control, a mix of managed corporate devices, shared kiosks, and unmanaged contractor laptops, and a compliance requirement that admins and finance roles use phishing-resistant credentials.",
              "**Policy engine:** passkey enforcement is a per-tenant, per-role policy. Admins can require phishing-resistant authentication (passkeys or FIDO2 hardware keys) for privileged groups while allowing password plus TOTP for low-risk roles during transition. The IdP evaluates this policy at authentication time.",
              "**Authenticator strategy by device class:** on managed corporate devices, platform passkeys (Windows Hello, Touch ID) are ideal. On shared kiosks, platform passkeys are wrong because the credential would live on a shared machine, so require roaming FIDO2 hardware keys that the employee carries and taps in. For contractors on unmanaged devices, issue hardware keys or use device-bound passkeys with attestation so the tenant can require certified authenticators and reject unknown ones. This is where attestation earns its keep: enterprise can insist on specific AAGUIDs.",
              "**Recovery and lifecycle:** because employees churn, integrate with SCIM provisioning so joiners get enrolled and leavers are deprovisioned centrally. Require two enrolled authenticators for privileged users (a hardware key plus a backup) so a lost key does not strand an admin. Emergency access uses break-glass accounts with hardware keys stored in a safe, heavily audited.",
              "**Rollout:** enforce phishing-resistant auth first for the highest-risk roles (super admins, finance), then expand by cohort, keeping a fallback for everyone else until adoption is high. The theme: one policy engine, but authenticator choice is driven by device trust, shared machines demand roaming keys, and attestation lets a regulated tenant prove only approved hardware is in use. Common wrong turn: mandating platform passkeys for everyone at once, which locks out kiosk users and contractors on unmanaged devices who have no place to store a device-bound key and no fallback path.",
            ],
          },
        },
        {
          id: "sd-l8-oauth-oidc",
          title: "OAuth 2.1 & OpenID Connect",
          summary:
            "OAuth authorizes, OIDC authenticates: how to pick the right OAuth 2.1 grant for web, mobile, machine-to-machine and input-constrained device clients.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["oauth", "oidc", "sso"],
          teach: {
            markdown: oauthOidcTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l8-oauth-oidc-apply",
            prompt:
              "Design 'Sign in with X' plus third-party API access for a platform, choosing the correct grant flow and token strategy.",
            thinkAbout: [
              "What is the OAuth vs OIDC distinction?",
              "Which grant do you pick for web/SPA/mobile vs M2M vs devices?",
              "What did OAuth 2.1 make mandatory or remove?",
            ],
            modelAnswerOutline: [
              "Assumptions: a consumer platform with a web app, an SPA dashboard, native mobile apps, and some backend integrations that call partner APIs with no user present. We want social login and the ability to call third-party APIs on the user's behalf.",
              "**Two distinct needs, two answers.** 'Sign in with X' is authentication, so use OIDC: the user authenticates at the provider (Google/Apple), and we receive an ID token, a signed JWT we validate (issuer, audience, expiry, nonce, signature via the provider's JWKS) to establish who they are and provision or match a local account. Separately, calling a third-party API on the user's behalf is authorization, so we request an OAuth access token with narrowly scoped permissions and store it to make those API calls.",
              "**Grant selection:** for the web app, SPA, and mobile apps, use Authorization Code + PKCE. These are public clients, so PKCE binds the authorization code to the client and neutralizes code interception. Request minimal scopes and an audience matching the target API. For our own backend calling partner APIs machine-to-machine, use the Client Credentials grant with a client secret or, better, mTLS. If we ship a TV or CLI companion, use the Device Authorization grant.",
              "**Token strategy:** keep access tokens short-lived (5 to 15 minutes) and use refresh tokens for continuity. For SPAs, prefer a Backend-for-Frontend that holds tokens server-side and gives the browser only a session cookie, so tokens never touch JavaScript. For high-value APIs, use DPoP or mTLS sender-constrained tokens so a leaked token is not usable by a thief. Validate every token at the resource server: signature, `alg` (reject `none`), `iss`, `aud`, `exp`, and scope.",
              "**Security parameters:** always send `state` (CSRF), `nonce` (OIDC replay), and PKCE; require exact redirect-URI matching. For enterprise customers, support OIDC (or SAML) SSO plus SCIM provisioning so deprovisioning is automatic.",
              "Common wrong turn: saying 'we use OAuth' without naming a grant, or reaching for the Implicit flow, which OAuth 2.1 removed. Also wrong: using the ID token to call APIs (it is for authentication, not an API access token) or the access token to identify the user.",
            ],
            rubric: [
              {
                name: "OAuth versus OIDC separation",
                weak: "Conflates authentication and authorization, using an OAuth access token to identify users or an ID token to call APIs.",
                adequate:
                  "Distinguishes OIDC for sign-in from OAuth for API access without specifying ID token claim verification.",
                strong:
                  "Separates OIDC ID tokens validated via JWKS (iss, aud, exp, nonce) for sign-in from narrowly scoped OAuth access tokens for APIs.",
              },
              {
                name: "Grant selection by client",
                weak: "Picks the deprecated Implicit or password grant, or fails to specify grants for browser, mobile, and M2M callers.",
                adequate:
                  "Uses Authorization Code with PKCE for user apps without naming Client Credentials for backend M2M calls.",
                strong:
                  "Matches Authorization Code + PKCE to web/SPA/mobile, Client Credentials (or mTLS) to M2M, and Device grant to CLI/TV.",
              },
              {
                name: "Token validation and security",
                weak: "Omits PKCE, state/nonce CSRF defenses, exact redirect-URI matching, or resource-server claim checks.",
                adequate:
                  "Enforces short-lived access tokens and PKCE without covering BFF cookie storage or strict resource-server validation.",
                strong:
                  "Enforces exact redirect URIs, state/nonce, BFF isolation for SPAs, short TTLs, and strict alg/iss/aud/scope checks.",
              },
            ],
          },
          practice: {
            id: "sd-l8-oauth-oidc-practice",
            prompt:
              "Design the OAuth architecture for a fintech platform like Plaid that connects to thousands of banks and exposes an API consumed by thousands of third-party developer apps, where you are simultaneously an OAuth client (to banks) and an OAuth provider (to your customers).",
            thinkAbout: [
              "How do the two OAuth roles (client to banks, provider to developers) differ?",
              "Why do sender-constrained tokens (mTLS-bound, as the bank-grade FAPI profile of OAuth requires) matter on the bank leg?",
              "How does cascading revocation flow through the whole chain?",
            ],
            modelAnswerOutline: [
              "Assumptions: you sit in the middle. Upstream you are a client authorizing against thousands of bank authorization servers on behalf of end users; downstream you are the authorization server issuing tokens to thousands of developer apps that call your API. Both sides must be least-privilege and revocable.",
              "**As a client to banks:** each bank is a separate OAuth provider, often with open-banking profiles (FAPI, a hardened OAuth profile). Use Authorization Code + PKCE, request the narrowest scopes (read-only balances and transactions, not payment initiation unless needed), and store the resulting refresh tokens encrypted per user per institution. Because you hold long-lived access to sensitive accounts, sender-constrained tokens (mTLS, as FAPI mandates) matter: a leaked bearer token to a bank is catastrophic. Handle each bank's quirks (token lifetimes, re-consent requirements) behind an adapter layer.",
              "**As a provider to developers:** run your own authorization server. Register each developer app as a client with exact redirect URIs and per-app scopes (`transactions:read`, `identity:read`). Issue short-lived access tokens plus refresh tokens, and enforce per-client rate limits and audience-bound tokens so a token for one product cannot hit another. Provide a consent screen where the end user approves exactly which of their linked accounts and data a given app may access, and make revocation first-class.",
              "**Cross-cutting:** encrypt tokens at rest with envelope encryption and per-tenant keys, audit every token issuance and use, and design for cascading revocation: if a bank invalidates access, propagate that to every developer token that depended on it. The theme: least-privilege scopes on both legs, sender-constrained tokens for the high-value bank leg, and a revocation model that flows through the whole chain because you are brokering irreversible access to money.",
              "Common wrong turn: collapsing the two OAuth roles into one token set, so a single revocation reasons about only one leg and a revoked bank grant keeps working through still-valid developer tokens that depended on it.",
            ],
          },
        },
        {
          id: "sd-l8-sessions-tokens",
          title: "Sessions, Tokens & Token Lifecycle",
          summary:
            "Why a stateless JWT cannot be un-issued, and how a short access token plus a rotating refresh token with reuse detection buys revocation back.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["sessions", "jwt", "tokens"],
          teach: {
            markdown: sessionsTokensTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-sessions-tokens-apply",
            prompt:
              "Design session management for a web + mobile app: choose token format, storage, expiry, and instant revocation.",
            thinkAbout: [
              "Stateful opaque sessions vs stateless JWTs: what is the revocation-vs-scale tradeoff?",
              "How does refresh-token rotation with reuse detection work?",
              "Where should you never store a token?",
            ],
            modelAnswerOutline: [
              "Assumptions: a web SPA plus native mobile apps, a microservices backend, tens of millions of users, and a hard requirement to be able to revoke a compromised session promptly (not 'eventually in an hour').",
              "**Token model:** a hybrid. Issue a short-lived access token as a signed JWT with a 10-minute TTL carrying `sub`, roles, `aud`, `iss`, `exp`, and a `jti`. Services validate it statelessly against the JWKS public keys, so the hot path needs no session lookup and scales across services. Alongside it, issue a long-lived opaque refresh token (say 30 days) stored server-side in Redis keyed by a family ID. The short TTL bounds leak exposure, and the stateful refresh token is what I can actually kill.",
              "**Rotation and theft detection:** every refresh exchange issues a new access token and a new refresh token and invalidates the previous refresh token. All refresh tokens from one login share a family ID. If a spent refresh token is replayed, I detect reuse and revoke the whole family, logging everyone in that family out. This catches a stolen refresh token because the attacker's replay or the victim's next refresh will present an already-used token.",
              "**Storage, by client:** for the web SPA, keep tokens out of JavaScript entirely. Either use HttpOnly, Secure, SameSite=Lax cookies for the session, or a BFF where the browser holds only a session cookie and the server holds the OAuth tokens. Add anti-CSRF protection for state-changing requests. Never use localStorage; a single XSS would exfiltrate the token. For mobile, store the refresh token in the platform secure storage (iOS Keychain, Android Keystore).",
              "**Instant revocation:** on logout or a security event, delete the refresh-token family from Redis and add the active access token's `jti` to a short-lived denylist checked at the API gateway, with denylist entries expiring at the token's natural `exp` so the list stays bounded. Because access tokens live only 10 minutes, the denylist is small.",
              "**JWT hygiene:** pin the algorithm, reject `alg: none` and algorithm-confusion, verify `aud`/`iss`/`exp`, and rotate signing keys via JWKS. Common wrong turn: 'just use JWTs' with a long TTL and no revocation, so a leaked token cannot be killed. The fix is the short-access-plus-revocable-refresh hybrid.",
            ],
            rubric: [
              {
                name: "Hybrid token lifecycle",
                weak: "Issues long-lived stateless JWTs with no refresh flow or server-side revocation path.",
                adequate:
                  "Pairs short-lived access JWTs with stateful refresh tokens without rotating refresh tokens or detecting replay.",
                strong:
                  "Uses 5-to-15 minute stateless JWTs plus rotating server-side refresh token families that revoke the entire family on reuse.",
              },
              {
                name: "Client storage and XSS safety",
                weak: "Stores access or refresh tokens in browser localStorage where any XSS script can exfiltrate them.",
                adequate:
                  "Uses HttpOnly Secure cookies on web without specifying SameSite/CSRF protection or mobile Keychain/Keystore storage.",
                strong:
                  "Keeps web tokens out of JS via HttpOnly Secure SameSite cookies or a BFF with CSRF protection, and uses Keychain/Keystore on mobile.",
              },
              {
                name: "Instant revocation mechanics",
                weak: "Waits passively for access tokens to expire on logout or breach with no active revocation control.",
                adequate:
                  "Deletes the refresh token on logout without explaining how still-valid access JWTs are blocked before expiry.",
                strong:
                  "Deletes the refresh family and writes the active access jti to a TTL-bounded gateway denylist alongside strict JWT alg/aud checks.",
              },
            ],
          },
          practice: {
            id: "sd-l8-sessions-tokens-practice",
            prompt:
              "Design the session and token system for a bank's mobile app used by 30M customers where a stolen phone or leaked token must never allow a fraudulent transfer, and where regulators require that you can terminate every active session for a user within seconds.",
            thinkAbout: [
              "How does a per-user 'sessions valid after' epoch give instant global logout?",
              "Why require step-up re-auth for money movement even with a valid session?",
              "How do sender-constrained tokens stop a lifted token from being replayed?",
            ],
            modelAnswerOutline: [
              "Assumptions: high-value, irreversible actions (transfers), a stolen-device threat model, and a regulatory requirement for near-instant, provable global session termination per user. Convenience must not override the ability to revoke.",
              "**Token model:** short-lived access tokens (5 minutes) as JWTs for the API hot path, plus opaque refresh tokens in server-side storage with rotation and reuse detection. But because the correctness bar is money, I do not rely on the JWT TTL alone for security-critical actions. Sensitive operations (transfers, adding a payee, changing contact info) require step-up re-authentication with a strong factor (passkey or device biometric bound via WebAuthn), so a stolen but still-valid session cannot move money without re-proving presence.",
              "**Instant global revocation:** maintain a per-user 'sessions valid after' timestamp (an epoch) in a fast store like Redis or DynamoDB replicated to every region. Every access token carries an issued-at, and the API gateway rejects any token issued before the user's current epoch. To terminate all sessions, bump the epoch: every existing token is invalid on its next request within seconds, across all devices and regions, which satisfies the regulator's 'kill everything now' requirement without waiting for TTL expiry. Refresh-token families are also purged so nothing can be renewed.",
              "**Sender-constraining:** bind tokens to the device with DPoP or mTLS so a token lifted off one device cannot be replayed from an attacker's client, and bind the refresh token to the device secure enclave (Keychain/Keystore).",
              "**Fraud controls layered on top:** newly added payees get a hold, out-of-band notifications fire on transfers and security changes, and anomalous device or geo triggers step-up and cooling-off before withdrawals. The theme: a JWT-plus-revocable-refresh hybrid gets you scale, but for irreversible money movement you add a per-user revocation epoch for instant global logout, sender-constrained tokens so leaks are not replayable, and mandatory step-up so a live session alone can never authorize a transfer.",
              "Common wrong turn: leaning on long-lived stateless JWTs with no revocation epoch, which means a stolen token stays valid until it expires and the regulator's 'terminate every session within seconds' requirement is impossible to meet.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l8-m2",
      title: "Authorization & Tenancy",
      description:
        "Choose the right authorization model (RBAC, ABAC, or ReBAC) for a product, enforce it correctly at every trust boundary without falling into IDOR, and design tenant isolation for a B2B SaaS that keeps small self-serve customers cheap while giving regulated enterprises the hard guarantees they demand.",
      lessons: [
        {
          id: "sd-l8-authz-rbac-rebac",
          title: "Authorization Models: RBAC, ABAC & ReBAC",
          summary:
            "When RBAC hits role explosion and Zanzibar-style relation tuples take over, and why a per-object check on every request is what actually kills IDOR.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["authz", "rebac", "zanzibar"],
          teach: {
            markdown: authzRbacRebacTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l8-authz-rbac-rebac-apply",
            prompt:
              "Design the permission system for a Google-Drive-style app with per-file sharing, groups, nested folders, and org roles.",
            thinkAbout: [
              "When does RBAC hit role explosion, and when does ReBAC fit?",
              "How does the Zanzibar model represent permissions?",
              "How do you avoid IDOR / broken object-level authorization?",
            ],
            modelAnswerOutline: [
              "Assumptions: tens of millions of users, hundreds of millions of files and folders, files shared with individuals and groups, folders nest arbitrarily deep with inherited permissions, org admins have blanket roles, and every read/write must be authorized in under ~10ms at the p99 because it is on the request path.",
              "**Model choice.** RBAC alone fails here: 'viewer of folder X' is per-object, so RBAC would need a role per folder (role explosion). This is a textbook **ReBAC / Zanzibar** problem. I model permissions as relation tuples of the form `object#relation@user`.",
              "**Schema.** Objects: `doc`, `folder`, `org`, `group`. Relations and userset rewrites: `folder#viewer`, `folder#editor`, `folder#parent@folder:...` for nesting; `doc#parent@folder:...` with `doc#viewer = doc's own viewers UNION doc#parent->viewer` (inheritance); `group:eng#member@user:alice` with group sharing as `doc:x#viewer@group:eng#member`; org roles `org:acme#admin@user:bob`, and `folder#viewer` can include `folder#org->admin` so admins see everything.",
              "**Serving.** I run OpenFGA or SpiceDB (or build the Zanzibar design directly). Two query paths: **Check(user, action, object)** walks up the parent chain and expands group membership, backed by an aggressively cached relation store (tuples in Spanner/Cassandra with a read-through cache). **Reverse index / ListObjects** answers 'which docs can alice open' to filter search and populate the file list. To hit sub-10ms I cache subproblem results, denormalize hot paths, and bound folder nesting depth.",
              "**Enforcement.** A Policy Enforcement Point in the API gateway and again in the file service; the PDP is the authz service. Every object access does a per-object `Check`, never a blanket 'is logged in' gate, which kills IDOR/BOLA (OWASP API #1). Deny by default, least privilege, fail closed if the authz service is down. Store a **zookie** with each object and pass it to Check so a revocation is not undone by a stale cache (the new-enemy problem).",
              "Common wrong turn: fetching the doc by URL id after only an authentication check, exposing every other user's files by incrementing an id. The reverse-index query is also easy to forget and it is what makes shared-with-me and search actually correct.",
            ],
          },
          practice: {
            id: "sd-l8-authz-rbac-rebac-practice",
            prompt:
              "Design the authorization layer for a GitHub-scale code host: 100M+ repositories, personal accounts and organizations, teams with nested subteams, per-repo roles (read/triage/write/maintain/admin), outside collaborators, and branch-protection rules, all authorized on every git and API operation with a sub-10ms p99 budget.",
            thinkAbout: [
              "How do you model the five per-repo roles as an implication chain rather than five booleans?",
              "How do nested subteams and three grant sources compose in a Check?",
              "Why is branch protection a policy overlay rather than pure ReBAC?",
            ],
            modelAnswerOutline: [
              "Assumptions: 100M+ repos, orgs owning teams that nest, five per-repo permission levels, individual outside collaborators, and both API and git-transport paths that must authorize on every push/fetch/read. This is ReBAC at scale, exactly GitHub's actual architecture.",
              "**Relation tuples.** `org:acme#member@user:alice`, teams as `team:acme/backend#member@user:alice` and nesting as `team:acme/backend#member@team:acme/platform#member` (subteam members inherit). Repo roles compose: `repo:acme/api#admin` implies `maintain` implies `write` implies `triage` implies `read`, so a Check for `read` succeeds if any higher relation holds (userset rewrite, not five separate tuples). Grants come from three sources unioned: direct collaborator (`repo:acme/api#write@user:bob`), team grant (`repo:acme/api#write@team:acme/backend#member`), and org base permission.",
              "**Serving.** A Zanzibar-style service (SpiceDB/OpenFGA-shaped) with the tuple store on a horizontally sharded, globally replicated DB plus a hot cache. Check walks: does the user hold the requested-or-higher relation directly, via any team (following subteam nesting), or via org role?",
              "**Branch protection as an overlay.** Branch-protection is a second policy layer evaluated on write: even a `write` user is denied a direct push to `main` if protection requires a PR, so I model it as an ABAC-style rule on top of the ReBAC decision, because it constrains *actions on a path*, not a relationship to the repo.",
              "**Enforcement.** The git front door (the SSH/HTTPS receive-pack path) and the API both call the PDP per operation; no operation trusts a prior gate. Deny by default, fail closed. Cache decisions with a consistency token so removing someone from a team revokes access without a stale-cache window.",
              "Common wrong turn: flattening the five roles into unrelated booleans, which loses the implication chain and forces the client to know that admin also means write; and modeling branch protection as pure ReBAC, which fails because it constrains actions on a path, not a relationship to the repo.",
            ],
          },
        },
        {
          id: "sd-l8-multi-tenancy",
          title: "Multi-Tenancy Isolation Models",
          summary:
            "Silo, pool or bridge: what tenant isolation really costs, and why cross-tenant leaks hide in cache keys, search indexes and background job payloads.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["multi-tenancy", "isolation", "rls"],
          teach: {
            markdown: multiTenancyTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-multi-tenancy-apply",
            prompt:
              "Design tenant isolation for a B2B SaaS spanning small self-serve customers and large regulated enterprise customers on one platform.",
            thinkAbout: [
              "What is the silo vs pool vs bridge tradeoff?",
              "Where must tenant context be resolved and enforced?",
              "What are the non-obvious cross-tenant leakage vectors?",
            ],
            modelAnswerOutline: [
              "Assumptions: thousands of small self-serve teams (a few users each, cost-sensitive) plus a few hundred large enterprises, some regulated (HIPAA, SOC 2, data residency). Postgres primary store, Redis cache, an OpenSearch index, and async workers for exports and notifications.",
              "**Isolation strategy: tiered.** I pool the SMB tenants into a shared Postgres cluster with a `tenant_id` column on every row, because siloing thousands of tiny tenants is economically absurd. I silo the regulated enterprises into dedicated databases (and, for data-residency customers, region-specific databases), giving them the 'your data lives alone' compliance story and a small blast radius. One codebase with a tenant-to-datasource routing layer. The bridge (schema-per-tenant) I avoid as the default because it does not scale past a few thousand schemas at migration time.",
              "**Tenant context.** Resolved on **every request before business logic**, from the JWT claim or the subdomain, never from a client-supplied body field. It sets the Postgres session var `app.tenant_id` and is propagated into cache keys, search filters, job payloads, and log fields.",
              "**Data-layer enforcement.** For the pooled tenants I turn on **Postgres Row-Level Security**: a policy `USING (tenant_id = current_setting('app.tenant_id')::uuid)` on every table, so the database refuses cross-tenant rows even if a query forgets the filter. Siloed tenants get physical isolation plus per-tenant encryption keys, so a stolen snapshot of one is useless and crypto-shredding one tenant is a key delete.",
              "**Non-obvious leaks I close:** every Redis key is prefixed with `tenant_id`; OpenSearch queries carry a mandatory tenant filter (large tenants get their own index); every async job carries `tenant_id` and re-establishes the session var on pickup so RLS applies; ids are UUIDs not sequential; logs are scrubbed and tenant-scoped before hitting the shared pipeline.",
              "**Noisy neighbor.** Per-tenant rate limits and quotas (API QPS, background-job concurrency, storage) so one tenant's batch import cannot starve the pool. Common wrong turn: getting the primary DB path perfect and forgetting the shared cache and search index, which is exactly where multi-tenant breaches actually happen, or resolving tenant from a request field the client can forge.",
            ],
          },
          practice: {
            id: "sd-l8-multi-tenancy-practice",
            prompt:
              "Design the multi-tenant data isolation for a Slack-scale workspace platform: millions of workspaces from 3-person startups to 250,000-seat enterprises, with enterprise customers demanding data residency (EU/US), their own encryption keys (BYOK), and a hard audit guarantee that no other workspace's data is ever co-mingled in a way they can access.",
            thinkAbout: [
              "How does sharding by workspace double as an isolation strategy?",
              "Why must tenant/region context be resolved before any I/O?",
              "How does BYOK turn the isolation guarantee into a cryptographic fact?",
            ],
            modelAnswerOutline: [
              "Assumptions: millions of workspaces on a huge size skew, messages/files/search all per-workspace, some enterprises require EU-only residency, BYOK (customer-managed keys), and contractual isolation guarantees.",
              "**Sharding as isolation.** At Slack scale, pooling still uses `workspace_id` (the tenant) on every row, but I shard the datastore *by workspace*, so a workspace's data lives on a specific shard (Vitess/MySQL or sharded Postgres). Small workspaces share a shard (pool); the largest 250k-seat enterprises get dedicated shards or clusters (silo), sized to their traffic and giving them an isolated blast radius. Tenant context (`workspace_id`) is resolved from the authenticated session on every request and routes to the right shard.",
              "**Data residency.** Residency is a routing dimension: EU workspaces are provisioned onto EU-region shards, caches, and search clusters, and the tenant-to-datasource map is region-pinned so no request or async job crosses the boundary. This is why tenant context must be established before any I/O.",
              "**BYOK / crypto isolation.** Each enterprise workspace has its own DEK wrapped by a customer-controlled KEK in their KMS (envelope encryption). Data is encrypted per-workspace, so co-mingled storage is still cryptographically isolated, and a customer revoking their key crypto-shreds only their data. This turns the 'never co-mingled in an accessible way' guarantee into a cryptographic fact, not just a `WHERE` clause.",
              "**Enforcement and leaks.** RLS or shard-routing on the DB path; per-workspace prefixes on every cache key; per-workspace search indexes (or a mandatory workspace filter) so a search never spans workspaces; async jobs carry `workspace_id` and region; per-workspace rate limits for noisy neighbors.",
              "Common wrong turn: treating residency and BYOK as add-ons bolted onto a single global pool. If tenant/region context is not the first thing resolved and the routing/key layer is not workspace-aware end to end, an EU export job or a shared global search index quietly violates both the residency contract and the isolation guarantee.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l8-m3",
      title: "Encryption & Secrets",
      description:
        "Design transport security that authenticates every service-to-service hop with mutual TLS, choose the right granularity of encryption at rest so a stolen database snapshot reveals nothing usable, and stand up a centralized secrets platform that rotates keys without downtime and solves the 'secret zero' bootstrap with workload identity.",
      lessons: [
        {
          id: "sd-l8-encryption-transit-mtls",
          title: "Encryption in Transit & mTLS",
          summary:
            "What TLS 1.3 forward secrecy protects that TLS 1.2 did not, and how mTLS with short-lived certs turns every service into an identity you can authorize.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["tls", "mtls", "pki"],
          teach: {
            markdown: encryptionTransitMtlsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-encryption-transit-mtls-apply",
            prompt:
              "Design end-to-end transport security for a microservices platform including internal service-to-service calls.",
            thinkAbout: [
              "What is the TLS 1.3 baseline and cert lifecycle hygiene?",
              "How does mTLS give workload identity?",
              "Where do you terminate vs re-encrypt?",
            ],
            modelAnswerOutline: [
              "Assumptions: a public API fronting 50-plus internal microservices on Kubernetes, handling user PII, north-south traffic from browsers and mobile, plus heavy east-west service calls. I am protecting confidentiality and integrity on every hop and want each service to have a provable identity.",
              "**North-south.** Clients hit a CDN or L7 load balancer over **TLS 1.3** with a modern cipher suite (AES-256-GCM, ChaCha20-Poly1305), HSTS with preload, and OCSP stapling. Public certs come from an ACME CA such as Let's Encrypt (90-day lifetimes, ACME-automated renewal) or a managed issuer such as AWS ACM (198 days since 2026, renewed by the provider), so no cert is ever rotated by hand. I terminate TLS at the edge so it can do WAF, routing, and caching, then I **re-encrypt** from the edge to the origin: the internal hop rides its own TLS connection, so plaintext never touches an untrusted segment.",
              "**East-west.** Every internal call runs over **mTLS** enforced by a service mesh, either Istio (Envoy sidecars) or Linkerd (its own Rust micro-proxy). The mesh CA issues short-lived certs (24 hours, auto-rotated) carrying a **SPIFFE identity** per workload. Now authorization is identity-based: a policy says `orders` may call `payments`, verified by cert, not by 'it is inside the cluster.' Defense in depth: if an attacker lands a pod, they still cannot impersonate `payments` without its cert.",
              "**Key lifecycle and PKI.** A hardware-backed root CA (in KMS/HSM) signs an intermediate that the mesh uses to mint leaf certs. I lean on **short lifetimes instead of revocation** because OCSP/CRL scale poorly and fail badly; a 24-hour cert self-heals from compromise. Forward secrecy is automatic in 1.3, and HSTS plus refusing pre-1.2 blocks downgrade attacks.",
              "**Tradeoff I commit to:** mTLS everywhere adds handshake CPU and sidecar latency (roughly 1-3 ms per hop) and real operational complexity (mesh, CA, rotation). I accept it because the alternative, trusting the flat internal network, means one compromised host reads all east-west traffic.",
              "Common wrong turn: encrypting only north-south traffic and leaving internal service calls in plaintext because 'it is behind the firewall.' That is exactly the lateral-movement path attackers use after an initial foothold.",
            ],
          },
          practice: {
            id: "sd-l8-encryption-transit-mtls-practice",
            prompt:
              "Design transport security for a bank's payment-processing platform that must pass PCI-DSS, spans two regions, and calls a third-party card network over the public internet. Explain how you would achieve mTLS at 200k internal RPS without the handshake cost becoming a bottleneck, and how you handle the external partner whose CA you do not control.",
            thinkAbout: [
              "How do pooled long-lived connections amortize the handshake cost at 200k RPS?",
              "How do two regions share trust via a common hardware-backed root?",
              "How do you handle an external partner whose CA you do not control?",
            ],
            modelAnswerOutline: [
              "Assumptions: PCI-DSS scope, two regions, and one external card-network dependency over the public internet. At 200k internal RPS the danger is TLS handshake CPU, so the design goal is to amortize handshakes.",
              "**Amortize handshakes.** Sidecars (Envoy) maintain **long-lived, pooled mTLS connections** between services and multiplex requests over HTTP/2, so the expensive asymmetric handshake happens per connection, not per request; steady-state traffic is cheap symmetric AES-GCM with AES-NI hardware acceleration. TLS 1.3 session resumption (and 0-RTT used carefully, since it is replay-prone and should be off for payment mutations) further cut handshake cost. The mesh CA issues short-lived SPIFFE certs and rotates them out of band, so rotation never stalls request flow.",
              "**PCI-DSS specifics:** cardholder data must be encrypted in transit over open networks with strong crypto, so TLS 1.2 is the floor and 1.3 the target, weak ciphers and protocols disabled and scanned quarterly. All internal segments carrying cardholder data use mTLS, which also supports PCI's network-segmentation and least-privilege requirements by making trust identity-based.",
              "**Two regions:** each region runs its own intermediate CA under a shared hardware-backed root, and cross-region calls use mTLS with certs both sides trust via the common root. Traffic between regions rides an encrypted backbone or a re-encrypted TLS tunnel, never plaintext across the WAN.",
              "**External card network:** I do not control the partner's CA, so I use standard server TLS to their published endpoint and **pin to their CA or a backup public key** rather than a single leaf, to survive their rotations. If the partner supports mTLS, I present a client cert from a CA they explicitly whitelist, exchanged out of band. All partner traffic egresses through a dedicated, monitored proxy so the connection is auditable, and I keep a documented rotation runbook because a silent partner cert change is a classic outage.",
              "The committed tradeoff: connection pooling and hardware crypto buy scale, but they mean a leaked long-lived session key exposes more traffic, which is why forward secrecy and short cert lifetimes stay non-negotiable. Common wrong turn: per-request handshakes (no pooling) that melt CPU at 200k RPS, or pinning a single partner leaf that breaks the moment they rotate.",
            ],
          },
        },
        {
          id: "sd-l8-encryption-rest-field",
          title: "Encryption at Rest, Field-Level & E2E",
          summary:
            "Envelope encryption explained: why splitting DEK from KEK makes a stolen snapshot useless, and how deleting one key erases a user from backups.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["encryption", "envelope", "crypto-shredding"],
          teach: {
            markdown: encryptionRestFieldTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-encryption-rest-field-apply",
            prompt:
              "Design encryption for a health/finance app storing PII so a stolen DB snapshot or backup reveals nothing usable.",
            thinkAbout: [
              "How does envelope encryption (DEK/KEK) work?",
              "What is the searchability tradeoff across disk vs field vs client-side encryption?",
              "How does crypto-shredding support GDPR erasure?",
            ],
            modelAnswerOutline: [
              "Assumptions: an app holding health records and financial PII (names, SSNs, diagnoses, account numbers) under HIPAA and GDPR. Threat model: a stolen DB snapshot, a leaked backup, or a rogue DBA. I want those artifacts to decrypt to nothing, while keeping the app usable.",
              "**Foundation: envelope encryption.** A cloud KMS or HSM holds the **KEK**, which never leaves the hardware boundary. Each tenant (and for the most sensitive users, each user) gets a **DEK** that encrypts their data with **AES-256-GCM**; the DEK is stored wrapped by the KEK next to the ciphertext. A stolen snapshot contains ciphertext plus wrapped DEKs but no KEK, so it is useless. Rotation is cheap: rotate the KEK by re-wrapping DEKs, no data rewrite.",
              "**Granularity, chosen per field.** I do not stop at full-disk or TDE, because those are transparent and a compromised app or DBA reads plaintext. For the crown jewels (SSN, card number, diagnosis) I use **application field-level encryption**: the app encrypts before writing, so the DB only ever stores ciphertext, defeating both the stolen snapshot and the rogue DBA. Card data specifically I would **tokenize** to keep it out of my systems and shrink PCI scope. Non-sensitive columns stay plaintext for querying. I keep TDE/full-disk on underneath anyway as a cheap outer layer for backups and physical theft.",
              "**Searchability.** Randomized AES-GCM kills search, so where I must look users up (say by email) I use **deterministic encryption or a keyed blind index** on that one field, accepting that it leaks equality, and keep everything else randomized. I explicitly do not make diagnosis or SSN searchable.",
              "**Erasure via crypto-shredding.** Because each user has a DEK, GDPR 'right to be forgotten' is executed by **deleting that user's DEK**. Their data instantly becomes unrecoverable everywhere, including replicas, WAL, and backups I cannot hard-delete. I also encrypt **backups and application logs** and scrub PII from logs, since those are the copies teams forget.",
              "Tradeoff: field-level encryption and per-user keys add app complexity, key-management overhead, and lost query flexibility. I accept it because HIPAA/GDPR exposure from a plaintext breach is catastrophic. Common wrong turn: claiming 'encrypted at rest' while the key sits in the same database or config next to the data, so a snapshot that grabs the data grabs the key too. The KEK must live in a separate HSM/KMS trust boundary.",
            ],
          },
          practice: {
            id: "sd-l8-encryption-rest-field-practice",
            prompt:
              "Design the encryption architecture for a password manager like 1Password serving 100M vault items, where the company must never be able to read a customer's passwords even under subpoena, yet users must sync across devices, recover a lost password, and search their vault. Explain the key hierarchy and where each operation happens.",
            thinkAbout: [
              "Why does true E2EE mean all crypto happens client-side?",
              "How do the master password plus a device Secret Key root the key hierarchy?",
              "Why is server-side recovery impossible, and what replaces it?",
            ],
            modelAnswerOutline: [
              "Assumptions: the hard constraint is **true E2EE**: the server stores only ciphertext it cannot decrypt, so a subpoena or a full server breach yields nothing. All encryption and decryption happen **client-side**.",
              "**Key hierarchy.** The user's **master password** never leaves the device and is never sent to the server. Combined with a high-entropy **Secret Key** stored on the device (1Password's actual design), it is stretched via a slow KDF (PBKDF2/Argon2, hundreds of thousands of iterations) into a key that unwraps the user's **private key**. Each vault has a symmetric **vault key**; individual items are encrypted with per-item keys wrapped by the vault key (envelope encryption again, rooted in the user, not a server HSM). The server stores wrapped keys and ciphertext blobs only.",
              "**Sync across devices.** Because the master password plus Secret Key regenerate the unwrapping key, any device that has both can pull the encrypted blobs and decrypt locally. New-device setup transfers the Secret Key out of band (QR/secret) so the server never holds it.",
              "**Recovery.** This is the honest tradeoff of E2EE: if the server cannot read your data, it cannot reset a forgotten master password. So recovery is not server-side reset but mechanisms like a printed Emergency Kit, or for teams a **recovery keypair** held by an admin whose public key also wraps the vault key, so an admin can re-grant access without the server ever seeing plaintext.",
              "**Search.** The server cannot search ciphertext, so search happens **on the client** after the vault is decrypted locally into memory, or via a client-built encrypted index. This is acceptable because a personal vault is small enough to decrypt and search on-device.",
              "The committed tradeoff: E2EE gives the strongest possible confidentiality and a clean legal story (we cannot comply with a plaintext demand because we have no plaintext), at the cost of no server-side recovery, no server-side search or processing, and real key-distribution complexity. Common wrong turn: holding a server-side 'master key' for convenience, which quietly destroys the entire E2EE guarantee.",
            ],
          },
        },
        {
          id: "sd-l8-secrets-kms",
          title: "Secrets & Key Management (KMS/HSM, Rotation)",
          summary:
            "How to rotate a production secret without an outage, and how platform-issued workload identity solves the secret zero problem a static token recreates.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["secrets", "kms", "workload-identity"],
          teach: {
            markdown: secretsKmsTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-secrets-kms-apply",
            prompt:
              "Design a centralized secrets platform for 500 microservices consuming 10k secrets with rotation and per-access audit.",
            thinkAbout: [
              "Why a dedicated secret store over env vars/config files?",
              "How does workload identity solve the secret-zero problem?",
              "How do you rotate without downtime?",
            ],
            modelAnswerOutline: [
              "Assumptions: 500 microservices on Kubernetes, roughly 10k secrets (DB creds, API keys, TLS keys, signing keys), multi-team, under SOC 2 / compliance that demands per-access audit and rotation.",
              "**Store.** I run **HashiCorp Vault** (or the cloud-managed equivalent) as the single secret store, rooted in an **HSM-backed KMS** that holds the master/unseal key, so the root of trust is FIPS-validated hardware. No secret ever lives in env vars, config files, or git; those leak through history, CI logs, and images and cannot be rotated or audited.",
              "**Secret zero via workload identity.** Each pod authenticates to Vault using a **platform-issued identity**, not a pre-placed token: the Kubernetes ServiceAccount JWT (or SPIFFE/SPIRE SVID), which Vault verifies against the cluster's OIDC issuer. No bootstrap secret sits on any box, which is what makes 500 services tractable. Vault maps that identity to a **least-privilege policy** scoping the workload to only its secrets.",
              "**Dynamic, short-lived secrets.** Wherever possible I issue **dynamic secrets**: Vault generates a unique DB credential per pod with a 1-hour TTL and auto-revokes it. Leaks are self-limiting and every credential traces to one workload. Static third-party keys that cannot be dynamic get scheduled rotation.",
              "**Rotation without downtime.** Versioned secrets with a **dual-secret overlap window**: create version N+1 while N still works, roll consumers (they re-fetch on a lease/TTL refresh, or via a sidecar like Vault Agent), verify nothing uses N, then revoke N. For signing/encryption keys, accept old-or-new during the window and re-sign/re-encrypt lazily.",
              "**Audit and hygiene.** Every read is logged (identity, secret, timestamp) to an append-only audit log for SOC 2 and blast-radius analysis. I add **leaked-credential scanning** (pre-commit + GitHub secret scanning) with auto-revoke on hit. I run Vault HA with sidecar caching so a Vault hiccup does not take down 500 services. Common wrong turn: long-lived static credentials handed out once and never rotated, or a bootstrap token in an env file, which quietly rebuilds the exact problem the platform was meant to remove.",
            ],
          },
          practice: {
            id: "sd-l8-secrets-kms-practice",
            prompt:
              "Design secrets and key management for a fintech that signs 50M payment transactions per day with private signing keys that must be FIPS 140-3 Level 3 protected, operates in 3 regions, and needs an emergency key-compromise response that revokes and rotates a root signing key without halting payments. Explain the key hierarchy and the compromise runbook.",
            thinkAbout: [
              "Why must the signing key never leave the HSM, and how do you get throughput?",
              "Why keep the root cold and sign with short-lived intermediates?",
              "How does a dual-key overlap window rotate a root without halting payments?",
            ],
            modelAnswerOutline: [
              "Assumptions: 50M signatures/day, signing keys are the crown jewels, regulation demands **FIPS 140-3 Level 3**, so the private signing keys **never exist outside an HSM**. The app does not hold the key; it calls the HSM's sign API (CloudHSM or a dedicated appliance), so a full server compromise leaks no key material.",
              "**Throughput.** At ~600 signs/sec average (higher at peak) I front the HSMs with a signing service that pools connections and batches, since HSM sign throughput is the bottleneck, and I size an HSM cluster per region for headroom.",
              "**Key hierarchy.** A **root signing key** in the HSM signs (or certifies) **intermediate signing keys**; day-to-day transaction signing uses short-lived intermediates, so the root is used rarely and stays offline/quorum-protected. Rotating an intermediate is routine, and the root almost never has to move. DEKs/KEKs for data at rest sit under the same HSM root of trust.",
              "**Three regions.** Each region has its own HSM cluster holding replicas of the intermediates (keys replicated only inside the HSM/KMS boundary via vendor-secure channels), so a regional outage does not stop signing and cross-region latency never sits in the signing path. The root is held in one hardened region under M-of-N quorum (multiple officers must approve a root operation).",
              "**Compromise runbook (rotate a root without halting payments).** 1) Detect and freeze issuance of new intermediates from the suspect root. 2) Stand up a **new root** via the quorum ceremony in the HSM. 3) Issue **fresh intermediates** from the new root and push them to regional signing services. 4) Flip signing to new intermediates using the **dual-key overlap window**, so payments keep flowing on still-valid intermediates while the switch happens, no halt. 5) Distribute the new root's public key/trust anchor to verifiers, then **revoke** the old root and its intermediates. 6) Re-verify or re-sign anything that must chain to the new root.",
              "The committed tradeoff: HSM-bound keys and quorum ceremonies add latency and operational friction and cap throughput, which is exactly why the hierarchy keeps the root cold and does high-volume signing with cheap-to-rotate intermediates. Common wrong turn: a single long-lived signing key used directly for all traffic, which turns a compromise into a full stop instead of an overlap-window rotation.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l8-m4",
      title: "Abuse & Perimeter Defense",
      description:
        "Separate L3/L4 volumetric floods from L7 application floods and choose the right control for each, design rate limiting and quotas that shed abuse without denying-of-wallet yourself, stop automated abuse (credential stuffing, fake accounts, card testing) with graduated risk-based friction instead of blunt blocks, and reason about attackers with STRIDE while redesigning a flat network into zero-trust.",
      lessons: [
        {
          id: "sd-l8-ddos-rate-abuse",
          title: "Rate Limiting, Quotas & DDoS Defense",
          summary:
            "Why a WAF is useless against a 400 Gbps flood, which rate-limiting algorithm to pick, and how uncapped autoscaling turns an attack into denial of wallet.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["ddos", "rate-limiting", "waf"],
          teach: {
            markdown: ddosRateAbuseTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-ddos-rate-abuse-apply",
            prompt:
              "Design DDoS protection plus abuse rate limiting for a high-traffic public API covering volumetric floods and L7 HTTP floods.",
            thinkAbout: [
              "How do L3/L4 volumetric and L7 application defenses differ?",
              "What is economic denial-of-service (denial of wallet)?",
              "What is the fail-open vs fail-closed decision for the limiter?",
            ],
            modelAnswerOutline: [
              "Assumptions: a public REST/gRPC API at ~50k QPS baseline, authenticated by API key, some anonymous read endpoints, running on autoscaling containers behind a cloud load balancer. Attackers range from a 400 Gbps UDP reflection flood to a 20k QPS L7 flood on the search endpoint.",
              "**L3/L4:** put the whole API behind an anycast CDN with DDoS protection (Cloudflare or AWS Shield Advanced + CloudFront). Anycast spreads a volumetric flood across hundreds of PoPs, and the scrubbing layer drops reflected/malformed packets and absorbs SYN floods with SYN cookies before anything reaches origin. Origin IPs are never published; only the CDN can reach them (origin firewall allowlists the CDN ranges), so attackers cannot bypass the edge.",
              "**L7:** at the edge I run a WAF with the OWASP core ruleset plus IP-reputation and ASN blocking, and I set behavioral rate limits. Rate limiting uses token bucket in Redis with atomic Lua, keyed on multiple dimensions: per API key (tiered: free 100/min, pro 10k/min), per IP for anonymous endpoints, and a tighter per-endpoint limit on the expensive search path. Over-limit returns `429` with `Retry-After` and `RateLimit-*` headers so well-behaved clients back off. Suspicious-but-not-clearly-abusive clients get a graduated challenge (managed CAPTCHA, then JS proof-of-work) rather than a hard block.",
              "**Fail behavior is per endpoint:** reads fail-open with a conservative per-instance local limit if Redis is unreachable (a limiter blip should not become an outage), but auth/write endpoints fail-closed.",
              "**Denial-of-wallet:** I cap the autoscaler's max instances and rely on the CDN cache to serve reads so a flood hits cheap edge capacity, not my origin or my invoice, plus billing alarms.",
              "Common wrong turn: treating this as one problem and buying only a WAF. A WAF does nothing against a 400 Gbps L3 flood, and anycast scrubbing does nothing against 20k QPS of valid-looking HTTP. You need both layers.",
            ],
          },
          practice: {
            id: "sd-l8-ddos-rate-abuse-practice",
            prompt:
              "Design abuse defense for a serverless GraphQL API (AWS Lambda + API Gateway) powering a startup's mobile app at 5k QPS, where a single crafted GraphQL query can fan out into hundreds of resolver calls and every invocation costs money. Two defenses you have not met yet are the ones this shape needs: a query complexity budget, where every field carries a cost weight, the server adds up what a query is asking for before it runs anything, and rejects the request if the total (or the nesting depth) is over budget; and persisted queries, where the server will only run operations from an allowlist the client registered ahead of time, so an arbitrary expensive query is never accepted at all. Lead with how you stop query-cost abuse and denial-of-wallet (running up the victim's bill rather than taking the service down) on a pay-per-invocation stack.",
            thinkAbout: [
              "Why does a plain QPS limit fail to stop GraphQL cost abuse?",
              "How do query depth/complexity limits and persisted queries close the surface?",
              "What serverless-specific controls cap the denial-of-wallet risk?",
            ],
            modelAnswerOutline: [
              "Assumptions: unauthenticated clients can hit a few queries (config, product listing); most operations require a signed-in token. The business risk is not 'site down,' it is a runaway AWS bill, because Lambda charges per invocation and per GB-second and GraphQL lets a client request deeply nested, expensive graphs.",
              "**Query-cost limiting (GraphQL-specific, the heart of the answer).** I enforce a **maximum query depth** and **query complexity budget**: each field has a cost weight, the server sums the requested query's cost before executing, and rejects anything over the budget with a `400`. I disable introspection in production and use **persisted queries** (allowlist of hashed, pre-approved operations) so clients cannot send arbitrary expensive graphs at all; anything not on the allowlist is rejected. This turns an open attack surface into a closed one.",
              "**Denial-of-wallet controls on the serverless stack.** I set a Lambda **reserved/maximum concurrency** so a flood cannot scale invocations (and the bill) without bound; excess requests get throttled at API Gateway rather than executed. API Gateway usage plans give per-API-key rate and burst limits and monthly quotas. I add a CloudFront + WAF layer in front for L3/L4 absorption and IP reputation, and put AWS Budgets alarms on invocation count and spend so a novel attack pages a human early.",
              "**Standard abuse limits:** token-bucket rate limits per user and per IP in DynamoDB or ElastiCache, tiered by plan, with `429`/`Retry-After`. Anonymous endpoints get the tightest limits since they lack an identity to attribute abuse to.",
              "**Fail behavior:** I fail-closed on the concurrency cap (better to shed load with 429s than to autoscale into a five-figure bill), and fail-open only on non-cost-bearing cached reads.",
              "Common wrong turn: applying only a request-per-second limit. At GraphQL, one allowed request can still cost 100x a normal one, so without depth/complexity limits and persisted queries the QPS limit does nothing to stop cost abuse.",
            ],
          },
        },
        {
          id: "sd-l8-bot-fraud-ato",
          title: "Bot Defense, Fraud & Account-Takeover Prevention",
          summary:
            "What credential stuffing, fake-account farming and card testing look like in your traffic, and why graduated step-up friction beats hard blocking.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["fraud", "bot-defense", "ato"],
          teach: {
            markdown: botFraudAtoTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-bot-fraud-ato-apply",
            prompt:
              "Design abuse defense for a signup/login and checkout flow facing credential stuffing, fake accounts, and card testing.",
            thinkAbout: [
              "What signals detect credential stuffing and impossible travel?",
              "How do you balance friction against conversion with graduated response?",
              "How do you defend against Sybil/fake accounts?",
            ],
            modelAnswerOutline: [
              "Assumptions: a consumer e-commerce app, ~1M users, email+password login with optional social, guest and account checkout. Three threats: credential stuffing/ATO on login, fake accounts farming a signup promo, and card testing on checkout.",
              "**Risk-scoring pipeline.** I run every sensitive event (signup, login, checkout) through a pipeline: extract features (IP reputation, device fingerprint, velocity counters, breached-password result, behavioral timings), apply deterministic rules for known-bad patterns, and a gradient-boosted model for the fuzzy middle, producing a 0 to 1 risk score.",
              "**Login / ATO:** reject known-breached passwords at auth and force reset. Enforce MFA, and require WebAuthn/passkeys for high-value accounts. Velocity counters per account and per IP detect stuffing (many accounts hit from one IP, or many IPs hitting one account); impossible-travel (geo distance / time between logins exceeding physical possibility) forces step-up. On medium risk, step-up with an MFA or email challenge rather than blocking.",
              "**Fake accounts / Sybil:** require verified email plus phone verification for promo eligibility, reject disposable-email and VOIP ranges, and cap accounts per device and per payment instrument per day. New accounts get limited privileges (reputation/aging) so a freshly minted account cannot immediately drain the promo.",
              "**Card testing:** velocity limits per card, per BIN, and per device; trigger 3-D Secure step-up on risk; and alarm on the signature pattern (many small auths, high decline rate) to auto-tighten.",
              "The governing principle is graduated response tuned on **fraud caught per unit of legitimate friction**: silent for the clean majority, challenge the ambiguous, hard-block only high-confidence abuse. Every block is logged, auditable, and reversible, and confirmed outcomes feed back to retrain. Common wrong turn: a blanket CAPTCHA or hard block on any suspicious login. It tanks conversion, floods support with locked-out real users, and still fails against modern CAPTCHA-solving bots.",
            ],
          },
          practice: {
            id: "sd-l8-bot-fraud-ato-practice",
            prompt:
              "Design bot and fraud defense for a concert-ticket platform (think Ticketmaster on an on-sale) where scalper bots try to buy the entire inventory in the first 90 seconds using thousands of residential-proxy IPs and pre-created verified accounts. Lead with how you keep inventory reaching real fans without a hard CAPTCHA wall that collapses under the on-sale spike.",
            thinkAbout: [
              "Why does a virtual waiting room neutralize the 'fastest bot wins' race?",
              "Why lean on device/behavioral signals when IP reputation is weak?",
              "How do purchase-side limits and account-linkage beat pre-created accounts?",
            ],
            modelAnswerOutline: [
              "Assumptions: a hyped on-sale, 20k tickets, hundreds of thousands of real fans plus scalper botnets arriving in the same 90-second window. The adversary is well-funded: rotating residential proxies (so IP reputation is weak), aged accounts with verified phone/email (so signup friction already happened), and headless-browser automation.",
              "**Virtual waiting room (the core move).** All users are admitted to a queue at the edge (Queue-it style or homegrown) before they can reach the buy flow, and released at a controlled rate. This flattens the 90-second spike into manageable throughput, removes the 'fastest bot wins' race, and gives me time to score each session. Queue position is issued as a signed token so it cannot be forged or parallelized.",
              "**Device and behavioral signals** (because IP reputation is weak): TLS/JA3 fingerprints, headless-browser detection, and behavioral biometrics (real humans move a mouse and hesitate; bots do not). Sessions get a risk score; high-risk sessions are throttled or shadow-queued rather than hard-blocked (a hard block tells the attacker exactly what tripped and invites tuning).",
              "**Purchase-side limits** against pre-created accounts: strict tickets-per-account, per-payment-instrument, and per-device caps, plus linking accounts that share a device fingerprint or payment method so one operator's 500 accounts count as one entity. Payment-instrument velocity catches the same card funding many 'different' accounts.",
              "**Graduated friction:** defer the hard CAPTCHA to only the highest-risk sessions, because a blanket CAPTCHA at on-sale peak both frustrates fans and is solvable by paid solver services anyway. Post-purchase, run asynchronous fraud review and cancel/reclaim orders that later score as bot-bought, a reversible auditable backstop that does not add real-time friction.",
              "Common wrong turn: treating this as pure rate limiting by IP. Residential proxies defeat IP limits, so identity-, device-, and payment-linkage plus a waiting room are what actually protect inventory.",
            ],
          },
        },
        {
          id: "sd-l8-threat-modeling-zerotrust",
          title: "Threat Modeling & Zero-Trust Architecture",
          summary:
            "How to walk a data-flow diagram with STRIDE, and what replaces the VPN once you stop trusting network location and verify every internal hop.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["threat-modeling", "zero-trust", "stride"],
          teach: {
            markdown: threatModelingZerotrustTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-threat-modeling-zerotrust-apply",
            prompt:
              "Produce a threat model for a payments feature using STRIDE, then redesign a flat internal network into a zero-trust model for microservices.",
            thinkAbout: [
              "What does STRIDE enumerate, and what are the core secure-design principles?",
              "What does 'never trust, always verify' change about internal traffic?",
              "How do you limit lateral movement and blast radius?",
            ],
            modelAnswerOutline: [
              "Assumptions: a `CheckoutService` takes a payment request from a browser, calls a `PaymentService` that talks to a third-party processor (Stripe), and writes an order to a database. Today all internal services sit on one flat VPC subnet behind a VPN; any service can reach any other.",
              "**STRIDE over the payment data flow.** Trust boundaries: browser to Checkout, Checkout to Payment, Payment to Stripe, services to database. Spoofing: a caller impersonates a user or service -> strong user auth (session + MFA for high value) and workload identity + mTLS between services. Tampering: amount or recipient altered or a request replayed -> TLS everywhere, server-side price recomputation (never trust client-sent totals), idempotency keys. Repudiation: a user denies a charge -> tamper-evident audit log. Information disclosure: card data leaks -> never touch raw PANs, tokenize via Stripe, encrypt PII at rest. DoS: checkout flooded -> rate limits and quotas. Elevation: a low-privilege service reaches payment internals -> least privilege and authorization checks on every call.",
              "**Zero-trust redesign.** Remove implicit network trust. Give every service a SPIFFE identity issued by SPIRE (or cloud IAM), and put all traffic through a service mesh (Istio) enforcing mTLS, so PaymentService only accepts calls that cryptographically prove they came from CheckoutService. Apply micro-segmentation with default-deny network policy: CheckoutService may reach PaymentService and the order DB, nothing else; PaymentService may reach Stripe and its own DB, nothing else.",
              "**Human access and mediation.** Replace the VPN for human/admin access with an identity-aware proxy (BeyondCorp / IAP) that verifies user and device per request. Enforce complete mediation: authorization is checked on every request, not once at login.",
              "**Blast radius:** if CheckoutService is compromised, its identity is scoped, it can reach only Payment and its DB, mTLS stops it impersonating anything else, and every attempt is logged, so lateral movement is contained and visible.",
              "Common wrong turn: treating 'we have a VPN and a firewall' as security. Once inside, a flat network lets one compromised pod roam freely; zero-trust removes that implicit interior trust.",
            ],
          },
          practice: {
            id: "sd-l8-threat-modeling-zerotrust-practice",
            prompt:
              "Explain how you would run a threat-modeling exercise and a zero-trust rollout for a 200-service platform migrating off a flat corporate network (think a bank moving from perimeter VPN to BeyondCorp) without a big-bang cutover. Lead with how you sequence the migration so nothing breaks and you get blast-radius reduction early.",
            thinkAbout: [
              "Why scope threat modeling to the highest-risk services first?",
              "Why is permissive-then-strict mTLS the survivable path?",
              "Why does enforcing strict mTLS before mapping the call graph break things?",
            ],
            modelAnswerOutline: [
              "Assumptions: ~200 microservices, thousands of employees, a flat network reachable via corporate VPN, strict audit and uptime requirements. A big-bang 'turn on mTLS everywhere Monday' is a guaranteed outage, so I sequence it.",
              "**Threat modeling first, but scoped.** I do not threat-model all 200 services at once. I rank services by data sensitivity and exposure (payments, PII stores, auth, internet-facing edges), run STRIDE data-flow sessions on the top tier, and feed findings into the migration order so the highest-risk trust boundaries get zero-trust protection first. Threat modeling becomes a required step in the design-review template for all new services, so the problem stops growing.",
              "**Phase 1: establish workload identity.** Deploy SPIRE (or adopt cloud IAM identities) and issue every service an identity, with no enforcement yet. **Phase 2: mesh in permissive mode.** Deploy the service mesh (Istio/Linkerd) with mTLS in **permissive mode**, where it accepts both plaintext and mTLS and reports which calls are already mutually authenticated. This surfaces the real call graph without breaking anything.",
              "**Phase 3: strict cutover service by service.** Flip destinations to **strict mTLS** once their inbound callers are all authenticated, and layer in authorization policies (which identities may call which endpoints). **Phase 4: micro-segmentation** the same incremental way, using the observed call graph to write least-privilege default-deny policies. **Phase 5:** replace VPN access to internal apps with an identity-aware proxy (BeyondCorp/IAP) that checks user and device posture per request, retiring the VPN once coverage is complete.",
              "I get blast-radius reduction early because the highest-risk services move first, and permissive-then-strict means every step is observable and reversible.",
              "Common wrong turn: enforcing strict mTLS globally before mapping the actual call graph. You will break undocumented dependencies and trigger a rollback that discredits the whole initiative. Permissive mode plus incremental strict cutover is what makes a 200-service migration survivable.",
            ],
          },
        },
      ],
    },
    {
      id: "sd-l8-m5",
      title: "Privacy, Compliance & Audit",
      description:
        "Translate regulations (GDPR, SOC 2, HIPAA, PCI-DSS) into concrete architecture instead of legalese, build a data platform that can actually find and erase every copy of one user's PII, design tamper-evident audit trails and a secure build pipeline with no long-lived secrets, and run a breach response for a compromised key without either losing forensic evidence or logging every user out.",
      lessons: [
        {
          id: "sd-l8-compliance-frameworks",
          title: "Compliance Frameworks & Regulatory Design",
          summary:
            "GDPR, SOC 2, HIPAA and PCI as architecture: the control baseline you build once, and why data residency is a sharding decision, not a checkbox.",
          estimatedMinutes: 30,
          difficulty: "medium",
          skills: ["compliance", "gdpr", "pci"],
          teach: {
            markdown: complianceFrameworksTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-compliance-frameworks-apply",
            prompt:
              "Design a system handling EU health and payment data to satisfy overlapping GDPR, SOC 2, PCI-DSS, and HIPAA controls, and show which controls you build once versus per-framework.",
            thinkAbout: [
              "What baseline controls do the frameworks share?",
              "How does data residency drive architecture?",
              "How does tokenization reduce PCI scope?",
            ],
            modelAnswerOutline: [
              "Assumptions: a telehealth product taking EU patients, storing health records (HIPAA-style PHI plus GDPR special-category data) and taking card payments (PCI-DSS), sold to enterprises who demand a SOC 2 Type II report. Strategy: build one control baseline, then bolt on framework-specific pieces, and aggressively reduce scope so fewer systems face audit.",
              "**Shared baseline (built once):** TLS 1.2+ everywhere, AES-256 at rest with keys in a managed KMS (envelope encryption, per-tenant data keys), RBAC plus ABAC with mandatory MFA and least privilege, centralized immutable logging, tested encrypted backups with a documented RTO/RPO, and change management through pull requests and ticketed approvals. This single stack satisfies most of GDPR Art. 32, HIPAA safeguards, PCI encryption/access requirements, and SOC 2 security criteria at once.",
              "**Data residency (the architectural driver):** shard by region. EU patient PHI is stored and processed only in eu-central-1, with region-pinned databases, region-local backups, and CDN/log sinks that never leave the EU. Any transfer to a US analytics team rides on SCCs plus the Data Privacy Framework, and the pipeline is built so residency holds by construction, not by policy memo.",
              "**Scope reduction via tokenization:** I never store the PAN. The browser sends the card straight to Stripe (a PCI Level 1 provider), which returns a token my systems persist. This drops nearly all of my services out of PCI scope, leaving only the thin payment-initiation path to assess. Similarly I minimize PHI: store what treatment requires, nothing more.",
              "**Framework-specific additions:** sign a BAA with every subprocessor touching PHI (hosting, email, monitoring), stand up DSAR and erasure workflows for GDPR rights, run a DPIA before launch, and instrument the controls to produce SOC 2 evidence (access reviews quarterly, change logs, uptime and incident records) over a 6 to 12 month observation window.",
              "Common wrong turn: treating residency as a checkbox. Using a globally-replicated table or a US-terminating CDN silently exports EU data and breaks GDPR no matter what the privacy policy says.",
            ],
          },
          practice: {
            id: "sd-l8-compliance-frameworks-practice",
            prompt:
              "Design the compliance architecture for a US fintech (a Chime-style neobank) expanding into Germany, handling both cardholder data and bank-account data for 5 million EU users, and explain how you re-architect a single global platform into a residency-compliant one.",
            thinkAbout: [
              "How do you split a global monolith into region cells for residency?",
              "How do you get analytics value without exporting EU personal data?",
              "Why is a Frankfurt read replica not 'EU residency'?",
            ],
            modelAnswerOutline: [
              "Assumptions: the existing platform is a single US-region monolith on AWS us-east-1 with a global Aurora database and a shared analytics lake. EU launch triggers GDPR, PSD2/SCA for payments, and continued PCI-DSS. The hard problem is residency, not throughput.",
              "**Re-architecture into region cells.** Stand up an eu-central-1 cell with its own Aurora cluster, its own KMS keys, and its own object storage, and route EU users to it via geo-aware DNS and an identity home-region attribute. EU personal and account data is written only in the EU cell. The US cell stays authoritative for US users. This is 'regional sharding' from residency made real: no global table spanning both.",
              "**Payments:** keep tokenizing cards through a PCI provider so PAN never lands in either cell, and add PSD2 Strong Customer Authentication (SCA) at the EU payment flow via 3-D Secure.",
              "**Analytics without leaking residency:** rather than shipping raw EU rows to the US lake, pseudonymize and aggregate inside the EU, then export only de-identified aggregates under SCCs. Cross-region control-plane traffic (deploys, config) is fine; cross-region personal data is not.",
              "**Controls and evidence:** replicate the shared baseline (encryption, RBAC/MFA, logging) into the EU cell, appoint an EU representative and run a DPIA, and stand up local DSAR/erasure so an EU regulator sees a compliant, self-contained processor.",
              "Common wrong turn: bolting a read replica of the global DB into Frankfurt and calling it 'EU residency.' The write path and backups still live in the US, so EU data is still exported. Residency means the authoritative copy and its backups stay in-region.",
            ],
          },
        },
        {
          id: "sd-l8-pii-dsar-privacy",
          title: "PII Governance, DSAR/Erasure & Privacy Engineering",
          summary:
            "Why one DELETE statement is not GDPR erasure, and how crypto-shredding a per-user key erases the copies frozen inside immutable backups.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["pii", "dsar", "privacy-engineering"],
          teach: {
            markdown: piiDsarPrivacyTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l8-pii-dsar-privacy-apply",
            prompt:
              "Design a data platform that can find and delete every copy of one user's PII within 30 days across all stores, and can share analytics data while minimizing re-identification risk.",
            thinkAbout: [
              "How do you locate every copy of a user's PII?",
              "How does crypto-shredding handle erasure across backups?",
              "How do anonymization, pseudonymization, and tokenization differ?",
            ],
            modelAnswerOutline: [
              "Assumptions: a consumer app under GDPR with PII spread across Postgres (primary + replicas), Redis, OpenSearch, an S3/Parquet lake feeding analytics, Kafka, application logs, and third parties (Stripe, Segment, SendGrid). Legal deadline is 30 days.",
              "**Find it first:** a data catalog tags every field's sensitivity and records its home store. Classification is enforced at write time so no PII column is uncatalogued. This inventory makes 'delete the user' deterministic rather than a hunt.",
              "**Rights orchestration:** a DSAR/erasure service keyed on `user_id` writes a request record, then fans out jobs to every registered store and tracks per-store completion against the 30-day clock, producing an auditable trail.",
              "**Erasure across stores:** direct DELETE in Postgres and replicas, key eviction in Redis, delete-by-query in OpenSearch, tombstone-plus-compaction to physically rewrite Parquet files in the lake, and deletion-API calls to Stripe/Segment/SendGrid with stored receipts. Logs get short retention and PII-scrubbing at ingest so old logs age out.",
              "**Backups via crypto-shredding:** each user's data is encrypted with a per-user data key in KMS. Erasure destroys that key, so the ciphertext frozen in immutable backups becomes unrecoverable. I keep backups immutable (ransomware defense) and still achieve effective erasure, the pattern regulators accept. Retention conflicts are per-field: I erase profile and marketing data but retain legally-required financial records (pseudonymized) with a documented lawful basis.",
              "**Safe analytics sharing:** I never share raw PII. For internal analytics I pseudonymize (reversible token, key held separately). For external or broad sharing I anonymize and enforce k-anonymity so no group is a single person, or apply differential privacy (noise injection) so one individual's presence never shifts a result. Common wrong turn: claiming GDPR erasure while ignoring backups, caches, search, and third-party processors, leaving the user fully recoverable from a replica, a search index, or a vendor.",
            ],
          },
          practice: {
            id: "sd-l8-pii-dsar-privacy-practice",
            prompt:
              "Design the 'delete my account' pipeline for a Spotify-scale platform (500M+ users, PII in Cassandra, Kafka, a petabyte-scale data lake, ML feature stores, and dozens of third-party ad and analytics vendors), meeting a 30-day SLA at that scale.",
            thinkAbout: [
              "Why is event-driven per-owner erasure better than a synchronous orchestrator at this scale?",
              "How do you erase from a petabyte lake without rewriting it per request?",
              "Why does a Cassandra delete only write a tombstone (a marker that hides the row), and why does the grace period before that row is really purged matter for real deletion?",
            ],
            modelAnswerOutline: [
              "Assumptions: 500M users, high erasure request volume, PII replicated across Cassandra (multi-region), Kafka event streams, a petabyte S3 lake, an ML feature store, and 30+ vendors. Scale makes both discovery and lake rewriting the hard parts.",
              "**Event-driven fan-out.** An erasure request publishes a `UserDeletionRequested(user_id)` event to Kafka. Every data-owning system subscribes and is responsible for erasing its own copy, then emits a `DeletionCompleted(user_id, system)` ack. A central coordinator tracks acks against the 30-day SLA and escalates stragglers. This scales far better than a synchronous orchestrator calling dozens of systems.",
              "**Live stores:** Cassandra deletes emit tombstones; I must ensure `gc_grace_seconds` (the window a tombstone is kept before compaction really drops the row, which exists so a replica that was offline during the delete cannot resurrect it) and repair actually purge them across regions, not just mask them. Feature store rows and cached vectors are deleted or invalidated so the ML models stop seeing the user.",
              "**Petabyte lake:** you cannot rewrite a petabyte on every request. Two moves: (1) crypto-shred, per-user keys so destroying a key neutralizes lake and backup copies instantly without a rewrite, and (2) batch physical deletion via a table format (Apache Iceberg/Hudi/Delta) that supports row-level deletes and periodic compaction, so tombstones from many users are applied in scheduled compaction rather than per-request. Crypto-shredding is what makes the 30-day SLA feasible at this scale.",
              "**Third parties:** call each vendor's deletion API (or suppression list where deletion is not offered), store the receipt, and treat a missing ack as an SLA breach to chase. Streams and backups: Kafka topics with PII get short retention plus crypto-shredding; immutable backups are handled entirely by key destruction.",
              "Common wrong turn: trying to synchronously find and rewrite every copy at request time. At 500M users and petabyte lakes that never meets the SLA. Crypto-shredding plus event-driven per-owner erasure plus batched compaction is the scalable pattern.",
            ],
          },
        },
        {
          id: "sd-l8-audit-supplychain",
          title: "Audit Logging, OWASP & Supply-Chain Security",
          summary:
            "What makes an audit log tamper-evident, why BOLA tops the OWASP API list, and how SBOMs and signed builds secure the code you did not write.",
          estimatedMinutes: 30,
          difficulty: "hard",
          skills: ["audit-logging", "owasp", "supply-chain"],
          teach: {
            markdown: auditSupplychainTeach,
            estimatedMinutes: 12,
          },
          apply: {
            id: "sd-l8-audit-supplychain-apply",
            prompt:
              "Design a tamper-evident audit-logging system for sensitive and admin actions, and secure the build-and-deploy pipeline and service-to-service auth with no long-lived secrets.",
            thinkAbout: [
              "What makes an audit log tamper-evident, and what do you capture?",
              "Which OWASP API risks must the gateway defend?",
              "How do SBOM, signing, and workload identity secure the supply chain?",
            ],
            modelAnswerOutline: [
              "Assumptions: a multi-service SaaS where admins can change tenant settings, export data, and impersonate users, and the pipeline builds container images in CI and deploys to Kubernetes.",
              "**Audit logging:** a dedicated audit service, separate from app logs, exposes an append-only write API. Every sensitive or admin action emits an event capturing actor identity, action, resource id, timestamp, source IP/session, and result. Entries are hash-chained (each stores the previous entry's hash) and persisted to S3 with Object Lock in compliance mode (WORM), so neither an attacker with admin nor an insider can silently rewrite history, and any tampering breaks the chain. I deliberately keep PII and secrets out of the payload (log 'exported dataset 789,' not its rows).",
              "**OWASP defenses:** the gateway does schema/input validation, rate limiting, and authentication, and all queries are parameterized. The critical control lives in the services: object-level authorization (BOLA/IDOR) on every access, verifying the caller owns the object rather than trusting an ID from the URL. I also block SSRF by allowlisting any server-side URL fetches (protecting the cloud metadata endpoint) and reject mass assignment by binding to explicit DTOs, never the raw request body.",
              "**Supply chain:** CI generates an SBOM (CycloneDX) for every build and runs SCA scanning to fail the build on known-vulnerable dependencies. Images are signed with cosign and carry SLSA provenance, and the cluster admission controller refuses to run any image lacking a valid signature, so an attacker cannot inject a swapped image.",
              "**No long-lived secrets:** the CI job and each pod use OIDC federation / SPIFFE to exchange their workload identity for short-lived (15-minute) cloud credentials from the secrets manager, instead of a static key in an env var. There is no standing secret to steal or leak.",
              "Common wrong turn: dumping PII or secrets into logs, or having no audit trail at all for admin actions, so a malicious admin leaves no trace.",
            ],
          },
          practice: {
            id: "sd-l8-audit-supplychain-practice",
            prompt:
              "Design the audit and supply-chain security for a healthcare records platform (Epic-style EHR) where every access to a patient chart must be logged for HIPAA, clinicians legitimately need broad read access, and a compromised build could endanger patient safety.",
            thinkAbout: [
              "Why is the unauthorized read the primary breach in healthcare?",
              "How does break-the-glass replace a hard BOLA denial with a monitored path?",
              "Why does a compromised build raise the supply-chain bar for patient safety?",
            ],
            modelAnswerOutline: [
              "Assumptions: an EHR where thousands of clinicians read millions of charts daily. HIPAA requires an audit control recording every PHI access, and the threat model includes both external attackers and curious insiders (the classic 'employee looks up a celebrity's chart').",
              "**Audit at read scale:** unlike most systems, here reads are the sensitive event, so I log every chart view, not just writes. Each event captures clinician identity, patient id, action (view/edit/print/export), timestamp, and the access context (which encounter or care relationship justified it). Volume is huge, so events stream through Kafka into a WORM audit store (Object Lock) with hash chaining, and a downstream anomaly detector flags access without a care relationship (an ER nurse opening a chart from a different hospital, or a spike of VIP lookups). The log's value is catching the insider who had valid credentials but no legitimate reason.",
              "**Authorization nuance:** clinicians need broad access for emergencies (break-the-glass), so I do not hard-block; instead break-the-glass access is allowed but heavily logged and reviewed, turning a BOLA-style hard denial into a monitored, accountable path. Object-level checks still apply for non-clinical roles.",
              "**Supply chain and patient safety:** a compromised deploy could alter dosing logic, so the bar is high. Every image is SBOM-inventoried, SCA-scanned, signed with cosign, and carries SLSA provenance, and the K8s admission controller refuses unsigned or unattested images. CI uses OIDC federation for short-lived credentials, no static keys. A signed, provenance-attested pipeline means a swapped or backdoored build cannot reach production undetected.",
              "Common wrong turn: logging only writes. In healthcare the unauthorized read is the primary breach, so an audit design that ignores reads fails HIPAA and misses the insider entirely.",
            ],
          },
        },
        {
          id: "sd-l8-incident-breach-response",
          title: "Security Incident & Breach Response, Key Compromise",
          summary:
            "How to rotate a compromised signing key without logging every user out, and why containment has to come before you wipe a single host.",
          estimatedMinutes: 35,
          difficulty: "hard",
          skills: ["security", "incident-response", "compliance"],
          teach: {
            markdown: incidentBreachResponseTeach,
            estimatedMinutes: 14,
          },
          apply: {
            id: "sd-l8-incident-breach-response-apply",
            prompt:
              "Design the incident and breach response plan for a compromised signing key in a multi-tenant SaaS, covering detection, containment, key rotation and revocation without downtime, forensic evidence, and regulatory notification.",
            thinkAbout: [
              "What are the ordered phases of incident response, and what is the goal of each?",
              "How do you rotate and revoke a widely-used key without taking the whole system down?",
              "What legal and forensic obligations start the moment you confirm a breach?",
            ],
            modelAnswerOutline: [
              "Assumptions: a multi-tenant SaaS under GDPR whose JWT signing key (or a privileged API key) is compromised and may already have been used to mint valid tokens. The key is used to verify every session, so a naive revocation logs everyone out.",
              "**The loop:** detection, containment, eradication, recovery, lessons-learned in order, with forensics and legal running in parallel from hour zero.",
              "**Detection:** a SIEM aggregates logs and alerts on anomalous key usage, geo/velocity anomalies, and honeytoken hits, and I keep an intake path because an outside party may report it first. Confirming the compromise starts every downstream clock. **Containment:** isolate affected systems (drop them from the load balancer, cut egress) and revoke active sessions, but do not wipe anything yet, because eradication before evidence preservation destroys forensics.",
              "**Key rotation without downtime (the crux):** because I publish keys via a JWKS with a `kid` per token and support overlapping validity, I add a new signing key to the JWKS (verifiers now accept both), flip signing to the new key, then remove the compromised `kid`. Nobody is logged out during the overlap. Under active compromise I compress the window: shrink token TTLs so attacker-minted tokens expire fast, pull the bad `kid`, and force re-authentication for affected sessions. Short-lived creds from Vault/KMS make this routine.",
              "**Eradication and recovery:** remove the foothold, rotate every potentially-exposed secret, restore from known-good state, and watch for reinfection. Immutable, object-locked backups give a clean recovery path if ransomware was involved. **Forensics (parallel):** snapshot volumes and preserve immutable logs before cleanup, with chain of custody. **Legal (parallel):** GDPR's 72-hour notification clock to the supervisory authority starts the moment I become aware, so legal and comms are activated at hour zero, and I notify affected tenants without undue delay if risk is high.",
              "Common wrong turn: wiping and rebuilding immediately to 'fix it fast,' which destroys forensic evidence, and doing a hard key cutover that logs out every tenant, converting a breach into a self-inflicted outage.",
            ],
          },
          practice: {
            id: "sd-l8-incident-breach-response-practice",
            prompt:
              "Design the breach response for a compromised root Certificate Authority signing key at a payments provider (a Stripe-scale system) where the key secures mTLS between thousands of internal services and any rotation risks a full internal outage.",
            thinkAbout: [
              "Why is a root CA harder to rotate than a JWT signing key?",
              "Why can a compromised root not cross-sign its own replacement?",
              "How do you contain the compromise while the staged rotation is in flight?",
            ],
            modelAnswerOutline: [
              "Assumptions: the compromised key is the private key of an internal root CA that signs the certificates every service uses for mTLS. Thousands of services trust this root. Naively revoking it makes every service distrust every other service at once: a total internal outage. This is the highest-stakes version of 'rotate a widely-used key.'",
              "**Why it is hard:** unlike a JWT signing key, a root CA is a trust anchor baked into every service's trust store. You cannot just publish a new one and flip; every workload has to trust the new root before you can stop trusting the old one.",
              "**Staged trust distribution:** (1) generate a new root CA in an HSM, (2) push the new root into every service's trust bundle so services trust BOTH old and new roots (a config rollout, not a cutover), (3) once telemetry confirms every workload trusts the new root, reissue leaf/intermediate certs signed by the new root (short-lived, via SPIFFE/SPIRE so this is automated and fast), (4) only then remove the compromised root from trust stores. The overlap window prevents the outage, the same overlapping-validity principle as JWKS applied to a PKI trust anchor. Note what I deliberately do not do: cross-sign the new root with the old one. That is the usual way to launch a root nobody trusts yet, but here the old root's private key is exactly what leaked, so any chain terminating at it is a chain the attacker can forge too.",
              "**Containment meanwhile:** shrink certificate TTLs hard (SPIFFE issues minutes-long certs), and use the CRL/OCSP path to revoke the specific compromised intermediates without yet touching the root.",
              "**Detection and forensics:** CA usage is tightly audited, so alert on any signing operation not originating from the approved issuance pipeline, and preserve HSM audit logs (they are your chain of custody). Legal: a payments provider under PCI-DSS plus GDPR notifies card networks/acquirers and the supervisory authority on the regulatory clocks, in parallel with the technical response.",
              "Common wrong turn: revoking the root immediately. It is decisive and catastrophic, freezing all internal mTLS. Staged trust-bundle distribution is the only way to rotate a compromised trust anchor without downtime.",
            ],
          },
        },
      ],
    },
  ],
}
