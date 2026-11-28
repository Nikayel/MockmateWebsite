/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PracticeMomentumCard } from "../PracticeMomentumCard"

describe("PracticeMomentumCard", () => {
  it("shows streak, today's goal, weekly goal, and links to debugging practice when sessions remain", () => {
    render(
      <PracticeMomentumCard
        practice={{
          streakDays: 3,
          longestStreakDays: 5,
          todayCount: 0,
          dailyGoal: 1,
          weeklyCount: 2,
          weeklyGoal: 4,
          practicedToday: false,
          lastActivityAt: "2026-11-27T18:00:00.000Z",
        }}
        weeklyGoal={4}
        sessionsExhausted={false}
      />
    )

    expect(screen.getByText("3")).toBeTruthy()
    expect(screen.getByText("1 activity today keeps it alive")).toBeTruthy()
    expect(screen.getByText("0 / 1")).toBeTruthy()
    expect(screen.getByText("2 / 4")).toBeTruthy()
    const cta = screen.getByRole("link", { name: /continue practice/i })
    expect(cta.getAttribute("href")).toBe("/interview?track=debugging")
  })

  it("routes Free users who exhausted monthly mocks to /learn to keep their streak alive", () => {
    render(
      <PracticeMomentumCard
        practice={{
          streakDays: 2,
          longestStreakDays: 2,
          todayCount: 1,
          dailyGoal: 1,
          weeklyCount: 3,
          weeklyGoal: 3,
          practicedToday: true,
          lastActivityAt: "2026-11-28T10:00:00.000Z",
        }}
        weeklyGoal={3}
        sessionsExhausted={true}
      />
    )

    expect(screen.getByText("Daily goal complete")).toBeTruthy()
    expect(screen.getByText("Weekly target hit")).toBeTruthy()
    const cta = screen.getByRole("link", { name: /keep streak on \/learn/i })
    expect(cta.getAttribute("href")).toBe("/learn")
  })
})
