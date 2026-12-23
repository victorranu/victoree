import { describe, expect, it } from 'vitest'
import { focusOnDay, groupByDay, markSaved, mergeSessions } from '../src/apps/focus/log'
import {
  finishTimer,
  formatClock,
  formatMinutes,
  pauseTimer,
  remainingS,
  resumeTimer,
  startTimer,
} from '../src/apps/focus/timer'
import type { LocalSession } from '../src/apps/focus/types'

const T0 = Date.parse('2026-12-22T18:00:00Z')
const MINUTE = 60_000
const timer = startTimer('focus', 25, 'id-1', T0)

describe('focus timer', () => {
  it('is right after the phone sleeps, and ends when time ran out, not when it woke', () => {
    expect(remainingS(timer, T0 + 10 * MINUTE)).toBe(15 * 60)
    expect(finishTimer(timer, T0 + 3 * 60 * MINUTE)).toMatchObject({
      actualS: 1500,
      endedAtMs: T0 + 25 * MINUTE,
    })
  })
  it('does not count pauses', () => {
    const paused = pauseTimer(timer, T0 + 5 * MINUTE)
    expect(remainingS(paused, T0 + 50 * MINUTE)).toBe(20 * 60)
    const resumed = resumeTimer(paused, T0 + 15 * MINUTE)
    expect(remainingS(resumed, T0 + 16 * MINUTE)).toBe(19 * 60)
    expect(finishTimer(resumed, T0 + 99 * MINUTE)).toMatchObject({ endedAtMs: T0 + 35 * MINUTE })
  })
  it('logs an early end, but not a false start', () => {
    expect(finishTimer(timer, T0 + 7 * MINUTE)).toMatchObject({
      actualS: 420,
      endedAtMs: T0 + 7 * MINUTE,
    })
    expect(finishTimer(timer, T0 + 30_000)).toBeNull()
  })
  it('formats time', () => {
    expect([formatClock(1500), formatClock(1499.2), formatClock(5), formatClock(6000)]).toEqual([
      '25:00',
      '25:00',
      '00:05',
      '100:00',
    ])
    expect([formatMinutes(1500), formatMinutes(6000), formatMinutes(7200)]).toEqual([
      '25m',
      '1h 40m',
      '2h',
    ])
  })
})

describe('focus log', () => {
  const entry = (clientId: string, change: Partial<LocalSession> = {}): LocalSession => ({
    clientId,
    kind: 'focus',
    plannedS: 1500,
    actualS: 1500,
    startedAtMs: T0,
    endedAtMs: T0 + 1,
    note: '',
    updatedAtMs: 1,
    isDirty: false,
    ...change,
  })
  it('keeps the newest version of a note, wherever it was written', () => {
    const local = [
      entry('a', { note: 'typed offline', updatedAtMs: 5, isDirty: true }),
      entry('b', { note: 'old', updatedAtMs: 1 }),
    ]
    const merged = mergeSessions(local, [
      entry('a', { note: 'stale', updatedAtMs: 3 }),
      entry('b', { note: 'new', updatedAtMs: 9 }),
      entry('c'),
    ])
    expect(Object.fromEntries(merged.map((s) => [s.clientId, s.note]))).toEqual({
      a: 'typed offline',
      b: 'new',
      c: '',
    })
    expect(merged.find((s) => s.clientId === 'a')!.isDirty).toBe(true)
  })
  it('does not call an edit saved when it changed on the way', () => {
    const sent = entry('a', { updatedAtMs: 5, isDirty: true })
    expect(markSaved([sent], [sent])[0].isDirty).toBe(false)
    expect(markSaved([{ ...sent, updatedAtMs: 6 }], [sent])[0].isDirty).toBe(true)
  })
  it('groups by day and totals only focus time', () => {
    const log = [
      entry('a'),
      entry('b', { kind: 'short', actualS: 300 }),
      entry('c', { startedAtMs: T0 - 48 * 60 * MINUTE }),
    ]
    expect(groupByDay(log).map((d) => [d.sessions.length, d.focusS])).toEqual([
      [2, 1500],
      [1, 1500],
    ])
    expect(focusOnDay(log, T0)).toBe(1500)
  })
})
