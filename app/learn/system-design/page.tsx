import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, BookOpen, Calculator, ClipboardCheck } from "lucide-react"
import { listSystemDesignLevels } from "@/lib/tutorials/system-design/registry"
import { learnTrackMetadata } from "@/lib/seo/learn-metadata"
import { learnCourseSchemaInput } from "@/lib/seo/learn-course-schema"
import { listCourseEntries } from "@/lib/tutorials/course-catalog"
import { LEARN_HUB_PATH, publicLessonPath, trackPath } from "@/lib/tutorials/lesson-routes"
import { BreadcrumbJsonLd, CourseJsonLd, LessonListJsonLd } from "@/components/seo/JsonLd"
import { toPathLevelSummary } from "@/lib/tutorials/level-path"
import type { LeanSearchLesson } from "@/lib/tutorials/system-design/tracks"
import { SYSTEM_DESIGN_OVERVIEW_GUIDES } from "@/lib/tutorials/system-design/archetypes"
import { LearnStudyShell } from "@/components/learn/study-shell/LearnStudyShell"
import { SystemDesignDrills } from "@/components/tutorials/SystemDesignDrills"
import { SystemDesignPath } from "@/components/tutorials/SystemDesignPath"

export const metadata: Metadata = learnTrackMetadata({
  courseId: "system-design",
  // Kept under the 155-character budget `truncateForDescription` enforces, so the drills survive
  // instead of being the part Google cuts off.
  description:
    "Interactive bite-sized system design roadmap from intern essentials to scaling, applied cryptography, and AI systems, plus timed AI interview drills.",
})

const GUIDE_ICON = {
  "fast-track": BookOpen,
  "cheat-sheet": Calculator,
  rubric: ClipboardCheck,
} as const

/**
 * Screen 1 — the System-Design Roadmap & Overview inside the unified 4-pane Study Shell.
 * Server Component: static content from `listSystemDesignLevels()`.
 */
export default function LearnSystemDesignPage() {
  const levels = listSystemDesignLevels()
  const pathLevels = levels.map((level) => toPathLevelSummary(level))
  const lessonIndex: LeanSearchLesson[] = levels.flatMap((level) =>
    level.modules.flatMap((mod) =>
      mod.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        summary: lesson.summary,
        difficulty: lesson.difficulty,
        estimatedMinutes: lesson.estimatedMinutes,
        levelId: level.id,
        levelSlug: level.slug,
        moduleId: mod.id,
        moduleTitle: mod.title,
        skills: lesson.skills,
      }))
    )
  )

  return (
    <>
      <CourseJsonLd {...learnCourseSchemaInput("system-design")} />
      <LessonListJsonLd
        name="Learn System Design lessons"
        lessons={listCourseEntries("system-design").map(({ level, lesson }) => ({
          title: lesson.title,
          url: publicLessonPath("system-design", level.slug, lesson.id),
        }))}
      />
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Learn", url: LEARN_HUB_PATH },
          { name: "System Design", url: trackPath("system-design") },
        ]}
      />
      <LearnStudyShell
        courseId="system-design"
        layoutMode="page"
        breadcrumb={[{ label: "Learn", href: LEARN_HUB_PATH }, { label: "System Design" }]}
        nextLesson={{
          title: "Fast Track & Prep Plans",
          href: "/learn/system-design/guides/fast-track",
        }}
      >
        <section aria-label="Start here guides" className="mb-8">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
              Overview &amp; Prep Plans
            </h2>
            <Link
              href="/learn/system-design/guides/fast-track"
              className="text-accent-strong inline-flex items-center gap-1 text-xs font-medium hover:underline"
            >
              Open Fast Track
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {SYSTEM_DESIGN_OVERVIEW_GUIDES.map((guide) => {
              const Icon = GUIDE_ICON[guide.slug]
              return (
                <Link
                  key={guide.id}
                  href={guide.href}
                  className="border-border bg-card/50 hover:border-accent/50 focus-visible:ring-accent/50 group flex flex-col justify-between rounded-xl border p-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Icon className="text-accent-strong h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="text-foreground text-sm font-semibold tracking-tight">
                        {guide.shortTitle}
                      </span>
                    </div>
                    <p className="text-muted-foreground mt-1.5 line-clamp-2 text-xs leading-relaxed">
                      {guide.summary}
                    </p>
                  </div>
                  <span className="text-accent-strong mt-3 inline-flex items-center gap-1 text-xs font-medium">
                    Read (~{guide.estimatedMinutes}m)
                    <ArrowRight
                      className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              )
            })}
          </div>
        </section>

        <SystemDesignPath levels={pathLevels} lessonIndex={lessonIndex} />
        <SystemDesignDrills />
      </LearnStudyShell>
    </>
  )
}
