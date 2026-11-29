"use client"

import { ScrollReveal } from "@/lib/motion"
import { ArrowRight } from "lucide-react"
import Link from "next/link"
import { trackEvent } from "@/lib/analytics"
import { GapScreeningStrip } from "@/components/gap/gap-screening-strip"
import { ProductTour } from "@/components/landing/ProductTour"

/**
 * RelevanceGapSection — the post-hero "problem" beat (HANDOFF-GapSection.md,
 * option 16a).
 *
 * Two stacked, unequal-height bands instead of a second hero: a collapsed
 * screening-round strip (an LLM clears it in seconds, you still have to
 * understand it), then a scroll-driven tour of a real debugging round, built
 * from captures of the product rather than a drawn mockup.
 *
 * No vanity metrics anywhere in this section — the only comparison is
 * `your runtime · 0 ms` vs `an LLM · 9s, first try`, inside the strip.
 */
export function RelevanceGapSection() {
  return (
    <section className="bg-background relative py-24 md:py-32">
      <div className="mx-auto max-w-[1080px] px-6">
        <ScrollReveal>
          <p className="text-foreground max-w-[620px] text-[17px] leading-relaxed font-medium">
            Two rounds decide a real loop. Only one of them looks like practice.
          </p>
        </ScrollReveal>

        <ScrollReveal delay={0.05}>
          <div className="mt-6">
            <GapScreeningStrip />
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.1}>
          <div className="mt-10 flex items-center gap-3">
            <span className="text-muted-foreground shrink-0 text-xs font-semibold tracking-[0.14em] uppercase">
              The round that decides
            </span>
            <span className="bg-border h-px flex-1" aria-hidden />
          </div>
        </ScrollReveal>
      </div>

      {/* Wider than the text column so the product reads at a useful size. Outside ScrollReveal:
          the tour pins itself with position: sticky while it scrolls. */}
      <div className="mx-auto max-w-[1280px] px-6">
        <ProductTour />
      </div>

      <div className="mx-auto max-w-[1080px] px-6">
        <ScrollReveal delay={0.15}>
          <div className="mt-14 text-center">
            <p className="text-muted-foreground mx-auto max-w-xl text-lg leading-relaxed">
              That was a real round from the debugging track. Your first one is free and works
              without an account.
            </p>
            <Link
              href="/interview?track=debugging"
              onClick={() =>
                trackEvent("cta_click", {
                  location: "gap_closing",
                  destination: "/interview?track=debugging",
                })
              }
              className="text-accent-strong group mt-4 inline-flex items-center gap-1.5 text-sm font-semibold transition-colors hover:opacity-80"
            >
              Try this round free
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </ScrollReveal>
      </div>
    </section>
  )
}

export default RelevanceGapSection
