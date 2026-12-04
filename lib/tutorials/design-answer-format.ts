/**
 * Lossless markdown <-> GUI conversion for System Design practice answers.
 *
 * Learners write notes in a calm prose editor and compare options inside a visual GUI
 * Tradeoff Matrix (never typing raw `| Option | Pros | Cons |` pipes by hand). Persistence
 * stays a single markdown string so Firestore docs, local drafts, and `MarkdownRenderer`
 * comparison views require zero schema changes.
 */

export interface TradeoffRow {
  id: string
  option: string
  pros: string
  cons: string
  whenToPick: string
  picked?: boolean
}

export interface AnswerSectionHeading {
  title: string
  shortTitle: string
  /** Character offset of the line after the heading inside `notes` for cursor jump. */
  jumpOffset: number
  /** Character offset where this heading line starts (used to highlight the active section). */
  headingOffset: number
}

const TABLE_HEADING = "### Tradeoff Comparison"
const TABLE_HEADER = "| Option | Pros | Cons | When to pick |"
const TABLE_DIVIDER = "| --- | --- | --- | --- |"
const PICKED_PREFIX = "★ "

let nextRowCounter = 1
export function createEmptyTradeoffRow(id?: string): TradeoffRow {
  return {
    id: id ?? `row-${nextRowCounter++}`,
    option: "",
    pros: "",
    cons: "",
    whenToPick: "",
    picked: false,
  }
}

export function createStarterTradeoffRows(): TradeoffRow[] {
  return [createEmptyTradeoffRow("row-init-1"), createEmptyTradeoffRow("row-init-2")]
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim()
}

function unescapeCell(value: string): string {
  return value.replace(/\\\|/g, "|").trim()
}

function splitMarkdownRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "")
  const cells: string[] = []
  let current = ""
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]!
    if (ch === "\\" && trimmed[i + 1] === "|") {
      current += "\\|"
      i++
    } else if (ch === "|") {
      cells.push(unescapeCell(current))
      current = ""
    } else {
      current += ch
    }
  }
  cells.push(unescapeCell(current))
  return cells
}

const isTradeoffHeaderLine = (line: string): boolean => {
  const cells = splitMarkdownRow(line).map((c) => c.toLowerCase())
  return (
    cells.length >= 4 &&
    cells[0] === "option" &&
    cells[1] === "pros" &&
    cells[2] === "cons" &&
    cells[3]!.startsWith("when")
  )
}

const isDividerLine = (line: string): boolean =>
  /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*){3,}\|?$/.test(line.trim())

/**
 * Extract an existing `Option | Pros | Cons | When to pick` markdown table out of a saved
 * answer so it hydrates directly into the GUI Tradeoff Matrix without raw pipes in notes.
 */
export function parseDesignAnswer(raw: string): {
  notes: string
  tradeoffs: TradeoffRow[] | null
} {
  if (!raw) return { notes: "", tradeoffs: null }

  const lines = raw.split(/\r?\n/)
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i]!.includes("|")) continue
    if (!isTradeoffHeaderLine(lines[i]!) || !isDividerLine(lines[i + 1]!)) continue

    let startLine = i
    // Consume optional preceding `### Tradeoff Comparison` heading + blank separator line.
    if (startLine > 0 && lines[startLine - 1]!.trim() === "") startLine--
    if (startLine > 0 && /^#{2,3}\s+tradeoff comparison$/i.test(lines[startLine - 1]!.trim())) {
      startLine--
    }
    while (startLine > 0 && lines[startLine - 1]!.trim() === "") startLine--

    let endLine = i + 2
    const rows: TradeoffRow[] = []
    while (endLine < lines.length && lines[endLine]!.trim().startsWith("|")) {
      const cells = splitMarkdownRow(lines[endLine]!)
      if (cells.length >= 2) {
        const rawOption = cells[0] ?? ""
        const picked = rawOption.startsWith(PICKED_PREFIX)
        rows.push({
          id: `parsed-${rows.length + 1}`,
          option: picked ? rawOption.slice(PICKED_PREFIX.length).trim() : rawOption,
          pros: cells[1] ?? "",
          cons: cells[2] ?? "",
          whenToPick: cells[3] ?? "",
          picked,
        })
      }
      endLine++
    }

    const before = lines.slice(0, startLine)
    const after = lines.slice(endLine)
    while (after.length > 0 && after[0]!.trim() === "") after.shift()
    const notes = [
      ...before,
      ...(before.length > 0 && after.length > 0 ? [""] : []),
      ...after,
    ].join("\n")

    return {
      notes,
      tradeoffs: rows.length > 0 ? rows : createStarterTradeoffRows(),
    }
  }

  return { notes: raw, tradeoffs: null }
}

/** True when a row has any user-entered content worth persisting. */
export function hasTradeoffRowContent(row: TradeoffRow): boolean {
  return Boolean(row.option.trim() || row.pros.trim() || row.cons.trim() || row.whenToPick.trim())
}

/**
 * Recombine notes + GUI Tradeoff Matrix rows into one clean markdown string.
 * Empty starter rows are omitted so opening the matrix never pollutes `answer` before typing.
 */
export function serializeDesignAnswer(
  notes: string,
  tradeoffs: readonly TradeoffRow[] | null
): string {
  const filledRows = (tradeoffs ?? []).filter(hasTradeoffRowContent)
  if (filledRows.length === 0) return notes

  const tableLines = [
    TABLE_HEADING,
    "",
    TABLE_HEADER,
    TABLE_DIVIDER,
    ...filledRows.map((row) => {
      const label = row.picked
        ? `${PICKED_PREFIX}${escapeCell(row.option)}`
        : escapeCell(row.option)
      return `| ${label} | ${escapeCell(row.pros)} | ${escapeCell(row.cons)} | ${escapeCell(row.whenToPick)} |`
    }),
  ].join("\n")

  if (!notes.trim()) return tableLines
  return `${notes.trimEnd()}\n\n${tableLines}`
}

/**
 * Parse `## Heading` sections from the learner's notes for 1-click section jump navigation.
 */
export function extractAnswerSections(notes: string): AnswerSectionHeading[] {
  if (!notes) return []
  const headings: AnswerSectionHeading[] = []
  const lines = notes.split("\n")
  let offset = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const match = /^#{1,3}\s+(.+)$/.exec(line.trim())
    if (match) {
      const title = match[1]!.trim()
      // Compact pill label: strip trailing parentheticals if long.
      const cleaned = title.replace(/\s*\([^)]*\)\s*$/, "").trim()
      const shortTitle = cleaned.length > 26 ? `${cleaned.slice(0, 24)}…` : cleaned
      const nextLineOffset = Math.min(notes.length, offset + line.length + 1)
      headings.push({
        title,
        shortTitle,
        headingOffset: offset,
        jumpOffset: nextLineOffset,
      })
    }
    offset += line.length + 1
  }

  return headings
}
