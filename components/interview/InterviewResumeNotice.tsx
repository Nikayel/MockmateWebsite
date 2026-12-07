"use client"

import Link from "next/link"
import { ArrowRight, Loader2 } from "lucide-react"

/**
 * The holding state for a deep link that is still resolving.
 *
 * `/interview` keeps the browser mounted while `useSessionReopen` loads a session, so something
 * has to fill that window. Showing the picker there would flash a question at a user who already
 * answered it by clicking a link. The escape hatch is here because a deep link can also fail (a
 * scenario id that no longer exists, say), and a spinner with no way out is a dead end.
 */
export function InterviewResumeNotice() {
  return (
    <div className="flex min-h-[45vh] flex-col items-center justify-center gap-4 text-center">
      <Loader2 className="text-muted-foreground h-5 w-5 animate-spin" aria-hidden="true" />
      <p className="text-muted-foreground text-sm" role="status">
        Opening your session
      </p>
      <Link
        href="/interview"
        className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        Browse rounds instead
        <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </Link>
    </div>
  )
}
