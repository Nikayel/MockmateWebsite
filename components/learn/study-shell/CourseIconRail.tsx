"use client"

import Link from "next/link"
import { Code2, Database, LayoutGrid, Network, Search, Star, Timer, User } from "lucide-react"
import { Sparra } from "@/components/brand/Sparra"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useAuth } from "@/lib/auth-context"
import { LEARN_HUB_PATH, trackPath } from "@/lib/tutorials/lesson-routes"
import type { CourseId } from "@/lib/tutorials/types"
import { cn } from "@/lib/utils"

interface CourseRailEntry {
  id: CourseId
  label: string
  href: string
  icon: typeof Network
}

const COURSE_RAIL_ITEMS: readonly CourseRailEntry[] = [
  {
    id: "system-design",
    label: "System Design",
    href: trackPath("system-design"),
    icon: Network,
  },
  {
    id: "python",
    label: "Python",
    href: trackPath("python"),
    icon: Code2,
  },
  {
    id: "data-engineering",
    label: "Data Engineering",
    href: trackPath("data-engineering"),
    icon: Database,
  },
] as const

export interface CourseIconRailProps {
  courseId: CourseId
  savedCount: number
  savedOnly: boolean
  onToggleSavedOnly: () => void
  onOpenSearch: () => void
  sticky?: boolean
}

/**
 * Far-left slim vertical utility rail (52px on desktop). Replaces heavy marketing headers inside
 * the Learn study shell so reading starts immediately at the top edge while keeping course
 * switching, Cmd+K search, Saved bookmarks, interview drills, theme, and account one click away.
 */
export function CourseIconRail({
  courseId,
  savedCount,
  savedOnly,
  onToggleSavedOnly,
  onOpenSearch,
  sticky = true,
}: CourseIconRailProps) {
  const { user } = useAuth()
  const initial = user?.user_metadata?.full_name?.trim()?.[0] ?? user?.email?.trim()?.[0] ?? null

  return (
    <aside
      aria-label="Learn navigation rail"
      className={cn(
        "border-border bg-card/40 hidden w-[52px] shrink-0 flex-col items-center justify-between border-r py-3 md:flex",
        sticky ? "sticky top-0 h-[100dvh]" : "h-full"
      )}
    >
      <div className="flex flex-col items-center gap-2">
        <Link
          href="/"
          title="CodeSparring Home"
          aria-label="CodeSparring Home"
          className="focus-visible:ring-accent/50 flex h-9 w-9 items-center justify-center rounded-lg transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:outline-none"
        >
          <Sparra size={28} />
        </Link>

        <button
          type="button"
          onClick={onOpenSearch}
          title="Search curriculum (⌘K)"
          aria-label="Search curriculum"
          className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <Link
          href={LEARN_HUB_PATH}
          title="All Learn Courses"
          aria-label="All Learn Courses"
          className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <LayoutGrid className="h-4 w-4" aria-hidden="true" />
        </Link>

        <div className="border-border my-1 w-6 border-t" aria-hidden="true" />

        {COURSE_RAIL_ITEMS.map((entry) => {
          const Icon = entry.icon
          const active = entry.id === courseId
          return (
            <Link
              key={entry.id}
              href={entry.href}
              title={entry.label}
              aria-label={entry.label}
              aria-current={active ? "true" : undefined}
              className={cn(
                "focus-visible:ring-accent/50 flex h-9 w-9 items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:outline-none",
                active
                  ? "border-accent/40 bg-accent/10 text-accent-strong"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground border-transparent"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </Link>
          )
        })}

        <div className="border-border my-1 w-6 border-t" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleSavedOnly}
          title={savedOnly ? "Showing saved lessons (click for all)" : "Filter saved lessons"}
          aria-label="Filter saved lessons"
          aria-pressed={savedOnly}
          className={cn(
            "focus-visible:ring-accent/50 relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:outline-none",
            savedOnly
              ? "border-warning/40 bg-warning/10 text-warning"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground border-transparent"
          )}
        >
          <Star className="h-4 w-4" fill={savedOnly ? "currentColor" : "none"} aria-hidden="true" />
          {savedCount > 0 && !savedOnly && (
            <span
              className="bg-accent-strong absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
              aria-hidden="true"
            />
          )}
        </button>

        <Link
          href="/interview"
          title="Timed AI Interview Practice"
          aria-label="Timed AI Interview Practice"
          className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <Timer className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-col items-center gap-2">
        <ThemeToggle className="h-9 w-9" />
        <Link
          href={user ? "/dashboard" : "/login"}
          title={user ? "Dashboard & Account" : "Sign in"}
          aria-label={user ? "Dashboard and Account" : "Sign in"}
          className="border-border bg-card text-foreground hover:border-accent/50 focus-visible:ring-accent/50 flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          {initial ? initial.toUpperCase() : <User className="h-3.5 w-3.5" aria-hidden="true" />}
        </Link>
      </div>
    </aside>
  )
}
