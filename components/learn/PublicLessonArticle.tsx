import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Clock,
  List,
  PenLine,
  Timer,
} from "lucide-react"

import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer"
import { renderInlineCode } from "@/lib/markdown"
import { LessonUnlockCard } from "./LessonUnlockCard"
import { ExerciseWorkspaceCue } from "./ExerciseWorkspaceCue"
import { ReadingProgressBar } from "./ReadingProgressBar"
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd"
import { LessonJsonLd } from "@/components/seo/LessonJsonLd"
import { TrackedCtaLink } from "@/components/seo/TrackedCtaLink"
import { lessonMetaDescription } from "@/lib/seo/learn-metadata"
import {
  LEARN_COURSE_LABEL,
  LEARN_HUB_PATH,
  levelPath,
  publicLessonPath,
  trackPath,
} from "@/lib/tutorials/lesson-routes"
import { levelLabel } from "@/lib/tutorials/level-title"
import { resolveRelatedConcepts } from "@/lib/tutorials/related-concepts"
import { drillForLesson } from "@/lib/tutorials/system-design/lesson-drills"
import { estimateLessonReadMinutes, extractLessonHeadings } from "@/lib/tutorials/teach-segments"
import type { PublicExercisePreview, PublicLessonPreview } from "@/lib/tutorials/public-preview"
import type { CourseId } from "@/lib/tutorials/types"
import type { DifficultyLevel } from "@/lib/scenarios/types"

/**
 * The public reading page for one lesson.
 *
 * ## Why this is not the workspace
 *
 * The interactive player is a `h-[100dvh]` three-column tool with `min-w-[1080px]`, which is the
 * right shape for someone who came to write code and the wrong shape for someone who arrived from a
 * search result on a phone. This component is the reading shape of the same content: the marketing
 * `Header` and `Footer` (so a search visitor lands inside the real site and can go anywhere), a
 * breadcrumb, one `h1`, and a single column of prose capped near 68 characters, which is the measure
 * long-form reading actually wants.
 *
 * ## What it may render
 *
 * It takes a {@link PublicLessonPreview}, never an authored lesson. That type is the allowlist
 * projection from `lib/tutorials/public-preview.ts`, so there is no way for a reference solution, a
 * test case, a hint, or a model answer to reach this file even by accident. The counts it prints
 * (hints, graded checks, bonus drills) come from array lengths, never contents.
 *
 * The whole `teach.markdown` renders at once. `SegmentedTeachPanel` is deliberately NOT reused: it
 * shows the first segment and reveals the rest on click, which on a public page would publish a
 * fraction of each lesson to a crawler and read as a teaser wall to a human.
 */

/** One neighbouring lesson in the course's reading order. */
export interface PublicLessonLink {
  title: string
  href: string
}

/** Prev/next links, resolved server-side from the course catalog so they cross level boundaries. */
export interface PublicLessonArticleNav {
  previous: PublicLessonLink | null
  next: PublicLessonLink | null
}

/**
 * Difficulty as an ordered traffic light. The light-mode shades are the 800s, not the 600s: the
 * contrast reasoning is recorded once on `components/tutorials/LessonHeader.tsx`, and these match it
 * so the same lesson reads the same in the reading page and in the workspace.
 */
const DIFFICULTY_CLASS: Record<DifficultyLevel, string> = {
  easy: "border-success/30 text-success",
  medium: "border-warning/30 text-warning",
  hard: "border-destructive/30 text-destructive",
}

/** Fence language for the worked example / code-along, by course. */
const DEMO_LANGUAGE: Record<PublicLessonPreview["courseId"], string> = {
  python: "Python",
  "data-engineering": "SQL",
  "system-design": "Python",
}

/**
 * The honest one-liner about what is waiting behind sign-in for this exercise.
 *
 * Both counts are omitted when zero rather than printed as "0 hints", because a free-response
 * System Design exercise genuinely has neither, and claiming otherwise on 208 pages would be the
 * kind of small lie that makes the rest of the page untrustworthy. Returns null when there is
 * nothing true to say.
 */
function workspaceContentsLine(exercise: PublicExercisePreview): string | null {
  const parts: string[] = []
  if (exercise.hintCount > 0) {
    parts.push(`${exercise.hintCount} ${exercise.hintCount === 1 ? "hint" : "hints"}`)
  }
  if (exercise.gradedCheckCount > 0) {
    parts.push(
      `${exercise.gradedCheckCount} automated ${exercise.gradedCheckCount === 1 ? "check" : "checks"}`
    )
  }
  if (parts.length === 0) return null

  const singular = parts.length === 1 && exercise.hintCount + exercise.gradedCheckCount === 1
  return `${parts.join(" and ")} ${singular ? "is" : "are"} waiting in the workspace.`
}

/** One exercise, shown as its task statement plus an honest description of the gated half. */
function ExerciseSection({
  eyebrow,
  heading,
  blurb,
  exercise,
  courseId,
  levelSlug,
  lessonId,
}: {
  eyebrow: string
  heading: string
  blurb: string
  exercise: PublicExercisePreview
  courseId: CourseId
  levelSlug: string
  lessonId: string
}) {
  const contents = workspaceContentsLine(exercise)

  return (
    <section className="border-border mt-10 border-t pt-8">
      <p className="text-accent-strong text-xs font-semibold tracking-[0.18em] uppercase">
        {eyebrow}
      </p>
      <h2 className="text-foreground mt-2 text-xl font-semibold tracking-tight text-balance">
        {heading}
      </h2>
      <p className="text-muted-foreground mt-1.5 text-sm text-pretty">{blurb}</p>

      <div className="prose dark:prose-invert mt-4 max-w-none">
        <MarkdownRenderer content={exercise.prompt} variant="learn" />
      </div>

      {/* Read-only material the exercise supplies: the flawed design a critique exercise asks the
          learner to review, or the symptom timeline an incident-diagnosis exercise starts from.
          Published for the same reason the prompt is, because it is question material. A prompt
          that referred to an artifact a signed-out reader could not see would be broken copy. */}
      {exercise.supplied && (
        <div className="border-border bg-card/60 mt-5 rounded-xl border p-4">
          <h3 className="text-foreground text-sm font-semibold">
            {exercise.supplied.label}{" "}
            <span className="text-muted-foreground font-normal">(read only)</span>
          </h3>
          {/* Same reason as the workspace panel: several artifacts are tables, and on a phone
              arriving from search the article column is narrower than any of them. */}
          <div className="prose prose-sm dark:prose-invert mt-2 max-w-none overflow-x-auto">
            <MarkdownRenderer content={exercise.supplied.body} variant="learn" />
          </div>
        </div>
      )}

      {exercise.thinkAbout && exercise.thinkAbout.length > 0 && (
        <div className="border-border bg-muted/30 mt-5 rounded-xl border p-4">
          <h3 className="text-foreground text-sm font-semibold">Think about</h3>
          <ol className="text-muted-foreground mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-sm">
            {exercise.thinkAbout.map((question) => (
              <li key={question} className="text-pretty">
                {renderInlineCode(question)}
              </li>
            ))}
          </ol>
        </div>
      )}

      {contents && <p className="text-muted-foreground mt-4 text-sm">{contents}</p>}

      {/* The route into the editor, stated where the intent forms. Without it the page describes a
          task, mentions a workspace, and then offers no way in until the sign-in card far below, so
          the reasonable inference from a problem with no editor beside it is that you are meant to
          go open your own. */}
      <ExerciseWorkspaceCue
        courseId={courseId}
        levelSlug={levelSlug}
        lessonId={lessonId}
        phaseLabel={eyebrow}
      />
    </section>
  )
}

/** A static, readable rendering of an authored code sample. Matches the markdown code-fence chrome. */
function SampleBlock({ label, code }: { label: string; code: string }) {
  return (
    <figure className="mt-6">
      <figcaption className="text-muted-foreground mb-1.5 text-xs font-medium">{label}</figcaption>
      {/* Theme tokens, matching the markdown fence. This carried the same hardcoded grays with
          no dark: variant, so a worked example rendered a dark box on a light page. */}
      <pre className="border-border bg-card/40 text-foreground/90 overflow-x-auto rounded-lg border p-3 font-mono text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </figure>
  )
}

export function PublicLessonArticle({
  preview,
  nav,
}: {
  preview: PublicLessonPreview
  nav: PublicLessonArticleNav
}) {
  const courseLabel = LEARN_COURSE_LABEL[preview.courseId]
  const coursePath = trackPath(preview.courseId)
  const levelHref = levelPath(preview.courseId, preview.levelSlug)
  const lessonPath = publicLessonPath(preview.courseId, preview.levelSlug, preview.id)
  const demoLanguage = DEMO_LANGUAGE[preview.courseId]
  // Null for ~196 of 208 lessons, by design: see lesson-drills.ts on why this is a curated table.
  const drill = drillForLesson(preview.id)
  // Empty for most of the 425 lessons, also by design: an unseeded lesson renders no block rather
  // than an invented one. See lib/tutorials/related-concepts.ts.
  const related = resolveRelatedConcepts(preview.id, preview.courseId)
  const allHeadings = extractLessonHeadings(preview.teach.markdown)
  const h2Headings = allHeadings.filter((h) => h.level === 2)
  const headings = h2Headings.length >= 3 ? h2Headings : allHeadings
  const isSystemDesign = preview.courseId === "system-design"
  const readMinutes = isSystemDesign ? estimateLessonReadMinutes(preview.teach.markdown) : null
  const designMinutes =
    readMinutes !== null ? Math.max(5, preview.estimatedMinutes - readMinutes) : null

  return (
    <>
      <ReadingProgressBar />
      <Header />
      <div className="mx-auto max-w-3xl px-4 pt-28 pb-16 sm:px-6 sm:pt-32">
        <BreadcrumbJsonLd
          items={[
            { name: "Home", url: "/" },
            { name: "Learn", url: LEARN_HUB_PATH },
            { name: courseLabel, url: coursePath },
            { name: preview.levelTitle, url: levelHref },
            {
              name: preview.title,
              url: lessonPath,
            },
          ]}
        />
        <LessonJsonLd
          preview={preview}
          path={lessonPath}
          description={lessonMetaDescription(preview)}
        />
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
            <li className="inline-flex items-center gap-1.5">
              <Link
                href="/"
                className="hover:text-foreground focus-visible:ring-accent/50 rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Link
                href={LEARN_HUB_PATH}
                className="hover:text-foreground focus-visible:ring-accent/50 rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                Learn
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Link
                href={coursePath}
                className="hover:text-foreground focus-visible:ring-accent/50 rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                {courseLabel}
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Link
                href={levelHref}
                className="hover:text-foreground focus-visible:ring-accent/50 rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                {preview.levelTitle}
              </Link>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />
            </li>
            <li className="text-foreground min-w-0 font-medium" aria-current="page">
              {preview.title}
            </li>
          </ol>
        </nav>

        <article>
          <header className="border-border border-b pb-6">
            <h1 className="text-foreground text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              {preview.title}
            </h1>

            <div className="text-muted-foreground mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="border-border bg-muted/40 rounded-full border px-2 py-0.5 font-medium">
                {levelLabel(preview.levelId, preview.levelTitle)}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 font-medium capitalize ${DIFFICULTY_CLASS[preview.difficulty]}`}
              >
                {preview.difficulty}
              </span>
              {readMinutes !== null && designMinutes !== null ? (
                <>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />~{readMinutes}m read
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <PenLine className="h-3.5 w-3.5" aria-hidden="true" />~{designMinutes}m design
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {preview.estimatedMinutes} min
                </span>
              )}
              {preview.skills.map((skill) => (
                <span
                  key={skill}
                  className="border-border bg-muted/40 rounded-full border px-2 py-0.5 font-mono"
                >
                  {skill}
                </span>
              ))}
            </div>

            <p className="text-muted-foreground mt-4 text-lg leading-relaxed text-pretty">
              {preview.summary}
            </p>
          </header>

          {/* Compact collapsible section jump list — makes long guides bite-sized & scannable
              without hiding any prose from crawlers or readers. */}
          {headings.length >= 3 && (
            <details className="border-border bg-card/40 group mt-6 rounded-xl border">
              <summary className="text-foreground hover:bg-muted/40 focus-visible:ring-accent/50 flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold tracking-wide uppercase marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <List className="text-accent-strong h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                In this lesson ({headings.length} bite-sized sections)
                <ChevronRight
                  className="text-muted-foreground ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-90 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>
              <ol className="border-border/60 grid gap-1.5 border-t px-4 py-3 text-sm sm:grid-cols-2">
                {headings.map((heading, idx) => (
                  <li key={heading.id}>
                    <a
                      href={`#${heading.id}`}
                      className="text-muted-foreground hover:text-accent-strong inline-flex items-baseline gap-2 transition-colors"
                    >
                      <span className="font-mono text-xs tabular-nums">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="text-pretty">{heading.text}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </details>
          )}

          {/* The reading measure. `max-w-[68ch]` is the cap; the container above is already narrow,
              so on a phone this is a no-op and on a desktop it stops the prose going full bleed. */}
          <div className="prose dark:prose-invert mt-8 max-w-[68ch]">
            <MarkdownRenderer content={preview.teach.markdown} variant="learn" />
          </div>

          {preview.teach.demoSeedSql && (
            <SampleBlock label="Sample data for this example" code={preview.teach.demoSeedSql} />
          )}
          {preview.teach.demoCode && (
            <SampleBlock
              label={
                isSystemDesign
                  ? "Hands-on code-along (Python — runnable in workspace)"
                  : demoLanguage
                    ? `Worked example (${demoLanguage})`
                    : "Worked example"
              }
              code={preview.teach.demoCode}
            />
          )}

          <ExerciseSection
            eyebrow="Apply"
            heading="Your turn"
            blurb="The task this lesson builds to."
            exercise={preview.apply}
            courseId={preview.courseId}
            levelSlug={preview.levelSlug}
            lessonId={preview.id}
          />

          <ExerciseSection
            eyebrow="Practice"
            heading="Make it stick"
            blurb={
              preview.extraPracticeCount > 0
                ? `A second problem on the same idea, plus ${preview.extraPracticeCount} bonus ${preview.extraPracticeCount === 1 ? "drill" : "drills"}.`
                : "A second problem on the same idea, so it survives past today."
            }
            exercise={preview.practice}
            courseId={preview.courseId}
            levelSlug={preview.levelSlug}
            lessonId={preview.id}
          />

          <LessonUnlockCard
            courseId={preview.courseId}
            levelSlug={preview.levelSlug}
            lessonId={preview.id}
            lessonTitle={preview.title}
          />

          {/* The untimed lesson and the timed round on the same system are the same exercise at two
              difficulties, and until now neither page mentioned the other. Only the Level 10 case
              studies have an honest counterpart, so this renders for about a dozen lessons and is
              absent everywhere else rather than inventing a link. */}
          {drill && (
            <aside className="border-border mt-6 rounded-2xl border p-5">
              <h2 className="text-foreground text-sm font-semibold tracking-tight">
                Ready for the timed version?
              </h2>
              <p className="text-muted-foreground mt-1.5 text-sm text-pretty">
                You just read this system at your own pace. The drill is the same problem as a{" "}
                {drill.estimatedTime}-minute round with an AI interviewer who questions your design
                while you build it, then scores it.
              </p>
              <Link
                href={drill.href}
                className="text-accent-strong hover:text-accent-strong/80 focus-visible:ring-accent/50 group mt-3 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <Timer className="h-4 w-4 shrink-0" aria-hidden="true" />
                {drill.title}
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </aside>
          )}
        </article>

        {/* The one contextual practice CTA a lesson may carry, per the 28-day brief's section 3.
            Curated in `related-concepts.ts`, never inferred, and never present on a lesson that
            already shows the timed-drill card above, so no page offers two competing routes into
            practice. The label says what the reader will practise; "Start now" is denylisted by the
            registry's test. Rendered as a real anchor in the server HTML, so it is a crawlable
            internal link into a commercial page as well as a button for a human. */}
        {related.cta && (
          <aside
            aria-label="Practice this in an interview"
            className="border-border mt-6 rounded-2xl border p-5"
          >
            <h2 className="text-foreground text-sm font-semibold tracking-tight">
              Take it into a round
            </h2>
            <TrackedCtaLink
              href={related.cta.href}
              location="learn_lesson_practice"
              keyword={preview.id}
              prefetch={false}
              className="text-accent-strong hover:text-accent-strong/80 focus-visible:ring-accent/50 group mt-2 inline-flex items-start gap-1.5 rounded-sm text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <span className="text-pretty">{related.cta.label}</span>
              <ArrowRight
                className="mt-0.5 h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </TrackedCtaLink>
          </aside>
        )}

        {/* The cross-track related-concepts block (SEO-24). Prev/next below chains one course in
            one direction; this is the only thing on the page that links sideways, and for a lesson
            in another track it is the only link between the two corpora at all.

            `prefetch={false}` deliberately: four neighbours per lesson across 425 statically
            generated pages is a lot of speculative fetching for links a reader follows one of, and
            the anchor in the HTML is what this block exists for either way. */}
        {related.links.length > 0 && (
          <nav aria-label="Related concepts" className="border-border mt-12 border-t pt-8">
            <h2 className="text-foreground text-sm font-semibold tracking-tight">
              Related concepts
            </h2>
            <p className="text-muted-foreground mt-1 text-sm text-pretty">
              Where this idea shows up elsewhere in the courses.
            </p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {related.links.map((link) => (
                <li key={link.href} className="min-w-0">
                  <Link
                    href={link.href}
                    prefetch={false}
                    className="border-border hover:border-accent/50 focus-visible:ring-accent/50 flex h-full flex-col gap-1.5 rounded-xl border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className="text-foreground text-sm font-medium text-pretty">
                      {link.anchor}
                    </span>
                    {/* Only when the link leaves this course. Inside one track the label would be
                        the same word on every card, which is noise rather than orientation. */}
                    {link.crossTrack && (
                      <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                        <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {link.courseLabel}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {/* Prev/next keeps the corpus shallow for a crawler and gives a reader somewhere to go that
            is not the back button. Neighbours are resolved across level boundaries by the caller. */}
        <nav aria-label="Lesson navigation" className="border-border mt-12 border-t pt-8">
          <div className="grid gap-3 sm:grid-cols-2">
            {nav.previous ? (
              <Link
                href={nav.previous.href}
                rel="prev"
                className="border-border hover:border-accent/50 focus-visible:ring-accent/50 group flex flex-col gap-1 rounded-xl border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-medium">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Previous lesson
                </span>
                <span className="text-foreground text-sm font-medium text-pretty">
                  {nav.previous.title}
                </span>
              </Link>
            ) : (
              <span aria-hidden="true" className="hidden sm:block" />
            )}

            {nav.next && (
              <Link
                href={nav.next.href}
                rel="next"
                className="border-border hover:border-accent/50 focus-visible:ring-accent/50 group flex flex-col gap-1 rounded-xl border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none sm:text-right"
              >
                <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs font-medium sm:justify-end">
                  Next lesson
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-foreground text-sm font-medium text-pretty">
                  {nav.next.title}
                </span>
              </Link>
            )}
          </div>

          <p className="mt-6 text-sm">
            <Link
              href={levelHref}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 inline-flex items-center gap-1.5 rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All lessons in {preview.levelTitle}
            </Link>
          </p>
        </nav>
      </div>
      <Footer />
    </>
  )
}
