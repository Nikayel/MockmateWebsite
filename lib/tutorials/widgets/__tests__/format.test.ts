import { describe, it, expect } from "vitest"
import { formatOutputValue, formatUnit } from "../format"

describe("formatOutputValue & formatUnit", () => {
  it("formats zero duration as 0 ms instead of 0 us", () => {
    expect(formatOutputValue(0, "duration")).toBe("0 ms")
    expect(formatOutputValue(0.0005, "duration")).toBe("500 us")
    expect(formatOutputValue(86400, "duration")).toBe("1 day")
    expect(formatOutputValue(172800, "duration")).toBe("2 days")
  })

  it("singularizes plural units only when formatted value is 1", () => {
    expect(formatUnit("1", "servers")).toBe("server")
    expect(formatUnit("2", "servers")).toBe("servers")
    expect(formatUnit("0", "servers")).toBe("servers")
    expect(formatUnit("1", "days")).toBe("day")
    expect(formatUnit("1", "copies")).toBe("copy")
    expect(formatUnit("1", "indexes")).toBe("index")
    expect(formatUnit("1", "databases")).toBe("database")
    expect(formatUnit("1", "GPUs")).toBe("GPU")
    // Rates, short abbreviations, phrases, and invariants stay unchanged
    expect(formatUnit("1", "ms")).toBe("ms")
    expect(formatUnit("1", "req/s")).toBe("req/s")
    expect(formatUnit("1", "series")).toBe("series")
    expect(formatUnit("1", "x base")).toBe("x base")
  })
})
