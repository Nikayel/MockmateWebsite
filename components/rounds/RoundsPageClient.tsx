"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import { ArrowRight } from "lucide-react"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { DynamicThreeOrb } from "@/components/three/DynamicThreeOrb"
import { ProductTour } from "@/components/landing/ProductTour"
import { trackEvent } from "@/lib/analytics"

/**
 * Rounds page. A tall sticky section drives a scroll-reactive torus-knot orb with the heading
 * over a theme scrim, then the same real-round tour as the homepage. It replaced a scripted
 * session replay and a drawn two-panel mockup that showed a case lab, which is not open yet.
 */
export function RoundsPageClient() {
  return (
    <main className="bg-background text-foreground relative min-h-screen overflow-x-clip">
      <Header />

      {/* Sticky scroll-reactive orb hero */}
      <section data-orb-section className="relative" style={{ height: "160vh" }}>
        <div className="sticky top-0 flex h-screen items-center justify-center overflow-hidden">
          <DynamicThreeOrb variant="knot" />
          {/* Soft scrim — lifts heading contrast without hiding the orb. */}
          <div
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                "radial-gradient(ellipse 58% 50% at 50% 50%, var(--bg) 10%, transparent 72%)",
              opacity: 0.7,
            }}
          />
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            style={{ textShadow: "0 1px 24px var(--bg)" }}
            className="relative z-10 mx-auto max-w-2xl px-4 text-center"
          >
            <p className="text-accent-strong mb-4 text-sm font-medium tracking-[0.14em] uppercase">
              The debugging round
            </p>
            <h1 className="text-foreground mb-6 text-5xl font-bold tracking-tight sm:text-6xl">
              The rounds LeetCode skips
            </h1>
            <p className="text-muted-foreground mx-auto max-w-xl text-xl leading-relaxed">
              Debug real code in an unfamiliar repo while an interviewer asks why. Case labs, the
              second round, open soon.
            </p>
          </motion.div>
        </div>
      </section>

      <section className="relative z-10 pb-24">
        <div className="mx-auto max-w-[1280px] px-6">
          <ProductTour />
          <div className="mt-14 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/interview?track=debugging"
              onClick={() =>
                trackEvent("cta_click", {
                  location: "rounds_tour",
                  destination: "/interview?track=debugging",
                })
              }
              className="bg-accent-strong text-accent-foreground inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90"
            >
              Try this round free
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/rounds/debugging"
              className="border-border text-foreground hover:bg-muted inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition-colors"
            >
              Browse all debugging rounds
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  )
}
