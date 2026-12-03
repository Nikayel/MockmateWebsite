/**
 * Voice-recording retention cron
 *
 * Deletes stored voice recordings (Cloud Storage audio + Firestore document) whose
 * `deleteAfter` has passed. Each recording's deadline is set at upload from the
 * strictest jurisdiction rule that applied (12 months today; see lib/voice-data).
 * This enforces the retention schedule published in the Privacy Policy, so it must
 * keep running even when the VOICE_DATA_COLLECTION flag is off.
 *
 * Schedule: daily, on cron-job.org (see app/api/cron/README.md). Auth: Bearer CRON_SECRET.
 */
import { NextRequest, NextResponse } from "next/server"
import { verifyCronRequest } from "@/lib/cron-auth"
import { logger } from "@/lib/logger"
import { voiceRecordingsBucketName } from "@/lib/voice-data/config"
import { purgeExpiredRecordings } from "@/lib/voice-data/recordings-store"

const cronLogger = logger.child({ service: "cron-voice-recordings-retention" })

export async function GET(request: NextRequest) {
  const auth = verifyCronRequest(request)
  if (!auth.ok) {
    if (auth.status === 500) cronLogger.error("CRON_SECRET not configured")
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  if (!voiceRecordingsBucketName()) {
    return NextResponse.json({ skipped: "VOICE_RECORDINGS_BUCKET not configured", deleted: 0 })
  }

  try {
    const result = await purgeExpiredRecordings()
    cronLogger.info("Voice recording retention run complete", result)
    return NextResponse.json(result)
  } catch (error) {
    cronLogger.error("Voice recording retention run failed", { error })
    return NextResponse.json({ error: "Retention run failed" }, { status: 500 })
  }
}
