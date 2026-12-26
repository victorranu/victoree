import { sendJson } from './client'

export interface Social {
  likes: number
  isLiked: boolean
}

export const getSocial = (gameId: string, signal?: AbortSignal) =>
  sendJson<Social>(`/api/arcade/social?game=${encodeURIComponent(gameId)}`, { signal })

export const setLiked = (gameId: string, isLiked: boolean) =>
  sendJson<Social>('/api/arcade/like', { body: { gameId, isLiked } })
