"use client"

import { Plus, Star, Table2, Trash2, X } from "lucide-react"
import { createEmptyTradeoffRow, type TradeoffRow } from "@/lib/tutorials/design-answer-format"

const ROW_PLACEHOLDERS = [
  {
    option: "e.g. Cache-aside (Redis)",
    pros: "Fast reads, resilient to cache outages",
    cons: "Cold misses & stampede risk",
    whenToPick: "Read-heavy traffic (>10:1)",
  },
  {
    option: "e.g. Write-through cache",
    pros: "Always warm, simpler consistency",
    cons: "Higher write latency, caches unused rows",
    whenToPick: "Strict freshness on hot writes",
  },
] as const

/**
 * Visual Apple-HIG Tradeoff Comparison Matrix for System Design exercises.
 * Replaces raw `| Option | Pros | Cons |` markdown pipe editing with structured,
 * scannable comparison inputs, a "Picked" recommendation star, and responsive mobile cards.
 */
export function TradeoffMatrixEditor({
  rows,
  disabled = false,
  onChange,
  onRemoveMatrix,
}: {
  rows: readonly TradeoffRow[]
  disabled?: boolean
  onChange: (nextRows: TradeoffRow[]) => void
  onRemoveMatrix: () => void
}) {
  const updateRow = (id: string, patch: Partial<TradeoffRow>) => {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const addRow = () => {
    onChange([...rows, createEmptyTradeoffRow()])
  }

  const removeRow = (id: string) => {
    if (rows.length <= 1) {
      onRemoveMatrix()
      return
    }
    onChange(rows.filter((r) => r.id !== id))
  }

  return (
    <section
      aria-label="Tradeoff comparison table"
      className="border-border bg-card overflow-hidden rounded-xl border"
    >
      {/* Matrix Header */}
      <div className="border-border bg-muted/40 flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2">
        <div className="flex items-center gap-2">
          <Table2 className="text-accent-strong h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="text-foreground text-xs font-semibold">Tradeoff comparison</span>
          <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs tabular-nums">
            {rows.length} {rows.length === 1 ? "option" : "options"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={addRow}
            className="border-border bg-background text-foreground hover:border-accent/50 hover:text-accent-strong focus-visible:ring-accent/50 inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add option
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemoveMatrix}
            aria-label="Remove tradeoff table"
            title="Remove tradeoff table"
            className="text-muted-foreground hover:bg-muted/70 hover:text-foreground focus-visible:ring-accent/50 flex h-7 w-7 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Desktop Column Headers */}
      <div
        aria-hidden="true"
        className="border-border bg-muted/20 hidden grid-cols-[minmax(140px,1fr)_minmax(150px,1.15fr)_minmax(150px,1.15fr)_minmax(140px,1.1fr)_32px] gap-2.5 border-b px-3.5 py-2 text-xs font-semibold md:grid"
      >
        <span className="text-foreground">Option</span>
        <span className="text-success">+ Pros</span>
        <span className="text-warning">− Cons</span>
        <span className="text-muted-foreground">When to pick</span>
        <span />
      </div>

      {/* Option Rows (structured 4-col grid on md+, crisp cards on small screens) */}
      <div className="divide-border divide-y">
        {rows.map((row, index) => {
          const hint = ROW_PLACEHOLDERS[index] ?? {
            option: `Option ${index + 1}`,
            pros: "Key advantage",
            cons: "Main drawback or risk",
            whenToPick: "Best workload or constraint",
          }

          return (
            <div
              key={row.id}
              className={[
                "grid grid-cols-1 gap-2.5 p-3.5 transition-colors md:grid-cols-[minmax(140px,1fr)_minmax(150px,1.15fr)_minmax(150px,1.15fr)_minmax(140px,1.1fr)_32px] md:items-start md:py-2.5",
                row.picked ? "bg-accent/[0.05]" : "bg-transparent",
              ].join(" ")}
            >
              {/* Option name + "Picked" recommendation star */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between md:hidden">
                  <span className="text-muted-foreground text-xs font-semibold">
                    Option {index + 1}
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeRow(row.id)}
                    aria-label={`Remove option ${index + 1}`}
                    className="text-muted-foreground hover:text-destructive inline-flex items-center gap-1 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => updateRow(row.id, { picked: !row.picked })}
                    aria-pressed={Boolean(row.picked)}
                    aria-label={
                      row.picked
                        ? `Unmark ${row.option || `option ${index + 1}`} as chosen`
                        : `Mark ${row.option || `option ${index + 1}`} as chosen`
                    }
                    title={row.picked ? "Chosen option" : "Mark as your chosen option"}
                    className={[
                      "focus-visible:ring-accent/50 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40",
                      row.picked
                        ? "border-accent bg-accent/15 text-accent-strong"
                        : "border-border bg-background text-muted-foreground hover:border-accent/40 hover:text-foreground",
                    ].join(" ")}
                  >
                    <Star
                      className="h-3.5 w-3.5"
                      fill={row.picked ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                  </button>

                  <input
                    type="text"
                    disabled={disabled}
                    value={row.option}
                    onChange={(e) => updateRow(row.id, { option: e.target.value })}
                    placeholder={hint.option}
                    aria-label={`Option ${index + 1} name`}
                    className="border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-accent/50 h-8 w-full min-w-0 rounded-lg border px-2.5 text-xs font-semibold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Pros */}
              <label className="flex flex-col gap-1">
                <span className="text-success text-xs font-semibold md:hidden">+ Pros</span>
                <textarea
                  rows={2}
                  disabled={disabled}
                  value={row.pros}
                  onChange={(e) => updateRow(row.id, { pros: e.target.value })}
                  placeholder={hint.pros}
                  aria-label={`Option ${index + 1} pros`}
                  className="border-success/25 bg-success/[0.04] text-foreground placeholder:text-muted-foreground focus-visible:ring-accent/50 w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs leading-relaxed focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
                />
              </label>

              {/* Cons */}
              <label className="flex flex-col gap-1">
                <span className="text-warning text-xs font-semibold md:hidden">− Cons</span>
                <textarea
                  rows={2}
                  disabled={disabled}
                  value={row.cons}
                  onChange={(e) => updateRow(row.id, { cons: e.target.value })}
                  placeholder={hint.cons}
                  aria-label={`Option ${index + 1} cons`}
                  className="border-warning/25 bg-warning/[0.04] text-foreground placeholder:text-muted-foreground focus-visible:ring-accent/50 w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs leading-relaxed focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
                />
              </label>

              {/* When to pick */}
              <label className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs font-semibold md:hidden">
                  When to pick
                </span>
                <textarea
                  rows={2}
                  disabled={disabled}
                  value={row.whenToPick}
                  onChange={(e) => updateRow(row.id, { whenToPick: e.target.value })}
                  placeholder={hint.whenToPick}
                  aria-label={`Option ${index + 1} when to pick`}
                  className="border-border bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-accent/50 w-full resize-none rounded-lg border px-2.5 py-1.5 text-xs leading-relaxed focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
                />
              </label>

              {/* Desktop row delete */}
              <div className="hidden items-center justify-center pt-0.5 md:flex">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeRow(row.id)}
                  aria-label={`Remove option ${index + 1}`}
                  title="Remove option"
                  className="text-muted-foreground hover:bg-muted/70 hover:text-destructive focus-visible:ring-accent/50 flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
