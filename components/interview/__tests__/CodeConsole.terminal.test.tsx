import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { CodeConsole } from "../CodeConsole"

const outputs = [
  { type: "info" as const, message: "Installing FastAPI 0.115.6 (first run only)..." },
  {
    type: "log" as const,
    message: "=== FAILURES ===\nE   KeyError: 'id'\n=== 1 failed in 0.1s ===",
  },
]

describe("CodeConsole terminal mode", () => {
  it("keeps whitespace and colours stdout lines by prefix", () => {
    const html = renderToStaticMarkup(<CodeConsole outputs={outputs} terminal />)
    expect(html).toContain("whitespace-pre")
    expect(html).toContain("max-h-[45vh]")
    expect(html).toContain("text-[var(--console-error)]")
    expect(html).toContain("text-[var(--console-info)]")
  })

  it("leaves non-workspace consoles on the compact layout", () => {
    const html = renderToStaticMarkup(<CodeConsole outputs={outputs} />)
    expect(html).toContain("max-h-[200px]")
    expect(html).not.toContain("whitespace-pre font-mono")
  })

  it("still shows the loading state before any output", () => {
    const html = renderToStaticMarkup(<CodeConsole isRunning terminal />)
    expect(html).toContain("Executing code")
  })

  it("states the hidden-check note once instead of under every hidden row", () => {
    const hidden = (n: number) => ({
      description: `checkout payments: SHW-436 acceptance check ${n}`,
      passed: false,
      input: null,
      error: null,
      isHidden: true,
    })
    const props = {
      testResults: [hidden(1), hidden(2), hidden(3)],
      testSummary: { total: 3, passed: 0, failed: 3, passRate: 0 },
    }
    const note = "This test case is hidden"
    const terminalHtml = renderToStaticMarkup(<CodeConsole {...props} terminal />)
    expect(terminalHtml.split(note).length - 1).toBe(0)
    expect(terminalHtml).toContain("Hidden checks report pass or fail only.")
    expect(terminalHtml).toContain("SHW-436 acceptance check 3")

    const compactHtml = renderToStaticMarkup(<CodeConsole {...props} />)
    expect(compactHtml.split(note).length - 1).toBe(3)
  })
})
