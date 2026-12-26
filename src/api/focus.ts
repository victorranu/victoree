import type { FocusSession } from '../apps/focus/types'
import { sendJson } from './client'

export const getSessions = (before: string | null) =>
  sendJson<{ sessions: FocusSession[]; next: string | null }>(
    `/api/focus/sessions${before ? `?before=${encodeURIComponent(before)}` : ''}`,
  )

/** Keeps this visitor's name while a timer runs, even if the phone sleeps. */
export const holdNameForTimer = (remainingS: number) =>
  sendJson<{ isHeld: boolean }>('/api/focus/start', { body: { remainingS } })

export const saveSessions = (sessions: FocusSession[]) =>
  sendJson<{ saved: number }>('/api/focus/sessions', { body: { sessions } })
