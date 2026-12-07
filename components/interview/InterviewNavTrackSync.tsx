"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { activeInterviewNavTrack, type InterviewTrackId } from "./interview-tracks"

/**
 * Reports the current interview track to the header. It lives in its own component so the header
 * can wrap it in Suspense: `useSearchParams` directly in the header would opt every static page
 * out of static rendering. Switching tracks changes only the query, so pathname alone can't tell
 * the Debugging and DSA tabs apart.
 */
export function InterviewNavTrackSync({
  onChange,
}: {
  onChange: (track: InterviewTrackId | null) => void
}) {
  const pathname = usePathname()
  const params = useSearchParams()
  const track = activeInterviewNavTrack(pathname ?? "", params)
  useEffect(() => onChange(track), [track, onChange])
  return null
}
