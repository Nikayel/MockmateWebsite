import { describe, expect, it } from "vitest"
import {
  createStarterTradeoffRows,
  extractAnswerSections,
  parseDesignAnswer,
  serializeDesignAnswer,
} from "../design-answer-format"

describe("design-answer-format", () => {
  it("keeps plain notes untouched when no tradeoff table is present", () => {
    const raw = "## 1. Scope\n- 10k QPS reads"
    expect(parseDesignAnswer(raw)).toEqual({ notes: raw, tradeoffs: null })
    expect(serializeDesignAnswer(raw, null)).toBe(raw)
  })

  it("omits empty starter rows so opening the GUI matrix never pollutes answer text", () => {
    const rows = createStarterTradeoffRows()
    expect(serializeDesignAnswer("## 1. Scope", rows)).toBe("## 1. Scope")
  })

  it("round-trips notes, picked options, and escaped pipes cleanly", () => {
    const rows = [
      {
        id: "r1",
        option: "Cache-Aside (Redis)",
        pros: "Fast reads | simple",
        cons: "Stampede risk",
        whenToPick: "Read-heavy >10:1",
        picked: true,
      },
      {
        id: "r2",
        option: "Write-Through",
        pros: "Always warm",
        cons: "Extra write latency",
        whenToPick: "Strict freshness",
        picked: false,
      },
    ]

    const serialized = serializeDesignAnswer("## 1. Scope\n- Feed reads", rows)
    expect(serialized).toContain("### Tradeoff Comparison")
    expect(serialized).toContain("| ★ Cache-Aside (Redis) | Fast reads \\| simple |")

    const reparsed = parseDesignAnswer(serialized)
    expect(reparsed.notes).toBe("## 1. Scope\n- Feed reads")
    expect(reparsed.tradeoffs).toHaveLength(2)
    expect(reparsed.tradeoffs?.[0]).toMatchObject({
      option: "Cache-Aside (Redis)",
      pros: "Fast reads | simple",
      cons: "Stampede risk",
      whenToPick: "Read-heavy >10:1",
      picked: true,
    })
    expect(reparsed.tradeoffs?.[1]?.picked).toBe(false)
  })

  it("hydrates legacy raw pipe tables without a heading into the GUI matrix", () => {
    const legacy = [
      "## Architecture",
      "- LB -> API -> DB",
      "",
      "| Option | Pros | Cons | When to pick |",
      "| --- | --- | --- | --- |",
      "| SQL | ACID | Harder sharding | Financial ledger |",
    ].join("\n")

    const parsed = parseDesignAnswer(legacy)
    expect(parsed.notes).toBe("## Architecture\n- LB -> API -> DB")
    expect(parsed.tradeoffs).toHaveLength(1)
    expect(parsed.tradeoffs?.[0]?.option).toBe("SQL")
  })

  it("extracts section headings and jump offsets for section navigation pills", () => {
    const notes = [
      "## 1. Scope & Assumptions",
      "- Reads",
      "",
      "## 2. Core API & Data Model",
      "- GET /v1/feed",
    ].join("\n")
    const sections = extractAnswerSections(notes)
    expect(sections).toHaveLength(2)
    expect(sections[0]?.title).toBe("1. Scope & Assumptions")
    expect(sections[1]?.title).toBe("2. Core API & Data Model")
    expect(notes.slice(sections[1]!.jumpOffset)).toBe("- GET /v1/feed")
  })
})
