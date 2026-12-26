import type { GameResult } from '../apps/arcade/games/types'
import { sendJson } from './client'

export interface BoardRow {
  moniker: string
  visitCount: number
  weekKey: number
  score: number
  tiebreak: number | null
  isYou: boolean
}
export interface Standing {
  rank: number
  score: number
  tiebreak: number | null
}
export interface Board {
  weekKey: number
  rows: BoardRow[]
  you: Standing | null
}
export interface Ticket {
  playId: number
  nonce: string
}
export interface SavedScore {
  /** Names this run in a shared link. */
  playId: number
  isWeekBest: boolean
  week: Standing
  allTime: Standing
}
export interface ArcadeSummary {
  weekKey: number
  lastWeekKey: number
  games: {
    gameId: string
    leader: BoardRow | null
    lastWinner: string | null
    you: Standing | null
  }[]
}

export const startPlay = (gameId: string) =>
  sendJson<Ticket>('/api/arcade/plays', { body: { gameId } })

export const submitScore = (ticket: Ticket, result: GameResult) =>
  sendJson<SavedScore>('/api/arcade/scores', { body: { ...ticket, result } })

export const getBoard = (gameId: string, scope: 'week' | 'all', signal?: AbortSignal) =>
  sendJson<Board>(`/api/arcade/leaderboard?game=${encodeURIComponent(gameId)}&scope=${scope}`, {
    signal,
  })

export const getArcadeSummary = (signal?: AbortSignal) =>
  sendJson<ArcadeSummary>('/api/arcade/summary', { signal })
