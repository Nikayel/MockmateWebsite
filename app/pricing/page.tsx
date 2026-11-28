import { PRICING_CONFIG } from "@/lib/config"
import { getLeetCodeSavingsPercent } from "@/lib/pricing-comparison"
import { listCourseEntries } from "@/lib/tutorials/course-catalog"
import { totalLessonCount, type CourseLessonCounts } from "@/lib/pricing-features"
import { PricingPageClient } from "@/components/pricing/PricingPageClient"
import { SessionPreview } from "@/components/pricing/SessionPreview"

const { monthly, yearly } = PRICING_CONFIG.pro.website

// Derived at build time from the server-only course catalog, so the page can
// never advertise a lesson count the curriculum does not contain. Only these
// numbers cross into the client bundle, not the catalog itself.
const courseLessonCounts: CourseLessonCounts = {
  python: listCourseEntries("python").length,
  dataEngineering: listCourseEntries("data-engineering").length,
  systemDesign: listCourseEntries("system-design").length,
}

/**
 * Pricing Page - Server Component
 *
 * The page itself is a Server Component for SSR/SEO benefits.
 * Static data (FAQs) is passed to the client component.
 * Interactive elements (billing toggle, FAQ accordion) are handled client-side.
 */

// FAQ data - defined server-side for SEO
const faqs = [
  {
    // Monthly and yearly have different mechanics: monthly is a Stripe
    // subscription, yearly is a single one-time charge for 12 months (see
    // app/api/create-checkout mode selection). "Cancel anytime" must not be
    // promised for a plan that has no subscription to cancel.
    question: "Can I cancel anytime?",
    answer:
      "Monthly Pro is a subscription you can cancel at any time, and you keep access until the end of the billing period. Yearly Pro is a single one-time payment for 12 months of access: it never auto-renews, so there is nothing to cancel. The 30-day money-back guarantee applies to both.",
  },
  {
    question: "Is there a free trial?",
    answer: `The free plan gives you 20+ problems with unlimited practice, ${PRICING_CONFIG.free.sessionsPerMonth} full interview sessions per month (with free same-month redos), practice streaks and daily/weekly goals, and full AI feedback—plus free Python, Data Engineering, and System Design courses (${totalLessonCount(courseLessonCounts)} lessons) that never use interview sessions. No credit card required.`,
  },
  {
    question: "How does billing work?",
    answer: `Pro subscriptions can be billed monthly (${monthly.priceDisplay}/mo) or yearly (${yearly.totalDisplay}/year, saving you $${yearly.savings}). Yearly plans are charged as a one-time payment for 12 months of access.`,
  },
  {
    question: "What if I'm not satisfied?",
    answer:
      "We offer a 30-day money-back guarantee. If you're not completely satisfied with Pro, email us and we'll refund your payment in full.",
  },
  {
    question: "How is this different from LeetCode Premium?",
    answer: `LeetCode gives you problems. We give you a system. Our spaced repetition algorithm schedules reviews at the optimal time for long-term retention, plus you get AI-powered mock interviews that feel like the real thing. And we're ${getLeetCodeSavingsPercent()}% cheaper.`,
  },
  {
    // The plan cards, the metadata and the quota all meter in "sessions". This
    // answer asked about "scenarios", so the page used two nouns for the one
    // unit it charges for, in the FAQ entry that exists to define it.
    question: "What counts as a session?",
    answer:
      "A session is one distinct AI interview scenario. Starting a new scenario uses 1 of your monthly sessions, and redoing that same scenario within the same billing month is free. Courses on /learn never use interview sessions.",
  },
]

export default function PricingPage() {
  return (
    <>
      {/* No FAQPage JSON-LD here. Google stopped rendering FAQ rich results on
          2026-05-07, and components/seo/JsonLd.tsx states the rule this follows:
          an unrendered schema type is bytes on every page for no return. The faqs
          array below is still the real page content, just no longer duplicated
          into a graph nothing reads. */}
      <PricingPageClient faqs={faqs} courses={courseLessonCounts}>
        <SessionPreview />
      </PricingPageClient>
    </>
  )
}
