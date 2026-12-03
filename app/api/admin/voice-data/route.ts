/**
 * Voice-recording consent readout (admin only).
 *
 * GET /api/admin/voice-data?view=opted-in | opted-out | deletions | events
 *   &type=consent_given | consent_withdrawn | recordings_deleted   (events only)
 *
 * Every view carries the summary counts. Rows name users by email, so this needs
 * VIEW_USERS, the same gate as the Users page.
 */
import { NextResponse } from "next/server"
import { withPermission } from "@/lib/admin/middleware"
import { PERMISSIONS } from "@/lib/admin/rbac"
import {
  listRecordingsDueForDeletion,
  listVoiceConsents,
  listVoiceDataEvents,
  voiceDataSummary,
} from "@/lib/voice-data/admin-readout"
import type { VoiceDataEventType } from "@/lib/voice-data/events"
import { logger } from "@/lib/logger"

export const dynamic = "force-dynamic"

const EVENT_TYPES: readonly VoiceDataEventType[] = [
  "consent_given",
  "consent_withdrawn",
  "recordings_deleted",
]

export const GET = withPermission(PERMISSIONS.VIEW_USERS, async (request) => {
  const params = request.nextUrl.searchParams
  const view = params.get("view") ?? "opted-in"
  const rawType = params.get("type")
  const type = EVENT_TYPES.find((t) => t === rawType) ?? null

  try {
    const summary = await voiceDataSummary()
    if (view === "opted-in" || view === "opted-out") {
      const rows = await listVoiceConsents(view === "opted-in")
      return NextResponse.json({ success: true, summary, rows })
    }
    if (view === "deletions") {
      return NextResponse.json({
        success: true,
        summary,
        rows: await listRecordingsDueForDeletion(),
      })
    }
    if (view === "events") {
      return NextResponse.json({ success: true, summary, rows: await listVoiceDataEvents(type) })
    }
    return NextResponse.json({ success: false, error: "Unknown view" }, { status: 400 })
  } catch (error) {
    logger.error("[admin/voice-data] readout failed", { view, error })
    return NextResponse.json({ success: false, error: "Failed to build readout" }, { status: 500 })
  }
})
