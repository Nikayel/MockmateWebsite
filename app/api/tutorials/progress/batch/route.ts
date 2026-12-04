import { NextResponse } from "next/server"
import { withAuth } from "@/lib/auth-helpers"
import {
  tutorialProgressBatchInputSchema,
  upsertLessonProgressBatch,
} from "@/lib/tutorials/progress"

// Reads auth headers — must run per-request.
export const dynamic = "force-dynamic"

/**
 * Batch tutorial progress upsert (`PUT /api/tutorials/progress/batch`).
 * Thin handler: authenticate, validate up to 50 items, delegate to `upsertLessonProgressBatch`.
 */
export const PUT = withAuth(async ({ userId, request }) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = tutorialProgressBatchInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid batch progress payload", details: parsed.error.flatten() },
      { status: 400 }
    )
  }

  try {
    const items = await upsertLessonProgressBatch(userId, parsed.data.items)
    return NextResponse.json({ items })
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    return NextResponse.json({ error: "Failed to save batch progress" }, { status: 500 })
  }
})
