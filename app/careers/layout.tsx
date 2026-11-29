import type { Metadata } from "next"

import { truncateForDescription } from "@/lib/seo/learn-metadata"
import { LenisProvider } from "@/components/providers/LenisProvider"

export const metadata: Metadata = {
  title: "Careers - Join Our Team",
  description: truncateForDescription(
    "Join CodeSparring and help developers ace their coding interviews. Open Growth and Fullstack roles, with equity for early team members."
  ),
  alternates: {
    canonical: "/careers",
  },
  openGraph: {
    title: "Careers - Join Our Team | CodeSparring",
    description:
      "CodeSparring is built by one engineer. See the open growth and engineering roles.",
    url: "/careers",
    type: "website",
  },
  twitter: {
    title: "Careers - Join Our Team | CodeSparring",
    description:
      "CodeSparring is built by one engineer. See the open growth and engineering roles.",
  },
}

export default function CareersLayout({ children }: { children: React.ReactNode }) {
  return <LenisProvider>{children}</LenisProvider>
}
