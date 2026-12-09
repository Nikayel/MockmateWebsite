/**
 * IndexNow: tells Bing (and Yandex, Seznam, Naver) that a URL changed, so a new page is crawled the
 * day it ships instead of whenever the crawler next reads the sitemap.
 *
 * Why it matters here: ChatGPT search draws on Bing's index, and ChatGPT was the channel that
 * brought most debugging signups. Google ignores IndexNow; it still reads the sitemap.
 *
 * The key is public by design. Ownership is proven by serving it at `/<key>.txt`, which is
 * `public/728b192f0b136b79bcfb73d028992102.txt`. Changing the key means renaming that file too;
 * the test in `__tests__/indexnow.test.ts` fails if the two drift apart.
 */

export const INDEXNOW_KEY = "728b192f0b136b79bcfb73d028992102"
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow"
/** The protocol caps one request at 10,000 URLs. */
export const INDEXNOW_MAX_URLS = 10_000

export interface IndexNowPayload {
  host: string
  key: string
  keyLocation: string
  urlList: string[]
}

/**
 * Build the request body. Drops URLs on any other host (the API rejects the whole batch when one
 * URL does not match `host`) and duplicates.
 */
export function buildIndexNowPayload(origin: string, urls: string[]): IndexNowPayload {
  const { host } = new URL(origin)
  const urlList = [
    ...new Set(
      urls.filter((url) => {
        try {
          return new URL(url).host === host
        } catch {
          return false
        }
      })
    ),
  ]
  if (urlList.length > INDEXNOW_MAX_URLS) {
    throw new Error(`IndexNow accepts at most ${INDEXNOW_MAX_URLS} URLs per request, got ${urlList.length}`)
  }
  return {
    host,
    key: INDEXNOW_KEY,
    keyLocation: `${new URL(origin).origin}/${INDEXNOW_KEY}.txt`,
    urlList,
  }
}

/** Pull every `<loc>` out of a sitemap. */
export function parseSitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1])
}
