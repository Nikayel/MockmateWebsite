"use client"

import { type CSSProperties, type ReactNode, type RefObject, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Check, ChevronDown, Menu, X } from "lucide-react"
import { ThemeToggle } from "@/components/ThemeToggle"
import { LESSON_SECTION_ORDER } from "@/lib/stores/tutorial-store"
import { levelPath, trackPath } from "@/lib/tutorials/lesson-routes"
import type { CourseId, LessonSection, SectionStatus, TutorialLevelId } from "@/lib/tutorials/types"
import type { LeanTutorialLevel } from "@/lib/tutorials/level-path"
import { PHASE_ICON, SECTION_LABEL } from "./lessonPhases"
import { LessonRail } from "./LessonRail"
import { LessonOutline, type OutlineModuleGroup, type UpNextLesson } from "./LessonOutline"
import { usePersistentState } from "./usePersistentState"

/**
 * Shared responsive workspace chrome for Python, Data Engineering, and System Design lesson players.
 *
 * Replaces three 1,080px-locked forked shells with one mobile-first responsive shell:
 *  - Below `lg` (<1024px): zero horizontal scroll; sticky top bar + compact phase switcher +
 *    slide-over navigation drawer for the full level outline.
 *  - Desktop (`>=1024px`): collapsible left rail (58px / 260px) and a fluid center stage.
 *
 * There is no tutor column. The Sable rail was a "coming soon" stub on every lesson: a promise the
 * page could not keep, competing for attention with the lesson. Add a column back when a live
 * tutor exists to fill it.
 */
export interface LessonWorkspaceShellProps {
  courseId: CourseId
  lessonId: string
  lessonTitle: string
  level: LeanTutorialLevel<TutorialLevelId>
  lessonNumber: number
  totalInLevel: number
  /** Percent of the LEVEL finished (see `levelProgressPercent`), not of this lesson. */
  levelProgressPercentage: number
  sections: Record<LessonSection, SectionStatus>
  active: LessonSection
  onSelectSection: (section: LessonSection) => void
  upNext: UpNextLesson[]
  levelModules?: OutlineModuleGroup[]
  sectionOrder?: LessonSection[]
  sectionLabels?: Partial<Record<LessonSection, string>>
  railStorageKey: string
  centerRef: RefObject<HTMLElement | null>
  /** Optional override for the top-right Roadmap back link (e.g. preserving `?track=intern`). */
  backHref?: string
  /** Optional active curated track badge (e.g. `"Intern · 2 / 37"`). */
  trackBadge?: string
  /** True during Read phase so prose stays at a comfortable ~720px reading measure. */
  narrowContent?: boolean
  /**
   * Minimal calm workspace mode (opted into by System Design):
   *  - Removes the permanent desktop rail (outline opens on demand from the breadcrumb).
   *  - ONE progress meter: a single 2px bottom hairline across the 48px header.
   *  - Plain underlined Read | Practice tabs, zero frosted glass, zero header "Mark done" pill.
   */
  calmChrome?: boolean
  /** 0–100 progress for the single 2px top-bar meter when `calmChrome` is enabled. */
  lessonProgressPercent?: number
  children: ReactNode
}

export function LessonWorkspaceShell({
  courseId,
  lessonId,
  lessonTitle,
  level,
  lessonNumber,
  totalInLevel,
  levelProgressPercentage,
  sections,
  active,
  onSelectSection,
  upNext,
  levelModules,
  sectionOrder = LESSON_SECTION_ORDER,
  sectionLabels,
  railStorageKey,
  centerRef,
  backHref,
  trackBadge,
  narrowContent = false,
  calmChrome = false,
  lessonProgressPercent = 50,
  children,
}: LessonWorkspaceShellProps) {
  const [rail, setRail] = usePersistentState(railStorageKey, "0")
  const railExpanded = rail === "1"

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  useEffect(() => {
    if (!mobileDrawerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [mobileDrawerOpen])

  const labelFor = (section: LessonSection) => sectionLabels?.[section] ?? SECTION_LABEL[section]

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      <a
        href="#lesson-main"
        className="bg-accent-strong text-accent-foreground focus-visible:ring-accent/50 sr-only z-50 rounded-md px-3 py-1.5 text-sm font-medium focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus-visible:ring-2 focus-visible:outline-none"
      >
        Skip to lesson
      </a>

      <header
        className={[
          "border-border relative flex shrink-0 items-center gap-2.5 border-b px-3 sm:gap-3 sm:px-5",
          calmChrome ? "bg-background h-12" : "bg-background/85 py-2.5 backdrop-blur-md",
        ].join(" ")}
      >
        {calmChrome ? (
          <>
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href={backHref ?? trackPath(courseId)}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground inline-flex shrink-0 items-center gap-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>System Design</span>
              </Link>
              <span className="text-border" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open level outline"
                aria-expanded={mobileDrawerOpen}
                className="hover:text-foreground focus-visible:ring-foreground inline-flex min-w-0 items-center gap-1.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="text-muted-foreground shrink-0 font-mono tabular-nums">
                  L{level.id} · {lessonNumber}/{totalInLevel}
                </span>
                <span className="text-foreground hidden truncate font-medium sm:inline">
                  {lessonTitle}
                </span>
                <ChevronDown
                  className="text-muted-foreground h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-5">
              <nav aria-label="Lesson stage" className="flex items-center gap-5">
                {sectionOrder.map((section) => {
                  const isActive = active === section
                  return (
                    <button
                      key={section}
                      type="button"
                      onClick={() => onSelectSection(section)}
                      aria-current={isActive ? "step" : undefined}
                      className={[
                        "focus-visible:ring-foreground inline-flex h-12 items-center border-b-[1.5px] text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none",
                        isActive
                          ? "border-foreground text-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground border-transparent",
                      ].join(" ")}
                    >
                      {labelFor(section)}
                    </button>
                  )
                })}
              </nav>
              <ThemeToggle />
            </div>

            {/* THE ONE PROGRESS METER: single 2px edge rule under the 48px bar */}
            <div
              className="pointer-events-none absolute right-0 -bottom-px left-0 h-[2px]"
              role="progressbar"
              aria-label="Lesson progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(lessonProgressPercent)}
            >
              <div
                className="bg-foreground h-full transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${Math.max(0, Math.min(100, lessonProgressPercent))}%` }}
              />
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open lesson outline"
              aria-expanded={mobileDrawerOpen}
              className="text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:ring-accent/50 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <Link
              href="/"
              className="text-foreground shrink-0 text-sm font-semibold tracking-tight"
            >
              CodeSparring
            </Link>
            <Link
              href={levelPath(courseId, level.slug)}
              className="border-accent/40 bg-accent/10 text-accent-strong hover:bg-accent/15 inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors"
            >
              LEVEL {level.id}
            </Link>
            {trackBadge && (
              <Link
                href={backHref ?? trackPath(courseId)}
                className="border-border bg-muted/60 text-foreground hover:border-accent/50 hidden shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors md:inline-flex"
              >
                {trackBadge}
              </Link>
            )}
            <span className="text-foreground hidden min-w-0 truncate text-sm font-medium sm:block">
              {lessonTitle}
            </span>

            <div className="ml-auto flex shrink-0 items-center gap-2.5 sm:gap-3">
              <div className="hidden items-center gap-2 md:flex">
                <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums">
                  Lesson {lessonNumber} of {totalInLevel}
                </span>
                <span
                  className="bg-muted h-1.5 w-24 overflow-hidden rounded-full"
                  role="progressbar"
                  aria-label={`Level ${level.id} progress`}
                  aria-valuenow={levelProgressPercentage}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span
                    className="bg-accent block h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${levelProgressPercentage}%` }}
                  />
                </span>
              </div>
              <ThemeToggle />
              <Link
                href={backHref ?? trackPath(courseId)}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Roadmap</span>
              </Link>
            </div>
          </>
        )}
      </header>

      {/* Mobile / tablet sticky phase bar — hidden when calmChrome already renders tabs in header */}
      {!calmChrome && (
        <nav
          aria-label="Lesson phases"
          className="border-border bg-card/40 flex shrink-0 items-center gap-1.5 overflow-x-auto border-b px-3 py-2 lg:hidden"
        >
          {sectionOrder.map((section) => {
            const isActive = active === section
            const isDone = sections[section] === "completed"
            const Icon = PHASE_ICON[section]
            return (
              <button
                key={section}
                type="button"
                onClick={() => onSelectSection(section)}
                aria-current={isActive ? "step" : undefined}
                className={[
                  "focus-visible:ring-accent/50 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  isActive
                    ? "border-accent bg-accent/10 text-accent-strong"
                    : isDone
                      ? "border-border bg-card text-foreground"
                      : "text-muted-foreground hover:bg-muted/50 hover:text-foreground border-transparent",
                ].join(" ")}
              >
                {isDone ? (
                  <Check className="text-accent-strong h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {labelFor(section)}
              </button>
            )
          })}
          <span className="text-muted-foreground ml-auto shrink-0 pl-2 text-xs tabular-nums">
            {lessonNumber}/{totalInLevel}
          </span>
        </nav>
      )}

      {/* Main workspace body: calm full-width center stage when `calmChrome`, or desktop rail grid */}
      <div className="min-h-0 flex-1 overflow-hidden">
        <div
          className={
            calmChrome
              ? "grid h-full min-h-0 grid-cols-1"
              : "grid h-full min-h-0 grid-cols-1 transition-[grid-template-columns] duration-200 ease-out lg:[grid-template-columns:var(--railw)_minmax(0,1fr)]"
          }
          style={
            calmChrome
              ? undefined
              : ({
                  "--railw": railExpanded ? "260px" : "58px",
                } as CSSProperties)
          }
        >
          {!calmChrome && (
            <div className="hidden min-h-0 lg:flex lg:flex-col">
              <LessonRail
                collapsed={!railExpanded}
                onToggle={() => setRail(railExpanded ? "0" : "1")}
                sections={sections}
                active={active}
                onSelect={onSelectSection}
                upNext={upNext}
                levelModules={levelModules}
                currentLessonId={lessonId}
                courseId={courseId}
                sectionOrder={sectionOrder}
                sectionLabels={sectionLabels}
              />
            </div>
          )}

          <main
            id="lesson-main"
            ref={centerRef}
            tabIndex={-1}
            className="min-h-0 overflow-y-auto px-4 py-5 focus:outline-none sm:px-6 sm:py-6 lg:px-8"
            aria-label="Lesson content"
          >
            <div className={narrowContent ? "mx-auto w-full max-w-[45rem]" : "w-full"}>
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Slide-over outline drawer (mobile/tablet on standard chrome; all viewports on calmChrome) */}
      {mobileDrawerOpen && (
        <div
          className={["fixed inset-0 z-50 flex", calmChrome ? "" : "lg:hidden"].join(" ")}
          role="dialog"
          aria-modal="true"
          aria-label="Lesson outline and syllabus"
        >
          <div
            className="bg-background/70 fixed inset-0 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="border-border bg-background relative z-10 flex h-full w-[min(20rem,86vw)] flex-col border-r shadow-xl">
            <div className="border-border flex items-center justify-between border-b px-4 py-3">
              <span className="text-foreground text-sm font-semibold">
                Level {level.id} Outline
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close outline"
                className="text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:ring-accent/50 flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
              <LessonOutline
                sections={sections}
                active={active}
                onSelect={(s) => {
                  onSelectSection(s)
                  setMobileDrawerOpen(false)
                }}
                upNext={upNext}
                levelModules={levelModules}
                currentLessonId={lessonId}
                courseId={courseId}
                sectionOrder={sectionOrder}
                sectionLabels={sectionLabels}
                onNavigateLesson={() => setMobileDrawerOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
