import type { FocusSession, LocalSession } from './types'

/** Pure rules for the log: order, days, and what wins when two copies differ. */

export function newestFirst(a: FocusSession, b: FocusSession): number {
  return b.startedAtMs - a.startedAtMs || (a.clientId < b.clientId ? 1 : -1)
}

/** Adds the server's copies. A local version that is newer, or not sent yet, is kept. */
export function mergeSessions(
  local: readonly LocalSession[],
  server: readonly FocusSession[],
): LocalSession[] {
  const byId = new Map(local.map((session) => [session.clientId, session]))
  for (const session of server) {
    const mine = byId.get(session.clientId)
    if (!mine || session.updatedAtMs > mine.updatedAtMs)
      byId.set(session.clientId, { ...session, isDirty: false })
  }
  return [...byId.values()].sort(newestFirst)
}

/** Marks what was sent as saved, unless it was edited again while it was on its way. */
export function markSaved(
  local: readonly LocalSession[],
  sent: readonly FocusSession[],
): LocalSession[] {
  const sentVersions = new Map(sent.map((session) => [session.clientId, session.updatedAtMs]))
  return local.map((session) =>
    session.isDirty && sentVersions.get(session.clientId) === session.updatedAtMs
      ? { ...session, isDirty: false }
      : session,
  )
}

const dayKey = (ms: number) => new Date(ms).toDateString()

export interface LogDay {
  key: string
  startedAtMs: number
  focusS: number
  sessions: LocalSession[]
}

/** Groups by calendar day where the person is. */
export function groupByDay(sessions: readonly LocalSession[]): LogDay[] {
  const days: LogDay[] = []
  for (const session of sessions) {
    const key = dayKey(session.startedAtMs)
    if (days.at(-1)?.key !== key)
      days.push({ key, startedAtMs: session.startedAtMs, focusS: 0, sessions: [] })
    const day = days.at(-1)!
    day.sessions.push(session)
    if (session.kind === 'focus') day.focusS += session.actualS
  }
  return days
}

export function focusOnDay(sessions: readonly LocalSession[], nowMs: number): number {
  const today = dayKey(nowMs)
  return sessions
    .filter((session) => session.kind === 'focus' && dayKey(session.startedAtMs) === today)
    .reduce((total, session) => total + session.actualS, 0)
}
