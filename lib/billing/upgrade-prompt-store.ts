import { create } from "zustand"

/**
 * The one "go Pro" popup. Any surface that hits a limit Pro lifts opens it from here instead of
 * building its own: it is mounted once in the root layout (components/billing/UpgradeDialog).
 * Whether a limit is one Pro lifts is decided in lib/interview/refusal-copy.ts, not here.
 */
export type UpgradePromptSource = "chat-limit"

export interface UpgradePromptRequest {
  /** Where it was opened, for conversion analytics. */
  source: UpgradePromptSource
  /** The refusal code that caused it, when there was one. */
  code?: string
  title: string
  description: string
}

interface UpgradePromptState {
  request: UpgradePromptRequest | null
  open: (request: UpgradePromptRequest) => void
  close: () => void
}

export const useUpgradePrompt = create<UpgradePromptState>()((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null }),
}))

export function openUpgradePrompt(request: UpgradePromptRequest): void {
  useUpgradePrompt.getState().open(request)
}
