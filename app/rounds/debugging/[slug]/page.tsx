import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { Footer } from "@/components/footer"
import { Header } from "@/components/header"
import { DebuggingRoundDetail } from "@/components/rounds/DebuggingRoundDetail"
import { DebuggingRoundJsonLd } from "@/components/seo/DebuggingRoundJsonLd"
import { BreadcrumbJsonLd } from "@/components/seo/JsonLd"
import {
  DEBUGGING_ROUNDS_HUB_PATH,
  getPublicRoundBySlug,
  getRelatedPublicRounds,
  listPublicRounds,
  publicRoundMetaDescription,
  publicRoundMetadata,
  publicRoundPath,
  publicRoundSlug,
  startRoundHref,
} from "@/lib/seo/public-round"

interface Props {
  params: Promise<{ slug: string }>
}

/**
 * The segment is a public slug: the scenario id, or a neutral rename for ids that name a company
 * (`lib/seo/round-slugs.mjs`, which also redirects the old URLs). Only the debugging and
 * feature-addition scenarios from `lib/seo/public-round` exist under this segment. Rejecting unknown or non-debugging IDs at the routing layer prevents soft 404s and
 * ensures DSA problems never resolve here.
 */
export const dynamicParams = false

export function generateStaticParams() {
  return listPublicRounds().map((round) => ({ slug: publicRoundSlug(round.id) }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const round = getPublicRoundBySlug(slug)

  if (!round) {
    return { title: "Debugging round", robots: { index: false, follow: false } }
  }

  return publicRoundMetadata(round)
}

export default async function DebuggingRoundPage({ params }: Props) {
  const { slug } = await params
  const round = getPublicRoundBySlug(slug)

  if (!round) notFound()

  const path = publicRoundPath(round.id)
  const description = publicRoundMetaDescription(round)
  const relatedRounds = getRelatedPublicRounds(round, 3)

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: "/" },
          { name: "Rounds", url: "/rounds" },
          { name: "Debugging", url: DEBUGGING_ROUNDS_HUB_PATH },
          { name: round.title, url: path },
        ]}
      />
      <DebuggingRoundJsonLd
        round={round}
        path={path}
        hubPath={DEBUGGING_ROUNDS_HUB_PATH}
        description={description}
      />
      <Header />
      <DebuggingRoundDetail
        round={round}
        relatedRounds={relatedRounds}
        startHref={startRoundHref(round.id)}
        hubPath={DEBUGGING_ROUNDS_HUB_PATH}
      />
      <Footer />
    </>
  )
}
