import { Metadata } from "next"
import Link from "next/link"
import { interviewTrackPath } from "@/components/interview/interview-tracks"
import { LandingPageTemplate } from "@/components/seo/LandingPageTemplate"
import {
  DEBUGGING_ROUNDS_HUB_PATH,
  getPublicRoundById,
  listPublicRounds,
  publicRoundPath,
  type PublicRound,
} from "@/lib/seo/public-round"

const FEATURED_BROWSE_ROUND_IDS = [
  "bugfix-onboarding",
  "stripe-webhook-idempotency",
  "generic-cache-eviction-mutation",
  "bugfix-comment-thread-merge",
  "bugfix-billing-webhook-idempotency",
  "add-feature-support-ticket-search",
] as const

/**
 * Highest-intent acquisition page: through early October it was the most common ChatGPT landing
 * page for new accounts. Answer engines cite pages that answer the question directly with
 * checkable specifics, so every number here comes from the live catalog or scoring code:
 * - round count and languages: `bugfixScenarios` in lib/scenarios/real-world/bugfix/all.ts
 * - scoring categories and dimensions: BUGFIX_SCORE_CATEGORIES in lib/bugfix/score-dimensions.ts
 * Update the visible date and these figures together when the catalog changes.
 */
const UPDATED_LABEL = "December 7, 2026"

export const metadata: Metadata = {
  title: "Bug-Fix Interview Practice: Debug Real Code",
  description:
    "Practice debugging interview rounds: 29 broken Python and JavaScript codebases, hidden tests, and an AI interviewer that scores how you investigate.",
  alternates: {
    canonical: "/bug-fix-interview-practice",
  },
}

export default function BugFixInterviewPracticePage() {
  const totalPublicRounds = listPublicRounds().length
  const featuredRounds = FEATURED_BROWSE_ROUND_IDS.map((id) => getPublicRoundById(id)).filter(
    (round): round is PublicRound => Boolean(round)
  )

  const contentSections = [
    {
      heading: "What is a bug-fix interview?",
      content: (
        <>
          <p>
            A bug-fix interview, also called a debugging round, gives you a codebase you did not
            write and a test that fails. You usually have 45 to 60 minutes to find the cause, fix it
            without breaking anything else, and explain what went wrong. The interviewer is scoring
            how you investigate, not only whether the test turns green.
          </p>
          <p>
            Candidates report rounds like this at Stripe (often called Bug Squash), DoorDash, Brex,
            and Retool, and some forward deployed engineer loops include one. Formats vary by
            company, so confirm the language, tools, and AI policy with your recruiter.
          </p>
          <p className="text-sm">Updated {UPDATED_LABEL}.</p>
        </>
      ),
    },
    {
      heading: "What you practice on CodeSparring",
      content: (
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong>29 debugging rounds</strong>, 20 in Python and 9 in JavaScript, from warm-ups to
            hard multi-step incidents.
          </li>
          <li>
            <strong>Real project layouts</strong> of 5 to 47 files, up to a full FastAPI service: a
            task brief, source files, fixtures, and tests. You read and navigate them like a
            repository.
          </li>
          <li>
            <strong>Production-style bugs</strong> in payment webhooks, usage billing, alert
            rollups, caches, and data pipelines. The symptom is a wrong number or a missing record,
            not a syntax error.
          </li>
          <li>
            <strong>Hidden tests.</strong> Passing the visible test is not enough. Your fix also
            runs against tests you cannot see, so special-casing the example fails.
          </li>
          <li>
            <strong>Code runs in your browser.</strong> Python runs on Pyodide and JavaScript runs
            in a sandboxed worker. You see real output and stack traces.
          </li>
        </ul>
      ),
    },
    {
      heading: "How the round is scored",
      content: (
        <>
          <p>Feedback covers four areas, each built from what you actually did in the session:</p>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong>Investigation:</strong> whether you ran the failing test before editing and
              opened the files that matter.
            </li>
            <li>
              <strong>Root cause:</strong> how specific your hypothesis was, whether you explained
              the actual cause, and how you would stop it from coming back.
            </li>
            <li>
              <strong>Fix quality:</strong> whether your edits stayed in the right area, avoided
              unrelated files, and passed the final test run on the code you submitted.
            </li>
            <li>
              <strong>Communication:</strong> how clearly you explained your process as you went.
            </li>
          </ul>
          <p>
            A root-cause explanation only counts if you said it in the conversation. Fixing the bug
            silently earns the fix-quality credit, not the understanding credit, because that is how
            a human interviewer would see it too.
          </p>
        </>
      ),
    },
    {
      heading: "What a session looks like",
      content: (
        <>
          <p>
            Say you open &quot;Webhook replay under-credits one merchant&apos;s balance.&quot; The
            brief says the nightly report shows one merchant&apos;s balance lower than their own
            ledger, and the event bus can deliver the same event more than once. The interviewer
            asks what you want to check first. You run the failing test, compare the expected and
            actual balances, and read the code that applies each event.
          </p>
          <p>
            Before editing, you state a hypothesis, for example: &quot;Only one merchant is wrong,
            so I want to print which of their events get applied and which get skipped.&quot; You
            check it, make the smallest fix that addresses the cause, run the tests again, and
            explain how you would prevent the bug class. Feedback arrives when you finish.
          </p>
          <p>
            For a step-by-step method, read{" "}
            <Link href="/guides/how-to-practice-bug-fix-interviews">
              how to practice bug-fix interviews
            </Link>
            . Preview upcoming multi-part <Link href="/labs">case labs (coming soon)</Link>, or
            compare formats on the <Link href="/rounds">rounds page</Link>.
          </p>
        </>
      ),
    },
    {
      heading: "Browse all rounds",
      content: (
        <>
          <p>
            Every debugging and feature-addition round has a public brief showing the incident,
            workspace file list, difficulty, and assessment criteria before you open the editor.
            Examples include:
          </p>
          <ul className="list-disc space-y-2 pl-6">
            {featuredRounds.map((round) => (
              <li key={round.id}>
                <Link href={publicRoundPath(round.id)}>{round.title}</Link> ({round.language},{" "}
                {round.difficulty}, {round.estimatedMinutes} min)
              </li>
            ))}
          </ul>
          <p>
            <Link href={DEBUGGING_ROUNDS_HUB_PATH}>
              Browse all {totalPublicRounds} debugging rounds
            </Link>{" "}
            grouped by difficulty.
          </p>
        </>
      ),
    },
    {
      heading: "How this differs from LeetCode practice",
      content: (
        <p>
          Algorithm practice starts from an empty function with a known input format. A debugging
          round starts from working code with one wrong behavior, and most of the time goes into
          reading, narrowing, and proving the cause. Solving more algorithm problems builds little
          of that skill, which is why candidates who are strong at LeetCode can still stall in this
          round. CodeSparring also has{" "}
          <Link href={interviewTrackPath("dsa")}>data structures and algorithms rounds</Link> when
          you need those.
        </p>
      ),
    },
  ]

  const faqs = [
    {
      question: "What languages do the debugging rounds use?",
      answer:
        "Python (20 rounds) and JavaScript (9 rounds). Both run in your browser, Python through Pyodide and JavaScript in a sandboxed worker, so you see real output and stack traces.",
    },
    {
      question: "How long does a bug-fix interview take?",
      answer:
        "Most real rounds are 45 to 60 minutes. Practice rounds here are estimated at 15 to 90 minutes depending on difficulty, and most are 40 to 50.",
    },
    {
      question: "Do I actually run the code, or just describe the fix?",
      answer:
        "You run it. Your fix is checked against the visible test and hidden tests, so passing means the fix works, not that it sounds right.",
    },
    {
      question: "How should I talk during a debugging round?",
      answer:
        "State a hypothesis before you change anything, then test it. For example: I think the date window is off by one, so I'll print the boundaries for the failing case. Explain the root cause and how you would prevent it before you finish.",
    },
    {
      question:
        "Is CodeSparring affiliated with Stripe, DoorDash, or the other companies named here?",
      answer:
        "No. Company names describe interview formats candidates have reported. The practice rounds are original and are not questions from any company.",
    },
  ]

  return (
    <LandingPageTemplate
      title="Bug-fix interview practice"
      subtitle="Debugging round"
      heroDescription="Practice the round where you get a broken codebase and a failing test. Find the cause, fix it without breaking the rest, and explain it to an AI interviewer that scores how you investigated."
      primaryKeyword="bug-fix interview"
      ctaHref={interviewTrackPath("debugging")}
      contentSections={contentSections}
      faqs={faqs}
    />
  )
}
