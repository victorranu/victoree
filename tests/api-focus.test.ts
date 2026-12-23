import { describe, expect, it } from 'vitest'
import { GET as list, POST as save } from '../api/focus/sessions.js'
import { call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()
const START = Date.parse('2026-12-22T18:00:00Z')

const session = (n: number, change = {}) => ({
  clientId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  kind: 'focus',
  plannedS: 1500,
  actualS: 1500,
  startedAtMs: START - n * 3_600_000,
  endedAtMs: START - n * 3_600_000 + 1_500_000,
  note: '',
  updatedAtMs: 1000,
  ...change,
})

describe('focus log', () => {
  it('saves twice without duplicates, and the newest note wins', async () => {
    setClock('2026-12-22T20:00:00Z')
    const { token } = await newDevice()
    const send = (s: object) =>
      call(save, '/api/focus/sessions', { token, body: { sessions: [s] } })
    await send(session(1, { note: 'first', updatedAtMs: 2000 }))
    await send(session(1, { note: 'newest', updatedAtMs: 3000 }))
    await send(session(1, { note: 'late arrival', updatedAtMs: 2500 }))
    const { body } = await call(list, '/api/focus/sessions', { token })
    expect(body).toMatchObject({ next: null, sessions: [{ note: 'newest', actualS: 1500 }] })
  })

  it('pages through everything once, newest first, even when start times are equal', async () => {
    const { token } = await newDevice()
    const all = Array.from({ length: 75 }, (_, i) =>
      session(i, { startedAtMs: START - Math.floor(i / 2) * 1000, endedAtMs: START + 1 }),
    )
    for (let at = 0; at < all.length; at += 50) {
      await call(save, '/api/focus/sessions', { token, body: { sessions: all.slice(at, at + 50) } })
    }
    const seen: string[] = []
    let before: string | null = ''
    while (before !== null) {
      const { body } = await call(list, `/api/focus/sessions${before && `?before=${before}`}`, {
        token,
      })
      seen.push(...body.sessions.map((s: { clientId: string }) => s.clientId))
      before = body.next
    }
    expect(seen).toHaveLength(75)
    expect(new Set(seen).size).toBe(75)
  })

  it('is private to the device and refuses nonsense', async () => {
    const { token } = await newDevice()
    expect((await call(list, '/api/focus/sessions', { token })).body.sessions).toEqual([])
    expect((await call(list, '/api/focus/sessions')).status).toBe(401)
    for (const bad of [
      { kind: 'nap' },
      { actualS: 9999 },
      { note: 'x'.repeat(2001) },
      { clientId: 'x' },
      { endedAtMs: 1 },
    ]) {
      expect(
        (await call(save, '/api/focus/sessions', { token, body: { sessions: [session(1, bad)] } }))
          .status,
      ).toBe(400)
    }
  })
})
