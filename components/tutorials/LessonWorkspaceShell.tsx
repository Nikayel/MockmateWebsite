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
   * Apple-HIG calm workspace mode (opted into by System Design): removes the permanent desktop
   * left rail in favor of an on-demand slide-over outline triggered from the breadcrumb, centers
   * the Read/Design segmented control in the 48px header, and exposes a 1-click "Mark done" pill.
   */
  calmChrome?: boolean
  /** Current lesson completion state when `onToggleLessonDone` is provided. */
  isLessonCompleted?: boolean
  /** Direct 1-click completion toggle right in the workspace top bar. */
  onToggleLessonDone?: () => void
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
  isLessonCompleted = false,
  onToggleLessonDone,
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

      <header className="border-border bg-background/85 flex shrink-0 items-center gap-2.5 border-b px-3 py-2 backdrop-blur-md sm:gap-3 sm:px-4">
        {calmChrome ? (
          <>
            <Link
              href={backHref ?? trackPath(courseId)}
              className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Roadmap</span>
            </Link>
            <span className="text-border hidden sm:inline" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open level outline"
              aria-expanded={mobileDrawerOpen}
              className="hover:bg-muted/60 focus-visible:ring-accent/50 inline-flex h-8 min-w-0 items-center gap-1.5 rounded-lg px-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="bg-accent/15 text-accent-strong shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold">
                L{level.id}
              </span>
              <span className="text-foreground truncate text-sm font-medium">{lessonTitle}</span>
              <ChevronDown
                className="text-muted-foreground h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
            </button>
            {trackBadge && (
              <span className="border-border bg-muted/50 text-muted-foreground hidden shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium lg:inline-flex">
                {trackBadge}
              </span>
            )}

            {/* Centered segmented Read | Design switcher on sm+ */}
            <nav
              aria-label="Lesson phases"
              className="bg-muted/60 mx-auto hidden shrink-0 items-center rounded-xl p-0.5 sm:inline-flex"
            >
              {sectionOrder.map((section) => {
                const isActive = active === section
                const isDone = sections[section] === "completed"
                return (
                  <button
                    key={section}
                    type="button"
                    onClick={() => onSelectSection(section)}
                    aria-current={isActive ? "step" : undefined}
                    className={[
                      "focus-visible:ring-accent/50 inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none",
                      isActive
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    ].join(" ")}
                  >
                    {isDone && (
                      <Check
                        className="h-3 w-3 text-emerald-700 dark:text-emerald-400"
                        strokeWidth={2.8}
                        aria-hidden="true"
                      />
                    )}
                    <span>{labelFor(section)}</span>
                  </button>
                )
              })}
            </nav>

            <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
              {onToggleLessonDone && (
                <button
                  type="button"
                  onClick={onToggleLessonDone}
                  aria-pressed={isLessonCompleted}
                  className={[
                    "focus-visible:ring-accent/50 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all focus-visible:ring-2 focus-visible:outline-none active:scale-[0.98]",
                    isLessonCompleted
                      ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-400"
                      : "border-border bg-card text-foreground hover:border-emerald-600/60",
                  ].join(" ")}
                >
                  {isLessonCompleted ? (
                    <>
                      <Check className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden="true" />
                      <span>Completed</span>
                    </>
                  ) : (
                    <>
                      <span
                        className="border-border h-3.5 w-3.5 rounded-full border"
                        aria-hidden="true"
                      />
                      <span>Mark done</span>
                    </>
                  )}
                </button>
              )}
              <ThemeToggle />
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

      {/* Mobile / tablet sticky phase bar — single row, zero horizontal pan */}
      <nav
        aria-label="Lesson phases"
        className={[
          "border-border bg-card/40 flex shrink-0 items-center gap-1.5 overflow-x-auto border-b px-3 py-2",
          calmChrome ? "sm:hidden" : "lg:hidden",
        ].join(" ")}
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
