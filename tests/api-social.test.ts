import { createHash, randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { POST as actOn } from '../api/_lib/arcade/comment-action.js'
import { GET as list, POST as post } from '../api/_lib/arcade/comments.js'
import { POST as like } from '../api/_lib/arcade/like.js'
import { GET as social } from '../api/_lib/arcade/social.js'
import { GET as overview, POST as act } from '../api/owner/index.js'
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
  await db().batch(
    [
      'DELETE FROM rate_limits',
      'DELETE FROM likes',
      'DELETE FROM comment_reports',
      'DELETE FROM comments',
    ],
    'write',
  )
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

describe('comments', () => {
  const say = (token: string, body: string, gameId = GAME) =>
    call(post, '/api/arcade/comments', { token, body: { gameId, body } })
  const read = async (token?: string, gameId = GAME) =>
    (await call(list, `/api/arcade/comments?game=${gameId}`, { token })).body
  const bodies = async (gameId = GAME) =>
    (await read(undefined, gameId)).comments.map((comment: { body: string }) => comment.body)
  const report = (token: string, id: number) =>
    call(actOn, '/api/arcade/comment-action', { token, body: { action: 'report', id } })
  const remove = (token: string, id: number) =>
    call(actOn, '/api/arcade/comment-action', { token, body: { action: 'delete', id } })

  it('show right away under the person’s name, on arcade and made games, and earn the name', async () => {
    const writer = await newDevice()
    for (const game of [GAME, MADE]) {
      expect((await say(writer.token, `  <b>hi</b>\n from ${game}`, game)).status).toBe(200)
      expect((await read(writer.token, game)).comments).toMatchObject([
        { moniker: writer.moniker, body: `<b>hi</b> from ${game}`, isYours: true },
      ])
      expect((await look(undefined, game)).comments).toBe(1)
    }
    expect((await read()).comments[0].isYours).toBe(false)
    const { rows } = await db().execute({
      sql: 'SELECT name_state FROM devices WHERE moniker = ?',
      args: [writer.moniker],
    })
    expect(rows[0].name_state).toBe('earned')
  })

  it('are refused by the server too when they hold a link, and do not earn a name', async () => {
    const { token } = await newDevice()
    const answer = await say(token, 'see example.com')
    expect([answer.status, answer.body.error]).toEqual([422, expect.stringMatching(/Links/)])
    expect((await say(token, 'x'.repeat(201))).status).toBe(422)
    expect((await say(token, 'hi', 'no-such-game')).status).toBe(404)
    const come = await call(visit, '/api/visit', { token, body: { path: '/' } })
    expect(come.body.isNameKept).toBe(false)
    expect(await bodies()).toEqual([])
  })

  it('have a limit on how fast one person can post', async () => {
    const { token } = await newDevice()
    const answers = []
    for (let i = 0; i < 6; i += 1) answers.push((await say(token, `comment ${i}`)).status)
    expect(answers).toEqual([200, 200, 200, 200, 200, 429])
    advanceClock(10 * 60_000)
    expect((await say(token, 'later')).status).toBe(200)
  })

  it('can be deleted by the person who wrote them and by the owner, and the words are erased', async () => {
    const [mine, writer, other] = [await newOwner(), await newDevice(), await newDevice()]
    const { id } = (await say(writer.token, 'secret words')).body
    expect((await remove(other.token, id)).status).toBe(404)
    expect((await remove(writer.token, id)).status).toBe(200)
    const { rows } = await db().execute('SELECT body FROM comments')
    expect(JSON.stringify(rows)).not.toContain('secret')
    const second = (await say(writer.token, 'again')).body
    await asOwner(mine.token, { action: 'deleteComment', id: second.id })
    expect(await bodies()).toEqual([])
  })

  it('hide after reports from two different people, until the owner keeps them for good', async () => {
    const [mine, writer] = [await newOwner(), await newDevice()]
    const [a, b, c, d] = await Promise.all(
      Array.from({ length: 4 }, (_, i) => newDevice(`10.7.0.${i}`)),
    )
    const { id } = (await say(writer.token, 'borderline')).body
    expect((await report(writer.token, id)).status).toBe(400)
    await Promise.all([report(a.token, id), report(a.token, id), report(a.token, id)])
    expect(await bodies()).toEqual(['borderline'])
    await report(b.token, id)
    expect(await bodies()).toEqual([])
    expect((await look()).comments).toBe(0)

    const seen = (await call(overview, '/api/owner', { token: mine.token })).body.comments[0]
    expect(seen).toMatchObject({ id, reports: 2, isHidden: true, needsReview: true })
    await asOwner(mine.token, { action: 'keepComment', id })
    expect(await bodies()).toEqual(['borderline'])
    await report(c.token, id)
    await report(d.token, id)
    expect(await bodies()).toEqual(['borderline'])
  })

  it('count two reports from the owner’s linked browsers as one person', async () => {
    const [phone, laptop, writer] = [await newDevice(), await newDevice(), await newDevice()]
    const { id } = (await say(writer.token, 'fine really')).body
    await report(phone.token, id)
    await linkOwner(phone.token)
    await linkOwner(laptop.token)
    await report(laptop.token, id)
    expect(await bodies()).toEqual(['fine really'])
  })

  it('are closed to blocked people, who can still delete their own', async () => {
    const [mine, writer, friend] = [await newOwner(), await newDevice(), await newDevice()]
    const { id } = (await say(writer.token, 'mean')).body
    const other = (await say(friend.token, 'kind')).body
    await asOwner(mine.token, { action: 'block', id: await idOf(writer.moniker) })
    for (const answer of [
      await say(writer.token, 'more'),
      await report(writer.token, other.id),
      await setLike(writer.token, true),
    ])
      expect([answer.status, answer.body.code]).toEqual([403, 'blocked'])
    expect((await remove(writer.token, id)).status).toBe(200)
  })

  it('can be turned off everywhere, and come back as they were', async () => {
    const [mine, writer] = [await newOwner(), await newDevice()]
    await say(writer.token, 'still here')
    await asOwner(mine.token, { action: 'commentsOff' })
    expect(await look()).toMatchObject({ comments: 0, areCommentsOn: false })
    expect((await call(list, `/api/arcade/comments?game=${GAME}`)).status).toBe(403)
    expect((await say(writer.token, 'hello?')).body.code).toBe('comments_off')
    await asOwner(mine.token, { action: 'commentsOn' })
    expect(await bodies()).toEqual(['still here'])
  })

  it('refuse every owner action from a visitor', async () => {
    const writer = await newDevice()
    const { id } = (await say(writer.token, 'mine')).body
    const { token } = await newDevice()
    for (const action of ['deleteComment', 'keepComment', 'commentsOff', 'commentsOn'])
      expect((await asOwner(token, { action, id })).status).toBe(403)
    expect(await bodies()).toEqual(['mine'])
    expect((await look()).areCommentsOn).toBe(true)
  })

  it('load in pages, newest first', async () => {
    const id = await idOf((await newDevice()).moniker)
    await db().batch(
      Array.from({ length: 35 }, (_, i) => ({
        sql: 'INSERT INTO comments (game_id, device_id, body, created_at) VALUES (?, ?, ?, 1)',
        args: [GAME, id, `n${i}`],
      })),
      'write',
    )
    const first = await read()
    expect([first.comments.length, first.hasMore, first.comments[0].body]).toEqual([
      30,
      true,
      'n34',
    ])
    const next = await call(
      list,
      `/api/arcade/comments?game=${GAME}&before=${first.comments.at(-1).id}`,
    )
    expect([next.body.comments.length, next.body.hasMore]).toEqual([5, false])
  })
})
