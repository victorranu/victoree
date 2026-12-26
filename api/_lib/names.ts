import { randomInt } from 'node:crypto'
import { LibsqlError, type InStatement } from '@libsql/client'
import { lowestFreeName, pickNeighborhood } from '../../shared/monikers.js'
import { LIMITS } from './config.js'
import { getDb } from './db.js'

/**
 * Who has which name (DEC-042). A name is held for a visit, and becomes theirs when they finish
 * something or come back. The database's own rule that every moniker is unique is what makes sure two
 * people never share one, so every change here is a single statement that either happens or does not.
 */
export type NameState = 'held' | 'returned' | 'earned' | 'free'

const MAX_NAME_ATTEMPTS = 20
const RANDOM_STEPS = 2 ** 32

const isNameTaken = (error: unknown) =>
  error instanceof LibsqlError && error.code.startsWith('SQLITE_CONSTRAINT')

/** Takes back every name whose time is up. Names are only needed by the next person, so it runs then. */
async function freeOldNames(nowS: number): Promise<void> {
  await getDb().execute({
    sql: `UPDATE devices SET former_moniker = moniker, moniker = '~' || id, name_state = 'free'
          WHERE held_until < ?
            AND (name_state = 'held' OR (name_state = 'returned' AND last_seen_at < ?))`,
    args: [nowS, nowS - LIMITS.returnedNameKeptS],
  })
}

async function isFree(moniker: string): Promise<boolean> {
  const { rows } = await getDb().execute({
    sql: 'SELECT 1 FROM devices WHERE moniker = ?',
    args: [moniker],
  })
  return rows.length === 0
}

async function newName(): Promise<{ moniker: string; base: string }> {
  const db = getDb()
  const { rows } = await db.execute(
    "SELECT moniker_base, COUNT(*) AS n FROM devices WHERE name_state <> 'free' GROUP BY moniker_base",
  )
  const used = new Map(rows.map((row) => [String(row.moniker_base), Number(row.n)]))
  const base = pickNeighborhood(used, randomInt(RANDOM_STEPS - 1) / RANDOM_STEPS)
  const taken = await db.execute({
    sql: "SELECT moniker FROM devices WHERE moniker_base = ? AND name_state <> 'free'",
    args: [base],
  })
  return { base, moniker: lowestFreeName(base, new Set(taken.rows.map((r) => String(r.moniker)))) }
}

/** Gives a device without a name its old one if nobody has it, otherwise a new one, on hold. */
export async function giveName(deviceId: number, nowS: number, holdS: number): Promise<void> {
  const db = getDb()
  for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt += 1) {
    await freeOldNames(nowS)
    const { rows } = await db.execute({
      sql: "SELECT former_moniker, moniker_base FROM devices WHERE id = ? AND name_state = 'free'",
      args: [deviceId],
    })
    if (rows.length === 0) return // another request from the same browser got there first
    const former = rows[0].former_moniker === null ? null : String(rows[0].former_moniker)
    const { moniker, base } =
      former && (await isFree(former))
        ? { moniker: former, base: String(rows[0].moniker_base) }
        : await newName()
    try {
      await db.execute({
        sql: `UPDATE devices SET moniker = ?, moniker_base = ?, name_state = 'held', held_until = ?
              WHERE id = ? AND name_state = 'free'`,
        args: [moniker, base, nowS + holdS, deviceId],
      })
      return
    } catch (error) {
      // Someone else took it a moment ago, so look again.
      if (!isNameTaken(error)) throw error
    }
  }
  throw new Error(`Could not find a free name for device ${deviceId}`)
}

/**
 * Makes the name theirs for good. Goes in the same batch as the score, session, game or comment that
 * earned it, so one is never saved without the other. requireDevice() has just renewed the hold, so
 * the name cannot be taken back in between.
 */
export const earnName = (deviceId: number): InStatement => ({
  sql: "UPDATE devices SET name_state = 'earned' WHERE id = ? AND name_state IN ('held', 'returned')",
  args: [deviceId],
})
