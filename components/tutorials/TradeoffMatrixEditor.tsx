"use client"

import { Star, Trash2 } from "lucide-react"
import { createEmptyTradeoffRow, type TradeoffRow } from "@/lib/tutorials/design-answer-format"

const ROW_PLACEHOLDERS = [
  {
    option: "e.g. Cache-aside (Redis)",
    pros: "Fast reads, resilient to outages",
    cons: "Cold misses & stampede risk",
    whenToPick: "Read-heavy traffic (>10:1)",
  },
  {
    option: "e.g. Write-through cache",
    pros: "Always warm, simpler consistency",
    cons: "Two write hops, caches cold keys",
    whenToPick: "Strict freshness on hot writes",
  },
] as const

/**
 * Plain typographic GUI Tradeoff Comparison Table for System Design exercises.
 * Uses 1px hairlines and borderless editable cells instead of raw `| |` pipes or colored boxes.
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
    <section aria-label="Tradeoff comparison table" className="border-border border-t pt-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase">
          Tradeoff comparison
        </span>

        <div className="flex items-center gap-4 text-xs">
          <button
            type="button"
            disabled={disabled}
            onClick={addRow}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
          >
            + Add option
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemoveMatrix}
            aria-label="Remove tradeoff table"
            className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
          >
            Remove table
          </button>
        </div>
      </div>

      {/* Desktop Column Headers */}
      <div
        aria-hidden="true"
        className="border-border text-muted-foreground hidden grid-cols-[minmax(140px,1fr)_minmax(140px,1.15fr)_minmax(140px,1.15fr)_minmax(140px,1.1fr)_28px] gap-3 border-b pb-2 text-xs font-semibold md:grid"
      >
        <span>Option</span>
        <span>Pros</span>
        <span>Cons</span>
        <span>When to pick</span>
        <span />
      </div>

      <div className="divide-border divide-y">
        {rows.map((row, index) => {
          const hint = ROW_PLACEHOLDERS[index] ?? {
            option: `Option ${index + 1}`,
            pros: "Main advantage",
            cons: "Main drawback or risk",
            whenToPick: "Best workload",
          }

          return (
            <div
              key={row.id}
              className="grid grid-cols-1 gap-2.5 py-3 md:grid-cols-[minmax(140px,1fr)_minmax(140px,1.15fr)_minmax(140px,1.15fr)_minmax(140px,1.1fr)_28px] md:items-start md:gap-3"
            >
              {/* Option name + quiet chosen toggle */}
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
                    className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
                  >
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
                    title={row.picked ? "Chosen option" : "Mark as chosen"}
                    className={[
                      "focus-visible:ring-foreground flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40",
                      row.picked
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground",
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
                    className="text-foreground placeholder:text-muted-foreground focus:bg-muted/50 w-full min-w-0 rounded px-1.5 py-1 text-xs font-semibold focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Pros */}
              <label className="flex flex-col gap-0.5">
                <span className="text-muted-foreground text-xs font-semibold md:hidden">Pros</span>
                <textarea
                  rows={2}
                  disabled={disabled}
                  value={row.pros}
                  onChange={(e) => updateRow(row.id, { pros: e.target.value })}
                  placeholder={hint.pros}
                  aria-label={`Option ${index + 1} pros`}
                  className="text-foreground placeholder:text-muted-foreground focus:bg-muted/50 w-full resize-none rounded bg-transparent px-1.5 py-1 text-xs leading-relaxed focus:outline-none disabled:opacity-50"
                />
              </label>

              {/* Cons */}
              <label className="flex flex-col gap-0.5">
                <span className="text-muted-foreground text-xs font-semibold md:hidden">Cons</span>
                <textarea
                  rows={2}
                  disabled={disabled}
                  value={row.cons}
                  onChange={(e) => updateRow(row.id, { cons: e.target.value })}
                  placeholder={hint.cons}
                  aria-label={`Option ${index + 1} cons`}
                  className="text-foreground placeholder:text-muted-foreground focus:bg-muted/50 w-full resize-none rounded bg-transparent px-1.5 py-1 text-xs leading-relaxed focus:outline-none disabled:opacity-50"
                />
              </label>

              {/* When to pick */}
              <label className="flex flex-col gap-0.5">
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
                  className="text-foreground placeholder:text-muted-foreground focus:bg-muted/50 w-full resize-none rounded bg-transparent px-1.5 py-1 text-xs leading-relaxed focus:outline-none disabled:opacity-50"
                />
              </label>

              {/* Desktop row remove */}
              <div className="hidden items-center justify-center pt-0.5 md:flex">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeRow(row.id)}
                  aria-label={`Remove option ${index + 1}`}
                  title="Remove option"
                  className="text-muted-foreground hover:text-destructive focus-visible:ring-foreground flex h-6 w-6 items-center justify-center rounded transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-40"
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
