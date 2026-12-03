/** One word from a Deepgram final result. Times are seconds from the start of the stream. */
export interface DeepgramWord {
  word: string
  start: number
  end: number
  confidence: number
  punctuated_word?: string
}

/**
 * Optional observer of a voice session's raw audio and word timings.
 *
 * The voice service only forwards what it already has; whether anything is kept,
 * and under what consent, is decided by the sink's owner (lib/voice-data). With no
 * sink attached, nothing changes: audio still goes only to Deepgram.
 */
export interface VoiceRecordingSink {
  onStart(info: { mimeType: string; model: string }): void
  /** Every chunk the recorder produces, in order. Concatenated, they form one audio file. */
  onAudioChunk(chunk: Blob): void
  onFinalWords(words: DeepgramWord[]): void
  /** The recorder has stopped and delivered its last chunk. */
  onStop(): void
}
