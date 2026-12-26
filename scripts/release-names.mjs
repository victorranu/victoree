// Gives back names that quick visits used up before names had to be earned (DEC-042).
// It only counts, unless --apply is given. The practice database is used unless --live is given.
//   npm run names:release            count, practice database
//   npm run names:release:live       count, live database
//   npm run names:release:live -- --apply
import { createClient } from '@libsql/client'
import { databaseTarget } from '../db/target.mjs'

const HOLD_S = 30 * 60
const isLive = process.argv.includes('--live')
const isApply = process.argv.includes('--apply')
const { url, authToken } = databaseTarget({ isLive })
const db = createClient({ url, authToken })

const { rows: tables } = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
const { rows: columns } = await db.execute("SELECT name FROM pragma_table_info('devices')")
const hasTable = (name) => tables.some((row) => row.name === name)
const isReady = columns.some((row) => row.name === 'name_state')

const has = (table, extra = '') =>
  `EXISTS (SELECT 1 FROM ${table} t WHERE t.device_id = devices.id${extra})`
// Starting a game was enough before the rule changed, so those browsers keep their names.
const DID_SOMETHING = [
  has('plays'),
  has('scores'),
  has('focus_sessions', " AND t.kind = 'focus'"),
  has('forge_games'),
  ...(hasTable('comments') ? [has('comments')] : []),
].join(' OR ')
const CAME_BACK = 'visit_count > 1'
// Alameda Landing is Victor's and is never freed.
const NOT_OWNER = "moniker <> 'Alameda Landing'"
// Names given since the rule changed already follow it.
const OLD = isReady ? `name_state = 'earned' AND ${NOT_OWNER}` : NOT_OWNER
const WASTED = `${OLD} AND NOT (${DID_SOMETHING}) AND NOT (${CAME_BACK})`
const ONLY_RETURNED = `${OLD} AND NOT (${DID_SOMETHING}) AND ${CAME_BACK}`

const count = async (where) =>
  Number((await db.execute(`SELECT COUNT(*) AS n FROM devices WHERE ${where}`)).rows[0].n)
const [total, wasted, returned] = await Promise.all([
  count(OLD),
  count(WASTED),
  count(ONLY_RETURNED),
])
console.log(`${isLive ? 'LIVE' : 'Practice'} database`)
console.log(`  ${total} names given before the new rule`)
console.log(`  ${total - wasted - returned} kept for good: played, finished Focus or made a game`)
console.log(`  ${returned} kept because they came back, until 90 days without a visit`)
console.log(`  ${wasted} to release`)

if (!isApply) {
  console.log('Nothing was changed.')
} else if (!isReady) {
  console.error('Update the database first: npm run db:migrate, or db:migrate:live.')
  process.exitCode = 1
} else {
  // They become ordinary held names. One whose hold is over goes to the next person who needs it,
  // and someone on the site right now keeps theirs until they leave. Nothing is deleted.
  const [released, kept] = await db.batch(
    [
      {
        sql: `UPDATE devices SET name_state = 'held', held_until = last_seen_at + ? WHERE ${WASTED}`,
        args: [HOLD_S],
      },
      `UPDATE devices SET name_state = 'returned' WHERE ${ONLY_RETURNED}`,
    ],
    'write',
  )
  console.log(`Released ${released.rowsAffected}. ${kept.rowsAffected} now follow the 90-day rule.`)
}
db.close()
