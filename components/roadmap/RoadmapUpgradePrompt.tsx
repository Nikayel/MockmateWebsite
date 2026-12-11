"use client"

import Link from "next/link"
import { ProUpgradePanel } from "@/components/billing/ProUpgradePanel"
import { Button } from "@/components/ui/button"
import { PRICING_CONFIG } from "@/lib/config"
import type { RoadmapUpgradeReason } from "@/lib/roadmap/upgrade-gate"

interface RoadmapUpgradePromptProps {
  reason: RoadmapUpgradeReason
  companyName: string
  onUpgrade: () => void
  onStartOver: () => void
}

/** The roadmap gate: the shared Pro pitch with roadmap-specific copy and actions. */
export function RoadmapUpgradePrompt({
  reason,
  companyName,
  onUpgrade,
  onStartOver,
}: RoadmapUpgradePromptProps) {
  return (
    <section
      aria-labelledby="roadmap-upgrade-heading"
      className="border-border bg-card mx-auto max-w-lg rounded-xl border p-5 sm:p-6"
    >
      <ProUpgradePanel
        headingId="roadmap-upgrade-heading"
        heading={
          reason === "free_roadmap_used"
            ? "Create your next prep plan with Pro"
            : "Build your interview prep plan with Pro"
        }
        body={
          <p>
            {reason === "free_roadmap_used"
              ? "Your account has already used its free roadmap. "
              : "This roadmap requires Pro. "}
            Create a daily plan for {companyName} based on your role, skills, interview date, and
            available study time.
          </p>
        }
        benefits={[
          "Company- and role-aware practice selection",
          "A daily schedule built around your interview date",
          "Spaced repetition review scheduling",
          `${PRICING_CONFIG.pro.sessionsPerMonth} AI interview sessions per month`,
        ]}
        footnote="We haven’t generated this plan yet. Review Pro pricing before deciding to upgrade."
      >
        <Button asChild className="min-h-11">
          <Link href="/upgrade?source=roadmap" onClick={onUpgrade}>
            See Pro pricing
          </Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/dashboard">Continue with Free</Link>
        </Button>
        <Button variant="ghost" className="min-h-11" onClick={onStartOver}>
          Start over
        </Button>
      </ProUpgradePanel>
    </section>
  )
}
