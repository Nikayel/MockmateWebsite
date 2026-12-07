import { describe, expect, it } from "vitest"
import type { WorkspaceContextFile } from "../_types"
import { extractTickets, parseTicket } from "./tickets"

const doc = (path: string, content: string): WorkspaceContextFile => ({
  path,
  content,
  role: "docs",
})
const ticket = (id: string, priority: string, status = "Open", extra = "") =>
  `---\nid: ${id}\ntitle: Title ${id}\npriority: ${priority}\nreporter: Support\nstatus: ${status}\n${extra}---\n\nBody`

describe("parseTicket", () => {
  it("reads front-matter fields", () => {
    expect(parseTicket("tickets/a.md", ticket("SHW-431", "P2", "Open"))).toMatchObject({
      id: "SHW-431",
      title: "Title SHW-431",
      priority: "P2",
      reporter: "Support",
      status: "Open",
      isDone: false,
      path: "tickets/a.md",
    })
  })

  it("tolerates quotes, CRLF, and colons inside values", () => {
    const t = parseTicket(
      "tickets/a.md",
      '---\r\nid: "X-1"\r\ntitle: Crash: on login\r\nstatus: Done\r\n---\r\n'
    )
    expect(t).toMatchObject({ id: "X-1", title: "Crash: on login", isDone: true, priority: "P3" })
  })

  it("skips files without front-matter", () => {
    expect(parseTicket("tickets/a.md", "# Just a note")).toBeNull()
    expect(parseTicket("tickets/a.md", "---\nfoo: bar\n---\n")).toBeNull()
  })
})

describe("extractTickets", () => {
  it("lists open tickets by priority, then done tickets", () => {
    const result = extractTickets([
      doc("tickets/c.md", ticket("T-3", "P2")),
      doc("tickets/d.md", ticket("T-4", "P0", "Done")),
      doc("tickets/a.md", ticket("T-1", "P1")),
      doc("tickets/b.md", ticket("T-2", "P0")),
      doc("tickets/notes.md", "no front matter"),
      doc("docs/tickets/x.md", ticket("T-9", "P0")),
      { ...doc("tickets/h.md", ticket("T-8", "P0")), hidden: true },
    ])
    expect(result.map((t) => t.id)).toEqual(["T-2", "T-1", "T-3", "T-4"])
  })

  it("returns nothing for a workspace without tickets", () => {
    expect(extractTickets([doc("task.md", "x")])).toEqual([])
  })
})
