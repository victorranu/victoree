import type { GameComment } from '../../shared/comments'
import { sendJson } from './client'

export interface Social {
  likes: number
  isLiked: boolean
  comments: number
  areCommentsOn: boolean
}

export const getSocial = (gameId: string, signal?: AbortSignal) =>
  sendJson<Social>(`/api/arcade/social?game=${encodeURIComponent(gameId)}`, { signal })

export const setLiked = (gameId: string, isLiked: boolean) =>
  sendJson<Social>('/api/arcade/like', { body: { gameId, isLiked } })

export const getComments = (gameId: string, before: number | null, signal?: AbortSignal) =>
  sendJson<{ comments: GameComment[]; hasMore: boolean }>(
    `/api/arcade/comments?game=${encodeURIComponent(gameId)}${before === null ? '' : `&before=${before}`}`,
    { signal },
  )

export const postComment = (gameId: string, body: string) =>
  sendJson<GameComment>('/api/arcade/comments', { body: { gameId, body } })

export const actOnComment = (action: 'delete' | 'report', id: number) =>
  sendJson<{ isDone: boolean }>('/api/arcade/comment-action', { body: { action, id } })
