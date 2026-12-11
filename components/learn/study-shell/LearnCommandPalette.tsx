"use client"

import { useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import * as Dialog from "@radix-ui/react-dialog"
import { Command } from "cmdk"
import { Check, Compass, Search, Star, X } from "lucide-react"
import type { LearnNavItem, LearnNavTree } from "@/lib/tutorials/learn-nav-types"
import {
  SYSTEM_DESIGN_TRACKS,
  appendTrackParam,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"
import { cn } from "@/lib/utils"

/**
 * Course-agnostic `⌘K` Quick Jump palette over `LearnNavTree`. Mounted lazily only when opened
 * so SSR markup stays clean and zero-cost until invoked.
 */
export function LearnCommandPalette({
  open,
  onOpenChange,
  navTree,
  isWorkspace = false,
  trackId,
  onSelectTrack,
  completed,
  saved,
}: {
  open: boolean
  onOpenChange: (next: boolean) => void
  navTree: LearnNavTree
  isWorkspace?: boolean
  trackId: SystemDesignTrackId
  onSelectTrack: (next: SystemDesignTrackId) => void
  completed: ReadonlySet<string>
  saved: ReadonlySet<string>
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)

  const flatItems = useMemo(
    () =>
      navTree.groups.flatMap((group) =>
        group.items.map((item) => ({ item, groupTitle: group.title }))
      ),
    [navTree.groups]
  )

  const navigateTo = (item: LearnNavItem) => {
    const base = isWorkspace && item.workspaceHref ? item.workspaceHref : item.href
    const dest =
      navTree.courseId === "system-design" && item.kind !== "guide"
        ? appendTrackParam(base, trackId)
        : base
    onOpenChange(false)
    router.push(dest)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="bg-foreground/25 fixed inset-0 z-[60]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            inputRef.current?.focus()
          }}
          className="border-border bg-card fixed top-[12vh] left-1/2 z-[70] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border shadow-xl focus:outline-none"
        >
          <Dialog.Title className="sr-only">
            Search {navTree.courseLabel} lessons and guides
          </Dialog.Title>
          <Command label={`Search ${navTree.courseLabel}`} className="flex flex-col">
            <div className="border-border flex items-center gap-2.5 border-b px-4 py-3">
              <Search className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden="true" />
              <Command.Input
                ref={inputRef}
                placeholder={`Search ${navTree.totalLessons} ${navTree.courseLabel} lessons and guides...`}
                className="text-foreground placeholder:text-muted-foreground w-full bg-transparent text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close search"
                className="text-muted-foreground hover:text-foreground flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <Command.List className="max-h-[380px] overflow-y-auto p-2">
              <Command.Empty className="text-muted-foreground px-4 py-8 text-center text-sm">
                No matching lessons found.
              </Command.Empty>

              <Command.Group
                heading="Lessons & Guides"
                className="[&_[cmdk-group-heading]]:text-muted-foreground mb-2 [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:uppercase"
              >
                {flatItems.map(({ item, groupTitle }) => {
                  const isDone = completed.has(item.id)
                  const isStarred = saved.has(item.id)
                  return (
                    <Command.Item
                      key={item.id}
                      value={`${item.title} ${groupTitle} ${item.moduleTitle ?? ""} ${item.skills.join(" ")}`}
                      onSelect={() => navigateTo(item)}
                      className="data-[selected=true]:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors"
                    >
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                          isDone
                            ? "border-success bg-success text-success-foreground"
                            : "border-border bg-background"
                        )}
                        aria-hidden="true"
                      >
                        {isDone && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                      </span>
                      <span className="text-foreground min-w-0 flex-1 truncate font-medium">
                        {item.title}
                      </span>
                      {isStarred && (
                        <Star
                          className="text-warning h-3.5 w-3.5 shrink-0"
                          fill="currentColor"
                          aria-hidden="true"
                        />
                      )}
                      <span className="text-muted-foreground hidden shrink-0 text-xs sm:inline">
                        {groupTitle}
                      </span>
                    </Command.Item>
                  )
                })}
              </Command.Group>

              {navTree.courseId === "system-design" && (
                <Command.Group
                  heading="Switch Track"
                  className="[&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:uppercase"
                >
                  {SYSTEM_DESIGN_TRACKS.map((track) => (
                    <Command.Item
                      key={track.id}
                      value={`track ${track.label} ${track.description}`}
                      onSelect={() => {
                        onSelectTrack(track.id)
                        onOpenChange(false)
                      }}
                      className="data-[selected=true]:bg-muted/70 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors"
                    >
                      <Compass className="text-accent-strong h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="text-foreground flex-1 font-medium">{track.label}</span>
                      <span className="text-muted-foreground text-xs">{track.estimatedHours}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
