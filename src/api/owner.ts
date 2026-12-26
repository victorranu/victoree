import { sendJson } from './client'

export interface OwnerOverview {
  browsers: {
    id: number
    label: string
    linkedAtMs: number
    lastSeenAtMs: number
    isThisOne: boolean
  }[]
  games: {
    publicId: string
    title: string
    isHidden: boolean
    maker: string | null
    /** Null when Victor made it. */
    makerId: number | null
    isMakerBlocked: boolean
  }[]
  comments: {
    id: number
    gameId: string
    madeTitle: string | null
    body: string
    createdAtMs: number
    moniker: string
    /** Null when Victor wrote it. */
    authorId: number | null
    isAuthorBlocked: boolean
    reports: number
    isHidden: boolean
    needsReview: boolean
  }[]
  areCommentsOn: boolean
  blocked: { id: number; moniker: string }[]
}

export type OwnerAction =
  | { action: 'unlink' | 'block' | 'unblock' | 'deleteComment' | 'keepComment'; id: number }
  | { action: 'commentsOn' | 'commentsOff' }
  | { action: 'hideGame' | 'showGame'; publicId: string }

export const getOwnerOverview = () => sendJson<OwnerOverview>('/api/owner')

export const doAsOwner = (action: OwnerAction) =>
  sendJson<{ isDone: boolean }>('/api/owner', { body: action })

export const linkThisBrowser = (code: string) =>
  sendJson<{ isLinked: boolean }>('/api/owner/link', { body: { code } })
