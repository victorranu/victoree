import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { GET as leaderboard } from '../api/_lib/arcade/leaderboard.js'
import { POST as startPlay } from '../api/_lib/arcade/plays.js'
import { POST as submit } from '../api/_lib/arcade/scores.js'
import { GET as summary } from '../api/_lib/arcade/summary.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()

async function play(
  token: string,
  gameId: string,
  score: number,
  tiebreak?: number,
  waitMs = score * 1000 + 3000,
) {
  const { body: ticket } = await call(startPlay, '/api/arcade/plays', { token, body: { gameId } })
  advanceClock(waitMs)
  const body = {
    ...ticket,
    result: { score, tiebreak, durationMs: Math.min(score * 1000, waitMs), clicks: 1 },
  }
  return { ...(await call(submit, '/api/arcade/scores', { token, body })), sent: body }
}
const board = async (game: string, scope: string, token?: string) =>
  (await call(leaderboard, `/api/arcade/leaderboard?game=${game}&scope=${scope}`, { token })).body

beforeEach(async () => {
  setClock('2026-12-23T20:00:00Z')
  for (const table of ['bests', 'scores', 'plays', 'rate_limits'])
    await getDb().execute(`DELETE FROM ${table}`)
})

describe('scores', () => {
  it('keeps one best per device, ranked, for the week and for all time', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    expect((await play(a.token, 'dendrite-dodge', 20)).body).toMatchObject({
      isWeekBest: true,
      week: { rank: 1 },
    })
    expect((await play(b.token, 'dendrite-dodge', 30)).body).toMatchObject({
      week: { rank: 1 },
      allTime: { rank: 1 },
    })
    expect((await play(a.token, 'dendrite-dodge', 10)).body).toMatchObject({
      isWeekBest: false,
      week: { rank: 2, score: 20 },
    })
    const week = await board('dendrite-dodge', 'week', a.token)
    expect(week.rows).toMatchObject([
      { moniker: b.moniker, score: 30, weekKey: 202652, visitCount: 1, isYou: false },
      { moniker: a.moniker, score: 20, isYou: true },
    ])
    expect(week.you).toMatchObject({ rank: 2, score: 20 })
  })

  it('keeps a Heat Sink board without any change to the database', async () => {
    const { token, moniker } = await newDevice()
    expect((await play(token, 'heat-sink', 21.4)).body).toMatchObject({ week: { rank: 1 } })
    expect((await board('heat-sink', 'week')).rows[0]).toMatchObject({ moniker, score: 21.4 })
  })

  it('ranks lower times first, and breaks ties by the smaller offset', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    await play(a.token, 'electrolyte-flow', 25)
    await play(b.token, 'electrolyte-flow', 12)
    expect(
      (await board('electrolyte-flow', 'all')).rows.map((r: { score: number }) => r.score),
    ).toEqual([12, 25])
    await play(a.token, 'fast-charger', 2, 5, 20_000)
    await play(b.token, 'fast-charger', 2, 0.3, 20_000)
    expect((await board('fast-charger', 'week')).rows[0]).toMatchObject({
      moniker: b.moniker,
      tiebreak: 0.3,
    })
  })

  it('empties the weekly board on Sunday, keeps all time, and names last week’s winner', async () => {
    const { token, moniker } = await newDevice()
    await play(token, 'dendrite-dodge', 40)
    setClock('2026-12-27T08:00:01Z')
    expect((await board('dendrite-dodge', 'week')).rows).toEqual([])
    expect((await board('dendrite-dodge', 'all')).rows).toMatchObject([
      { score: 40, weekKey: 202652 },
    ])
    const { body } = await call(summary, '/api/arcade/summary', { token })
    expect(body).toMatchObject({ weekKey: 202701, lastWeekKey: 202652 })
    expect(body.games.find((g: { gameId: string }) => g.gameId === 'dendrite-dodge')).toEqual({
      gameId: 'dendrite-dodge',
      leader: null,
      lastWinner: moniker,
      you: null,
    })
  })
})

describe('forged scores are rejected', () => {
  it('without a device, without a ticket, or with a made-up ticket', async () => {
    const body = { playId: 1, nonce: 'made-up', result: { score: 99, durationMs: 99000 } }
    expect((await call(submit, '/api/arcade/scores', { body })).status).toBe(401)
    const { token } = await newDevice()
    expect(
      (await call(submit, '/api/arcade/scores', { token, body: { result: body.result } })).status,
    ).toBe(400)
    expect((await call(submit, '/api/arcade/scores', { token, body })).status).toBe(409)
  })

  it('too fast, impossible, or for an unknown game', async () => {
    const { token } = await newDevice()
    expect(await play(token, 'dendrite-dodge', 300, undefined, 2000)).toMatchObject({ status: 422 })
    expect(await play(token, 'dendrite-dodge', 5000, undefined, 60_000)).toMatchObject({
      status: 422,
    })
    expect(
      (await call(startPlay, '/api/arcade/plays', { token, body: { gameId: 'constructor' } }))
        .status,
    ).toBe(404)
    expect((await board('dendrite-dodge', 'week')).rows).toEqual([])
  })

  it('sent twice, from another device, or after the ticket expires', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    const first = await play(a.token, 'dendrite-dodge', 10)
    expect(
      (await call(submit, '/api/arcade/scores', { token: a.token, body: first.sent })).status,
    ).toBe(409)
    const { body: ticket } = await call(startPlay, '/api/arcade/plays', {
      token: a.token,
      body: { gameId: 'dendrite-dodge' },
    })
    advanceClock(20_000)
    const body = { ...ticket, result: { score: 10, durationMs: 10_000 } }
    expect((await call(submit, '/api/arcade/scores', { token: b.token, body })).status).toBe(409)
    advanceClock(16 * 60_000)
    expect((await call(submit, '/api/arcade/scores', { token: a.token, body })).status).toBe(409)
  })

  it('more than 30 in ten minutes', async () => {
    const { token } = await newDevice()
    const results = []
    for (let i = 0; i < 31; i += 1)
      results.push((await play(token, 'dendrite-dodge', 1, undefined, 4000)).status)
    expect(results.filter((status) => status === 200)).toHaveLength(30)
    expect(results.at(-1)).toBe(429)
  })
})
