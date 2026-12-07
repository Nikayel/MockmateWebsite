import { describe, expect, it } from "vitest"
import { classifyConsoleLine } from "../consoleLineKind"

describe("classifyConsoleLine", () => {
  it.each([
    ["FAILED tests/test_orders.py::test_history - AttributeError: x", "error"],
    ["ERROR    app.main:orders.py:44 boom", "error"],
    ["E   AttributeError: 'NoneType' object has no attribute 'id'", "error"],
    ["Traceback (most recent call last):", "error"],
    ["=== 2 failed, 9 passed in 0.41s ===", "error"],
    ["=== 11 passed in 0.52s ===", "success"],
    ["11 passed in 0.52s", "success"],
    ["PASSED tests/test_orders.py::test_ok", "success"],
    ["WARNING  app.main:cache.py:9 stale", "warning"],
    ["=== FAILURES ===", "rule"],
    ["_____ test_history _____", "rule"],
    ["---- Captured log call ----", "rule"],
    ["hidden checks: 3 of 9 failed (details are not shown)", "error"],
    ["hidden checks: 0 of 9 failed", "success"],
    ["tests/test_x.py F.. [ 40%]", "plain"],
    ["Error handling is covered below", "plain"],
    ["    return order.customer.id", "plain"],
  ])("%s -> %s", (line, kind) => {
    expect(classifyConsoleLine(line)).toBe(kind)
  })
})
