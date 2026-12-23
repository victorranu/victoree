import type { FocusSession } from '../apps/focus/types'
import { sendJson } from './client'

export const getSessions = (before: string | null) =>
  sendJson<{ sessions: FocusSession[]; next: string | null }>(
    `/api/focus/sessions${before ? `?before=${encodeURIComponent(before)}` : ''}`,
  )

export const saveSessions = (sessions: FocusSession[]) =>
  sendJson<{ saved: number }>('/api/focus/sessions', { body: { sessions } })
