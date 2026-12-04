/**
 * Tutorial progress service. Two layers:
 *  - the Zod input schema (the trust boundary — server owns userId/timestamps), and
 *  - the upsert/get compose logic against the centralized Firebase Admin mock (vitest.setup.ts,
 *    where `doc().get()` resolves to a non-existent doc, exercising the create path).
 */
import { describe, it, expect } from "vitest"
import {
  MAX_PROGRESS_BATCH_SIZE,
  getLessonProgress,
  progressDocId,
  tutorialProgressBatchInputSchema,
  tutorialProgressInputSchema,
  upsertLessonProgress,
  upsertLessonProgressBatch,
} from "../progress"

const validInput = {
  lessonId: "py-l1-temperature",
  levelId: 1,
  sections: { teach: "completed", apply: "completed", practice: "not_started" },
  lessonStatus: "in_progress",
}

describe("tutorialProgressInputSchema", () => {
  it("accepts a minimal valid input", () => {
    expect(tutorialProgressInputSchema.safeParse(validInput).success).toBe(true)
  })

  it("accepts optional lastExerciseScore and completedAt", () => {
    const result = tutorialProgressInputSchema.safeParse({
      ...validInput,
      sections: { teach: "completed", apply: "completed", practice: "completed" },
      lessonStatus: "completed",
      lastExerciseScore: 100,
      completedAt: "2026-06-30T12:00:00.000Z",
    })
    expect(result.success).toBe(true)
  })

  it("accepts level 0 (System Design's interview-method level)", () => {
    expect(tutorialProgressInputSchema.safeParse({ ...validInput, levelId: 0 }).success).toBe(true)
  })

  it("accepts level 12 (System Design's last level)", () => {
    expect(tutorialProgressInputSchema.safeParse({ ...validInput, levelId: 12 }).success).toBe(true)
  })

  it("rejects an out-of-range level id", () => {
    // 0–12 span the shared TutorialLevelId range (SD L0-12, SQL L1-5, Python L1-4); 13 is out of range.
    expect(tutorialProgressInputSchema.safeParse({ ...validInput, levelId: 13 }).success).toBe(
      false
    )
    expect(tutorialProgressInputSchema.safeParse({ ...validInput, levelId: -1 }).success).toBe(
      false
    )
  })

  it("rejects an invalid section status", () => {
    const result = tutorialProgressInputSchema.safeParse({
      ...validInput,
      sections: { ...validInput.sections, teach: "skipped" },
    })
    expect(result.success).toBe(false)
  })

  it("rejects a missing lessonId", () => {
    const { lessonId, ...rest } = validInput
    void lessonId
    expect(tutorialProgressInputSchema.safeParse(rest).success).toBe(false)
  })

  it("rejects an out-of-range score", () => {
    expect(
      tutorialProgressInputSchema.safeParse({ ...validInput, lastExerciseScore: 150 }).success
    ).toBe(false)
  })
})

describe("progressDocId", () => {
  it("composes `${uid}__${lessonId}`", () => {
    expect(progressDocId("user-1", "py-l1-temperature")).toBe("user-1__py-l1-temperature")
  })
})

describe("upsertLessonProgress (create path)", () => {
  it("stamps the server-owned userId + timestamps and omits undefined fields", async () => {
    const result = await upsertLessonProgress("user-1", validInput)
    expect(result.userId).toBe("user-1")
    expect(result.lessonId).toBe("py-l1-temperature")
    expect(result.levelId).toBe(1)
    // On create, startedAt and updatedAt are the same stamp.
    expect(result.startedAt).toBe(result.updatedAt)
    expect(typeof result.updatedAt).toBe("string")
    // in_progress → no completedAt; no score provided → omitted (never written as undefined).
    expect("completedAt" in result).toBe(false)
    expect("lastExerciseScore" in result).toBe(false)
  })

  it("sets completedAt and records the score when the lesson is completed", async () => {
    const result = await upsertLessonProgress("user-1", {
      ...validInput,
      sections: { teach: "completed", apply: "completed", practice: "completed" },
      lessonStatus: "completed",
      lastExerciseScore: 100,
    })
    expect(result.lessonStatus).toBe("completed")
    expect(typeof result.completedAt).toBe("string")
    expect(result.lastExerciseScore).toBe(100)
  })
})

describe("getLessonProgress", () => {
  it("returns null when the document does not exist", async () => {
    expect(await getLessonProgress("user-1", "missing-lesson")).toBeNull()
  })
})

describe("tutorialProgressBatchInputSchema & upsertLessonProgressBatch", () => {
  it("rejects empty batches and batches exceeding MAX_PROGRESS_BATCH_SIZE", () => {
    expect(tutorialProgressBatchInputSchema.safeParse({ items: [] }).success).toBe(false)
    const oversized = Array.from({ length: MAX_PROGRESS_BATCH_SIZE + 1 }, (_, i) => ({
      ...validInput,
      lessonId: `sd-l1-item-${i}`,
    }))
    expect(tutorialProgressBatchInputSchema.safeParse({ items: oversized }).success).toBe(false)
  })

  it("deduplicates duplicate lessonIds and upserts all items", async () => {
    const results = await upsertLessonProgressBatch("user-1", [
      { ...validInput, lessonId: "sd-l1-dns", levelId: 1, lessonStatus: "not_started" },
      {
        ...validInput,
        lessonId: "sd-l1-dns",
        levelId: 1,
        sections: { teach: "completed", apply: "completed", practice: "completed" },
        lessonStatus: "completed",
      },
      {
        ...validInput,
        lessonId: "sd-l1-tls-https",
        levelId: 1,
        sections: { teach: "completed", apply: "completed", practice: "completed" },
        lessonStatus: "completed",
      },
    ])
    expect(results).toHaveLength(2)
    expect(results.map((r) => r.lessonId)).toEqual(["sd-l1-dns", "sd-l1-tls-https"])
    expect(results.every((r) => r.lessonStatus === "completed" && r.userId === "user-1")).toBe(true)
  })
})
