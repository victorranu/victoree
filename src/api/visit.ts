import type { WeekInfo } from '../../shared/week'
import { sendJson, storeToken } from './client'

export interface Visit {
  moniker: string
  visitCount: number
  weekVisits: number
  isNew: boolean
  week: WeekInfo
  isAiReady: boolean
}

let current: Promise<Visit> | null = null

async function fetchVisit(): Promise<Visit> {
  const { token, ...visit } = await sendJson<Visit & { token: string }>('/api/visit', {
    body: { path: window.location.pathname.slice(0, 200) || '/' },
  })
  storeToken(token)
  return visit
}

/** One request at a time, so a new device can never be given two names. */
export function recordVisit(): Promise<Visit> {
  current ??= fetchVisit().finally(() => {
    current = null
  })
  return current
}
