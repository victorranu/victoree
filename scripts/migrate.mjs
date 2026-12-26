// Updates the practice database. Only `npm run db:migrate:live` touches the real one.
import { migrate } from '../db/migrate.mjs'
import { databaseTarget } from '../db/target.mjs'

const isLive = process.argv.includes('--live')
const { url, authToken } = databaseTarget({ isLive })
const applied = await migrate(url, authToken)
const which = isLive ? 'LIVE' : 'Practice'
console.log(
  applied.length > 0
    ? `${which} database updated: ${applied.join(', ')}`
    : `${which} database is up to date.`,
)
