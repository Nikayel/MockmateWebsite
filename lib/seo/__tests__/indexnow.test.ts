import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { buildIndexNowPayload, INDEXNOW_KEY, parseSitemapLocs } from "../indexnow"

const ORIGIN = "https://www.codesparring.dev"

describe("IndexNow", () => {
  it("serves the key file the protocol checks for", () => {
    // Bing fetches /<key>.txt and expects the key as its whole body. A renamed key with a stale
    // file makes every submission fail with 403.
    const body = readFileSync(path.join(process.cwd(), "public", `${INDEXNOW_KEY}.txt`), "utf8")
    expect(body.trim()).toBe(INDEXNOW_KEY)
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/)
  })

  it("keeps only URLs on the site's own host, once each", () => {
    const payload = buildIndexNowPayload(ORIGIN, [
      `${ORIGIN}/rounds/debugging`,
      `${ORIGIN}/rounds/debugging`,
      "https://codesparring.dev/labs",
      "https://example.com/x",
      "not a url",
    ])
    expect(payload).toEqual({
      host: "www.codesparring.dev",
      key: INDEXNOW_KEY,
      keyLocation: `${ORIGIN}/${INDEXNOW_KEY}.txt`,
      urlList: [`${ORIGIN}/rounds/debugging`],
    })
  })

  it("reads loc entries from a sitemap", () => {
    const xml = `<urlset><url><loc>${ORIGIN}/</loc></url><url><loc>\n ${ORIGIN}/labs \n</loc></url></urlset>`
    expect(parseSitemapLocs(xml)).toEqual([`${ORIGIN}/`, `${ORIGIN}/labs`])
  })
})
