import type { Metadata } from "next"

import { truncateForDescription } from "@/lib/seo/learn-metadata"
import { LenisProvider } from "@/components/providers/LenisProvider"

export const metadata: Metadata = {
  title: "Sample Interview Feedback Reports",
  description: truncateForDescription(
    "Example AI interview feedback reports for Two Sum, a binary tree traversal, and a dynamic programming problem, at three levels of performance."
  ),
  alternates: {
    canonical: "/samples",
  },
  openGraph: {
    title: "Sample Interview Feedback Reports | CodeSparring",
    description:
      "See what detailed AI-powered interview feedback looks like. From A+ performances to areas needing improvement.",
    url: "/samples",
    type: "website",
  },
  twitter: {
    title: "Sample Interview Feedback Reports | CodeSparring",
    description: "See what detailed AI-powered interview feedback looks like.",
  },
}

export default function SamplesLayout({ children }: { children: React.ReactNode }) {
  return <LenisProvider>{children}</LenisProvider>
}
