// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { parseWidgetSpec } from "@/lib/tutorials/widgets/schema"
import { WidgetBody } from "../WidgetBody"

afterEach(cleanup)

const calcSpec = {
  type: "calc",
  title: "Traffic & fleet estimator",
  predictPrompt: {
    question: "How does server count scale with DAU and multiplier?",
    options: ["Linearly", "Logarithmically"],
  },
  workedExample: "At 100K DAU and 1x peak factor you need 1 server.",
  inputs: [
    {
      kind: "slider",
      id: "dau",
      label: "Daily active users",
      min: 100,
      max: 20000000,
      scale: "log",
      initial: 100000,
      unit: "users",
    },
    {
      kind: "slider",
      id: "peak_factor",
      label: "Peak multiplier",
      min: 1,
      max: 10,
      step: 1,
      initial: 1,
      unit: "x",
    },
    {
      kind: "select",
      id: "mode",
      label: "Cache posture",
      initial: 0,
      options: [
        { label: "Warm cache (1x)", value: 1 },
        { label: "Cold cache (5x)", value: 5 },
      ],
    },
  ],
  outputs: [
    {
      id: "servers",
      label: "App servers",
      expr: "max(1, round(dau * peak_factor * mode / 100000))",
      format: "compact",
      unit: "servers",
      sparkline: { over: "dau" },
    },
    {
      id: "avg_qps",
      label: "Average QPS",
      expr: "dau * 20 / 86400",
      format: "compact",
      unit: "req/s",
    },
  ],
}

function enterExplore(rawSpec: object) {
  const parsed = parseWidgetSpec(JSON.stringify(rawSpec))
  if (!parsed.ok) throw new Error(parsed.error)
  render(<WidgetBody spec={parsed.spec} />)
  fireEvent.click(screen.getByRole("button", { name: rawSpec === calcSpec ? "Linearly" : "Flat" }))
  fireEvent.click(screen.getByRole("button", { name: "Start exploring" }))
}

describe("CalcWidget interactions", () => {
  it("unlocks all controls immediately on explore, singularizes 1 server, and keeps baseline vs active sparkline reactive", () => {
    enterExplore(calcSpec)

    // All controls unlocked immediately without progressive gating.
    const dauSlider = screen.getByLabelText("Daily active users") as HTMLInputElement
    const peakSlider = screen.getByLabelText("Peak multiplier") as HTMLInputElement
    const coldBtn = screen.getByRole("button", { name: "Cold cache (5x)" }) as HTMLButtonElement
    expect(dauSlider.disabled).toBe(false)
    expect(peakSlider.disabled).toBe(false)
    expect(coldBtn.disabled).toBe(false)

    // Singular unit formatting ("1 server", not "1 servers").
    expect(screen.getByText("1 server")).toBeTruthy()

    const baselineBefore = document
      .querySelector('[data-sparkline="baseline"]')
      ?.getAttribute("points")
    const currentBefore = document
      .querySelector('[data-sparkline="current"]')
      ?.getAttribute("points")
    const dotYBefore = document.querySelector('[data-sparkline-dot="current"]')?.getAttribute("cy")
    expect(baselineBefore).toBeTruthy()
    expect(currentBefore).toBe(baselineBefore)

    // Change a secondary select control: live region announces fresh value (5 servers)
    // and the current sparkline separates visually from the dashed baseline.
    fireEvent.click(coldBtn)
    expect(screen.getByText("5 servers")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain("5 servers")
    expect(screen.getByText(/Solid: current · Dashed: baseline/)).toBeTruthy()

    const baselineAfter = document
      .querySelector('[data-sparkline="baseline"]')
      ?.getAttribute("points")
    const currentAfter = document
      .querySelector('[data-sparkline="current"]')
      ?.getAttribute("points")
    const dotYAfter = document.querySelector('[data-sparkline-dot="current"]')?.getAttribute("cy")
    expect(currentAfter).not.toBe(baselineAfter)
    expect(dotYAfter).not.toBe(dotYBefore)
  })

  it("log slider uses 0..1000 resolution and lands cleanly on initial and powers of 10", () => {
    enterExplore(calcSpec)
    const dauSlider = screen.getByLabelText("Daily active users") as HTMLInputElement
    expect(dauSlider.max).toBe("1000")

    // Helper: compute nearest integer position for a target value on [100..20M].
    const posFor = (v: number) =>
      String(Math.round((Math.log(v / 100) / Math.log(20000000 / 100)) * 1000))

    fireEvent.change(dauSlider, { target: { value: posFor(1_000_000) } })
    expect(dauSlider.getAttribute("aria-valuetext")).toBe("1M users")

    fireEvent.change(dauSlider, { target: { value: posFor(10_000_000) } })
    expect(dauSlider.getAttribute("aria-valuetext")).toBe("10M users")

    fireEvent.change(dauSlider, { target: { value: posFor(100_000) } })
    expect(dauSlider.getAttribute("aria-valuetext")).toBe("100K users")

    // Monotonic stepping: moving +1 tick from 100K advances position instead of sticking.
    const posAtInitial = Number(dauSlider.value)
    fireEvent.change(dauSlider, { target: { value: String(posAtInitial + 1) } })
    expect(Number(dauSlider.value)).toBeGreaterThan(posAtInitial)
  })

  it("renders a constant sparkline cleanly at plot midpoint instead of pinning to the floor", () => {
    const constantSpec = {
      type: "calc",
      title: "Constant latency curve",
      predictPrompt: { question: "Shape?", options: ["Flat", "Steep"] },
      workedExample: "Constant output stays flat at midpoint.",
      inputs: [
        {
          kind: "slider",
          id: "x",
          label: "Cross-region ms",
          min: 10,
          max: 200,
          step: 10,
          initial: 50,
          unit: "ms",
        },
      ],
      outputs: [
        {
          id: "y",
          label: "Headroom",
          expr: "16",
          format: "number",
          unit: "ms",
          sparkline: { over: "x" },
        },
      ],
    }
    enterExplore(constantSpec)
    const dotY = Number(
      document.querySelector('[data-sparkline-dot="current"]')?.getAttribute("cy")
    )
    // Plot spans y=10..60, so midpoint is exactly 35.
    expect(dotY).toBe(35)
  })
})
