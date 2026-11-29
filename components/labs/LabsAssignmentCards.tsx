import { LockKeyhole } from "lucide-react"

import type { LabsTrack } from "@/components/labs/labs-tracks"

/** A short, comparable view of each track; unavailable paths remain visible but cannot be opened. */
export function LabsAssignmentCards({ tracks }: { tracks: LabsTrack[] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {tracks.map((track) => (
        <li key={track.id}>
          <article className="border-border bg-card text-card-foreground flex h-full flex-col rounded-2xl border p-5 opacity-80 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-accent-strong text-[11px] font-semibold tracking-[0.12em] uppercase">
                {track.label} · {track.statusLabel}
              </span>
              <track.Icon className="text-accent-strong h-5 w-5 shrink-0" aria-hidden="true" />
            </div>
            <h2 className="font-heading text-foreground mt-5 text-2xl leading-[1.15] font-semibold tracking-[-0.02em] sm:text-3xl">
              {track.assignmentTitle}
            </h2>
            <p className="text-muted-foreground mt-3 max-w-[42ch] text-sm leading-relaxed">
              {track.blurb}
            </p>
            <div className="text-muted-foreground mt-5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span>{track.commitment}</span>
            </div>
            <button
              type="button"
              disabled
              className="text-muted-foreground mt-auto inline-flex w-fit cursor-not-allowed items-center gap-2 pt-6 text-sm font-semibold disabled:opacity-100"
            >
              <LockKeyhole className="h-4 w-4" aria-hidden="true" />
              Coming soon
            </button>
          </article>
        </li>
      ))}
    </ul>
  )
}
