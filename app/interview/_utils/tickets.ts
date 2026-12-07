import type { WorkspaceContextFile } from "../_types"

/**
 * Support tickets shipped as `tickets/*.md` files with simple front-matter:
 *
 *   ---
 *   id: SHW-431
 *   title: Order history returns 500 for every customer
 *   priority: P2
 *   reporter: Customer support
 *   status: Open
 *   ---
 *
 * The parser is deliberately tolerant: plain `key: value` lines, unknown keys ignored,
 * and any file without usable front-matter is skipped rather than failing the brief.
 */

export type TicketPriority = "P0" | "P1" | "P2" | "P3"

export interface WorkspaceTicket {
  id: string
  title: string
  priority: TicketPriority
  reporter: string
  status: string
  /** Done tickets render quieter and after the open ones. */
  isDone: boolean
  path: string
}

const TICKET_PATH = /^tickets\/[^/]+\.md$/i
const FRONT_MATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/
const DONE_STATUSES = new Set(["done", "closed", "resolved", "fixed", "wontfix", "won't fix"])
const PRIORITY_RANK: Record<TicketPriority, number> = { P0: 0, P1: 1, P2: 2, P3: 3 }

const parsePriority = (value: string | undefined): TicketPriority => {
  const match = value
    ?.trim()
    .toUpperCase()
    .match(/^P([0-3])$/)
  return match ? (`P${match[1]}` as TicketPriority) : "P3"
}

/** Returns null when the content has no front-matter with at least an id or a title. */
export function parseTicket(path: string, content: string): WorkspaceTicket | null {
  const block = FRONT_MATTER.exec(content)?.[1]
  if (!block) return null

  const fields: Record<string, string> = {}
  for (const line of block.split(/\r?\n/)) {
    const separator = line.indexOf(":")
    if (separator <= 0) continue
    const key = line.slice(0, separator).trim().toLowerCase()
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(/^(["'])(.*)\1$/, "$2")
    if (key && value && !(key in fields)) fields[key] = value
  }

  const fileName = path.split("/").pop() ?? path
  const id = fields.id ?? ""
  const title = fields.title ?? ""
  if (!id && !title) return null

  const status = fields.status ?? "Open"
  return {
    id: id || fileName.replace(/\.md$/i, ""),
    title: title || id,
    priority: parsePriority(fields.priority),
    reporter: fields.reporter ?? "",
    status,
    isDone: DONE_STATUSES.has(status.toLowerCase()),
    path,
  }
}

/** Open tickets first, each group ordered by priority then id. */
export function sortTickets(tickets: WorkspaceTicket[]): WorkspaceTicket[] {
  return [...tickets].sort(
    (a, b) =>
      Number(a.isDone) - Number(b.isDone) ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      a.id.localeCompare(b.id, undefined, { numeric: true })
  )
}

export function extractTickets(files: readonly WorkspaceContextFile[]): WorkspaceTicket[] {
  const tickets: WorkspaceTicket[] = []
  for (const file of files) {
    if (file.hidden || file.role !== "docs" || !TICKET_PATH.test(file.path)) continue
    const ticket = parseTicket(file.path, file.content)
    if (ticket) tickets.push(ticket)
  }
  return sortTickets(tickets)
}
