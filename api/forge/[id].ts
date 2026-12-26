import { cleanComment, commentLength, commentProblem } from '../../shared/comments.js'
import { MAX_PROMPT_CHARS, MAX_TITLE_CHARS } from '../../shared/forge.js'
import { isForgeReady } from '../_lib/ai-budget.js'
import { LIMITS } from '../_lib/config.js'
import { changeForgeGame } from '../_lib/forge-build.js'
import { findForgeGame } from '../_lib/forge-games.js'
import {
  deleteGame,
  discardDraft,
  editLimitKey,
  findDraft,
  goBack,
  makerInfo,
  publishDraft,
  renameGame,
  requireOwnGame,
  saveDraft,
} from '../_lib/forge-maker.js'
import { streamBuild } from '../_lib/forge-stream.js'
import { HttpError, json, readJson, requireNumber, requireString, route } from '../_lib/http.js'
import { findDevice, requireDevice } from '../_lib/identity.js'
import { ipHash, useLimit } from '../_lib/ratelimit.js'
import { refuseBlocked } from '../_lib/social.js'

const publicIdOf = (request: Request) => new URL(request.url).pathname.split('/').at(-1) ?? ''

/**
 * GET /api/forge/<public id>: one game, with the code that runs in the sandbox. Its maker also gets
 * "maker", with what can be done to it. With ?draft=1, the maker gets the private draft instead.
 */
export const GET = route(async (request) => {
  const publicId = publicIdOf(request)
  if (new URL(request.url).searchParams.has('draft')) {
    const game = await requireOwnGame(publicId, await requireDevice(request))
    const draft = await findDraft(game.id)
    if (!draft) throw new HttpError(404, 'no_draft', 'There is no draft of this game.')
    return json(draft)
  }
  const [game, found] = await Promise.all([findForgeGame(publicId), findDevice(request)])
  if (!game) throw new HttpError(404, 'no_game', 'That game does not exist, or it was taken down.')
  return json({ ...game, maker: found ? await makerInfo(publicId, found.device) : null })
})

/** POST { action, ... }: what its maker can do. "edit" streams its progress like a new game does. */
export const POST = route(async (request) => {
  const device = await requireDevice(request)
  const game = await requireOwnGame(publicIdOf(request), device)
  const body = await readJson(request)
  const action = requireString(body, 'action', 20)
  // Someone who was blocked can still take their own game down.
  if (action !== 'delete') refuseBlocked(device)

  if (action === 'edit') {
    const change = requireString(body, 'change', MAX_PROMPT_CHARS).trim()
    if (change.length < 4)
      throw new HttpError(400, 'too_short', 'Say a little more about the change.')
    if (!isForgeReady()) throw new HttpError(503, 'no_ai', 'Making games is not switched on yet.')
    const nowMs = Date.now()
    const message = 'That is all the changes for today. Come back tomorrow for more.'
    await useLimit(
      `forge-edit-ip:${ipHash(request, nowMs)}`,
      LIMITS.forgeEditsPerIp,
      nowMs,
      message,
    )
    await useLimit(editLimitKey(device), LIMITS.forgeEditsPerDevice, nowMs, message)
    // A second change builds on the first, so it starts from the draft when there is one.
    const current = (await findDraft(game.id)) ?? game
    return streamBuild(async (emit) => {
      await saveDraft(game.id, change, await changeForgeGame(current, change, emit))
      return game.publicId
    })
  }

  if (action === 'publish') await publishDraft(game.id, requireNumber(body, 'draftId'))
  else if (action === 'discard') await discardDraft(game.id)
  else if (action === 'goBack') await goBack(game.id, requireNumber(body, 'version'))
  else if (action === 'delete') await deleteGame(game.id)
  else if (action === 'rename') {
    const title = cleanComment(requireString(body, 'title', 200))
    if (commentLength(title) > MAX_TITLE_CHARS)
      throw new HttpError(422, 'bad_title', `Keep the name to ${MAX_TITLE_CHARS} characters.`)
    const problem = commentProblem(title)
    if (problem) throw new HttpError(422, 'bad_title', problem)
    await renameGame(game.id, title)
  } else throw new HttpError(400, 'bad_field', `There is no action called "${action}".`)
  return json({ isDone: true })
})
