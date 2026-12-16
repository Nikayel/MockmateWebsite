"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { useAuth } from "@/lib/auth-context"
import { checkUsageLimit, getUserProfile } from "@/lib/firestore-helpers"
import { PRICING_CONFIG, type SubscriptionTier } from "@/lib/config"
import { upgradePath } from "@/lib/billing/upgrade-entry"
import { buildLimitReachedView, type LimitReachedView } from "@/lib/billing/limit-reached-view"
import { AlertCircle, ArrowRight, BookOpen, Check, RotateCcw } from "lucide-react"

type Usage = Awaited<ReturnType<typeof checkUsageLimit>>

// Free users already get same-period redos, so that is not a reason to upgrade.
const PRO_REASONS = PRICING_CONFIG.pro.highlights
  .filter((line) => !line.toLowerCase().includes("counts once"))
  .slice(0, 4)

export default function LimitReachedPage() {
  const router = useRouter()
  const { firebaseUser, loading: authLoading, initialized } = useAuth()
  const [usage, setUsage] = useState<Usage | null>(null)
  const [view, setView] = useState<LimitReachedView | null>(null)
  const [redoTitles, setRedoTitles] = useState<{ id: string; title: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [checkFailed, setCheckFailed] = useState(false)

  const runUsageCheck = useCallback(async () => {
    setLoading(true)
    setCheckFailed(false)

    try {
      if (!firebaseUser) {
        router.push("/login?redirect=limit-reached")
        return
      }

      const [nextUsage, profile] = await Promise.all([
        checkUsageLimit(firebaseUser.uid),
        getUserProfile(firebaseUser.uid).catch(() => null),
      ])
      if (nextUsage.allowed) {
        router.push("/interview")
        return
      }
      const nextView = buildLimitReachedView({
        tier: (profile?.subscription_tier ?? "free") as SubscriptionTier,
        used: nextUsage.used,
        limit: nextUsage.limit,
        periodEnd: nextUsage.periodEnd,
        scenariosStarted: nextUsage.scenariosStarted,
      })
      setUsage(nextUsage)
      setView(nextView)
    } catch (error) {
      console.error("Error loading limit page:", error)
      setUsage(null)
      setCheckFailed(true)
    } finally {
      setLoading(false)
    }
  }, [firebaseUser, router])

  useEffect(() => {
    if (authLoading || !initialized) return
    runUsageCheck()
  }, [authLoading, initialized, runUsageCheck])

  // Titles load after the page renders: the lookup pulls scenario modules lazily.
  useEffect(() => {
    if (!view?.redoScenarioIds.length) return
    let cancelled = false
    void import("@/lib/scenarios/index")
      .then(({ getScenarioById }) =>
        Promise.all(view.redoScenarioIds.map((id) => getScenarioById(id)))
      )
      .then((found) => {
        if (cancelled) return
        setRedoTitles(found.flatMap((s) => (s ? [{ id: s.id, title: s.title }] : [])))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [view])

  if (loading || authLoading || !initialized) {
    return (
      <main className="bg-background flex min-h-screen items-center justify-center">
        <div className="border-accent h-12 w-12 animate-spin rounded-full border-b-2"></div>
      </main>
    )
  }

  // Never render the limit wall from a failed usage check: show a retry instead
  // of a false "0 sessions left" wall.
  if (checkFailed || !usage || !view) {
    return (
      <main className="bg-background min-h-screen">
        <Header />
        <div className="container mx-auto max-w-xl px-4 pt-28 pb-16 text-center">
          <AlertCircle className="text-warning mx-auto mb-4 h-10 w-10" />
          <h1 className="font-heading text-foreground mb-3 text-2xl font-semibold">
            Couldn't check your usage
          </h1>
          <p className="text-muted-foreground mb-6">
            We couldn't load your session usage right now. Please try again in a moment.
          </p>
          <Button onClick={runUsageCheck} className="bg-accent-strong text-accent-foreground">
            Retry
          </Button>
        </div>
        <Footer />
      </main>
    )
  }

  const pro = PRICING_CONFIG.pro.website

  return (
    <main className="bg-background min-h-screen">
      <Header />

      <div className="container mx-auto max-w-2xl px-4 pt-28 pb-16">
        <p className="text-muted-foreground mb-2 text-sm font-medium">Session limit</p>
        <h1 className="font-heading text-foreground mb-3 text-3xl font-semibold tracking-tight">
          {view.headline}
        </h1>
        <p className="text-muted-foreground mb-6 text-base">
          {view.resetDate
            ? `Your sessions come back on ${view.resetDate}.`
            : "Your sessions come back at the start of your next period."}{" "}
          Nothing you've done so far is lost.
        </p>

        <div className="mb-10" aria-label="Sessions used this period">
          <Progress value={100} className="h-2" />
          <p className="text-muted-foreground mt-2 text-sm">
            {usage.used} of {usage.limit} used
          </p>
        </div>

        {view.showUpgrade && (
          <section
            aria-labelledby="upgrade-heading"
            className="border-border bg-card mb-8 rounded-xl border p-6"
          >
            <h2 id="upgrade-heading" className="text-foreground mb-1 text-xl font-semibold">
              Keep practicing today with Pro
            </h2>
            <p className="text-muted-foreground mb-5 text-sm">
              {pro.monthly.priceDisplay}
              {pro.monthly.period}, or {pro.yearly.priceDisplay}
              {pro.yearly.period} {pro.yearly.billingNote.toLowerCase()}.
            </p>
            <ul className="mb-6 space-y-2">
              {PRO_REASONS.map((reason) => (
                <li key={reason} className="text-foreground flex items-start gap-2 text-sm">
                  <Check className="text-success mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {reason}
                </li>
              ))}
            </ul>
            <Button asChild className="bg-accent-strong text-accent-foreground w-full sm:w-auto">
              <Link href={upgradePath("limit-reached", "monthly")}>
                See Pro plans
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </section>
        )}

        <section aria-labelledby="free-heading">
          <h2 id="free-heading" className="text-foreground mb-1 text-lg font-semibold">
            {view.showUpgrade ? "Or keep going for free" : "Keep going until then"}
          </h2>
          <p className="text-muted-foreground mb-4 text-sm">These don't use a session.</p>

          <ul className="border-border divide-border divide-y rounded-xl border">
            {redoTitles.map((round) => (
              <li key={round.id}>
                <Link
                  href={`/interview?scenario=${encodeURIComponent(round.id)}&practice=true`}
                  className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3 text-sm"
                >
                  <RotateCcw className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden />
                  <span className="text-foreground flex-1">
                    Redo <span className="font-medium">{round.title}</span>
                  </span>
                  <ArrowRight className="text-muted-foreground h-4 w-4" aria-hidden />
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/learn"
                className="hover:bg-muted/50 flex items-center gap-3 px-4 py-3 text-sm"
              >
                <BookOpen className="text-muted-foreground h-4 w-4 shrink-0" aria-hidden />
                <span className="text-foreground flex-1">Work through lessons in Learn</span>
                <ArrowRight className="text-muted-foreground h-4 w-4" aria-hidden />
              </Link>
            </li>
          </ul>
        </section>

        <p className="mt-8 text-sm">
          <Link href="/dashboard" className="text-muted-foreground hover:text-foreground underline">
            Back to dashboard
          </Link>
        </p>
      </div>

      <Footer />
    </main>
  )
}
