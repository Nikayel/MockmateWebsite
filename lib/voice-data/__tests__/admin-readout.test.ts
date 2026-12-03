import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/firebase-admin", () => ({ adminDb: {}, adminAuth: {} }))

import { deletionStatus } from "../admin-readout"

const NOW = new Date("2026-12-10T00:00:00.000Z")

describe("deletionStatus", () => {
  it("has no deadline when nothing is held", () => {
    expect(
      deletionStatus(
        { optedIn: false, decidedAt: "2026-01-01T00:00:00.000Z" },
        { recordingCount: 0, nextDeletionAt: null },
        NOW
      )
    ).toEqual({ deletionDeadline: null, overdue: false })
  })

  it("gives an opted-out user 30 days from withdrawal, then flags anything still held", () => {
    const held = { recordingCount: 1, nextDeletionAt: "2027-06-01T00:00:00.000Z" }
    expect(
      deletionStatus({ optedIn: false, decidedAt: "2026-12-01T00:00:00.000Z" }, held, NOW)
    ).toEqual({ deletionDeadline: "2026-12-31T00:00:00.000Z", overdue: false })
    expect(
      deletionStatus({ optedIn: false, decidedAt: "2026-11-01T00:00:00.000Z" }, held, NOW).overdue
    ).toBe(true)
  })

  it("uses the next retention date for an opted-in user and flags a missed one", () => {
    const consent = { optedIn: true, decidedAt: "2026-01-01T00:00:00.000Z" }
    expect(
      deletionStatus(
        consent,
        { recordingCount: 3, nextDeletionAt: "2027-01-05T00:00:00.000Z" },
        NOW
      )
    ).toEqual({ deletionDeadline: "2027-01-05T00:00:00.000Z", overdue: false })
    expect(
      deletionStatus(
        consent,
        { recordingCount: 3, nextDeletionAt: "2026-12-09T00:00:00.000Z" },
        NOW
      ).overdue
    ).toBe(true)
  })
})

/**
 * Each admin query filters on one field and orders by another, which Firestore
 * refuses at runtime without a composite index. This pins them so a query change
 * that drops its index fails here instead of as a 500 in the admin panel.
 */
describe("voice data indexes", () => {
  const indexes = (
    JSON.parse(readFileSync(join(process.cwd(), "firestore.indexes.json"), "utf8")) as {
      indexes: Array<{
        collectionGroup: string
        fields: Array<{ fieldPath: string; order?: string }>
      }>
    }
  ).indexes

  const has = (collection: string, fields: Array<[string, string]>) =>
    indexes.some(
      (index) =>
        index.collectionGroup === collection &&
        index.fields.length === fields.length &&
        index.fields.every((f, i) => f.fieldPath === fields[i][0] && f.order === fields[i][1])
    )

  it.each([
    [
      "voice_data_consent",
      [
        ["optedIn", "ASCENDING"],
        ["decidedAt", "DESCENDING"],
      ],
    ],
    [
      "voice_recordings",
      [
        ["userId", "ASCENDING"],
        ["createdAt", "DESCENDING"],
      ],
    ],
    [
      "voice_recordings",
      [
        ["userId", "ASCENDING"],
        ["deleteAfter", "ASCENDING"],
      ],
    ],
    [
      "voice_data_events",
      [
        ["type", "ASCENDING"],
        ["createdAt", "DESCENDING"],
      ],
    ],
  ] as Array<[string, Array<[string, string]>]>)(
    "%s has its composite index",
    (collection, fields) => {
      expect(has(collection, fields)).toBe(true)
    }
  )
})
