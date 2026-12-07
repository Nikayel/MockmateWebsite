const FRONT_MATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/

export interface SplitFrontMatter {
  /** `key: value` pairs in file order; empty when the file has no front-matter. */
  fields: [string, string][]
  body: string
}

/**
 * Separate simple YAML-style front-matter (`key: value` lines between `---` fences) from a
 * Markdown document. Rendered as Markdown, the closing fence turns those lines into one large
 * heading, so previews show the fields as a small list instead.
 */
export function splitFrontMatter(content: string): SplitFrontMatter {
  const match = FRONT_MATTER.exec(content)
  if (!match) return { fields: [], body: content }

  const fields: [string, string][] = []
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":")
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim()
    const value = line.slice(separator + 1).trim()
    if (key && value) fields.push([key, value])
  }
  // Fences around something that is not key/value pairs are left alone.
  if (fields.length === 0) return { fields: [], body: content }
  return { fields, body: content.slice(match[0].length) }
}
