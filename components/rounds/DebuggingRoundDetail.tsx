import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle2, Clock, Code2, FileCode2, Layers } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { PublicRound } from "@/lib/seo/public-round"
import { DIFFICULTY_BADGE_CLASSES, DIFFICULTY_LABELS } from "./debugging-round-styles"

interface DebuggingRoundDetailProps {
  round: PublicRound
  relatedRounds: PublicRound[]
  startHref: string
  hubPath: string
}

const ROUND_STEPS: readonly { title: string; detail: string }[] = [
  {
    title: "Work with the AI interviewer",
    detail:
      "Read the incident brief and talk through what you want to check first, by voice or text. State a hypothesis before you change code.",
  },
  {
    title: "Run tests in the browser",
    detail:
      "Execute the test suite or replay command directly in your browser. Inspect real stack traces and output before and after each edit.",
  },
  {
    title: "Submit your fix",
    detail:
      "When visible checks pass, submit your patch. Your code is checked against hidden tests as well, so hard-coding the example fails.",
  },
  {
    title: "Review your scored report",
    detail:
      "Get a breakdown across investigation, root-cause understanding, patch quality, and communication, tied to what you actually did and said.",
  },
]

/** Render inline backtick code spans, bold segments, and italic segments without raw markdown. */
function renderInlineText(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g)
  return tokens.map((token, index) => {
    if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      return (
        <code
          key={index}
          className="bg-muted text-foreground rounded px-1.5 py-0.5 font-mono text-xs break-all sm:text-sm"
        >
          {token.slice(1, -1)}
        </code>
      )
    }
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      return (
        <strong key={index} className="text-foreground font-semibold">
          {token.slice(2, -2)}
        </strong>
      )
    }
    if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      return (
        <em key={index} className="italic">
          {token.slice(1, -1)}
        </em>
      )
    }
    return token
  })
}

/** Render candidate-facing brief text cleanly as paragraphs, subheadings, and lists. */
function IncidentBriefContent({ brief }: { brief: string }) {
  const blocks = brief
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)

  return (
    <div className="text-muted-foreground space-y-4 text-base leading-7">
      {blocks.map((block, index) => {
        const lines = block
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)

        if (lines.length === 0) return null

        const headingLine = lines[0]
        const isMarkdownHeading = /^#{2,3}\s+/.test(headingLine)
        const isBoldHeading = /^\*\*[^*]+\*\*$/.test(headingLine)

        if (isMarkdownHeading || isBoldHeading) {
          const headingText = isMarkdownHeading
            ? headingLine.replace(/^#{2,3}\s+/, "")
            : headingLine.slice(2, -2)
          const rest = lines.slice(1)
          return (
            <div key={index} className="space-y-3 pt-2 first:pt-0">
              <h3 className="text-foreground text-base font-semibold">{headingText}</h3>
              {rest.length > 0 && renderBlockLines(rest)}
            </div>
          )
        }

        return <div key={index}>{renderBlockLines(lines)}</div>
      })}
    </div>
  )
}

function renderBlockLines(lines: string[]): ReactNode {
  if (lines.every((line) => /^[-*]\s+/.test(line))) {
    return (
      <ul className="list-disc space-y-2 pl-5">
        {lines.map((line, i) => (
          <li key={i}>{renderInlineText(line.replace(/^[-*]\s+/, ""))}</li>
        ))}
      </ul>
    )
  }

  if (lines.every((line) => /^\d+\.\s+/.test(line))) {
    return (
      <ol className="list-decimal space-y-2 pl-5">
        {lines.map((line, i) => (
          <li key={i}>{renderInlineText(line.replace(/^\d+\.\s+/, ""))}</li>
        ))}
      </ol>
    )
  }

  return <p>{renderInlineText(lines.join(" "))}</p>
}

export function DebuggingRoundDetail({
  round,
  relatedRounds,
  startHref,
  hubPath,
}: DebuggingRoundDetailProps) {
  const difficultyLabel = DIFFICULTY_LABELS[round.difficulty]
  const introLine =
    round.type === "Add feature"
      ? `A practice debugging and feature-extension interview round in ${round.language}. Read an unfamiliar codebase, implement the requested behavior, run tests, and explain your decisions to an AI interviewer.`
      : `A practice debugging interview round in ${round.language}. Reproduce the failure in an unfamiliar codebase, narrow down the cause, ship a minimal fix, and explain your reasoning to an AI interviewer.`

  return (
    <main className="bg-background text-foreground font-ui min-h-screen overflow-x-clip">
      {/* Hero */}
      <section className="border-border border-b pt-28 pb-12 md:pt-36 md:pb-16">
        <div className="container mx-auto max-w-3xl px-4">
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
              <li>
                <Link
                  href={hubPath}
                  className="hover:text-foreground focus-visible:ring-ring rounded-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  Debugging
                </Link>
              </li>
            </ol>
          </nav>

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={DIFFICULTY_BADGE_CLASSES[round.difficulty]}>
              {difficultyLabel}
            </Badge>
            <Badge variant="secondary">{round.type}</Badge>
            <Badge variant="outline">{round.language}</Badge>
            <Badge variant="outline">{round.estimatedMinutes} min</Badge>
          </div>

          <h1 className="text-foreground text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            {round.title}
          </h1>

          <p className="text-muted-foreground mt-4 max-w-2xl text-base leading-7 text-pretty sm:text-lg sm:leading-8">
            {introLine}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11 px-6 text-base font-semibold">
              <Link href={startHref}>
                Start this round
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              href={hubPath}
              className="border-border text-foreground hover:bg-muted focus-visible:ring-ring inline-flex h-11 items-center rounded-md border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              Browse all debugging rounds
            </Link>
          </div>
        </div>
      </section>

      {/* Body sections */}
      <div className="container mx-auto max-w-3xl space-y-12 px-4 py-12 md:space-y-14 md:py-16">
        {/* The incident */}
        <section aria-labelledby="incident-heading">
          <h2
            id="incident-heading"
            className="text-foreground mb-4 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            The incident
          </h2>
          <div className="border-border bg-card rounded-xl border p-5 sm:p-6">
            <IncidentBriefContent brief={round.incidentBrief} />
          </div>
        </section>

        {/* Files you will work in */}
        <section aria-labelledby="files-heading">
          <h2
            id="files-heading"
            className="text-foreground mb-3 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            Files you will work in
          </h2>
          <p className="text-muted-foreground mb-4 text-sm leading-6">
            These {round.fileNames.length} workspace files open in the in-browser editor when you
            start the round. Hidden tests also run when you submit.
          </p>
          <ul className="border-border bg-card divide-border divide-y rounded-xl border">
            {round.fileNames.map((fileName) => (
              <li
                key={fileName}
                className="flex min-w-0 items-center gap-3 px-4 py-3 text-sm sm:px-5"
              >
                <FileCode2 className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <code className="text-foreground font-mono text-xs break-all sm:text-sm">
                  {fileName}
                </code>
              </li>
            ))}
          </ul>
        </section>

        {/* What you are assessed on */}
        <section aria-labelledby="assessed-heading">
          <h2
            id="assessed-heading"
            className="text-foreground mb-3 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            What you are assessed on
          </h2>
          <p className="text-muted-foreground mb-4 text-sm leading-6">
            The scored report evaluates both your investigation steps and what you explain during
            the conversation, not only whether the final test run passes.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {round.whatIsAssessed.map((dimension) => (
              <li
                key={dimension}
                className="border-border bg-card flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium"
              >
                <CheckCircle2 className="text-accent-strong size-4 shrink-0" aria-hidden="true" />
                <span className="text-foreground">{dimension}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Difficulty and time */}
        <section aria-labelledby="difficulty-time-heading">
          <h2
            id="difficulty-time-heading"
            className="text-foreground mb-4 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            Difficulty and time
          </h2>
          <dl className="border-border bg-card grid grid-cols-2 gap-4 rounded-xl border p-5 sm:grid-cols-4 sm:p-6">
            <div>
              <dt className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                <Layers className="size-3.5" aria-hidden="true" />
                Difficulty
              </dt>
              <dd className="text-foreground mt-1.5 text-sm font-semibold">{difficultyLabel}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                <Clock className="size-3.5" aria-hidden="true" />
                Estimated time
              </dt>
              <dd className="text-foreground mt-1.5 text-sm font-semibold">
                {round.estimatedMinutes} minutes
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                <Code2 className="size-3.5" aria-hidden="true" />
                Language
              </dt>
              <dd className="text-foreground mt-1.5 text-sm font-semibold">{round.language}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs font-medium">Round type</dt>
              <dd className="text-foreground mt-1.5 text-sm font-semibold">{round.type}</dd>
            </div>
          </dl>
          <p className="text-muted-foreground mt-3 text-sm leading-6">
            Code runs directly in your browser with no local setup. You can pace the session freely
            or practice under interview timing.
          </p>
        </section>

        {/* How the round works */}
        <section aria-labelledby="how-it-works-heading">
          <h2
            id="how-it-works-heading"
            className="text-foreground mb-4 text-xl font-semibold tracking-tight sm:text-2xl"
          >
            How the round works
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2">
            {ROUND_STEPS.map((step, index) => (
              <li key={step.title} className="border-border bg-card rounded-xl border p-5">
                <p className="text-accent-strong text-xs font-semibold tracking-wider uppercase">
                  Step {index + 1}
                </p>
                <h3 className="text-foreground mt-2 text-base font-semibold">{step.title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-6">{step.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Bottom CTA */}
        <section className="border-border bg-muted/40 rounded-2xl border p-6 sm:p-8">
          <h2 className="text-foreground text-xl font-semibold tracking-tight">
            Ready to debug this codebase?
          </h2>
          <p className="text-muted-foreground mt-2 text-sm leading-6">
            Open the workspace, run the failing check first, and walk the AI interviewer through
            your findings.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="h-11 px-6 text-base font-semibold">
              <Link href={startHref}>
                Start this round
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              href="/guides/how-to-practice-bug-fix-interviews"
              className="text-accent-strong text-sm font-medium underline underline-offset-4"
            >
              Read the debugging interview guide
            </Link>
          </div>
        </section>

        {/* Related rounds */}
        {relatedRounds.length > 0 && (
          <section aria-labelledby="related-heading">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="related-heading"
                className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl"
              >
                Related rounds
              </h2>
              <Link
                href={hubPath}
                className="text-accent-strong text-sm font-medium underline underline-offset-4"
              >
                View all debugging rounds
              </Link>
            </div>
            <ul className="grid gap-4 sm:grid-cols-3">
              {relatedRounds.map((related) => (
                <li key={related.id}>
                  <Link
                    href={`${hubPath}/${related.id}`}
                    className="border-border bg-card hover:border-accent/50 focus-visible:ring-ring flex h-full flex-col rounded-xl border p-4 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={DIFFICULTY_BADGE_CLASSES[related.difficulty]}
                      >
                        {DIFFICULTY_LABELS[related.difficulty]}
                      </Badge>
                      <span className="text-muted-foreground text-xs">{related.type}</span>
                    </div>
                    <h3 className="text-foreground text-sm leading-snug font-semibold">
                      {related.title}
                    </h3>
                    <p className="text-muted-foreground mt-2 line-clamp-3 text-xs leading-5">
                      {related.summary}
                    </p>
                    <p className="text-muted-foreground border-border mt-auto border-t pt-3 text-xs">
                      {related.language} &middot; {related.estimatedMinutes} min
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  )
}
