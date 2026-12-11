"use client"

import { useEffect, useState, type RefObject } from "react"
import Link from "next/link"
import { ArrowRight, Code2, Image as ImageIcon, SlidersHorizontal } from "lucide-react"
import type { LearnNavModalities } from "@/lib/tutorials/learn-nav-types"
import type { LessonHeading } from "@/lib/tutorials/teach-segments"
import { cn } from "@/lib/utils"

export interface LessonTocRailProps {
  headings: LessonHeading[]
  modalities?: LearnNavModalities
  exerciseAnchorHref?: string
  exerciseLabel?: string
  nextLesson?: { title: string; href: string } | null
  sticky?: boolean
  /** Optional scroll container ref when observing headings inside a workspace `<main>` scroller. */
  scrollContainerRef?: RefObject<HTMLElement | null>
}

/**
 * Right-hand sticky "Lesson contents" outline (`xl:` desktop screens) with live scroll-spy.
 * Gives long technical lessons immediate spatial landmarks without crowding the reading column.
 */
export function LessonTocRail({
  headings,
  modalities,
  exerciseAnchorHref,
  exerciseLabel = "Design exercise",
  nextLesson,
  sticky = true,
  scrollContainerRef,
}: LessonTocRailProps) {
  const [activeId, setActiveId] = useState<string | null>(() => headings[0]?.id ?? null)

  useEffect(() => {
    setActiveId(headings[0]?.id ?? null)
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return
    const elements = headings
      .map((h) => document.getElementById(h.id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (elements.length === 0) return

    const root = scrollContainerRef?.current ?? null
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id)
        }
      },
      {
        root,
        rootMargin: root ? "-16px 0px -65% 0px" : "-72px 0px -65% 0px",
        threshold: 0,
      }
    )

    for (const el of elements) observer.observe(el)
    return () => observer.disconnect()
  }, [headings, scrollContainerRef])

  const hasArtifacts = Boolean(modalities?.hasSim || modalities?.hasPlate || modalities?.hasCode)

  if (headings.length === 0 && !hasArtifacts && !nextLesson) return null

  return (
    <aside
      aria-label="Lesson contents"
      className={cn(
        "border-border hidden w-[216px] shrink-0 border-l px-4 py-6 xl:block",
        sticky ? "sticky top-0 h-[100dvh] overflow-y-auto" : "h-full overflow-y-auto"
      )}
    >
      {headings.length > 0 && (
        <div>
          <p className="text-foreground mb-3 text-xs font-semibold tracking-tight">
            Lesson contents
          </p>
          <ul className="border-border space-y-1 border-l">
            {headings.map((heading) => {
              const isActive = heading.id === activeId
              return (
                <li key={heading.id}>
                  <a
                    href={`#${heading.id}`}
                    onClick={() => setActiveId(heading.id)}
                    className={cn(
                      "focus-visible:ring-accent/50 -ml-px block border-l-2 py-1 text-xs leading-snug transition-colors focus-visible:ring-2 focus-visible:outline-none",
                      heading.level === 3 ? "pl-5" : "pl-3",
                      isActive
                        ? "border-accent-strong text-accent-strong font-medium"
                        : "text-muted-foreground hover:border-border hover:text-foreground border-transparent"
                    )}
                  >
                    {heading.text}
                  </a>
                </li>
              )
            })}
            {exerciseAnchorHref && (
              <li>
                <a
                  href={exerciseAnchorHref}
                  className="text-muted-foreground hover:border-border hover:text-foreground focus-visible:ring-accent/50 -ml-px block border-l-2 border-transparent py-1 pl-3 text-xs leading-snug transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  {exerciseLabel}
                </a>
              </li>
            )}
          </ul>
        </div>
      )}

      {hasArtifacts && (
        <div className="border-border mt-6 border-t pt-4">
          <p className="text-muted-foreground mb-2 text-xs font-medium">In this lesson</p>
          <div className="flex flex-wrap gap-1.5">
            {modalities?.hasSim && (
              <span className="border-border bg-card text-foreground inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs">
                <SlidersHorizontal className="text-accent-strong h-3 w-3" aria-hidden="true" />
                Interactive sim
              </span>
            )}
            {modalities?.hasPlate && (
              <span className="border-border bg-card text-foreground inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs">
                <ImageIcon className="text-accent-strong h-3 w-3" aria-hidden="true" />
                Visual plate
              </span>
            )}
            {modalities?.hasCode && (
              <span className="border-border bg-card text-foreground inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs">
                <Code2 className="text-accent-strong h-3 w-3" aria-hidden="true" />
                Runnable code
              </span>
            )}
          </div>
        </div>
      )}

      {nextLesson && (
        <div className="border-border mt-6 border-t pt-4">
          <p className="text-muted-foreground mb-1.5 text-xs font-medium">Next lesson</p>
          <Link
            href={nextLesson.href}
            prefetch={false}
            className="text-foreground hover:text-accent-strong focus-visible:ring-accent/50 group inline-flex items-start gap-1.5 rounded-sm text-xs leading-snug font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <span>{nextLesson.title}</span>
            <ArrowRight
              className="mt-0.5 h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      )}
    </aside>
  )
}
