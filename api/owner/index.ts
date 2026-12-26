import { deleteComment, keepComment, setCommentsOn } from '../_lib/comments.js'
import { HttpError, json, readJson, requireNumber, requireString, route } from '../_lib/http.js'
import {
  ownerOverview,
  requireOwner,
  setBlocked,
  setGameHidden,
  unlinkBrowser,
} from '../_lib/owner.js'
import type { Device } from '../_lib/identity.js'

/** GET: everything on the owner page. */
export const GET = route(async (request) => json(await ownerOverview(await requireOwner(request))))

type Body = Record<string, unknown>

const ACTIONS: Record<string, (body: Body, owner: Device) => Promise<void>> = {
  unlink: (body) => unlinkBrowser(requireNumber(body, 'id')),
  block: (body) => setBlocked(requireNumber(body, 'id'), true, Date.now()),
  unblock: (body) => setBlocked(requireNumber(body, 'id'), false, Date.now()),
  deleteComment: (body, owner) => deleteComment(requireNumber(body, 'id'), owner, Date.now()),
  keepComment: (body) => keepComment(requireNumber(body, 'id'), Date.now()),
  commentsOn: () => setCommentsOn(true),
  commentsOff: () => setCommentsOn(false),
  hideGame: (body) => setGameHidden(requireString(body, 'publicId', 24), true),
  showGame: (body) => setGameHidden(requireString(body, 'publicId', 24), false),
}

/** POST { action, ... }: does one thing. */
export const POST = route(async (request) => {
  const owner = await requireOwner(request)
  const body = await readJson(request)
  const action = requireString(body, 'action', 20)
  if (!Object.hasOwn(ACTIONS, action))
    throw new HttpError(400, 'bad_field', `There is no action called "${action}".`)
  await ACTIONS[action](body, owner)
  return json({ isDone: true })
})
