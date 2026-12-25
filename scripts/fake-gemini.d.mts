export interface FakeGeminiAnswer {
  text: string
  thought?: string
  finishReason?: string
  blockReason?: string
  status?: number
  delayMs?: number
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FakeGeminiRequest = any
export function startFakeGemini(answer: (request: FakeGeminiRequest) => FakeGeminiAnswer): Promise<{
  url: string
  requests: FakeGeminiRequest[]
  close: () => Promise<void>
}>
