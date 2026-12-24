import { describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { POST as visit } from '../api/visit.js'
import { NEIGHBORHOODS } from '../shared/neighborhoods.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()
const MINUTE = 60_000

describe('visits and names', () => {
  it('names a new device, then recognizes it by cookie or by its own copy', async () => {
    setClock('2026-12-22T20:00:00Z')
    const first = await call(visit, '/api/visit', { body: { path: '/' } })
    expect(first.body).toMatchObject({
      isNew: true,
      visitCount: 1,
      weekVisits: 1,
      week: { weekKey: 202652 },
    })
    expect(NEIGHBORHOODS).toContain(first.body.moniker)
    expect(first.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Lax/)

    const { token, moniker } = first.body
    const byCookie = await call(visit, '/api/visit', { token, body: { path: '/' } })
    const byHeader = await call(visit, '/api/visit', {
      body: { path: '/' },
      headers: { 'x-vr-device': token },
    })
    for (const { body } of [byCookie, byHeader])
      expect(body).toMatchObject({ isNew: false, moniker, visitCount: 1 })
  })

  it('counts a visit after 30 quiet minutes, and starts the weekly count over on Sunday', async () => {
    setClock('2026-12-26T20:00:00Z')
    const { token } = await newDevice()
    const come = async () => (await call(visit, '/api/visit', { token, body: { path: '/' } })).body
    advanceClock(29 * MINUTE)
    expect(await come()).toMatchObject({ visitCount: 1, weekVisits: 1 })
    advanceClock(31 * MINUTE)
    expect(await come()).toMatchObject({ visitCount: 2, weekVisits: 2 })
    setClock('2026-12-27T08:00:01Z')
    expect(await come()).toMatchObject({ visitCount: 3, weekVisits: 1, week: { weekKey: 202701 } })
  })

  it('stores only a hash of the token, and marks the cookie Secure over https', async () => {
    const { body, headers } = await call(visit, '/api/visit', {
      body: { path: '/' },
      headers: { 'x-forwarded-proto': 'https' },
    })
    expect(headers.get('set-cookie')).toMatch(/; Secure/)
    const { rows } = await getDb().execute('SELECT token_hash FROM devices')
    expect(rows.every((row) => row.token_hash !== body.token)).toBe(true)
  })

  it('gives 60 people clean names before numbering, even when they arrive together', async () => {
    const people = await Promise.all(Array.from({ length: 70 }, (_, i) => newDevice(`10.1.0.${i}`)))
    expect(new Set(people.map((p) => p.moniker)).size).toBe(70)
  })

  it('limits new names from one network, and refuses other formats', async () => {
    const many = await Promise.all(
      Array.from({ length: 32 }, () =>
        call(visit, '/api/visit', {
          body: { path: '/' },
          headers: { 'x-forwarded-for': '9.9.9.9' },
        }),
      ),
    )
    expect(many.filter((r) => r.status === 429)).toHaveLength(2)
    const form = await visit(
      new Request('http://localhost/api/visit', { method: 'POST', body: 'path=/' }),
    )
    expect(form.status).toBe(415)
  })
})
