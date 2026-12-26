import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient } from '@libsql/client'
import { afterAll, describe, expect, it } from 'vitest'
import { getDb } from '../api/_lib/db.js'
import { migrate } from '../db/migrate.mjs'
import { databaseTarget } from '../db/target.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const folder = mkdtempSync(join(tmpdir(), 'vr-safety-'))
afterAll(() => rmSync(folder, { recursive: true, force: true }))

const envFile = (name: string, url: string) => {
  const path = join(folder, name)
  writeFileSync(path, `TURSO_DATABASE_URL=${url}\nTURSO_AUTH_TOKEN=made-up\n`)
  return path
}

describe('the live database', () => {
  const live = envFile('live.env', 'libsql://live.example.test')

  it('is used only when asked for by name', () => {
    expect(databaseTarget({ isLive: false, envFile: live })).toEqual({
      url: `file:${resolve(ROOT, '.data/local.db')}`,
      authToken: undefined,
    })
    expect(databaseTarget({ isLive: true, envFile: live }).url).toBe('libsql://live.example.test')
    const practice = envFile('practice.env', 'file:x.db')
    expect(() => databaseTarget({ isLive: true, envFile: practice })).toThrow(/no live/)
  })

  it('is only in commands with "live" in their name', () => {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>
    }
    for (const [name, command] of Object.entries(scripts)) {
      if (/--live|VR_LIVE_DATABASE/.test(command)) expect(name).toMatch(/:live$/)
      expect(command).not.toMatch(/env-file/)
    }
  })

  it('cannot be reached by a test that forgets to make its own', () => {
    expect(() => getDb()).toThrow(/TURSO_DATABASE_URL is not set/)
  })
})

describe('releasing wasted names', () => {
  it('counts first, changes nothing until told, and keeps everyone who did something', async () => {
    const url = `file:${join(folder, 'names.db')}`
    await migrate(url)
    const db = createClient({ url })
    const people = ['quick', 'bot', 'player', 'scorer', 'worker', 'rester', 'maker', 'returner']
    await db.batch(
      people.map((name, i) => ({
        sql: `INSERT INTO devices (id, token_hash, moniker, moniker_base, visit_count, first_week_key, created_at, last_seen_at)
              VALUES (?, ?, ?, ?, ?, 202652, 1000, 1000)`,
        args: [i + 101, name, name, name, name === 'returner' ? 2 : 1],
      })),
      'write',
    )
    const focus = (device: number, kind: string) =>
      `INSERT INTO focus_sessions (device_id, client_id, kind, planned_s, actual_s, started_at_ms, ended_at_ms, updated_at_ms)
       VALUES (${device}, 'c', '${kind}', 1, 1, 1, 1, 1)`
    await db.batch(
      [
        `INSERT INTO plays (id, device_id, game_id, nonce_hash, started_at_ms) VALUES (1, 103, 'g', 'a', 1), (2, 104, 'g', 'b', 1)`,
        `INSERT INTO scores (play_id, device_id, game_id, week_key, score, rank_value, duration_ms, created_at) VALUES (2, 104, 'g', 1, 1, 1, 1, 1)`,
        focus(105, 'focus'),
        focus(106, 'short'),
        `INSERT INTO forge_games (public_id, device_id, prompt, spec, code, status, created_at) VALUES ('x', 107, '', '', '', 'ready', 1)`,
      ],
      'write',
    )
    const run = (...args: string[]) =>
      spawnSync(process.execPath, ['scripts/release-names.mjs', ...args], {
        cwd: ROOT,
        env: { ...process.env, VR_ENV_FILE: envFile('names.env', url) },
        encoding: 'utf8',
      }).stdout
    const states = async () =>
      Object.fromEntries(
        (await db.execute('SELECT moniker, name_state FROM devices ORDER BY id')).rows
          .filter((row) => people.includes(String(row.moniker)))
          .map((row) => [row.moniker, row.name_state]),
      )
    const before = await states()
    expect(run()).toMatch(/3 to release\nNothing was changed/)
    expect(await states()).toEqual(before)
    expect(run('--apply')).toMatch(/Released 3\. 1 now follow/)
    const after = {
      ...{ quick: 'held', bot: 'held', rester: 'held', returner: 'returned' },
      ...{ player: 'earned', scorer: 'earned', worker: 'earned', maker: 'earned' },
    }
    expect(await states()).toEqual(after)
    expect(run('--apply')).toMatch(/Released 0\. 0 now/)
    expect(await states()).toEqual(after)
    db.close()
  })
})
