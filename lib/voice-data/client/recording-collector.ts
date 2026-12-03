import type { DeepgramWord, VoiceRecordingSink } from "@/lib/voice/recording-sink"
import type { WordTiming } from "../recording-schema"

export interface CollectedRecording {
  audio: Blob
  mimeType: string
  model: string
  durationMs: number
  words: WordTiming[]
  transcript: string
}

/**
 * Buffers one recording's audio chunks and word timings in memory, then hands the
 * finished recording to `onComplete`. Recordings with no recognised words are
 * dropped: there is nothing to align, and silence is not worth keeping.
 */
export class RecordingCollector implements VoiceRecordingSink {
  private chunks: Blob[] = []
  private words: WordTiming[] = []
  private mimeType = ""
  private model = ""
  private startedAt = 0

  constructor(
    private readonly onComplete: (recording: CollectedRecording) => void,
    private readonly now: () => number = Date.now
  ) {}

  onStart(info: { mimeType: string; model: string }): void {
    this.chunks = []
    this.words = []
    this.mimeType = info.mimeType
    this.model = info.model
    this.startedAt = this.now()
  }

  onAudioChunk(chunk: Blob): void {
    this.chunks.push(chunk)
  }

  onFinalWords(words: DeepgramWord[]): void {
    for (const word of words) {
      this.words.push({
        word: word.word,
        punctuatedWord: word.punctuated_word,
        start: word.start,
        end: word.end,
        confidence: word.confidence,
      })
    }
  }

  onStop(): void {
    const chunks = this.chunks
    const words = this.words
    this.chunks = []
    this.words = []
    if (chunks.length === 0 || words.length === 0) return

    this.onComplete({
      audio: new Blob(chunks, { type: this.mimeType }),
      mimeType: this.mimeType,
      model: this.model,
      durationMs: Math.max(1, this.now() - this.startedAt),
      words,
      transcript: words.map((w) => w.punctuatedWord ?? w.word).join(" "),
    })
  }
}
