import { deleteComment, reportComment } from '../_lib/comments.js'
import { LIMITS } from '../_lib/config.js'
import { HttpError, json, readJson, requireNumber, requireString, route } from '../_lib/http.js'
import { requireDevice } from '../_lib/identity.js'
import { useLimit } from '../_lib/ratelimit.js'
import { refuseBlocked } from '../_lib/social.js'

/** POST { action: "delete" | "report", id }: delete your own comment, or report someone else's. */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  const body = await readJson(request)
  const action = requireString(body, 'action', 20)
  const id = requireNumber(body, 'id')
  const nowMs = Date.now()
  if (action === 'delete') {
    // Someone who was blocked can still take back their own words.
    await deleteComment(id, device, nowMs)
  } else if (action === 'report') {
    refuseBlocked(device)
    await useLimit(
      `report:${device.id}`,
      LIMITS.reportsPerDevice,
      nowMs,
      'Thanks. That is enough reports for now.',
    )
    await reportComment(id, device, nowMs)
  } else {
    throw new HttpError(400, 'bad_field', '"action" must be delete or report.')
  }
  return json({ isDone: true })
})
