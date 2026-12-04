// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { DesignAnswerPanel } from "../DesignAnswerPanel"
import type { DesignExercise } from "@/lib/tutorials/types"

afterEach(cleanup)

const EXERCISE: DesignExercise = {
  id: "sd-gui-test",
  prompt: "Design a caching layer for a read-heavy profile service.",
  thinkAbout: ["How do you handle cache stampedes?"],
  modelAnswerOutline: ["Use cache-aside with singleflight request coalescing."],
}

function Harness({ initial = "" }: { initial?: string }) {
  const [answer, setAnswer] = useState(initial)
  return (
    <>
      <DesignAnswerPanel exercise={EXERCISE} answer={answer} onAnswerChange={setAnswer} />
      <pre data-testid="serialized">{answer}</pre>
    </>
  )
}

describe("DesignAnswerPanel GUI Tradeoff Matrix & Section Navigation", () => {
  it("opens a visual GUI tradeoff table without dumping raw pipes into the textarea", () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole("button", { name: /tradeoff table/i }))
    expect(screen.getByRole("region", { name: /tradeoff comparison table/i })).toBeTruthy()

    const textarea = screen.getByRole("textbox", {
      name: /your design answer/i,
    }) as HTMLTextAreaElement
    expect(textarea.value).toBe("")

    fireEvent.change(screen.getByRole("textbox", { name: /option 1 name/i }), {
      target: { value: "Cache-Aside" },
    })
    fireEvent.change(screen.getByRole("textbox", { name: /option 1 pros/i }), {
      target: { value: "Fast reads" },
    })
    fireEvent.click(screen.getByRole("button", { name: /mark cache-aside as chosen/i }))

    // Serialized markdown persists cleanly while textarea stays free of raw pipes.
    const serialized = screen.getByTestId("serialized").textContent ?? ""
    expect(serialized).toContain("| ★ Cache-Aside | Fast reads |  |  |")
    expect(textarea.value).toBe("")
  })

  it("shows clickable section jump pills when a scaffold is inserted and supports Preview mode", () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole("button", { name: /\+ intern 4-step/i }))
    const nav = screen.getByRole("navigation", { name: /jump to answer section/i })
    expect(nav.textContent).toContain("1. Scope & Assumptions")
    expect(nav.textContent).toContain("4. Bottlenecks & Tradeoffs")

    fireEvent.click(screen.getByRole("tab", { name: /preview/i }))
    expect(screen.getByRole("heading", { name: /1\. Scope & Assumptions/ })).toBeTruthy()
  })
})
