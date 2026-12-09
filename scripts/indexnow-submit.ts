#!/usr/bin/env tsx
/**
 * Tell Bing that pages changed, via IndexNow. Run it after a deploy that adds or edits pages.
 *
 *   pnpm exec tsx scripts/indexnow-submit.ts /rounds/debugging/new-round /labs
 *   pnpm exec tsx scripts/indexnow-submit.ts --all      # every sitemap URL; for first setup only
 *
 * Submit only what changed. Resubmitting unchanged pages on every run is the pattern IndexNow asks
 * sites not to follow. The site must already be live with the key file deployed.
 */
import {
  buildIndexNowPayload,
  INDEXNOW_ENDPOINT,
  parseSitemapLocs,
} from "../lib/seo/indexnow"

// Production, always: a local NEXT_PUBLIC_SITE_URL would point Bing at localhost.
const ORIGIN = "https://www.codesparring.dev"

async function main() {
  const args = process.argv.slice(2)
  let urls: string[]
  if (args.includes("--all")) {
    const res = await fetch(`${ORIGIN}/sitemap.xml`)
    if (!res.ok) throw new Error(`sitemap fetch failed: ${res.status}`)
    urls = parseSitemapLocs(await res.text())
  } else {
    urls = args.map((a) => (a.startsWith("http") ? a : `${ORIGIN}${a.startsWith("/") ? a : `/${a}`}`))
  }
  if (urls.length === 0) {
    console.error("Usage: tsx scripts/indexnow-submit.ts <path>... | --all")
    process.exit(1)
  }

  const payload = buildIndexNowPayload(ORIGIN, urls)
  const res = await fetch(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  })
  // 200 = accepted, 202 = accepted while the key is still being verified.
  console.log(`IndexNow ${res.status} for ${payload.urlList.length} URL(s)`)
  if (res.status !== 200 && res.status !== 202) {
    console.error(await res.text())
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
