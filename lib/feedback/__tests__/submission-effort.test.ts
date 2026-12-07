import { describe, expect, it } from "vitest"

import { buildSubmissionEffortNotice } from "../submission-effort"

describe("buildSubmissionEffortNotice", () => {
  it("names a fast, silent, no-fix submission in plain words", () => {
    const notice = buildSubmissionEffortNotice({
      elapsedSeconds: 36,
      candidateMessageCount: 0,
      noFixSubmitted: true,
    })
    expect(notice).toContain("Time in session: 36 seconds (under 5 minutes)")
    expect(notice).toContain(
      '"You submitted after 36 seconds without changing any code or saying anything to the interviewer."'
    )
    expect(notice).toContain("Every passing test came from the starter code")
    expect(notice).toContain("What Worked gets ONE line")
  })

  it("flags a no-fix submission even after a long session", () => {
    const notice = buildSubmissionEffortNotice({
      elapsedSeconds: 1800,
      candidateMessageCount: 6,
      noFixSubmitted: true,
    })
    expect(notice).toContain("Time in session: 30 minutes")
    expect(notice).not.toContain("under 5 minutes")
    expect(notice).toContain('"You submitted after 30 minutes without changing any code."')
  })

  it("asks for scrutiny, not a scolding, when a short session did fix something", () => {
    const notice = buildSubmissionEffortNotice({
      elapsedSeconds: 200,
      candidateMessageCount: 3,
      noFixSubmitted: false,
    })
    expect(notice).toContain("the session lasted only 3 minutes")
    expect(notice).toContain("A fast fix can be real")
    expect(notice).not.toContain("starter code")
  })

  it("stays out of a normal session", () => {
    expect(buildSubmissionEffortNotice({ elapsedSeconds: 1500, candidateMessageCount: 8 })).toBe("")
  })

  it("treats a missing or zero duration as unknown, not as short", () => {
    expect(buildSubmissionEffortNotice({ elapsedSeconds: 0, candidateMessageCount: 0 })).toBe("")
    expect(buildSubmissionEffortNotice({ elapsedSeconds: NaN, candidateMessageCount: 0 })).toBe("")
    const notice = buildSubmissionEffortNotice({
      candidateMessageCount: 0,
      noFixSubmitted: true,
    })
    expect(notice).not.toContain("Time in session")
    expect(notice).toContain('"You submitted without changing any code or saying anything')
  })
})
