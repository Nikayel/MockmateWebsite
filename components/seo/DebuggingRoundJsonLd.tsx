import { SITE_ORIGIN, absoluteUrl } from "@/lib/seo/site"
import type { PublicRound } from "@/lib/seo/public-round"
import { DIFFICULTY_LABELS } from "@/components/rounds/debugging-round-styles"

export interface DebuggingRoundSchemaInput {
  round: PublicRound
  path: string
  hubPath: string
  description: string
}

/**
 * Pure builder for a debugging round's `LearningResource` JSON-LD graph.
 * Takes only the allowlisted `PublicRound` projection and never invents ratings or reviews.
 */
export function buildDebuggingRoundSchema({
  round,
  path,
  hubPath,
  description,
}: DebuggingRoundSchemaInput) {
  const url = absoluteUrl(path)

  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    "@id": url,
    url,
    name: round.title,
    description,
    inLanguage: "en",
    learningResourceType:
      round.type === "Add feature" ? "Feature implementation round" : "Debugging interview round",
    educationalLevel: DIFFICULTY_LABELS[round.difficulty],
    timeRequired: `PT${round.estimatedMinutes}M`,
    assesses: round.whatIsAssessed,
    about: [
      { "@type": "Thing", name: round.language },
      { "@type": "Thing", name: "Debugging interview" },
    ],
    isPartOf: {
      "@type": "CollectionPage",
      name: "Debugging Interview Rounds",
      url: absoluteUrl(hubPath),
    },
    provider: {
      "@type": "Organization",
      name: "CodeSparring",
      url: SITE_ORIGIN,
    },
  }
}

export function DebuggingRoundJsonLd(input: DebuggingRoundSchemaInput) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(buildDebuggingRoundSchema(input)) }}
    />
  )
}
