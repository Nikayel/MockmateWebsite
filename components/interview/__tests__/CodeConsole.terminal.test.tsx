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
})
