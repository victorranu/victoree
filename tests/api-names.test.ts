import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { GET as leaderboard } from '../api/_lib/arcade/leaderboard.js'
import { POST as startPlay } from '../api/_lib/arcade/plays.js'
import { POST as submit } from '../api/_lib/arcade/scores.js'
import { GET as sessions, POST as saveSessions } from '../api/focus/sessions.js'
import { POST as startFocus } from '../api/focus/start.js'
import { POST as visit } from '../api/visit.js'
import { NEIGHBORHOODS, OWNER_NEIGHBORHOOD } from '../shared/neighborhoods.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const db = () => getDb()
const come = async (token: string) =>
  (await call(visit, '/api/visit', { token, body: { path: '/' } })).body
/** Names are taken back when the next person needs one, so someone new has to arrive. */
const someoneArrives = () => newDevice('10.9.9.9')
const nameInDb = async (moniker: string) =>
  (
    await db().execute({
      sql: 'SELECT id, name_state FROM devices WHERE moniker = ?',
      args: [moniker],
    })
  ).rows[0]
async function play(token: string, seconds: number) {
  const ticket = (
    await call(startPlay, '/api/arcade/plays', { token, body: { gameId: 'dendrite-dodge' } })
  ).body
  advanceClock(seconds * 1000)
  return () =>
    call(submit, '/api/arcade/scores', {
      token,
      body: { ...ticket, result: { score: 5, durationMs: 5000 } },
    })
}
const focusSession = (kind: string, endedAtMs: number) => ({
  clientId: crypto.randomUUID(),
  kind,
  plannedS: 1500,
  actualS: 1500,
  startedAtMs: endedAtMs - 1_500_000,
  endedAtMs,
  note: '',
  updatedAtMs: endedAtMs,
})
const saveFocus = (token: string, kind: string) =>
  call(saveSessions, '/api/focus/sessions', {
    token,
    body: { sessions: [focusSession(kind, Date.now())] },
  })

beforeEach(async () => {
  setClock('2026-12-22T18:00:00Z') // 10 am Pacific
  await db().execute('DELETE FROM rate_limits')
})

describe('a name on hold', () => {
  it('goes back in the pot after 30 quiet minutes, and not before', async () => {
    const { token, moniker } = await newDevice()
    expect((await come(token)).isNameKept).toBe(false)
    advanceClock(30 * MINUTE)
    await someoneArrives()
    expect((await nameInDb(moniker)).name_state).toBe('held')
    advanceClock(MINUTE)
    await someoneArrives()
    expect(await nameInDb(moniker)).toBeUndefined()
  })

  it('lasts as long as they keep using the site', async () => {
    const { token, moniker } = await newDevice()
    for (let i = 0; i < 6; i += 1) {
      advanceClock(20 * MINUTE)
      await someoneArrives()
      expect((await come(token)).moniker).toBe(moniker)
    }
  })

  it('comes back to the same person if it is still free, otherwise they get a new one', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    advanceClock(31 * MINUTE)
    await someoneArrives()
    const next = await newDevice()
    await db().execute({
      sql: 'UPDATE devices SET moniker = ? WHERE moniker = ?',
      args: [b.moniker, next.moniker],
    })
    expect((await come(a.token)).moniker).toBe(a.moniker)
    const renamed = (await come(b.token)).moniker
    expect(renamed).not.toBe(b.moniker)
    expect(renamed).not.toMatch(/~/)
  })

  it('does not count starting a game or looking around as earning it', async () => {
    const { token, moniker } = await newDevice()
    await play(token, 1)
    await call(leaderboard, '/api/arcade/leaderboard?game=dendrite-dodge&scope=week', { token })
    await saveFocus(token, 'short')
    expect((await come(token)).isNameKept).toBe(false)
    advanceClock(3 * 60 * MINUTE)
    await someoneArrives()
    expect(await nameInDb(moniker)).toBeUndefined()
  })
})

describe('earning a name', () => {
  it('happens with an accepted score, for good, and not with a refused one', async () => {
    const good = await newDevice()
    expect((await (await play(good.token, 12))()).status).toBe(200)
    const cheat = await newDevice()
    const ticket = (
      await call(startPlay, '/api/arcade/plays', {
        token: cheat.token,
        body: { gameId: 'dendrite-dodge' },
      })
    ).body
    const refused = await call(submit, '/api/arcade/scores', {
      token: cheat.token,
      body: { ...ticket, result: { score: 500, durationMs: 500_000 } },
    })
    expect(refused.status).toBe(422)
    advanceClock(400 * DAY)
    await someoneArrives()
    expect((await nameInDb(good.moniker)).name_state).toBe('earned')
    expect(await nameInDb(cheat.moniker)).toBeUndefined()
  })

  it('happens with a finished Focus session, but not with a break', async () => {
    const [worker, rester] = [await newDevice(), await newDevice()]
    await saveFocus(worker.token, 'focus')
    await saveFocus(rester.token, 'long')
    advanceClock(100 * DAY)
    await someoneArrives()
    expect((await nameInDb(worker.moniker)).name_state).toBe('earned')
    expect(await nameInDb(rester.moniker)).toBeUndefined()
  })

  it('happens by coming back on another Pacific day, until 90 days without a visit', async () => {
    const { token, moniker } = await newDevice()
    advanceClock(5 * 60 * MINUTE)
    expect((await come(token)).isNameKept).toBe(false) // same day
    setClock('2026-12-23T07:59:00Z') // 11:59 pm, still the same Pacific day
    expect((await come(token)).isNameKept).toBe(false)
    setClock('2026-12-23T08:05:00Z') // they stayed up past midnight, which is not coming back
    expect((await come(token)).isNameKept).toBe(false)
    setClock('2026-12-23T17:00:00Z')
    expect(await come(token)).toMatchObject({ moniker, isNameKept: true })
    advanceClock(90 * DAY)
    await someoneArrives()
    expect((await nameInDb(moniker)).name_state).toBe('returned')
    advanceClock(MINUTE)
    await someoneArrives()
    expect(await nameInDb(moniker)).toBeUndefined()
  })

  it('counts a return even when the hold ended in between', async () => {
    const { token, moniker } = await newDevice()
    advanceClock(DAY)
    await someoneArrives()
    expect(await nameInDb(moniker)).toBeUndefined()
    expect(await come(token)).toMatchObject({ moniker, isNameKept: true })
  })
})

describe('in the middle of something', () => {
  it('a game keeps the name until its last chance to send a score', async () => {
    const { token, moniker } = await newDevice()
    const send = await play(token, 14 * 60)
    advanceClock(30_000)
    await someoneArrives()
    expect((await send()).status).toBe(200)
    expect((await nameInDb(moniker)).name_state).toBe('earned')
  })

  it('a 3-hour Focus timer keeps the name while the phone sleeps', async () => {
    const { token, moniker } = await newDevice()
    await call(startFocus, '/api/focus/start', { token, body: { remainingS: 3 * 3600 } })
    advanceClock(3 * 60 * MINUTE + 29 * MINUTE)
    await someoneArrives()
    expect((await nameInDb(moniker)).name_state).toBe('held')
    await saveFocus(token, 'focus')
    expect(await come(token)).toMatchObject({ moniker, isNameKept: true })
  })

  it('a made-up timer cannot hold a name forever', async () => {
    const { token, moniker } = await newDevice()
    await call(startFocus, '/api/focus/start', { token, body: { remainingS: 1e12 } })
    advanceClock(5 * 60 * MINUTE)
    await someoneArrives()
    expect(await nameInDb(moniker)).toBeUndefined()
  })

  it('a score that arrives just as the hold ends never shares or loses a name', async () => {
    const people = await Promise.all(Array.from({ length: 8 }, () => newDevice()))
    // Only names already on hold are left, so newcomers must take the ones that are ending.
    const sends = await Promise.all(people.map((p) => play(p.token, 10)))
    advanceClock(20_000)
    const nowS = Math.floor(Date.now() / 1000)
    await db().execute({
      sql: "UPDATE devices SET held_until = ? WHERE name_state = 'held'",
      args: [nowS - 1],
    })
    const results = await Promise.all([
      ...sends.map((send) => send()),
      ...Array.from({ length: 8 }, (_, i) => newDevice(`10.3.0.${i}`)),
    ])
    expect(results).toHaveLength(16)
    const { rows } = await db().execute('SELECT moniker, name_state FROM devices')
    expect(new Set(rows.map((row) => row.moniker)).size).toBe(rows.length)
    const board = await call(leaderboard, '/api/arcade/leaderboard?game=dendrite-dodge&scope=week')
    expect(board.body.rows.every((row: { moniker: string }) => !row.moniker.includes('~'))).toBe(
      true,
    )
  })
})

/** Everyone else's name is taken for good, so the next newcomer has only these to choose from. */
async function takeEveryNameBut(...free: string[]) {
  const nowS = Math.floor(Date.now() / 1000)
  const { rows } = await db().execute('SELECT moniker FROM devices')
  const skip = new Set([...rows.map((row) => String(row.moniker)), ...free, OWNER_NEIGHBORHOOD])
  await db().batch(
    NEIGHBORHOODS.filter((name) => !skip.has(name)).map((name) => ({
      sql: `INSERT INTO devices (token_hash, moniker, moniker_base, first_week_key, created_at, last_seen_at)
            VALUES (?, ?, ?, 202652, ?, ?)`,
      args: [crypto.randomUUID(), name, name, nowS, nowS],
    })),
    'write',
  )
}

describe('when names run short', () => {
  beforeEach(() =>
    db().execute("UPDATE devices SET name_state = 'earned' WHERE name_state <> 'free'"),
  )

  it('two people at once never get the same last name', async () => {
    const { moniker: last } = await newDevice()
    await takeEveryNameBut(last)
    await db().execute({
      sql: "UPDATE devices SET name_state = 'free', moniker = '~' || id WHERE moniker = ?",
      args: [last],
    })
    const names = (await Promise.all([newDevice('10.4.0.1'), newDevice('10.4.0.2')])).map(
      (person) => person.moniker,
    )
    expect(new Set(names).size).toBe(2)
    expect(names).toContain(last)
    expect(names).not.toContain(OWNER_NEIGHBORHOOD)
  })

  it('the same browser asking twice at once gets one name', async () => {
    const { token } = await newDevice()
    advanceClock(31 * MINUTE)
    await someoneArrives()
    const answers = await Promise.all([come(token), come(token), come(token)])
    expect(new Set(answers.map((answer) => answer.moniker)).size).toBe(1)
  })

  it('a freed name carries nothing over, and its last person gets another', async () => {
    await db().execute("UPDATE devices SET name_state = 'free', moniker = '~' || id")
    const first = await newDevice()
    await takeEveryNameBut()
    await play(first.token, 1)
    await saveFocus(first.token, 'short')
    advanceClock(50 * MINUTE)
    // Every other name is in use, so theirs is the only one left.
    const next = await someoneArrives()
    expect(next.moniker).toBe(first.moniker)
    expect(await come(next.token)).toMatchObject({ visitCount: 1, weekVisits: 1 })
    const log = await call(sessions, '/api/focus/sessions', { token: next.token })
    expect(log.body.sessions).toEqual([])
    expect((await come(first.token)).moniker).not.toBe(first.moniker)
  })
})
