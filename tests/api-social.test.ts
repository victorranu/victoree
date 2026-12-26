import { createHash, randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { POST as like } from '../api/arcade/like.js'
import { GET as social } from '../api/arcade/social.js'
import { POST as act } from '../api/owner/index.js'
import { POST as link } from '../api/owner/link.js'
import { POST as visit } from '../api/visit.js'
import { advanceClock, call, newDevice, setClock, useTestDatabase } from './api-helpers.js'

useTestDatabase()
const GAME = 'dendrite-dodge'
const MADE = 'forge:lemon-drop'
const db = () => getDb()

const setLike = (token: string, isLiked: boolean, gameId = GAME) =>
  call(like, '/api/arcade/like', { token, body: { gameId, isLiked } })
const look = async (token?: string, gameId = GAME) =>
  (await call(social, `/api/arcade/social?game=${gameId}`, { token })).body
async function linkOwner(token: string) {
  const code = randomUUID()
  await db().execute({
    sql: 'INSERT INTO owner_links (code_hash, expires_at) VALUES (?, ?)',
    args: [createHash('sha256').update(code).digest('hex'), Math.floor(Date.now() / 1000) + 600],
  })
  expect((await call(link, '/api/owner/link', { token, body: { code } })).status).toBe(200)
}
async function newOwner() {
  const device = await newDevice()
  await linkOwner(device.token)
  return device
}
const idOf = async (moniker: string) =>
  Number(
    (await db().execute({ sql: 'SELECT id FROM devices WHERE moniker = ?', args: [moniker] }))
      .rows[0].id,
  )
const asOwner = (token: string, body: object) => call(act, '/api/owner', { token, body })

beforeEach(async () => {
  setClock('2026-12-22T20:00:00Z')
  await db().batch(['DELETE FROM rate_limits', 'DELETE FROM likes'], 'write')
})

describe('likes', () => {
  it('count one per person on arcade and made games, and a second tap takes it back', async () => {
    const [a, b] = [await newDevice(), await newDevice()]
    for (const game of [GAME, MADE]) {
      expect((await setLike(a.token, true, game)).body).toMatchObject({ likes: 1, isLiked: true })
      expect((await setLike(a.token, true, game)).body.likes).toBe(1)
      expect((await setLike(b.token, true, game)).body.likes).toBe(2)
      expect((await setLike(a.token, false, game)).body).toMatchObject({ likes: 1, isLiked: false })
      expect(await look(b.token, game)).toMatchObject({ likes: 1, isLiked: true })
      expect(await look(undefined, game)).toMatchObject({ likes: 1, isLiked: false })
    }
  })

  it('stay at one when the same person taps many times at once', async () => {
    const { token } = await newDevice()
    await Promise.all(Array.from({ length: 6 }, () => setLike(token, true)))
    expect((await look(token)).likes).toBe(1)
  })

  it('count linked browsers as one person, and move with a browser that is linked', async () => {
    const [phone, laptop] = [await newDevice(), await newDevice()]
    await setLike(phone.token, true)
    await setLike(laptop.token, true)
    await setLike(laptop.token, true, MADE)
    await linkOwner(phone.token)
    await linkOwner(laptop.token)
    expect(await look(phone.token)).toMatchObject({ likes: 1, isLiked: true })
    expect(await look(phone.token, MADE)).toMatchObject({ likes: 1, isLiked: true })
    await setLike(phone.token, false)
    expect(await look(laptop.token)).toMatchObject({ likes: 0, isLiked: false })
  })

  it('do not earn a name, and do not pass to the next person who gets it', async () => {
    const first = await newDevice()
    await setLike(first.token, true)
    const come = async (token: string) =>
      (await call(visit, '/api/visit', { token, body: { path: '/' } })).body
    expect((await come(first.token)).isNameKept).toBe(false)
    advanceClock(31 * 60_000)
    const next = await newDevice()
    await db().execute({
      sql: 'UPDATE devices SET moniker = ? WHERE moniker = ?',
      args: [first.moniker, next.moniker],
    })
    expect((await come(next.token)).moniker).toBe(first.moniker)
    expect((await look(next.token)).isLiked).toBe(false)
  })

  it('are refused for blocked people, strangers, unknown games and too many taps', async () => {
    const [mine, person] = [await newOwner(), await newDevice()]
    const id = await idOf(person.moniker)
    await asOwner(mine.token, { action: 'block', id })
    expect((await setLike(person.token, true)).body.code).toBe('blocked')
    await asOwner(mine.token, { action: 'unblock', id })
    expect((await setLike(person.token, true)).status).toBe(200)
    expect((await setLike(person.token, true, 'no-such-game')).status).toBe(404)
    const stranger = await call(like, '/api/arcade/like', { body: { gameId: GAME, isLiked: true } })
    expect(stranger.status).toBe(401)
    const many = await Promise.all(Array.from({ length: 61 }, () => setLike(person.token, true)))
    expect(many.some((answer) => answer.status === 429)).toBe(true)
  })
})
