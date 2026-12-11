import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Database } from "lucide-react"
import { listSqlLevels } from "@/lib/tutorials/sql/registry"
import { learnTrackMetadata } from "@/lib/seo/learn-metadata"
import { learnCourseSchemaInput } from "@/lib/seo/learn-course-schema"
import { listCourseEntries } from "@/lib/tutorials/course-catalog"
import {
  LEARN_HUB_PATH,
  levelPath,
  publicLessonPath,
  trackPath,
} from "@/lib/tutorials/lesson-routes"
import { BreadcrumbJsonLd, CourseJsonLd, LessonListJsonLd } from "@/components/seo/JsonLd"
import { firstPublishedLesson, toPathLevelSummary } from "@/lib/tutorials/level-path"
import { groupLevelsIntoSections } from "@/lib/tutorials/sql/sections"
import { LearnStudyShell } from "@/components/learn/study-shell/LearnStudyShell"
import { ResumeLearning } from "@/components/tutorials/ResumeLearning"

export const metadata: Metadata = learnTrackMetadata({
  courseId: "data-engineering",
  description:
    "Free data engineering course against a live in-browser database: SQL, cloud, warehouses, streaming, and Spark, the way data engineering interviews test them.",
})

const LOOP_PHASES = ["Read", "Apply", "Practice"]

/**
 * Screen 1 — the Data Engineering Path inside the unified 4-pane Study Shell.
 * Server Component: static content from `listSqlLevels()`.
 */
export default function LearnDataEngineeringPage() {
  const levels = listSqlLevels()
  const firstLesson = firstPublishedLesson(levels)
  const sections = groupLevelsIntoSections(levels)
  const sectionHeadings = sections.map(({ section }) => ({
    id: `section-${section.id}`,
    text: section.title,
    level: 2 as const,
  }))

  return (
    <>
      <CourseJsonLd {...learnCourseSchemaInput("data-engineering")} />
      <LessonListJsonLd
        name="Learn Data Engineering lessons"
        lessons={listCourseEntries("data-engineering").map(({ level, lesson }) => ({
          title: lesson.title,
          url: publicLessonPath("data-engineering", level.slug, lesson.id),
        }))}
      />
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Learn", url: LEARN_HUB_PATH },
          { name: "Data Engineering", url: trackPath("data-engineering") },
        ]}
      />
      <LearnStudyShell
        courseId="data-engineering"
        layoutMode="page"
        breadcrumb={[{ label: "Learn", href: LEARN_HUB_PATH }, { label: "Data Engineering" }]}
        headings={sectionHeadings}
        nextLesson={
          firstLesson
            ? {
                title: firstLesson.lessonTitle,
                href: publicLessonPath(
                  "data-engineering",
                  firstLesson.levelSlug,
                  firstLesson.lessonId
                ),
              }
            : null
        }
      >
        <header className="mb-10">
          <p className="text-accent-strong text-xs font-semibold tracking-[0.18em] uppercase">
            Learn Data Engineering
          </p>
          <h1 className="text-foreground mt-2.5 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Data engineering, the way a data engineer actually learns it
          </h1>
          <p className="text-muted-foreground mt-3 max-w-2xl text-pretty">
            Start with SQL, then work outward to the cloud platform, the pipelines, and the data
            work AI systems run on. Every concept is learned the same way: read it, write it, and
            practice it against a real database that runs entirely in your browser.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {LOOP_PHASES.map((phase, i) => (
              <span key={phase} className="flex items-center gap-2">
                <span className="border-accent/30 bg-accent/10 text-accent-strong rounded-full border px-3 py-1 text-xs font-medium">
                  {phase}
                </span>
                {i < LOOP_PHASES.length - 1 && (
                  <span className="text-muted-foreground" aria-hidden="true">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>

          {firstLesson && (
            <div className="mt-6">
              <Link
                href={publicLessonPath(
                  "data-engineering",
                  firstLesson.levelSlug,
                  firstLesson.lessonId
                )}
                className="bg-accent-strong text-accent-foreground hover:bg-accent/90 focus-visible:ring-accent/50 group inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                Start with {firstLesson.lessonTitle}
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </Link>
            </div>
          )}

          <ResumeLearning
            courseId="data-engineering"
            levels={levels.map((level) => toPathLevelSummary(level))}
          />
        </header>

        <div className="flex flex-col gap-10">
          {sections.map(({ section, levels: sectionLevels }) => (
            <section
              key={section.id}
              id={`section-${section.id}`}
              aria-labelledby={`heading-${section.id}`}
              className="scroll-mt-16"
            >
              <div className="mb-4">
                <h2
                  id={`heading-${section.id}`}
                  className="text-foreground text-lg font-semibold tracking-tight"
                >
                  {section.title}
                </h2>
                <p className="text-muted-foreground mt-1 text-sm text-pretty">{section.blurb}</p>
              </div>
              <ol className="flex flex-col gap-3">
                {sectionLevels.map((level) => {
                  const lessonCount = level.modules.reduce(
                    (total, mod) => total + mod.lessons.length,
                    0
                  )
                  const comingSoon = lessonCount === 0
                  return (
                    <li key={level.id}>
                      <Link
                        href={levelPath("data-engineering", level.slug)}
                        className="group border-border bg-card hover:border-accent/40 hover:bg-accent/[0.03] flex items-start gap-4 rounded-xl border p-4 transition-colors sm:p-5"
                      >
                        <span
                          className="border-accent/30 text-accent-strong bg-accent/10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold"
                          aria-hidden="true"
                        >
                          {level.id}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-foreground flex items-center gap-2 font-semibold">
                            <Database
                              className="text-accent-strong h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            {level.title}
                          </h3>
                          <p className="text-muted-foreground mt-1 text-sm">{level.tagline}</p>
                          <p className="text-muted-foreground mt-2 text-xs">
                            {comingSoon
                              ? "Lessons coming soon"
                              : `${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}`}{" "}
                            · ~{level.estimatedHours}h
                          </p>
                        </div>
                        <ArrowRight className="text-muted-foreground group-hover:text-foreground mt-1 h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>
      </LearnStudyShell>
    </>
  )
}
