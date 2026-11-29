"use client"

import { isPausedAttempt } from "@/lib/interview/session-lifecycle/policy"

import { useEffect, useState, useCallback } from "react"
import { useRouter, useParams } from "next/navigation"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import { difficultyColorClass } from "@/lib/ui/difficulty-colors"
import { useAuth } from "@/lib/auth-context"
import PracticeFeedback from "@/components/PracticeFeedback"
import { getDbLazy } from "@/lib/firebase-lazy"
import { doc, getDoc } from "firebase/firestore"
import { ArrowLeft, Clock, Calendar, Terminal } from "lucide-react"
import { Sparra } from "@/components/brand/Sparra"
import { useScoringProgress } from "@/lib/interview/useScoringProgress"
import { AnimatedEllipsis } from "@/components/brand/AnimatedEllipsis"
import { InterviewSession } from "@/lib/types"
import Link from "next/link"
import { clampPracticeMinutes, isTruncatedDuration } from "@/lib/session-duration"
import { resolveFeedbackGenerationStatus } from "@/lib/feedback/generation-stalled"
import { SparraLoader } from "@/components/brand/SparraLoader"

export default function SessionDetailPage() {
  const router = useRouter()
  const params = useParams()
  const sessionId = params.id as string
  const { firebaseUser, loading: authLoading, initialized } = useAuth()
  const [session, setSession] = useState<InterviewSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [authCheckComplete, setAuthCheckComplete] = useState(false)

  useEffect(() => {
    if (!initialized || authLoading) return
    const timer = setTimeout(() => {
      setAuthCheckComplete(true)
    }, 300)
    return () => clearTimeout(timer)
  }, [initialized, authLoading])

  // Load session data
  const loadSession = useCallback(async () => {
    try {
      if (!firebaseUser) {
        router.push("/login?redirect=sessions")
        return null
      }

      const db = await getDbLazy()
      const sessionRef = doc(db, "interview_sessions", sessionId)
      const sessionSnap = await getDoc(sessionRef)

      if (sessionSnap.exists()) {
        const sessionData = {
          id: sessionSnap.id,
          ...sessionSnap.data(),
        } as InterviewSession

        if (sessionData.user_id !== firebaseUser.uid) {
          router.push("/sessions")
          return null
        }

        // If score_breakdown is missing, try to fetch from session_summaries subcollection
        if (!sessionData.score_breakdown && sessionData.user_id) {
          try {
            const summaryRef = doc(db, "users", sessionData.user_id, "session_summaries", sessionId)
            const summarySnap = await getDoc(summaryRef)
            if (summarySnap.exists()) {
              const summaryData = summarySnap.data()
              // Merge scoreBreakdown from session_summaries
              if (summaryData.scoreBreakdown) {
                sessionData.score_breakdown = summaryData.scoreBreakdown
              }
            }
          } catch {
            // Ignore errors - score_breakdown is optional
          }
        }

        return sessionData
      } else {
        router.push("/sessions")
        return null
      }
    } catch (error) {
      console.error("Error fetching session:", error)
      router.push("/sessions")
      return null
    }
  }, [firebaseUser, router, sessionId])

  useEffect(() => {
    if (authLoading || !initialized || !authCheckComplete) return

    const init = async () => {
      const sessionData = await loadSession()
      if (sessionData) {
        setSession(sessionData)
      }
      setLoading(false)
    }

    init()
  }, [authLoading, initialized, authCheckComplete, loadSession])

  // Poll for feedback completion while the session is in a transit state.
  // "processing" polls too: the stream route now persists server-side, so a
  // session opened mid-generation resolves to complete (or failed) on its own.
  // Backoff + a hard cap: the old fixed 5s interval had no stop condition
  // other than the status changing, so a session stuck in "pending" polled 2
  // Firestore reads every 5 seconds for as long as the tab stayed open.
  const feedbackStatus = resolveFeedbackGenerationStatus(
    session?.feedback_status,
    session?.completed_at
  )
  const isTransitStatus = feedbackStatus === "pending" || feedbackStatus === "processing"
  const hasSession = session !== null
  useEffect(() => {
    // Only poll if session is evaluating
    if (!hasSession || !isTransitStatus) return

    let cancelled = false
    let attempts = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    const MAX_ATTEMPTS = 40 // ~5 minutes with backoff, then give up quietly

    const poll = async () => {
      if (cancelled || attempts >= MAX_ATTEMPTS) return
      attempts += 1

      // Skip the read (but keep the schedule) while the tab is hidden.
      if (!document.hidden) {
        const updatedSession = await loadSession()
        if (cancelled) return
        if (updatedSession) {
          setSession(updatedSession)
          // Stop polling once feedback is complete or failed
          const updatedStatus = resolveFeedbackGenerationStatus(
            updatedSession.feedback_status,
            updatedSession.completed_at
          )
          if (updatedStatus !== "pending" && updatedStatus !== "processing") return
        }
      }

      // 5s for the first 12 attempts (the common case resolves here), 15s after
      const delay = attempts < 12 ? 5000 : 15000
      timer = setTimeout(poll, delay)
    }

    timer = setTimeout(poll, 5000)

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [hasSession, isTransitStatus, loadSession])

  // This screen resumes a wait that began elsewhere, so the ring is driven from
  // when scoring actually started (the session's completed_at), not from when this
  // page happened to open. Same curve and same ceiling as the interview screen; it
  // simply has no phase events to anchor to, so it walks the opaque curve and
  // closes when the poller sees feedback_status flip.
  const scoringStartedAtMs = session?.completed_at
    ? new Date(session.completed_at).getTime()
    : undefined
  const scoring = useScoringProgress({
    active: isTransitStatus,
    hasResult: feedbackStatus === "complete",
    stepCount: 4,
    startedAtMs: Number.isFinite(scoringStartedAtMs) ? scoringStartedAtMs : undefined,
  })

  if (loading || authLoading || !initialized) {
    return <SparraLoader fullPage />
  }

  if (!session) {
    return (
      <main className="bg-background min-h-screen">
        <Header />
        <div className="pt-24 pb-16">
          <div className="container mx-auto max-w-5xl px-4">
            <div className="py-20 text-center">
              <div className="border-border bg-card mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border">
                <Clock className="text-muted-foreground h-7 w-7" />
              </div>
              <h3 className="text-foreground mb-2 text-lg font-medium">Session not found</h3>
              <p className="text-muted-foreground mb-6 text-sm">
                The session you're looking for doesn't exist
              </p>
              <Link href="/sessions">
                <Button
                  variant="outline"
                  className="border-border text-muted-foreground hover:bg-muted"
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Back to Sessions
                </Button>
              </Link>
            </div>
          </div>
        </div>
        <Footer />
      </main>
    )
  }

  const hasFeedback = Boolean(
    session.feedback && session.completed_at && (feedbackStatus === "complete" || !feedbackStatus)
  )

  return (
    <main className="bg-background min-h-screen">
      <Header />

      <div className="pt-24 pb-16">
        <div className="container mx-auto max-w-5xl px-4">
          {/* Back Button + Session Header */}
          <div className="mb-6">
            <Link href="/sessions">
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground hover:text-foreground mb-4 -ml-2 h-8"
              >
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Sessions
              </Button>
            </Link>

            {(!hasFeedback || session.is_guided_lab) && (
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="mb-2 flex items-center gap-2">
                    <h1 className="text-foreground text-xl font-semibold">{session.topic}</h1>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] tracking-wider uppercase ${difficultyColorClass(session.difficulty, "badgeOnLight")}`}
                    >
                      {session.difficulty}
                    </span>
                  </div>
                  <div className="text-muted-foreground flex items-center gap-4 text-xs">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      {new Date(session.started_at).toLocaleDateString("en-US", {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                    {session.completed_at && (
                      <span className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        {clampPracticeMinutes(session.started_at, session.completed_at)}
                        {isTruncatedDuration(session.started_at, session.completed_at)
                          ? "+"
                          : ""}{" "}
                        min
                      </span>
                    )}
                  </div>
                </div>

                {session.performance_score && (
                  <div className="text-right">
                    <div
                      className={`text-3xl font-light ${
                        session.performance_score >= 80
                          ? "text-success"
                          : session.performance_score >= 60
                            ? "text-warning"
                            : "text-destructive"
                      }`}
                    >
                      {Math.round(session.performance_score)}%
                    </div>
                    <div className="text-muted-foreground text-[10px] tracking-wider uppercase">
                      {session.is_guided_lab ? "Workspace checks" : "Score"}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Feedback Section */}
          {/* Handle completed sessions - show feedback if available */}
          {/* Note: Legacy sessions may not have feedback_status, treat completed_at + feedback as complete */}
          {hasFeedback ? (
            <PracticeFeedback
              isGuidedLab={session.is_guided_lab}
              guidedLabAssessment={session.guided_lab_assessment}
              sessionId={session.id}
              feedbackSurface="saved_session"
              feedback={session.feedback ?? ""}
              performanceScore={session.performance_score || 0}
              technicalScore={session.technical_score ?? session.mastery_score}
              scoreBreakdown={session.score_breakdown}
              constitutionalAICritique={session.constitutional_ai_critique}
              structuredFeedback={session.structured_feedback}
              testsPassed={
                session.tests_passed ??
                (session.test_results?.filter(
                  (test: unknown) =>
                    typeof test === "object" &&
                    test !== null &&
                    "passed" in test &&
                    test.passed === true
                ).length ||
                  0)
              }
              testsTotal={session.tests_total ?? (session.test_results?.length || 0)}
              timeComplexity={session.time_complexity}
              spaceComplexity={session.space_complexity}
              efficiencyScore={session.efficiency_score}
              elapsedTime={Math.round(
                (new Date(session.completed_at ?? session.started_at).getTime() -
                  new Date(session.started_at).getTime()) /
                  1000
              )}
              userId={firebaseUser?.uid}
              problemType={session.type}
              difficulty={session.difficulty}
              problemTitle={session.topic}
              sessionDate={new Date(session.started_at).toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
              code={session.final_code || session.session_state?.code}
              language={session.language || session.session_state?.language || "javascript"}
              chatMessages={session.session_state?.chat_messages}
              interviewerMessages={session.session_state?.interviewer_messages}
              onNewProblem={() => router.push("/interview")}
              clarifyingQuestionsAssessment={session.clarifying_questions_assessment}
            />
          ) : feedbackStatus === "pending" || feedbackStatus === "processing" ? (
            // Session is being evaluated - show evaluating state. "processing"
            // belongs here too: it was invisible before (fell through to the
            // "still in progress" branch below), which showed a completed,
            // scored session as unfinished.
            <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-12 text-center">
              <div className="mx-auto mb-5 flex justify-center" role="status">
                <Sparra
                  state="scoring"
                  size={72}
                  progress={scoring.progress}
                  ringTweenMs={scoring.tweenMs}
                  ringEase={scoring.ease}
                  label="Scoring your submission"
                />
              </div>
              <h3 className="text-foreground mb-2 text-lg font-medium">
                Scoring your submission
                <AnimatedEllipsis />
              </h3>
              <p className="text-muted-foreground mb-4 text-sm">
                Your solution is being reviewed by our AI. If it hasn't finished in a few minutes,
                we'll show a retry here.
              </p>
              <p className="text-muted-foreground text-xs">
                You can leave this page - we'll have your feedback ready when you return.
              </p>
              <Button
                onClick={() => router.push("/dashboard")}
                variant="outline"
                className="border-border text-muted-foreground hover:bg-muted mt-6"
              >
                Go to Dashboard
              </Button>
            </div>
          ) : feedbackStatus === "failed" ? (
            // Feedback generation failed - allow retry. Stalled transit states
            // (completed long ago, still pending/processing) are failures in
            // fact if not in name: nothing will ever finish them, so honesty +
            // retry beats an eternal spinner.
            <div className="border-destructive/20 bg-destructive/5 rounded-2xl border p-12 text-center">
              <div className="bg-destructive/10 mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
                <Terminal className="text-destructive h-7 w-7" />
              </div>
              <h3 className="text-foreground mb-2 text-lg font-medium">Evaluation failed</h3>
              <p className="text-muted-foreground mb-6 text-sm">
                We encountered an issue while evaluating your submission. Please try again.
              </p>
              {session.scenario_id && (
                <Button
                  onClick={() =>
                    router.push(`/interview?session=${session.id}&scenario=${session.scenario_id}`)
                  }
                  className="bg-card text-foreground hover:bg-muted"
                >
                  <Terminal className="mr-2 h-4 w-4" />
                  Retry Submission
                </Button>
              )}
            </div>
          ) : (
            // Session truly in progress - allow continuing
            <div className="border-border/50 bg-card/50 rounded-2xl border p-12 text-center">
              <div className="bg-muted mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl">
                <Terminal className="text-muted-foreground h-7 w-7" />
              </div>
              <h3 className="text-foreground mb-2 text-lg font-medium">
                {isPausedAttempt(session) ? "Session paused" : "Session in progress"}
              </h3>
              <p className="text-muted-foreground mb-6 text-sm">
                Your code and conversations are saved. Continue this attempt when you’re ready.
              </p>
              {session.scenario_id && (
                <Button
                  onClick={() =>
                    router.push(`/interview?session=${session.id}&scenario=${session.scenario_id}`)
                  }
                  className="bg-card text-foreground hover:bg-muted"
                >
                  <Terminal className="mr-2 h-4 w-4" />
                  Continue Session
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <Footer />
    </main>
  )
}
