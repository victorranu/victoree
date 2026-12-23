import { useCallback, useRef, useState } from 'react'
import { startPlay, submitScore, type SavedScore, type Ticket } from '../../api/arcade'
import { ApiError } from '../../api/client'
import type { GameResult } from './games/types'

export type RunState =
  | { status: 'playing' }
  | { status: 'saving'; result: GameResult }
  | { status: 'saved'; result: GameResult; saved: SavedScore }
  | { status: 'unsaved'; result: GameResult; reason: string }

/**
 * One run from first touch to the leaderboard. The first touch starts the server's clock, and the
 * finished score is sent with the ticket it gave out.
 */
export function useRun(gameId: string) {
  const [state, setState] = useState<RunState>({ status: 'playing' })
  const ticket = useRef<Promise<Ticket> | null>(null)

  const begin = useCallback(() => {
    if (ticket.current) return
    const pending = startPlay(gameId)
    pending.catch(() => {}) // finish() reports it, once there is a score to talk about
    ticket.current = pending
  }, [gameId])

  const finish = useCallback(async (result: GameResult) => {
    const pending = ticket.current
    setState({ status: 'saving', result })
    try {
      if (!pending)
        throw new ApiError(0, 'no_ticket', 'This run was not tracked, so it was not saved.')
      const saved = await submitScore(await pending, result)
      if (ticket.current === pending) setState({ status: 'saved', result, saved })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      const reason =
        error.code === 'offline' ? 'You are offline, so this one was not saved.' : error.message
      if (ticket.current === pending) setState({ status: 'unsaved', result, reason })
    }
  }, [])

  const again = useCallback(() => {
    ticket.current = null
    setState({ status: 'playing' })
  }, [])

  return { state, begin, finish, again }
}
