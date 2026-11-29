import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Clock } from "lucide-react"

import { Footer } from "@/components/footer"
import { Header } from "@/components/header"
import {
  DIFFICULTY_BADGE_CLASSES,
  DIFFICULTY_LABELS,
  DIFFICULTY_ORDER,
} from "@/components/rounds/debugging-round-styles"
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { truncateForDescription } from "@/lib/seo/learn-metadata"
import { canonicalPageMetadata } from "@/lib/seo/page-metadata"
import {
  DEBUGGING_ROUNDS_HUB_PATH,
  listPublicRounds,
  publicRoundPath,
  type PublicRound,
} from "@/lib/seo/public-round"
import { SITE_ORIGIN, absoluteUrl } from "@/lib/seo/site"
import type { DifficultyLevel } from "@/lib/scenarios/types"

const ALL_ROUNDS = listPublicRounds()

const HUB_DESCRIPTION = truncateForDescription(
  `Browse all ${ALL_ROUNDS.length} practice debugging and feature-addition interview rounds in Python and JavaScript, grouped by difficulty.`
)

export const metadata: Metadata = canonicalPageMetadata({
  path: DEBUGGING_ROUNDS_HUB_PATH,
  title: "Debugging Interview Rounds",
  description: HUB_DESCRIPTION,
})

function groupRoundsByDifficulty(
  rounds: readonly PublicRound[]
): Array<{ difficulty: DifficultyLevel; label: string; rounds: PublicRound[] }> {
  return DIFFICULTY_ORDER.map((difficulty) => ({
    difficulty,
    label: DIFFICULTY_LABELS[difficulty],
    rounds: rounds.filter((round) => round.difficulty === difficulty),
  })).filter((group) => group.rounds.length > 0)
}

function DebuggingRoundsCollectionJsonLd({ rounds }: { rounds: readonly PublicRound[] }) {
  const url = absoluteUrl(DEBUGGING_ROUNDS_HUB_PATH)
  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name: "Debugging Interview Rounds",
    description: HUB_DESCRIPTION,
    isPartOf: {
      "@type": "WebSite",
      name: "CodeSparring",
      url: SITE_ORIGIN,
    },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: rounds.map((round, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(publicRoundPath(round.id)),
        item: {
          "@type": "LearningResource",
          name: round.title,
          description: round.summary,
          educationalLevel: DIFFICULTY_LABELS[round.difficulty],
          timeRequired: `PT${round.estimatedMinutes}M`,
          url: absoluteUrl(publicRoundPath(round.id)),
        },
      })),
    },
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  )
}

export default function DebuggingRoundsHubPage() {
  const rounds = listPublicRounds()
  const groups = groupRoundsByDifficulty(rounds)
  const bugfixCount = rounds.filter((round) => round.type === "Bug fix").length
  const addFeatureCount = rounds.filter((round) => round.type === "Add feature").length

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Rounds", url: "/rounds" },
          { name: "Debugging", url: DEBUGGING_ROUNDS_HUB_PATH },
        ]}
      />
      <DebuggingRoundsCollectionJsonLd rounds={rounds} />
      <Header />

      <main className="bg-background text-foreground font-ui min-h-screen overflow-x-clip">
        {/* Hero and intro */}
        <section className="border-border border-b pt-28 pb-12 md:pt-36 md:pb-16">
          <div className="container mx-auto max-w-4xl px-4">
            <nav aria-label="Breadcrumb" className="text-muted-foreground mb-6 text-sm">
              <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <li>
                  <Link
                    href="/"
                    className="hover:text-foreground focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li>
                  <Link
                    href="/rounds"
                    className="hover:text-foreground focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    Rounds
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li aria-current="page" className="text-foreground font-medium">
                  Debugging
                </li>
              </ol>
            </nav>

            <p className="text-accent-strong text-xs font-semibold tracking-wider uppercase">
              Practice catalog
            </p>
            <h1 className="text-foreground mt-2 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
              Debugging interview rounds
            </h1>

            <div className="text-muted-foreground mt-5 max-w-3xl space-y-4 text-base leading-7">
              <p>
                A debugging interview round hands you an unfamiliar multi-file codebase, an incident
                report, and a failing test or output check. Instead of writing an algorithm from a
                blank editor, you spend most of the session reading existing code, reproducing the
                failure, isolating the cause, and shipping a minimal fix that does not break
                surrounding behavior. Many engineering loops use this format, including bug-squash
                and codebase-comprehension interviews, because it mirrors how working engineers
                diagnose production regressions.
              </p>
              <p>
                Every round below runs in your browser in Python or JavaScript with no local setup.
                You open real project files, run tests to gather evidence, explain your hypotheses
                to an AI interviewer by voice or text, and submit against both visible and hidden
                checks. When you finish, you receive a scored report covering investigation
                discipline, root-cause understanding, patch scope, and communication. For a
                step-by-step method before you start, read our guide on{" "}
                <Link
                  href="/guides/how-to-practice-bug-fix-interviews"
                  className="text-accent-strong font-medium underline underline-offset-4"
                >
                  how to practice bug-fix interviews
                </Link>
                .
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="secondary">{rounds.length} rounds</Badge>
              <Badge variant="outline">{bugfixCount} bug fix</Badge>
              <Badge variant="outline">{addFeatureCount} add feature</Badge>
              <Badge variant="outline">Python &amp; JavaScript</Badge>
            </div>

            <nav aria-label="Jump to difficulty" className="mt-6 flex flex-wrap gap-2">
              {groups.map((group) => (
                <a
                  key={group.difficulty}
                  href={`#difficulty-${group.difficulty}`}
                  className="border-border text-muted-foreground hover:border-accent/40 hover:text-foreground focus-visible:ring-ring inline-flex items-center rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  {group.label} ({group.rounds.length})
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* Grouped rounds */}
        <div className="container mx-auto max-w-4xl space-y-14 px-4 py-12 md:py-16">
          {groups.map((group) => (
            <section
              key={group.difficulty}
              id={`difficulty-${group.difficulty}`}
              aria-labelledby={`heading-${group.difficulty}`}
              className="scroll-mt-24"
            >
              <div className="border-border mb-5 flex items-baseline justify-between gap-3 border-b pb-3">
                <div className="flex items-center gap-2.5">
                  <h2
                    id={`heading-${group.difficulty}`}
                    className="text-foreground text-2xl font-semibold tracking-tight"
                  >
                    {group.label}
                  </h2>
                  <Badge variant="outline" className={DIFFICULTY_BADGE_CLASSES[group.difficulty]}>
                    {group.rounds.length} {group.rounds.length === 1 ? "round" : "rounds"}
                  </Badge>
                </div>
              </div>

              <ul className="grid gap-4 sm:grid-cols-2">
                {group.rounds.map((round) => (
                  <li key={round.id} className="min-w-0">
                    <Link
                      href={publicRoundPath(round.id)}
                      className="border-border bg-card hover:border-accent/50 focus-visible:ring-ring group flex h-full flex-col rounded-xl border p-5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <div className="mb-2.5 flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{round.type}</Badge>
                        <Badge variant="outline">{round.language}</Badge>
                        <span className="text-muted-foreground ml-auto inline-flex items-center gap-1 text-xs">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {round.estimatedMinutes} min
                        </span>
                      </div>
                      <h3 className="text-foreground group-hover:text-accent-strong text-base leading-snug font-semibold transition-colors">
                        {round.title}
                      </h3>
                      <p className="text-muted-foreground mt-2 line-clamp-2 text-sm leading-6">
                        {round.summary}
                      </p>
                      <span className="text-accent-strong mt-4 inline-flex items-center gap-1 text-xs font-medium">
                        View incident brief
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {/* Bottom CTA */}
          <section className="border-border bg-muted/40 rounded-2xl border p-6 sm:p-8">
            <h2 className="text-foreground text-xl font-semibold tracking-tight">
              Not sure which round to start with?
            </h2>
            <p className="text-muted-foreground mt-2 max-w-2xl text-sm leading-6">
              Open the debugging track in the interview room to filter by language, company style,
              or difficulty, or start with the 15-minute warm-up round.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="h-11 px-6 text-sm font-semibold">
                <Link href="/interview?track=debugging">
                  Open the debugging track
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Link
                href="/bug-fix-interview-practice"
                className="text-accent-strong text-sm font-medium underline underline-offset-4"
              >
                About bug-fix interview practice
              </Link>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </>
  )
}
