import { browserLabel } from '../../shared/browser-label.js'
import { LIMITS } from '../_lib/config.js'
import { HttpError, json, readJson, requireString, route } from '../_lib/http.js'
import { requireDevice } from '../_lib/identity.js'
import { linkBrowser } from '../_lib/owner.js'
import { ipHash, useLimit } from '../_lib/ratelimit.js'

/** POST { code }: uses up a private link. Only the button on the page sends this, never a preview. */
export const POST = route(async (request) => {
  const code = requireString(await readJson(request), 'code', 100)
  const nowMs = Date.now()
  await useLimit(
    `owner-link:${ipHash(request, nowMs)}`,
    LIMITS.ownerLinkTriesPerIp,
    nowMs,
    'Too many tries. Wait an hour.',
  )
  const device = await requireDevice(request)
  if (device.isOwner)
    throw new HttpError(409, 'already_linked', 'This browser is already Alameda Landing.')
  await linkBrowser(
    device.browserId,
    code,
    browserLabel(request.headers.get('user-agent') ?? ''),
    nowMs,
  )
  return json({ isLinked: true })
})
