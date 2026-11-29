import type { Metadata } from "next"
import { RoundsPageClient } from "@/components/rounds/RoundsPageClient"

export const metadata: Metadata = {
  title: "Rounds - Two rounds, one session",
  description:
    "The interview rounds LeetCode skips: a failing test to debug and a real-world case to design, with an AI interviewer that reacts as you work.",
  alternates: {
    canonical: "/rounds",
  },
  openGraph: {
    title: "Rounds - Two rounds, one session | CodeSparring",
    description: "A failing test to debug and a real-world case to design, in one AI-led session.",
    url: "/rounds",
    type: "website",
  },
  twitter: {
    title: "Rounds - Two rounds, one session | CodeSparring",
    description: "A failing test to debug and a real-world case to design, in one AI-led session.",
  },
}

/**
 * Rounds Page - Server Component
 *
 * Showcases the two interview rounds (Bug Fix + Case Lab) that previously lived
 * in the landing hero, now paired with a scroll-reactive 3D orb. The client
 * component handles the orb, scroll, and animations.
 */
export default function RoundsPage() {
  return <RoundsPageClient />
}
