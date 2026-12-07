"use client"

import { BookOpen, FileText } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { TicketPriority, WorkspaceTicket } from "../../_utils/tickets"

interface WorkspaceTaskBriefProps {
  summary: string
  onOpenTask: () => void
  /** Parsed `tickets/*.md`, already sorted. Omit or pass [] for a plain brief. */
  tickets?: WorkspaceTicket[]
  onOpenTicket?: (path: string) => void
  /** Set when the workspace ships AGENT_NOTES.md. */
  onOpenAgentNotes?: () => void
}

// P0 is the loudest: filled. P1 gets a strong border, P2 and below stay neutral.
// The label text carries the meaning, so colour is never the only signal.
const PRIORITY_CLASS: Record<TicketPriority, string> = {
  P0: "border-transparent bg-destructive text-destructive-foreground font-semibold",
  P1: "border-destructive text-foreground font-semibold",
  P2: "border-border text-foreground",
  P3: "border-border text-muted-foreground",
}

function TicketRow({
  ticket,
  onOpen,
}: {
  ticket: WorkspaceTicket
  onOpen?: (path: string) => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen?.(ticket.path)}
        aria-label={`Open ticket ${ticket.id}: ${ticket.title}, priority ${ticket.priority}, ${ticket.status}`}
        className={cn(
          "border-border bg-card hover:bg-muted focus-visible:ring-ring flex min-h-11 w-full flex-col gap-1 rounded-md border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
          ticket.isDone && "bg-transparent opacity-70"
        )}
      >
        <span className="flex items-center gap-2">
          <Badge variant="outline" className={PRIORITY_CLASS[ticket.priority]}>
            {ticket.priority}
          </Badge>
          <span className="text-muted-foreground font-mono text-xs">{ticket.id}</span>
        </span>
        <span
          className={cn(
            "text-sm leading-snug",
            ticket.isDone ? "text-muted-foreground" : "text-foreground"
          )}
        >
          {ticket.title}
        </span>
        <span className="text-muted-foreground text-xs">
          {[ticket.reporter, ticket.status].filter(Boolean).join(" · ")}
        </span>
      </button>
    </li>
  )
}

/** Orient the candidate; the repository document owns the complete assignment. */
export function WorkspaceTaskBrief({
  summary,
  onOpenTask,
  tickets = [],
  onOpenTicket,
  onOpenAgentNotes,
}: WorkspaceTaskBriefProps) {
  return (
    <section aria-label="Task overview" className="space-y-4" data-bugfix-tour="incident-report">
      <p className="text-foreground text-base leading-relaxed">{summary}</p>
      <p className="text-muted-foreground text-sm leading-relaxed">
        Run once before editing, then explain what the output shows.
      </p>
      {tickets.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-foreground text-sm font-semibold tracking-wide uppercase">Tickets</h3>
          <ul className="space-y-2">
            {tickets.map((ticket) => (
              <TicketRow key={ticket.path} ticket={ticket} onOpen={onOpenTicket} />
            ))}
          </ul>
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        className="border-border bg-card text-foreground hover:bg-muted hover:text-foreground dark:border-border dark:bg-card dark:hover:bg-muted h-11 gap-2 shadow-none"
        onClick={onOpenTask}
      >
        <BookOpen aria-hidden="true" className="size-4" />
        Open task.md
      </Button>
      {onOpenAgentNotes && (
        <Button
          type="button"
          variant="ghost"
          className="text-foreground hover:bg-muted hover:text-foreground h-11 gap-2 shadow-none"
          onClick={onOpenAgentNotes}
        >
          <FileText aria-hidden="true" className="size-4" />
          Read the agent&apos;s PR notes
        </Button>
      )}
    </section>
  )
}
