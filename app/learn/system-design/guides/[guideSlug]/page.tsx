import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowRight, BookOpen, Clock, Info } from "lucide-react"
import { LearnStudyShell } from "@/components/learn/study-shell/LearnStudyShell"
import { ReadingProgressBar } from "@/components/learn/ReadingProgressBar"
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd"
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer"
import { LEARN_HUB_PATH, trackPath } from "@/lib/tutorials/lesson-routes"
import { SYSTEM_DESIGN_OVERVIEW_GUIDES } from "@/lib/tutorials/system-design/archetypes"
import { getSystemDesignOverviewGuide } from "@/lib/tutorials/system-design/overview-guides"
import { extractLessonHeadings } from "@/lib/tutorials/teach-segments"

type Props = { params: Promise<{ guideSlug: string }> }

export const dynamicParams = false

export async function generateStaticParams() {
  return SYSTEM_DESIGN_OVERVIEW_GUIDES.map((g) => ({ guideSlug: g.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { guideSlug } = await params
  const guide = getSystemDesignOverviewGuide(guideSlug)
  if (!guide) return {}
  return {
    title: `${guide.title} | System Design`,
    description: guide.summary,
    alternates: { canonical: guide.href },
  }
}

export default async function SystemDesignOverviewGuidePage({ params }: Props) {
  const { guideSlug } = await params
  const guide = getSystemDesignOverviewGuide(guideSlug)
  if (!guide) notFound()

  const headings = extractLessonHeadings(guide.markdown).filter((h) => h.level === 2)

  return (
    <>
      <ReadingProgressBar />
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Learn", url: LEARN_HUB_PATH },
          { name: "System Design", url: trackPath("system-design") },
          { name: guide.title, url: guide.href },
        ]}
      />
      <LearnStudyShell
        courseId="system-design"
        activeItemId={guide.id}
        layoutMode="page"
        breadcrumb={[
          { label: "Learn", href: LEARN_HUB_PATH },
          { label: "System Design", href: trackPath("system-design") },
          { label: "Overview", href: trackPath("system-design") },
          { label: guide.shortTitle },
        ]}
        headings={headings}
        saveTarget={{ id: guide.id, title: guide.title }}
        nextLesson={{ title: guide.nextGuideTitle, href: guide.nextGuideHref }}
      >
        <article>
          <header className="border-border border-b pb-6">
            <p className="text-accent-strong text-xs font-semibold tracking-wider uppercase">
              {guide.eyebrow}
            </p>
            <h1 className="text-foreground mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {guide.title}
            </h1>
            <p className="text-muted-foreground mt-3 text-base leading-relaxed text-pretty sm:text-lg">
              {guide.summary}
            </p>
            <div className="text-muted-foreground mt-4 flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />~{guide.estimatedMinutes} min
                read
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Free overview guide
              </span>
            </div>
          </header>

          <aside className="border-accent/30 bg-accent/[0.06] mt-6 rounded-xl border p-4">
            <div className="text-accent-strong flex items-center gap-2 text-xs font-semibold">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{guide.callout.title}</span>
            </div>
            <p className="text-foreground/90 mt-1.5 text-sm leading-relaxed">
              {guide.callout.body}
            </p>
          </aside>

          {guide.sprints && guide.sprints.length > 0 && (
            <section className="mt-7">
              <h2
                id="prep-sprints"
                className="text-foreground text-lg font-semibold tracking-tight sm:text-xl"
              >
                Pick your prep sprint
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Each plan filters the sidebar to the exact lessons you need for your target loop.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {guide.sprints.map((sprint) => (
                  <div
                    key={sprint.id}
                    className="border-border bg-card/60 flex flex-col justify-between rounded-xl border p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-accent-strong font-mono font-semibold">
                          {sprint.duration}
                        </span>
                        <span className="text-muted-foreground font-mono">
                          {sprint.lessonCountLabel}
                        </span>
                      </div>
                      <h3 className="text-foreground mt-1.5 text-base font-semibold tracking-tight">
                        {sprint.title}
                      </h3>
                      <p className="text-muted-foreground mt-1 text-xs leading-relaxed">
                        {sprint.audience}
                      </p>
                      <ul className="text-foreground/90 mt-3 list-disc space-y-1 pl-4 text-xs leading-relaxed">
                        {sprint.highlights.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="border-border/60 mt-4 flex items-center justify-between gap-2 border-t pt-3 text-xs">
                      <Link
                        href={sprint.startHref}
                        className="text-accent-strong inline-flex items-center gap-1 font-semibold hover:underline"
                      >
                        Start sprint
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        href={sprint.trackHref}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                      >
                        View roadmap
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="prose dark:prose-invert mt-7 max-w-none">
            <MarkdownRenderer content={guide.markdown} variant="learn" />
          </div>

          <nav
            aria-label="Continue reading"
            className="border-border mt-10 flex flex-wrap items-center justify-between gap-3 border-t pt-6"
          >
            <Link
              href={trackPath("system-design")}
              className="text-muted-foreground hover:text-foreground text-sm transition-colors"
            >
              Back to System Design overview
            </Link>
            <Link
              href={guide.nextGuideHref}
              className="bg-accent-strong text-accent-foreground inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90"
            >
              <span>{guide.nextGuideTitle}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </nav>
        </article>
      </LearnStudyShell>
    </>
  )
}
