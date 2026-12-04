"use client"

import { useRouter } from "next/navigation"
import * as Dialog from "@radix-ui/react-dialog"
import { Command } from "cmdk"
import { Check, Compass, Search, X } from "lucide-react"
import {
  SYSTEM_DESIGN_TRACKS,
  appendTrackParam,
  type LeanSearchLesson,
  type SystemDesignTrack,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"
import { lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"
import type { TutorialLevelId } from "@/lib/tutorials/types"
import type { LessonCompletionTarget } from "../useCompletedLessons"

/**
 * Spotlight-style `⌘K` Command Palette for `/learn/system-design` (powered by cmdk + Radix Dialog).
 * Mounted lazily only when opened (global `⌘K` shortcut lives in `SystemDesignPath`), keeping
 * initial SSR markup clean and zero-cost until invoked.
 */
export function RoadmapCommandPalette({
  open,
  onOpenChange,
  lessonIndex,
  track,
  completed,
  signedIn,
  onSelectTrack,
  onToggleLesson,
}: {
  open: boolean
  onOpenChange: (next: boolean) => void
  lessonIndex: readonly LeanSearchLesson[]
  track: SystemDesignTrack
  completed: ReadonlySet<string>
  signedIn: boolean
  onSelectTrack: (id: SystemDesignTrackId) => void
  onToggleLesson: (target: LessonCompletionTarget, title?: string) => void
}) {
  const router = useRouter()

  const openLesson = (lesson: LeanSearchLesson) => {
    const base = signedIn
      ? lessonWorkspacePath("system-design", lesson.levelSlug, lesson.id)
      : publicLessonPath("system-design", lesson.levelSlug, lesson.id)
    onOpenChange(false)
    router.push(appendTrackParam(base, track.id))
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-foreground/30 fixed inset-0 z-50 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className="border-border bg-card/95 fixed top-[12vh] left-1/2 z-50 w-[min(38rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl focus:outline-none"
        >
          <Dialog.Title className="sr-only">Search System Design lessons and tracks</Dialog.Title>
          <Command label="Search System Design lessons" className="flex flex-col">
            <div className="border-border flex items-center gap-2.5 border-b px-4 py-3">
              <Search className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
              <Command.Input
                placeholder={`Jump to any of ${lessonIndex.length} lessons (caching, E2EE, FDE, Raft)…`}
                className="text-foreground placeholder:text-muted-foreground w-full bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close quick jump"
                className="text-muted-foreground hover:text-foreground flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <Command.List className="max-h-[380px] overflow-y-auto p-2">
              <Command.Empty className="text-muted-foreground px-4 py-8 text-center text-sm">
                No matching lessons or tracks found.
              </Command.Empty>

              <Command.Group
                heading="Switch learning track"
                className="[&_[cmdk-group-heading]]:text-muted-foreground mb-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:uppercase"
              >
                {SYSTEM_DESIGN_TRACKS.map((candidate) => (
                  <Command.Item
                    key={candidate.id}
                    value={`track ${candidate.label} ${candidate.shortLabel} ${candidate.description}`}
                    onSelect={() => {
                      onSelectTrack(candidate.id)
                      onOpenChange(false)
                    }}
                    className="data-[selected=true]:bg-muted/70 flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Compass
                        className="text-accent-strong h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-foreground truncate font-medium">
                        {candidate.label}
                      </span>
                    </div>
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {candidate.id === track.id ? "Active" : candidate.estimatedHours}
                    </span>
                  </Command.Item>
                ))}
              </Command.Group>

              <Command.Group
                heading="Lessons"
                className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:uppercase"
              >
                {lessonIndex.map((lesson) => {
                  const isDone = completed.has(lesson.id)
                  return (
                    <Command.Item
                      key={lesson.id}
                      value={`L${lesson.levelId} ${lesson.title} ${lesson.moduleTitle ?? ""} ${lesson.skills.join(" ")}`}
                      onSelect={() => openLesson(lesson)}
                      className="data-[selected=true]:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition-colors"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onToggleLesson(
                            { lessonId: lesson.id, levelId: lesson.levelId as TutorialLevelId },
                            lesson.title
                          )
                        }}
                        aria-label={
                          isDone ? `Unmark ${lesson.title} done` : `Mark ${lesson.title} done`
                        }
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                      >
                        <span
                          className={[
                            "flex h-4.5 w-4.5 items-center justify-center rounded-full border",
                            isDone
                              ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                              : "border-border bg-background",
                          ].join(" ")}
                        >
                          {isDone && (
                            <Check className="h-3 w-3" strokeWidth={2.8} aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      <div className="min-w-0 flex-1">
                        <p
                          className={[
                            "truncate text-sm",
                            isDone
                              ? "text-muted-foreground line-through"
                              : "text-foreground font-medium",
                          ].join(" ")}
                        >
                          {lesson.title}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          L{lesson.levelId}
                          {lesson.moduleTitle ? ` · ${lesson.moduleTitle}` : ""}
                        </p>
                      </div>

                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        {lesson.estimatedMinutes}m
                      </span>
                    </Command.Item>
                  )
                })}
              </Command.Group>
            </Command.List>

            <div className="border-border text-muted-foreground flex items-center justify-between border-t px-4 py-2 text-xs">
              <span>Click circle to toggle done · Enter to open</span>
              <span className="font-mono">ESC</span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
