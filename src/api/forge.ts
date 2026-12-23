import type { ForgeEvent, ForgeGame, ForgeGameSummary } from '../../shared/forge'
import { ApiError, send, sendJson } from './client'

export const getForge = (signal?: AbortSignal) =>
  sendJson<{ recent: ForgeGameSummary[]; left: number; perDay: number }>('/api/forge', { signal })

export const getForgeGame = (publicId: string, signal?: AbortSignal) =>
  sendJson<ForgeGame>(`/api/forge/${encodeURIComponent(publicId)}`, { signal })

/**
 * Builds a game and reports each step as it happens.
 * @returns the new game's public id
 */
export async function buildGame(
  prompt: string,
  onEvent: (event: ForgeEvent) => void,
): Promise<string> {
  const response = await send('/api/forge', { body: { prompt } })
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done)
      throw new ApiError(
        0,
        'cut_off',
        'The connection dropped before the game was ready. Please try again.',
      )
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      const event = JSON.parse(line) as ForgeEvent
      if (event.type === 'done') return event.publicId
      if (event.type === 'failed') throw new ApiError(422, 'failed', event.message)
      onEvent(event)
    }
  }
}
