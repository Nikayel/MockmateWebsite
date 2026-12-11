/**
 * Auto-segmentation & bite-sized micro-beat metadata for teach markdown.
 *
 * A teach over ~340 prose words is split on H2/H3 boundaries into learner-paced
 * micro-beats (2-6 segments depending on length) revealed one Continue at a time
 * with the position persisted per lesson. Splitting NEVER changes content or lesson
 * count — it only paces the same markdown — so every existing and newly authored
 * lesson benefits with zero re-authoring.
 *
 * Rules:
 *  - Pure and deterministic: same markdown in, same segments out (CI-friendly).
 *  - Split points are H2/H3 heading lines OUTSIDE code fences only, so an ascii
 *    diagram, csdiagram, or cswidget block can never be torn from its paragraph.
 *  - Chunks between headings are merged proportionally into roughly equal prose-word
 *    beats; a tiny trailing chunk (the recap + cumulative check) merges into its
 *    predecessor instead of standing alone.
 *  - Joining the segments with "\n" reproduces the input byte-identically.
 */

/** Teaches at or under this many PROSE words render unsegmented. */
const WORD_THRESHOLD = 340
const MAX_SEGMENTS_STANDARD = 4
const MAX_SEGMENTS_LONG = 6
const LONG_LESSON_WORDS = 1100
const MIN_SEGMENTS = 2
/** Aim for bite-sized beats of roughly 220-260 PROSE words (~1-2 min reading + widget). */
const TARGET_SEGMENT_WORDS = 230
/** A final segment under this many PROSE words merges back into its predecessor. */
const MIN_TAIL_WORDS = 70
/** Average technical reading speed used to compute honest bite-sized reading estimates. */
const TECHNICAL_WORDS_PER_MINUTE = 200

/**
 * Words with every fenced block removed.
 *
 * A fence is replaced by a single space rather than deleted, so two paragraphs either side of a
 * diagram do not weld into one word at the seam.
 */
export function countProseWords(text: string): number {
  const prose = text.replace(/```[^\n]*\n[\s\S]*?```/g, " ")
  const words = prose.trim().split(/\s+/)
  return words[0] === "" ? 0 : words.length
}

/** Deterministic URL-safe anchor slug for markdown headings (shared by TOC & MarkdownRenderer). */
export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~()[\]{}'".,!?;:/\\]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
}

export interface LessonHeading {
  level: 2 | 3
  text: string
  id: string
}

/** Extract fence-aware H2/H3 headings for in-page TOC and bite-sized beat labels. */
export function extractLessonHeadings(markdown: string): LessonHeading[] {
  const headings: LessonHeading[] = []
  const seen = new Map<string, number>()
  let inFence = false

  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^(#{2,3})\s+(.+?)\s*$/.exec(line)
    if (!match) continue
    const level = match[1]!.length as 2 | 3
    const rawText = match[2]!.replace(/[*_`]/g, "").trim()
    const baseId = slugifyHeading(rawText) || `section-${headings.length + 1}`
    const count = seen.get(baseId) ?? 0
    seen.set(baseId, count + 1)
    headings.push({
      level,
      text: rawText,
      id: count === 0 ? baseId : `${baseId}-${count + 1}`,
    })
  }
  return headings
}

/** Select concise in-page TOC headings: prefer H2 landmarks when there are at least 3. */
export function selectTocHeadings(markdown: string): LessonHeading[] {
  const all = extractLessonHeadings(markdown)
  const h2 = all.filter((h) => h.level === 2)
  return h2.length >= 3 ? h2 : all
}

/** Honest reading-time estimate (minutes) from actual prose words plus interactive beat overhead. */
export function estimateLessonReadMinutes(markdown: string): number {
  const words = countProseWords(markdown)
  const interactiveCount = (markdown.match(/```(?:cswidget|csdiagram)\b/g) ?? []).length
  const minutes = words / TECHNICAL_WORDS_PER_MINUTE + interactiveCount * 0.6
  return Math.max(2, Math.round(minutes))
}

/** Lines grouped into chunks that start at fence-aware H2/H3 headings. */
function chunkAtHeadings(markdown: string): string[] {
  const lines = markdown.split("\n")
  const chunks: string[][] = [[]]
  let inFence = false
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      chunks[chunks.length - 1]!.push(line)
      continue
    }
    if (!inFence && /^#{2,3} /.test(line) && chunks[chunks.length - 1]!.length > 0) {
      chunks.push([line])
      continue
    }
    chunks[chunks.length - 1]!.push(line)
  }
  return chunks.filter((c) => c.length > 0).map((c) => c.join("\n"))
}

/**
 * Split a teach markdown into 1-6 progressive micro-beats. Returns a single-element
 * array (the whole teach) when the content is short or has no usable split points.
 */
export function segmentTeachMarkdown(markdown: string): string[] {
  const total = countProseWords(markdown)
  if (total <= WORD_THRESHOLD) return [markdown]

  const chunks = chunkAtHeadings(markdown)
  if (chunks.length < 2) return [markdown]

  const maxSegments = total > LONG_LESSON_WORDS ? MAX_SEGMENTS_LONG : MAX_SEGMENTS_STANDARD
  const desiredCount = Math.min(
    maxSegments,
    Math.max(MIN_SEGMENTS, Math.round(total / TARGET_SEGMENT_WORDS)),
    chunks.length
  )

  // Dynamic proportional packing: clamp `segmentsLeft` to `chunksLeft + 1` on each step
  // so skipping an early split can NEVER deadlock the remaining loop (the bug that left
  // 43 long System Design lessons silently unsegmented when desiredCount === chunks.length).
  const counts = chunks.map(countProseWords)
  const segments: string[] = []
  let current: string[] = []
  let currentWords = 0
  let remainingWords = total

  for (let i = 0; i < chunks.length; i++) {
    current.push(chunks[i]!)
    currentWords += counts[i]!
    const chunksLeft = chunks.length - i - 1
    if (chunksLeft === 0) break

    const segmentsLeft = Math.min(desiredCount - segments.length, chunksLeft + 1)
    if (segmentsLeft <= 1) continue

    const share = remainingWords / segmentsLeft
    const nextWords = counts[i + 1] ?? 0
    // Close this beat when it reaches ~75% of its share, OR when adding the next chunk would
    // push it significantly past share while we still want at least one more split.
    const wouldOvershoot = currentWords >= MIN_TAIL_WORDS && currentWords + nextWords > share * 1.25
    if (currentWords >= share * 0.72 || wouldOvershoot) {
      segments.push(current.join("\n"))
      remainingWords -= currentWords
      current = []
      currentWords = 0
    }
  }
  if (current.length > 0) segments.push(current.join("\n"))

  // A stub tail (short recap) reads better attached to its predecessor.
  if (segments.length > 1 && countProseWords(segments[segments.length - 1]!) < MIN_TAIL_WORDS) {
    const tail = segments.pop()!
    segments[segments.length - 1] = segments[segments.length - 1]! + "\n" + tail
  }

  return segments.length >= 2 ? segments : [markdown]
}

export interface TeachSegmentMeta {
  index: number
  title: string
  proseWords: number
  minutes: number
  hasCheck: boolean
  hasInteractive: boolean
  markdown: string
}

/** Rich metadata for each bite-sized segment, powering the Micro-Beat progress bar. */
export function describeTeachSegments(markdown: string): TeachSegmentMeta[] {
  const segments = segmentTeachMarkdown(markdown)
  return segments.map((seg, index) => {
    const headings = extractLessonHeadings(seg)
    const proseWords = countProseWords(seg)
    const interactiveCount = (seg.match(/```(?:cswidget|csdiagram)\b/g) ?? []).length
    const hasCheck = /"type"\s*:\s*"check"/.test(seg)
    const hasInteractive =
      /```csdiagram\b/.test(seg) ||
      (/```cswidget\b/.test(seg) && /"type"\s*:\s*"(?!check")/.test(seg))
    return {
      index,
      title: headings[0]?.text ?? (index === 0 ? "Overview" : `Part ${index + 1}`),
      proseWords,
      minutes: Math.max(
        1,
        Math.round(proseWords / TECHNICAL_WORDS_PER_MINUTE + interactiveCount * 0.6)
      ),
      hasCheck,
      hasInteractive,
      markdown: seg,
    }
  })
}

/** The localStorage key the player persists the revealed-segment count under. */
export function teachSegmentStorageKey(lessonId: string): string {
  return `cs_sd_seg_${lessonId}`
}
