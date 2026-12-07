"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { ArrowRight } from "lucide-react"

import { cn } from "@/lib/utils"
import { Progress } from "@/components/ui/progress"

import { INTERVIEW_TRACKS, interviewTrackPath, type InterviewTrack } from "./interview-tracks"

interface InterviewTrackHeaderProps {
  track: InterviewTrack
  /** Every problem the track owns. Computed from the registry by the browser, never hardcoded. */
  total: number
  /** How many of those the user has finished. */
  completed: number
  navigation?: ReactNode
  collectionLabel?: "rounds" | "labs"
  collectionDescription?: string
  /** Off when the view below has its own progress, so the page never shows two counts. */
  showProgress?: boolean
  children?: ReactNode
}

/**
 * The masthead for a single track: what this round is, how much of it is left, and the way out.
 *
 * The old browser answered "which practice am I in?" with a highlighted pill in a two-tab bar,
 * which is easy to miss and easier to forget. A track is a destination now, so it gets a
 * destination's header, and the way back to the choice is a labelled control rather than a tab
 * the user has to notice.
 */
export function InterviewTrackHeader({
  track,
  total,
  completed,
  children,
  navigation,
  collectionLabel,
  collectionDescription,
  showProgress = true,
}: InterviewTrackHeaderProps) {
  const solvedPercent = total > 0 ? Math.round((completed / total) * 100) : 0
  // There is no chooser page any more (a bare /interview opens Debugging), so the way out of a
  // track is a direct link to the other one. Desktop has the Debugging and DSA header tabs, so the
  // link only shows on narrow screens, where the nav is behind the menu button.
  const otherTrack = INTERVIEW_TRACKS.find((candidate) => candidate.id !== track.id)

  return (
    <header className="mb-4">
      {otherTrack && (
        <div className="flex justify-end md:hidden">
          <Link
            href={interviewTrackPath(otherTrack.id)}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:outline-none"
          >
            Switch to {otherTrack.shortLabel}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      <section
        aria-label={`${track.shortLabel} problem browser`}
        className="border-border bg-card rounded-2xl border p-4"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 items-center gap-2">
              <track.Icon className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
              <h2 className="text-foreground text-lg font-semibold sm:text-xl">{track.label}</h2>
            </div>
            <div
              className="text-muted-foreground flex shrink-0 items-center gap-2 text-xs"
              hidden={!showProgress}
            >
              <span className="tabular-nums">
                {completed}/{total} {collectionLabel ? `${collectionLabel} completed` : "solved"}
              </span>
              <Progress
                value={solvedPercent}
                aria-label={
                  collectionLabel
                    ? `${completed} of ${total} ${collectionLabel} completed`
                    : `${completed} of ${total} ${track.shortLabel} problems solved`
                }
                className="bg-muted hidden h-1 w-16 sm:block"
              />
            </div>
          </div>
          <p className="text-muted-foreground mt-1 max-w-3xl text-sm leading-5 text-pretty">
            {track.blurb}
          </p>
        </div>
        {navigation}
        {collectionDescription && (
          <p className="text-muted-foreground mt-4 text-sm leading-6">{collectionDescription}</p>
        )}
        {children && (
          <div className={cn("mt-3", !navigation && "border-border border-t pt-3")}>{children}</div>
        )}
      </section>
    </header>
  )
}
