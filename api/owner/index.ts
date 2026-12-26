import { HttpError, json, readJson, requireNumber, requireString, route } from '../_lib/http.js'
import {
  ownerOverview,
  requireOwner,
  setBlocked,
  setGameHidden,
  unlinkBrowser,
} from '../_lib/owner.js'

/** GET: everything on the owner page. */
export const GET = route(async (request) => json(await ownerOverview(await requireOwner(request))))

type Body = Record<string, unknown>

const ACTIONS: Record<string, (body: Body) => Promise<void>> = {
  unlink: (body) => unlinkBrowser(requireNumber(body, 'id')),
  block: (body) => setBlocked(requireNumber(body, 'id'), true, Date.now()),
  unblock: (body) => setBlocked(requireNumber(body, 'id'), false, Date.now()),
  hideGame: (body) => setGameHidden(requireString(body, 'publicId', 24), true),
  showGame: (body) => setGameHidden(requireString(body, 'publicId', 24), false),
}

/** POST { action, ... }: does one thing. */
export const POST = route(async (request) => {
  await requireOwner(request)
  const body = await readJson(request)
  const action = requireString(body, 'action', 20)
  if (!Object.hasOwn(ACTIONS, action))
    throw new HttpError(400, 'bad_field', `There is no action called "${action}".`)
  await ACTIONS[action](body)
  return json({ isDone: true })
})
