"use client"

import { useEffect, useState, type ReactNode, type RefObject } from "react"
import Link from "next/link"
import { ChevronRight, Menu, PanelLeftOpen, Search, Star, X } from "lucide-react"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useCompletedLessons } from "@/components/tutorials/useCompletedLessons"
import { usePersistentState } from "@/components/tutorials/usePersistentState"
import { useSavedLessons } from "@/components/tutorials/useSavedLessons"
import { LEARN_HUB_PATH } from "@/lib/tutorials/lesson-routes"
import type { LearnNavModalities, LearnNavTree } from "@/lib/tutorials/learn-nav-types"
import type { LessonHeading } from "@/lib/tutorials/teach-segments"
import type { CourseId } from "@/lib/tutorials/types"
import { cn } from "@/lib/utils"
import { CourseIconRail } from "./CourseIconRail"
import { CurriculumTreeSidebar } from "./CurriculumTreeSidebar"
import { LearnCommandPalette } from "./LearnCommandPalette"
import { useLearnNav } from "./LearnNavContext"
import { LessonTocRail } from "./LessonTocRail"

export interface StudyShellBreadcrumb {
  label: string
  href?: string
}

export interface LearnStudyShellProps {
  courseId: CourseId
  /** Optional override when rendered outside `LearnNavProvider` (e.g. unit tests). */
  navTree?: LearnNavTree | null
  activeItemId?: string
  isWorkspace?: boolean
  /**
   * `"page"` uses natural window scroll with sticky sidebars (ideal for public static reading
   * pages and SEO anchor jumps). `"workspace"` locks to `100dvh` with an internal scrollable stage
   * and sticky bottom footer (ideal for split-pane code/design editors).
   */
  layoutMode?: "page" | "workspace"
  breadcrumb: StudyShellBreadcrumb[]
  headings?: LessonHeading[]
  modalities?: LearnNavModalities
  exerciseAnchorHref?: string
  exerciseLabel?: string
  nextLesson?: { title: string; href: string } | null
  /** Optional item that the top-right `Save` bookmark button targets. */
  saveTarget?: { id: string; title: string }
  /** Optional `Read | Practice` switcher or extra top-right controls. */
  topRightSlot?: ReactNode
  /** Optional 0-100 progress bar rendered as a 2px bottom hairline under the top utility bar. */
  headerProgressPercent?: number
  /** Expand center stage for side-by-side code/SQL workspaces (hides right TOC automatically). */
  wideCenter?: boolean
  /** Optional sticky bottom footer slot (e.g. Mark complete + Next lesson in workspace mode). */
  footerSlot?: ReactNode
  /** Optional ref attached to the scrollable center stage in workspace mode. */
  scrollContainerRef?: RefObject<HTMLElement | null>
  children: ReactNode
}

/**
 * Unified 4-pane Docs-Grade Study Shell shared across `/learn/{course}` landing, guides,
 * public lesson articles, and authenticated workspaces:
 *   1. Far-left slim icon rail (52px)
 *   2. Collapsible curriculum tree sidebar (272px desktop / slide-over drawer mobile)
 *   3. Fluid center reading / practice stage with breadcrumb + Save + Read/Practice bar
 *   4. Right sticky "Lesson contents" TOC with scroll-spy (`xl:` desktop)
 */
export function LearnStudyShell({
  courseId,
  navTree: navTreeProp,
  activeItemId,
  isWorkspace = false,
  layoutMode = "page",
  breadcrumb,
  headings = [],
  modalities,
  exerciseAnchorHref,
  exerciseLabel,
  nextLesson,
  saveTarget,
  topRightSlot,
  headerProgressPercent,
  wideCenter = false,
  footerSlot,
  scrollContainerRef,
  children,
}: LearnStudyShellProps) {
  const navCtx = useLearnNav()
  const navTree = navTreeProp !== undefined ? navTreeProp : navCtx.navTree
  const completed = useCompletedLessons()
  const { saved, isSaved, toggleSaved } = useSavedLessons()

  const [sidebarPref, setSidebarPref] = usePersistentState("cs_learn_tree_open", "1")
  const sidebarOpen = sidebarPref !== "0"
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && navTree) {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      } else if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [navTree, mobileOpen])

  const isWorkspaceFrame = layoutMode === "workspace"
  const savedActive = saveTarget ? isSaved(saveTarget.id) : false
  const resolvedModalities =
    modalities ??
    (navTree && activeItemId
      ? navTree.groups.flatMap((g) => g.items).find((item) => item.id === activeItemId)?.modalities
      : undefined)
  const hasArtifacts = Boolean(
    resolvedModalities?.hasSim || resolvedModalities?.hasPlate || resolvedModalities?.hasCode
  )
  const showToc = !wideCenter && (headings.length > 0 || hasArtifacts || Boolean(nextLesson))

  return (
    <div
      className={cn(
        "bg-background text-foreground flex w-full",
        isWorkspaceFrame ? "h-[100dvh] overflow-hidden" : "min-h-[100dvh]"
      )}
    >
      <a
        href="#learn-main"
        className="bg-accent-strong text-accent-foreground focus-visible:ring-accent/50 sr-only z-50 rounded-md px-3 py-1.5 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus-visible:ring-2 focus-visible:outline-none"
      >
        Skip to content
      </a>

      {/* 1. Far-left Slim Icon Rail */}
      <CourseIconRail
        courseId={courseId}
        savedCount={saved.size}
        savedOnly={navCtx.savedOnly}
        onToggleSavedOnly={() => {
          const next = !navCtx.savedOnly
          navCtx.setSavedOnly(next)
          if (next && !sidebarOpen) setSidebarPref("1")
        }}
        onOpenSearch={() => setSearchOpen(true)}
        sticky={!isWorkspaceFrame}
      />

      {/* 2. Left Collapsible Curriculum Tree (Desktop `lg:`) */}
      {navTree && sidebarOpen && (
        <aside
          aria-label="Curriculum sidebar"
          className={cn(
            "border-border bg-card/20 hidden w-[272px] shrink-0 border-r lg:block",
            isWorkspaceFrame ? "h-full overflow-hidden" : "sticky top-0 h-[100dvh] overflow-hidden"
          )}
        >
          <CurriculumTreeSidebar
            navTree={navTree}
            activeItemId={activeItemId}
            isWorkspace={isWorkspace}
            completed={completed}
            saved={saved}
            savedOnly={navCtx.savedOnly}
            onClearSavedOnly={() => navCtx.setSavedOnly(false)}
            trackId={navCtx.trackId}
            onSelectTrack={navCtx.setTrackId}
            onCollapse={() => setSidebarPref("0")}
          />
        </aside>
      )}

      {/* Mobile / Tablet Curriculum Drawer */}
      {navTree && mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`${navTree.courseLabel} curriculum`}
        >
          <div
            className="bg-foreground/30 fixed inset-0"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="border-border bg-background relative z-10 flex h-full w-[min(300px,85vw)] flex-col border-r shadow-xl">
            <div className="border-border flex items-center justify-between border-b px-3.5 py-2.5">
              <span className="text-foreground text-xs font-semibold tracking-wide uppercase">
                Curriculum
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close curriculum menu"
                className="text-muted-foreground hover:bg-muted/60 hover:text-foreground flex h-8 w-8 cursor-pointer items-center justify-center rounded-md"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <CurriculumTreeSidebar
                navTree={navTree}
                activeItemId={activeItemId}
                isWorkspace={isWorkspace}
                completed={completed}
                saved={saved}
                savedOnly={navCtx.savedOnly}
                onClearSavedOnly={() => navCtx.setSavedOnly(false)}
                trackId={navCtx.trackId}
                onSelectTrack={navCtx.setTrackId}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* 3. Center Column (Utility Top Bar + Editorial/Practice Stage + Optional Footer) */}
      <div
        className={cn("flex min-w-0 flex-1 flex-col", isWorkspaceFrame && "h-full overflow-hidden")}
      >
        <header
          className={cn(
            "border-border bg-background/95 relative z-20 flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3 backdrop-blur-xs sm:px-5",
            !isWorkspaceFrame && "sticky top-0"
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            {navTree && (
              <>
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Open curriculum sidebar"
                  aria-expanded={mobileOpen}
                  className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>
                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarPref("1")}
                    aria-label="Expand curriculum sidebar"
                    title="Expand sidebar"
                    className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none lg:flex"
                  >
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </>
            )}

            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="text-muted-foreground flex items-center gap-1 text-xs">
                {breadcrumb.map((crumb, idx) => {
                  const isLast = idx === breadcrumb.length - 1
                  return (
                    <li
                      key={`${crumb.label}-${idx}`}
                      className={cn(
                        "flex min-w-0 items-center gap-1",
                        !isLast && idx === 0 && "hidden sm:flex"
                      )}
                    >
                      {idx > 0 && (
                        <ChevronRight
                          className="text-muted-foreground h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {crumb.href && !isLast ? (
                        <Link
                          href={crumb.href}
                          className="hover:text-foreground focus-visible:ring-accent/50 truncate rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span
                          aria-current={isLast ? "page" : undefined}
                          className={cn(
                            "truncate",
                            isLast ? "text-foreground font-medium" : "text-muted-foreground"
                          )}
                        >
                          {crumb.label}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ol>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {navTree && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search curriculum"
                className="text-muted-foreground hover:bg-muted/60 hover:text-foreground flex h-8 w-8 cursor-pointer items-center justify-center rounded-md md:hidden"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {topRightSlot}

            {saveTarget && (
              <button
                type="button"
                onClick={() => toggleSaved(saveTarget.id, saveTarget.title)}
                aria-pressed={savedActive}
                className={cn(
                  "focus-visible:ring-accent/50 inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  savedActive
                    ? "border-warning/50 bg-warning/10 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <Star
                  className={cn("h-3.5 w-3.5", savedActive && "text-warning")}
                  fill={savedActive ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <span>{savedActive ? "Saved" : "Save"}</span>
              </button>
            )}

            <ThemeToggle className="h-8 w-8 md:hidden" />
          </div>

          {typeof headerProgressPercent === "number" && (
            <div
              className="bg-border/60 pointer-events-none absolute inset-x-0 bottom-0 h-[2px]"
              aria-hidden="true"
            >
              <div
                className="bg-accent h-full transition-all duration-300 motion-reduce:transition-none"
                style={{ width: `${Math.max(0, Math.min(100, headerProgressPercent))}%` }}
              />
            </div>
          )}
        </header>

        <div className={cn("flex min-h-0 flex-1", isWorkspaceFrame && "overflow-hidden")}>
          <main
            id="learn-main"
            ref={scrollContainerRef}
            tabIndex={-1}
            aria-label="Lesson content"
            className={cn(
              "min-w-0 flex-1 focus:outline-none",
              isWorkspaceFrame && "overflow-y-auto"
            )}
          >
            <div
              className={cn(
                "mx-auto w-full px-4 py-7 sm:px-8 sm:py-9",
                wideCenter ? "max-w-6xl" : "max-w-[740px]"
              )}
            >
              {children}
              {!isWorkspaceFrame && !footerSlot && (
                <footer className="border-border text-muted-foreground mt-14 flex flex-wrap items-center justify-between gap-3 border-t pt-6 text-xs">
                  <span>CodeSparring Learn</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <Link href={LEARN_HUB_PATH} className="hover:text-foreground transition-colors">
                      All Courses
                    </Link>
                    <Link href="/interview" className="hover:text-foreground transition-colors">
                      AI Interviews
                    </Link>
                    <Link href="/pricing" className="hover:text-foreground transition-colors">
                      Pricing
                    </Link>
                  </div>
                </footer>
              )}
            </div>
          </main>

          {/* 4. Right Sticky "Lesson contents" TOC */}
          {showToc && (
            <LessonTocRail
              headings={headings}
              modalities={resolvedModalities}
              exerciseAnchorHref={exerciseAnchorHref}
              exerciseLabel={exerciseLabel}
              nextLesson={nextLesson}
              sticky={!isWorkspaceFrame}
              scrollContainerRef={isWorkspaceFrame ? scrollContainerRef : undefined}
            />
          )}
        </div>

        {footerSlot}
      </div>

      {/* Lazily mounted ⌘K Command Palette */}
      {navTree && searchOpen && (
        <LearnCommandPalette
          open={searchOpen}
          onOpenChange={setSearchOpen}
          navTree={navTree}
          isWorkspace={isWorkspace}
          trackId={navCtx.trackId}
          onSelectTrack={navCtx.setTrackId}
          completed={completed}
          saved={saved}
        />
      )}
    </div>
  )
}
