import { readdirSync, readFileSync } from 'node:fs'
import { createClient } from '@libsql/client'

const MIGRATIONS_DIR = new URL('./migrations/', import.meta.url)

/**
 * Applies every migration in db/migrations that has not run yet, in order. Safe to repeat.
 * @param {string} url libSQL URL, for example file:.data/local.db or libsql://...
 * @param {string} [authToken] Turso token. Not needed for a local file.
 * @returns {Promise<string[]>} names of the migrations applied in this run
 */
export async function migrate(url, authToken) {
  const db = createClient({ url, authToken })
  try {
    await db.execute(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL DEFAULT (unixepoch()))`,
    )
    const { rows } = await db.execute('SELECT name FROM schema_migrations')
    const applied = new Set(rows.map((row) => row.name))
    const pending = readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith('.sql') && !applied.has(name))
      .sort()
    for (const name of pending) {
      // All or nothing, with its own record, so a migration cannot be left half done and run twice.
      await db.executeMultiple(
        `BEGIN IMMEDIATE;
         ${readFileSync(new URL(name, MIGRATIONS_DIR), 'utf8')}
         INSERT INTO schema_migrations (name) VALUES ('${name}');
         COMMIT;`,
      )
    }
    return pending
  } finally {
    db.close()
  }
}
