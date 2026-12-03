import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/interview/session-fetch", () => ({ sessionFetch: vi.fn() }))

import { DeepgramVoiceService } from "../deepgram-service"
import type { VoiceRecordingSink } from "../recording-sink"

/** Minimal stand-ins for the browser APIs the service drives. */
class FakeWebSocket {
  static OPEN = 1
  static last: FakeWebSocket
  readyState = 1
  sent: unknown[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() {
    FakeWebSocket.last = this
  }
  send(data: unknown) {
    this.sent.push(data)
  }
  close() {}
}

class FakeMediaRecorder {
  static last: FakeMediaRecorder
  static isTypeSupported = () => true
  state = "inactive"
  mimeType = "audio/webm;codecs=opus"
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor() {
    FakeMediaRecorder.last = this
  }
  start() {
    this.state = "recording"
  }
  stop() {
    this.state = "inactive"
    this.ondataavailable?.({ data: new Blob(["tail"]) })
    this.onstop?.()
  }
}

const track = { readyState: "live", enabled: true, stop: vi.fn(), onended: null }
const stream = { active: true, getTracks: () => [track], getAudioTracks: () => [track] }

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeWebSocket)
  vi.stubGlobal("MediaRecorder", FakeMediaRecorder)
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => stream) } })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

async function startSession(service: DeepgramVoiceService) {
  await service.startTranscription()
  FakeWebSocket.last.onopen?.()
  return { ws: FakeWebSocket.last, recorder: FakeMediaRecorder.last }
}

function finalResult(words: { word: string; start: number; end: number }[]) {
  return JSON.stringify({
    type: "Results",
    is_final: true,
    channel: {
      alternatives: [
        {
          transcript: words.map((w) => w.word).join(" "),
          words: words.map((w) => ({ ...w, confidence: 0.9 })),
        },
      ],
    },
  })
}

describe("DeepgramVoiceService recording sink", () => {
  it("forwards audio chunks, final word timings and stop to an attached sink", async () => {
    const sink: VoiceRecordingSink = {
      onStart: vi.fn(),
      onAudioChunk: vi.fn(),
      onFinalWords: vi.fn(),
      onStop: vi.fn(),
    }
    const service = new DeepgramVoiceService({ apiKey: "dev-key" })
    service.setRecordingSink(sink)

    const { ws, recorder } = await startSession(service)
    expect(sink.onStart).toHaveBeenCalledWith({
      mimeType: "audio/webm;codecs=opus",
      model: "nova-3",
    })

    recorder.ondataavailable?.({ data: new Blob(["chunk"]) })
    ws.onmessage?.({ data: finalResult([{ word: "hello", start: 0.1, end: 0.4 }]) })
    service.stopTranscription()

    expect(sink.onAudioChunk).toHaveBeenCalledTimes(2) // the chunk plus the recorder's tail
    expect(sink.onFinalWords).toHaveBeenCalledWith([
      { word: "hello", start: 0.1, end: 0.4, confidence: 0.9 },
    ])
    expect(sink.onStop).toHaveBeenCalledOnce()
    // Audio still reaches Deepgram exactly as before.
    expect(ws.sent.some((data) => data instanceof Blob)).toBe(true)
  })

  it("keeps nothing when no sink is attached", async () => {
    const service = new DeepgramVoiceService({ apiKey: "dev-key" })
    const { ws, recorder } = await startSession(service)
    recorder.ondataavailable?.({ data: new Blob(["chunk"]) })
    ws.onmessage?.({ data: finalResult([{ word: "hello", start: 0.1, end: 0.4 }]) })
    expect(() => service.stopTranscription()).not.toThrow()
  })

  it("does not switch sinks mid-recording", async () => {
    const late: VoiceRecordingSink = {
      onStart: vi.fn(),
      onAudioChunk: vi.fn(),
      onFinalWords: vi.fn(),
      onStop: vi.fn(),
    }
    const service = new DeepgramVoiceService({ apiKey: "dev-key" })
    const { recorder } = await startSession(service)
    service.setRecordingSink(late)
    recorder.ondataavailable?.({ data: new Blob(["chunk"]) })
    expect(late.onAudioChunk).not.toHaveBeenCalled()
  })
})
