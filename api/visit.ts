import { weekAt } from '../shared/week.js'
import { isForgeReady } from './_lib/ai-budget.js'
import { json, readJson, requireString, route } from './_lib/http.js'
import { deviceCookie, recordVisit } from './_lib/identity.js'

/** POST { path }: who this device is, how often it has visited, and which week it is. */
export const POST = route(async (request) => {
  const path = requireString(await readJson(request), 'path', 200)
  const nowMs = Date.now()
  const { device, token, isNew, weekVisits } = await recordVisit(request, path, nowMs)
  return json(
    {
      moniker: device.moniker,
      isOwner: device.isOwner,
      isNameKept: device.nameState !== 'held',
      visitCount: device.visitCount,
      weekVisits,
      isNew,
      token,
      week: weekAt(nowMs),
      isAiReady: isForgeReady(),
    },
    { headers: { 'set-cookie': deviceCookie(token, request) } },
  )
})
