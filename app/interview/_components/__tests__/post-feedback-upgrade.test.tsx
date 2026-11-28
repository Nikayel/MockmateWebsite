// @vitest-environment jsdom
import type { ReactNode } from "react"
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Profile } from "@/lib/types"
import { InterviewFeedbackView } from "../InterviewFeedbackView"

vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }))
vi.mock("next/dynamic", () => ({
  default: () =>
    function MockPracticeFeedback(props: { afterScore?: ReactNode }) {
      return <div data-testid="mock-feedback">{props.afterScore}</div>
    },
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderFeedback(overrides: {
  tier?: "free" | "pro"
  usageLimit?: { used: number; limit: number } | null
  feedbackQueued?: boolean
}) {
  const profile = {
    id: "u-1",
    subscription_tier: overrides.tier ?? "free",
  } as Profile

  return render(
    <InterviewFeedbackView
      showPostInterviewDiscussion={false}
      isFeedbackLoading={false}
      feedbackQueued={overrides.feedbackQueued ?? false}
      isFromRoadmap={false}
      activeRoadmap={null}
      onGoToDashboard={vi.fn()}
      onBackToRoadmap={vi.fn()}
      testSummary={{ total: 1, passed: 1, failed: 0, passRate: 100 }}
      efficiencyMetrics={null}
      code=""
      selectedLanguage="python"
      testResults={[]}
      interviewerMessages={[]}
      isLoadingInterviewer={false}
      isGeneratingDiscussion={false}
      interviewerInput=""
      setInterviewerInput={vi.fn()}
      handleSendMessage={vi.fn()}
      isRecordingInterviewer={false}
      toggleVoiceRecording={vi.fn()}
      interviewerEndRef={{ current: null }}
      showCodeInDiscussion={false}
      setShowCodeInDiscussion={vi.fn()}
      setShowPostInterviewDiscussion={vi.fn()}
      proceedToFinalFeedback={vi.fn()}
      isGeneratingFeedback={false}
      feedbackStats={{ duration: 10, messages: 4, testsPassed: 1, testsTotal: 1 }}
      phaseMessage=""
      scoringProgress={100}
      scoringStepIndex={3}
      scoringCompletedThrough={3}
      scoringElapsedMs={1000}
      scoringStalled={false}
      scoringRingTweenMs={200}
      scoringRingEase="easeOut"
      feedback="Solid debugging."
      performanceScore={82}
      testsPassed={1}
      testsTotal={1}
      elapsedTime={600}
      userId="u-1"
      problemType="bugfix"
      difficulty="medium"
      problemTitle="Cache Race"
      language="python"
      onNewProblem={vi.fn()}
      clarifyingQuestionsAssessment={undefined}
      showProfilePersonalization={false}
      personalizationProfile={profile}
      onProfilePersonalizationCompleted={vi.fn()}
      usageLimit={overrides.usageLimit}
    />
  )
}

describe("InterviewFeedbackView post-feedback upgrade prompt", () => {
  it("shows the exhausted upgrade CTA linking to monthly checkout when a free user hits 3/3", () => {
    renderFeedback({ tier: "free", usageLimit: { used: 3, limit: 3 } })

    expect(screen.getByTestId("post-feedback-upgrade-prompt")).toBeTruthy()
    expect(screen.getByText(/used all 3 free interview sessions/i)).toBeTruthy()
    const link = screen.getByRole("link", { name: /upgrade to pro/i })
    expect(link.getAttribute("href")).toBe("/upgrade?source=post-feedback&billing=monthly")
  })

  it("shows the 1-remaining nudge when a free user is at 2/3", () => {
    renderFeedback({ tier: "free", usageLimit: { used: 2, limit: 3 } })

    expect(screen.getByText(/1 free interview session left this month/i)).toBeTruthy()
  })

  it("stays hidden when a free user still has 2+ sessions left or is already Pro", () => {
    renderFeedback({ tier: "free", usageLimit: { used: 1, limit: 3 } })
    expect(screen.queryByTestId("post-feedback-upgrade-prompt")).toBeNull()

    cleanup()
    renderFeedback({ tier: "pro", usageLimit: { used: 100, limit: 100 } })
    expect(screen.queryByTestId("post-feedback-upgrade-prompt")).toBeNull()
  })
})
