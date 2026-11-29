import { describe, expect, it } from "vitest"
import {
  DEBUGGING_TOUR_STEPS as STEPS,
  FULL_FRAME,
  MAX_CAMERA_SCALE,
  cameraFor,
  progressForStep,
  tourFrameAt,
} from "../product-tour"

const samples = Array.from({ length: 401 }, (_, k) => k / 400)

describe("cameraFor", () => {
  it("shows the whole capture for the full frame", () => {
    const cam = cameraFor(FULL_FRAME)
    expect(cam.scale).toBe(1)
    expect(cam.x).toBeCloseTo(0)
    expect(cam.y).toBeCloseTo(0)
  })

  it("centers a small region that sits in the middle", () => {
    const cam = cameraFor({ x: 0.4, y: 0.4, w: 0.2, h: 0.2 })
    expect(cam.scale).toBe(MAX_CAMERA_SCALE)
    expect(cam.x).toBeCloseTo(0)
    expect(cam.y).toBeCloseTo(0)
  })
})

describe("tourFrameAt", () => {
  // The capture must always cover the frame; an exposed edge shows a blank strip.
  it("never pans past the capture's edges", () => {
    for (const reducedMotion of [false, true]) {
      for (const p of samples) {
        const { camera } = tourFrameAt(p, STEPS, { reducedMotion })
        const limit = (camera.scale - 1) / 2 + 1e-9
        expect(Math.abs(camera.x)).toBeLessThanOrEqual(limit)
        expect(Math.abs(camera.y)).toBeLessThanOrEqual(limit)
        expect(camera.scale).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it("parks exactly on each step at that step's scroll position", () => {
    STEPS.forEach((step, k) => {
      const frame = tourFrameAt(progressForStep(k))
      expect(frame.activeIndex).toBe(k)
      const cam = cameraFor(step.focus)
      expect(frame.camera.scale).toBeCloseTo(cam.scale)
      expect(frame.camera.x).toBeCloseTo(cam.x)
      expect(frame.camera.y).toBeCloseTo(cam.y)
      expect(frame.shots[step.shot]).toBe(1)
    })
  })

  it("keeps capture opacities summing to one", () => {
    for (const p of samples) {
      const { shots } = tourFrameAt(p)
      expect(shots.workspace + shots["workspace-tests"]).toBeCloseTo(1)
    }
  })

  it("cuts between steps instead of travelling under reduced motion", () => {
    const stops = STEPS.map((s) => cameraFor(s.focus).scale)
    for (const p of samples) {
      const { camera } = tourFrameAt(p, STEPS, { reducedMotion: true })
      expect(stops.some((s) => Math.abs(s - camera.scale) < 1e-9)).toBe(true)
    }
  })

  it("only spotlights steps that name a highlight, and scores only on the last", () => {
    expect(tourFrameAt(0).spotlight).toBe(0)
    expect(tourFrameAt(0).score).toBe(0)
    const end = tourFrameAt(1)
    expect(end.activeIndex).toBe(STEPS.length - 1)
    expect(end.score).toBe(1)
    expect(end.spotlight).toBe(1)
  })

  it("clamps progress outside 0 to 1", () => {
    expect(tourFrameAt(-0.5).activeIndex).toBe(0)
    expect(tourFrameAt(1.5).activeIndex).toBe(STEPS.length - 1)
  })
})

describe("tour copy", () => {
  // Learner-facing prose rule: no em dashes.
  it("uses no em dashes", () => {
    for (const s of STEPS) expect(`${s.title} ${s.body}`).not.toContain("—")
  })
})
