import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseEnv } from 'node:util'

const ROOT = resolve(import.meta.dirname, '..')

/** True for a database file on this computer. Anything else is somebody's real data. */
export const isPracticeUrl = (url) => url.startsWith('file:')

/**
 * Picks the database for a command. It is the practice file unless live is asked for by name, even
 * though .env.local holds the live address (DEC-042).
 * @param {{ isLive: boolean, envFile?: string }} options
 * @returns {{ url: string, authToken: string | undefined }}
 */
export function databaseTarget({ isLive, envFile = process.env.VR_ENV_FILE ?? '.env.local' }) {
  const path = resolve(ROOT, envFile)
  const values = existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}
  const url = values.TURSO_DATABASE_URL
  if (isLive) {
    if (!url || isPracticeUrl(url)) throw new Error(`${envFile} has no live TURSO_DATABASE_URL.`)
    return { url, authToken: values.TURSO_AUTH_TOKEN || undefined }
  }
  if (url && isPracticeUrl(url)) return { url, authToken: undefined }
  mkdirSync(resolve(ROOT, '.data'), { recursive: true })
  return { url: `file:${resolve(ROOT, '.data/local.db')}`, authToken: undefined }
}
