import { LIMITS } from '../_lib/config.js'
import { getDb } from '../_lib/db.js'
import { HttpError, json, readJson, requireNumber, requireString, route } from '../_lib/http.js'
import { requireDevice } from '../_lib/identity.js'
import { earnName } from '../_lib/names.js'
import { useLimit } from '../_lib/ratelimit.js'

const KINDS = new Set(['focus', 'short', 'long'])
const CLIENT_ID = /^[0-9a-f-]{36}$/
const MAX_SESSION_S = 4 * 3600
const DAY_MS = 24 * 3600 * 1000

function readSession(raw: unknown, nowMs: number): (string | number)[] {
  if (typeof raw !== 'object' || raw === null) throw new HttpError(400, 'bad_field', 'Bad session.')
  const session = raw as Record<string, unknown>
  const clientId = requireString(session, 'clientId', 36)
  const kind = requireString(session, 'kind', 10)
  const plannedS = requireNumber(session, 'plannedS')
  const actualS = requireNumber(session, 'actualS')
  const startedAtMs = requireNumber(session, 'startedAtMs')
  const endedAtMs = requireNumber(session, 'endedAtMs')
  const updatedAtMs = requireNumber(session, 'updatedAtMs')
  const { note } = session
  const isValid =
    CLIENT_ID.test(clientId) &&
    KINDS.has(kind) &&
    [plannedS, actualS, startedAtMs, endedAtMs, updatedAtMs].every(Number.isSafeInteger) &&
    plannedS > 0 &&
    plannedS <= MAX_SESSION_S &&
    actualS >= 0 &&
    actualS <= plannedS &&
    startedAtMs > 0 &&
    endedAtMs >= startedAtMs &&
    endedAtMs <= nowMs + DAY_MS &&
    typeof note === 'string' &&
    note.length <= LIMITS.noteChars
  if (!isValid)
    throw new HttpError(400, 'bad_field', `Session ${clientId} has a value out of range.`)
  return [clientId, kind, plannedS, actualS, startedAtMs, endedAtMs, note as string, updatedAtMs]
}

/** GET ?before=<startedAtMs>_<clientId>: one page of this device's sessions, newest first. */
export const GET = route(async (request) => {
  const device = await requireDevice(request)
  const before = new URL(request.url).searchParams.get('before')
  const [startedAtMs, clientId] = before?.split('_') ?? [String(Number.MAX_SAFE_INTEGER), '~']
  if (!/^\d+$/.test(startedAtMs) || !clientId) {
    throw new HttpError(400, 'bad_field', '"before" is not a valid position.')
  }
  const { rows } = await getDb().execute({
    sql: `SELECT client_id, kind, planned_s, actual_s, started_at_ms, ended_at_ms, note, updated_at_ms
          FROM focus_sessions
          WHERE device_id = ? AND (started_at_ms, client_id) < (?, ?)
          ORDER BY started_at_ms DESC, client_id DESC
          LIMIT ?`,
    args: [device.id, Number(startedAtMs), clientId, LIMITS.focusPageSize + 1],
  })
  const sessions = rows.slice(0, LIMITS.focusPageSize).map((row) => ({
    clientId: String(row.client_id),
    kind: String(row.kind),
    plannedS: Number(row.planned_s),
    actualS: Number(row.actual_s),
    startedAtMs: Number(row.started_at_ms),
    endedAtMs: Number(row.ended_at_ms),
    note: String(row.note),
    updatedAtMs: Number(row.updated_at_ms),
  }))
  const last = sessions.at(-1)
  const hasMore = rows.length > LIMITS.focusPageSize
  return json({ sessions, next: hasMore && last ? `${last.startedAtMs}_${last.clientId}` : null })
})

/** POST { sessions }: saves sessions and note edits. Sending the same ones twice changes nothing. */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  const { sessions } = await readJson(request)
  if (
    !Array.isArray(sessions) ||
    sessions.length === 0 ||
    sessions.length > LIMITS.focusBatchSize
  ) {
    throw new HttpError(400, 'bad_field', `Send 1 to ${LIMITS.focusBatchSize} sessions.`)
  }
  const nowMs = Date.now()
  await useLimit(
    `focus:${device.id}`,
    LIMITS.focusWritesPerDevice,
    nowMs,
    'Saving too often. Try again soon.',
  )
  const rows = sessions.map((raw) => readSession(raw, nowMs))
  const hasFocus = rows.some(([, kind]) => kind === 'focus') // a break alone does not earn a name
  await getDb().batch(
    [
      ...rows.map((values) => ({
        sql: `INSERT INTO focus_sessions (device_id, client_id, kind, planned_s, actual_s, started_at_ms,
                                        ended_at_ms, note, updated_at_ms)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (device_id, client_id) DO UPDATE SET
              note = excluded.note, updated_at_ms = excluded.updated_at_ms
            WHERE excluded.updated_at_ms > focus_sessions.updated_at_ms`,
        args: [device.id, ...values],
      })),
      ...(hasFocus ? [earnName(device.id)] : []),
    ],
    'write',
  )
  return json({ saved: rows.length })
})
