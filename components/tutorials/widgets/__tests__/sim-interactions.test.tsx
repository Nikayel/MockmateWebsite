// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { parseWidgetSpec } from "@/lib/tutorials/widgets/schema"
import { WidgetBody } from "../WidgetBody"

afterEach(cleanup)

function renderAndExplore(rawSpec: object, guessButtonText: string) {
  const parsed = parseWidgetSpec(JSON.stringify(rawSpec))
  if (!parsed.ok) throw new Error(parsed.error)
  render(<WidgetBody spec={parsed.spec} />)
  fireEvent.click(screen.getByRole("button", { name: guessButtonText }))
  fireEvent.click(screen.getByRole("button", { name: "Start exploring" }))
}

describe("RateLimiterWidget interactions", () => {
  const limiterSpec = {
    type: "rate-limiter",
    title: "Boundary bursts across rate-limiting algorithms",
    predictPrompt: {
      question: "Which algorithm lets 2x traffic slip across a window edge?",
      options: ["Fixed window", "Sliding window"],
    },
    workedExample: "Compare token bucket bursts with fixed-window boundary leaks.",
    seed: "rl-test",
    requests: 60,
    horizon: 40,
    limit: 10,
    windowSize: 10,
    refillPerTick: 1,
    burstAt: 20,
    burstSize: 16,
    algorithms: ["token-bucket", "fixed-window", "sliding-window"],
  }

  it("never flags token-bucket saved-token bursts as a leak, while fixed-window does leak on boundary burst", () => {
    renderAndExplore(limiterSpec, "Fixed window")

    // Both algorithm chips and boundary burst are unlocked immediately in explore.
    const burstBtn = screen.getByRole("button", { name: "off" }) as HTMLButtonElement
    expect(burstBtn.disabled).toBe(false)

    // Turn burst ON under token-bucket: worst > limit, must NOT say "The limiter leaked."
    fireEvent.click(burstBtn)
    expect(screen.queryByText(/The limiter leaked\./)).toBeNull()
    expect(screen.getByText(/Burst absorbed via saved tokens/)).toBeTruthy()

    // Switch to fixed-window with burst ON: MUST flag "The limiter leaked." and announce fresh stats.
    fireEvent.click(screen.getByRole("button", { name: "fixed window" }))
    expect(screen.getByText(/The limiter leaked\./)).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain("fixed window:")
  })
})

describe("QuorumWidget BFT interactions", () => {
  const bftSpec = {
    type: "quorum",
    title: "Byzantine fault tolerance (3f + 1)",
    preset: "bft",
    n: 4,
    predictPrompt: {
      question: "How many nodes do you need to tolerate 1 Byzantine fault?",
      options: ["3 nodes", "4 nodes"],
    },
    workedExample: "3f + 1 = 4 nodes tolerate 1 Byzantine node.",
  }

  it("wires corrupted-node count into BFT readout and handles N=3 honestly", () => {
    renderAndExplore(bftSpec, "4 nodes")

    const corruptBtn = screen.getByRole("button", { name: "Corrupt a node" })
    expect(screen.getByText(/0 corrupted nodes: consensus holds/i)).toBeTruthy()

    // 1 corrupted node <= f=1 -> consensus still holds.
    fireEvent.click(corruptBtn)
    expect(screen.getByText(/1 corrupted node \(<= f = 1\): consensus holds\./i)).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain("With 1 corrupted: consensus holds")

    // 2 corrupted nodes > f=1 -> consensus BROKEN.
    fireEvent.click(corruptBtn)
    expect(screen.getByText(/2 corrupted nodes \(> f = 1\): consensus BROKEN/i)).toBeTruthy()
    expect(screen.getByRole("status").textContent).toContain("With 2 corrupted: consensus broken")

    // Drop N to 3 -> explicitly says 3 nodes cannot tolerate even 1 Byzantine fault (no false quorums of 1).
    const nSlider = screen.getByLabelText("Replicas (N)") as HTMLInputElement
    fireEvent.change(nSlider, { target: { value: "3" } })
    expect(
      screen.getByText(
        /3 nodes cannot tolerate even 1 Byzantine fault \(minimum is 3f \+ 1 = 4\)\./
      )
    ).toBeTruthy()
    expect(screen.queryByText(/quorums of 1 overlap/i)).toBeNull()
  })
})

describe("CacheSimWidget interactions", () => {
  const cacheSpec = {
    type: "cache-sim",
    title: "Cache stampede and coalescing",
    predictPrompt: {
      question: "What happens when a hot key expires under load?",
      options: ["One rebuild", "Many concurrent rebuilds"],
    },
    workedExample: "Drop TTL or stage stampede, then coalesce rebuilds.",
    seed: "cache-test",
    keys: 20,
    ticks: 240,
    capacity: 8,
    ttl: 120,
    rebuildTicks: 6,
  }

  it("allows toggling coalescing without stampede and updates TTL slider directly on stampede toggle", () => {
    renderAndExplore(cacheSpec, "Many concurrent rebuilds")

    const coalesceBtn = screen.getByRole("button", {
      name: /coalesce rebuilds: off/i,
    }) as HTMLButtonElement
    expect(coalesceBtn.disabled).toBe(false)
    fireEvent.click(coalesceBtn)
    expect(screen.getByRole("button", { name: /coalesce rebuilds: on/i })).toBeTruthy()

    const ttlSlider = screen.getByLabelText("TTL (ticks)") as HTMLInputElement
    expect(ttlSlider.value).toBe("120")

    fireEvent.click(screen.getByRole("button", { name: /hot key expires under load: off/i }))
    expect(ttlSlider.value).toBe("4")
  })
})

describe("PartitionSimWidget interactions", () => {
  const partitionSpec = {
    type: "partition-sim",
    title: "Divergent writes across a split",
    predictPrompt: {
      question: "What happens when both sides accept writes?",
      options: ["They diverge", "Nothing"],
    },
    workedExample: "Compare LWW vs version vectors after heal.",
    kind: "register",
    strategies: ["lww", "version-vector"],
    writes: [
      { side: "A", value: "gold", label: "A sets tier=gold" },
      { side: "B", value: "standard", label: "B sets tier=standard" },
    ],
  }

  it("displays merged value on heal and allows switching merge strategy post-heal", () => {
    renderAndExplore(partitionSpec, "They diverge")
    fireEvent.click(screen.getByRole("button", { name: "healthy" }))
    fireEvent.click(screen.getByRole("button", { name: "Fire: A sets tier=gold" }))
    fireEvent.click(screen.getByRole("button", { name: "Fire: B sets tier=standard" }))
    fireEvent.click(screen.getByRole("button", { name: "Heal the partition" }))

    expect(screen.getByText(/Merged value: standard/)).toBeTruthy()
    expect(screen.getAllByText("converged")).toHaveLength(2)

    // Switch strategy post-heal to version vectors without resetting!
    const vvBtn = screen.getByRole("button", { name: "version vectors" }) as HTMLButtonElement
    expect(vvBtn.disabled).toBe(false)
    fireEvent.click(vvBtn)
    expect(screen.getByText(/Siblings preserved: gold \| standard/)).toBeTruthy()
  })
})

describe("WatermarkSimWidget & HashRingWidget interactions", () => {
  it("dims allowed lateness with hint in processing-time mode", () => {
    const wmSpec = {
      type: "watermark-sim",
      title: "Event time vs processing time",
      predictPrompt: {
        question: "What happens to late events?",
        options: ["Wrong bucket", "Dropped"],
      },
      workedExample: "Switch to processing time to see silent misbucketing.",
      seed: "wm-test",
      count: 40,
      horizon: 40,
      skew: 6,
      windowSize: 10,
      watermarkDelay: 3,
      allowedLateness: 4,
      maxLateness: 12,
      modes: ["event-time", "processing-time"],
    }
    renderAndExplore(wmSpec, "Wrong bucket")

    const procBtn = screen.getByRole("button", { name: "processing time" }) as HTMLButtonElement
    expect(procBtn.disabled).toBe(false)
    fireEvent.click(procBtn)

    const latenessSlider = screen.getByLabelText("Allowed lateness") as HTMLInputElement
    expect(latenessSlider.disabled).toBe(true)
    expect(screen.getByText("Only applies to event time")).toBeTruthy()
  })

  it("guards clicking already-active mode button in HashRingWidget so lastRemap is preserved", () => {
    const ringSpec = {
      type: "hash-ring",
      title: "Consistent hashing",
      predictPrompt: { question: "How many keys move?", options: ["Most", "Few"] },
      workedExample: "Add a node to observe remap.",
      initialNodes: 4,
      maxNodes: 7,
      keys: 48,
      initialMode: "modulo",
      vnodeFactor: 16,
    }
    renderAndExplore(ringSpec, "Most")
    fireEvent.click(screen.getByRole("button", { name: /Add node/i }))

    const remapTextBefore = screen.getByText(/of 48 keys/).textContent
    expect(remapTextBefore).not.toBe("0 of 48 keys")

    // Clicking the already-active `hash mod N` chip must NOT overwrite lastRemap to 0%.
    fireEvent.click(screen.getByRole("button", { name: "hash mod N" }))
    expect(screen.getByText(/of 48 keys/).textContent).toBe(remapTextBefore)
  })
})
