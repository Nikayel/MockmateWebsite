/**
 * Voice-recording audio in Cloudflare R2 (server-only).
 *
 * R2 speaks the S3 API, so this signs plain fetch calls with aws4fetch rather
 * than pulling in the AWS SDK. Three operations are all the recordings store
 * needs: put one object, delete one object, delete everything under a prefix.
 */
import { AwsClient } from "aws4fetch"
import { voiceAudioStoreConfig, type VoiceAudioStoreConfig } from "./config"

function connect(): { client: AwsClient; base: string } {
  const config: VoiceAudioStoreConfig | null = voiceAudioStoreConfig()
  if (!config) throw new Error("Voice recording storage (R2) is not configured")
  return {
    client: new AwsClient({
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: "s3",
      region: "auto",
    }),
    base: `https://${config.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(config.bucket)}`,
  }
}

const objectUrl = (base: string, key: string) =>
  `${base}/${key.split("/").map(encodeURIComponent).join("/")}`

async function expectOk(res: Response, action: string, allow404 = false): Promise<void> {
  if (res.ok || (allow404 && res.status === 404)) return
  const detail = await res.text().catch(() => "")
  throw new Error(`R2 ${action} failed (${res.status}): ${detail.slice(0, 200)}`)
}

export async function putAudio(key: string, body: Buffer, contentType: string): Promise<void> {
  const { client, base } = connect()
  const res = await client.fetch(objectUrl(base, key), {
    method: "PUT",
    body: new Uint8Array(body),
    headers: { "Content-Type": contentType },
  })
  await expectOk(res, "upload")
}

export async function deleteAudio(key: string): Promise<void> {
  const { client, base } = connect()
  await expectOk(await client.fetch(objectUrl(base, key), { method: "DELETE" }), "delete", true)
}

const decodeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")

/** Delete every object whose key starts with `prefix`. Returns how many were deleted. */
export async function deleteAudioPrefix(prefix: string): Promise<number> {
  const { client, base } = connect()
  let deleted = 0
  let token: string | null = null
  do {
    const params = new URLSearchParams({ "list-type": "2", prefix })
    if (token) params.set("continuation-token", token)
    const res = await client.fetch(`${base}?${params}`, { method: "GET" })
    await expectOk(res, "list")
    const xml = await res.text()
    const keys = [...xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map((m) => decodeXml(m[1]))
    for (const key of keys) {
      await deleteAudio(key)
      deleted++
    }
    const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml)
    const next = xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)
    token = truncated && next ? decodeXml(next[1]) : null
  } while (token)
  return deleted
}
