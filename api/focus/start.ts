import { LIMITS } from '../_lib/config.js'
import { json, readJson, requireNumber, route } from '../_lib/http.js'
import { requireDevice } from '../_lib/identity.js'

/** POST { remainingS }: a timer is running, so the visitor keeps their name until it can be logged. */
export const POST = route(async (request) => {
  const remainingS = requireNumber(await readJson(request), 'remainingS')
  const runningS = Math.min(Math.max(0, Math.ceil(remainingS)), LIMITS.focusHoldMaxS)
  await requireDevice(request, runningS + LIMITS.nameHoldS)
  return json({ isHeld: true })
})
