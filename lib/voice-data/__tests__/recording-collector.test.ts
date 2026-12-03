import { describe, expect, it, vi } from "vitest"
import { RecordingCollector, type CollectedRecording } from "../client/recording-collector"

describe("RecordingCollector", () => {
  const word = (w: string, start: number) => ({
    word: w,
    punctuated_word: w,
    start,
    end: start + 0.3,
    confidence: 0.9,
  })

  it("assembles chunks and word timings into one recording on stop", async () => {
    const done = vi.fn<(r: CollectedRecording) => void>()
    let clock = 1_000
    const collector = new RecordingCollector(done, () => clock)

    collector.onStart({ mimeType: "audio/webm;codecs=opus", model: "nova-3" })
    collector.onAudioChunk(new Blob(["ab"]))
    collector.onFinalWords([word("use", 0.1), word("a", 0.5)])
    collector.onAudioChunk(new Blob(["cd"]))
    collector.onFinalWords([word("map.", 0.9)])
    clock = 4_500
    collector.onStop()

    expect(done).toHaveBeenCalledOnce()
    const recording = done.mock.calls[0][0]
    expect(await recording.audio.text()).toBe("abcd")
    expect(recording.durationMs).toBe(3_500)
    expect(recording.transcript).toBe("use a map.")
    expect(recording.words.map((w) => w.start)).toEqual([0.1, 0.5, 0.9])
    expect(recording.model).toBe("nova-3")
  })

  it("drops recordings with no recognised words", () => {
    const done = vi.fn()
    const collector = new RecordingCollector(done)
    collector.onStart({ mimeType: "audio/webm", model: "nova-3" })
    collector.onAudioChunk(new Blob(["silence"]))
    collector.onStop()
    expect(done).not.toHaveBeenCalled()
  })

  it("starts each recording fresh", () => {
    const done = vi.fn<(r: CollectedRecording) => void>()
    const collector = new RecordingCollector(done)
    collector.onStart({ mimeType: "audio/webm", model: "nova-3" })
    collector.onAudioChunk(new Blob(["one"]))
    collector.onFinalWords([word("one", 0)])
    collector.onStop()
    collector.onStart({ mimeType: "audio/webm", model: "nova-3" })
    collector.onAudioChunk(new Blob(["two"]))
    collector.onFinalWords([word("two", 0)])
    collector.onStop()
    expect(done.mock.calls[1][0].words).toHaveLength(1)
    expect(done.mock.calls[1][0].transcript).toBe("two")
  })
})
