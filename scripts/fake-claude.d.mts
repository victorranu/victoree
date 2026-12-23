export interface FakeAnswer {
  text: string
  stopReason?: string
  status?: number
  delayMs?: number
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FakeRequest = any
export function startFakeClaude(answer: (request: FakeRequest) => FakeAnswer): Promise<{
  url: string
  requests: FakeRequest[]
  close: () => Promise<void>
}>
