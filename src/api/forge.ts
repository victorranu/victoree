import type {
  ForgeDraft,
  ForgeEvent,
  ForgeGame,
  ForgeGameSummary,
  MakerInfo,
} from '../../shared/forge'
import { ApiError, send, sendJson } from './client'

export const getForge = (signal?: AbortSignal) =>
  sendJson<{ recent: ForgeGameSummary[]; mine: ForgeGameSummary[]; left: number; perDay: number }>(
    '/api/forge',
    { signal },
  )

export const getForgeGame = (publicId: string, signal?: AbortSignal) =>
  sendJson<ForgeGame & { maker: MakerInfo | null }>(`/api/forge/${encodeURIComponent(publicId)}`, {
    signal,
  })

export const getForgeDraft = (publicId: string, signal?: AbortSignal) =>
  sendJson<ForgeDraft>(`/api/forge/${encodeURIComponent(publicId)}?draft=1`, { signal })

export type MakerAction =
  | { action: 'publish'; draftId: number }
  | { action: 'goBack'; version: number }
  | { action: 'rename'; title: string }
  | { action: 'discard' | 'delete' }

export const doAsMaker = (publicId: string, action: MakerAction) =>
  sendJson<{ isDone: boolean }>(`/api/forge/${encodeURIComponent(publicId)}`, { body: action })

/** Reads a build's progress to its end. Returns the game's public id. */
async function followBuild(
  response: Response,
  onEvent: (event: ForgeEvent) => void,
): Promise<string> {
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

/** Builds a new game and reports each step as it happens. Returns its public id. */
export const buildGame = async (prompt: string, onEvent: (event: ForgeEvent) => void) =>
  followBuild(await send('/api/forge', { body: { prompt } }), onEvent)

/** Makes a private draft with one change, the same way. */
export const editGame = async (
  publicId: string,
  change: string,
  onEvent: (event: ForgeEvent) => void,
) =>
  followBuild(
    await send(`/api/forge/${encodeURIComponent(publicId)}`, { body: { action: 'edit', change } }),
    onEvent,
  )
