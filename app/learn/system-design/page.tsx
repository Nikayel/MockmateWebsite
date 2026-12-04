import type { Metadata } from "next"
import Link from "next/link"
import { Timer } from "lucide-react"
import { listSystemDesignLevels } from "@/lib/tutorials/system-design/registry"
import { learnTrackMetadata } from "@/lib/seo/learn-metadata"
import { learnCourseSchemaInput } from "@/lib/seo/learn-course-schema"
import { Footer } from "@/components/footer"
import { listCourseEntries } from "@/lib/tutorials/course-catalog"
import { LEARN_HUB_PATH, publicLessonPath, trackPath } from "@/lib/tutorials/lesson-routes"
import { BreadcrumbJsonLd, CourseJsonLd, LessonListJsonLd } from "@/components/seo/JsonLd"
import { toPathLevelSummary } from "@/lib/tutorials/level-path"
import type { LeanSearchLesson } from "@/lib/tutorials/system-design/tracks"
import { LearnPathTopBar } from "@/components/tutorials/LearnPathTopBar"
import { SystemDesignDrills } from "@/components/tutorials/SystemDesignDrills"
import { SystemDesignPath } from "@/components/tutorials/SystemDesignPath"

export const metadata: Metadata = learnTrackMetadata({
  courseId: "system-design",
  // Kept under the 155-character budget `truncateForDescription` enforces, so the drills survive
  // instead of being the part Google cuts off.
  description:
    "Interactive bite-sized system design roadmap from intern essentials to scaling, applied cryptography, and AI systems, plus timed AI interview drills.",
})

/**
 * Screen 1 — the System-Design Roadmap & Path. Server Component: static content from
 * `listSystemDesignLevels()`.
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
        skills: lesson.skills,
      }))
    )
  )

  return (
    <>
      {/* Standalone Course (vocabulary for answer engines; the SERP carousel lives on the hub) plus
          the full lesson ItemList and the breadcrumb. All inputs derive from the live catalog. */}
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
      <LearnPathTopBar label="Learn System Design" />
      <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <header className="mb-10 text-center">
          <p className="text-accent-strong text-xs font-semibold tracking-[0.18em] uppercase">
            System Design Roadmap
          </p>
          <h1 className="text-foreground mx-auto mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Modern system design, bite-sized from intern to staff
          </h1>
          <p className="text-muted-foreground mx-auto mt-3 max-w-2xl text-pretty">
            Follow a visual roadmap across scaling, distributed systems, applied cryptography, and
            AI infrastructure — or switch to the curated Intern &amp; New Grad fast-track. Read in
            short beats, test your intuition, then write and self-score your own design.
          </p>
          <div className="mt-5 flex justify-center">
            <Link
              href="#drills"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 inline-flex items-center gap-1.5 rounded-sm text-xs underline-offset-4 transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
              <Timer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Already know this? Jump to the timed AI interview drills
            </Link>
          </div>
        </header>

        <SystemDesignPath levels={pathLevels} lessonIndex={lessonIndex} />

        {/* Below the levels on purpose. The levels are the course; a drill is the round you take
            once you can hold the concepts, so it reads as the end of the page rather than a rival
            entry point. The section derives its own list from the scenario registry, so nothing
            here needs to know how many drills exist. */}
        <SystemDesignDrills />
      </div>
      <Footer />
    </>
  )
}
