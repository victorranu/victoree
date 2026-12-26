/** Rules shared by the Forge server and the page that runs the games. */

export interface ForgeSpec {
  title: string
  instructions: string
  verb: 'hold' | 'tap' | 'swipe' | 'rotate' | 'place' | 'aim' | 'drag'
  ending: 'failure' | 'timer' | 'completion'
  scoreLabel: string
  scoreUnit: string
  direction: 'asc' | 'desc'
  design: string
}

export interface ForgeGameSummary {
  publicId: string
  title: string
  creator: string
}

export interface ForgeGame extends ForgeGameSummary {
  spec: ForgeSpec
  code: string
  version: number
  /** Which leaderboard its scores go to. Every version has its own (DEC-047). */
  boardId: string
}

/** What only the maker of a game is told about it. */
export interface MakerInfo {
  hasDraft: boolean
  canGoBack: boolean
  /** People other than the maker with a score on the current version. */
  otherPlayers: number
  editsLeft: number
  editsPerDay: number
}

export interface ForgeDraft {
  id: number
  change: string
  title: string
  spec: ForgeSpec
  code: string
}

/** Lines of the progress stream, one JSON object per line. */
export type ForgeEvent =
  | { type: 'stage'; stage: ForgeStage; title?: string }
  | { type: 'progress'; lines: number }
  | { type: 'done'; publicId: string }
  | { type: 'failed'; message: string }

export type ForgeStage = 'read' | 'build' | 'check'

export const MAX_PROMPT_CHARS = 300
export const MAX_TITLE_CHARS = 40
export const MAX_CODE_BYTES = 40_000

export const FORGE_GAME_ID_PREFIX = 'forge:'
export const FORGE_PUBLIC_ID = /^[a-z0-9-]{6,24}$/

/** "forge:abc123" for the first version, then "forge:abc123@2" and so on. */
export const forgeBoardId = (publicId: string, version: number) =>
  `${FORGE_GAME_ID_PREFIX}${publicId}${version > 1 ? `@${version}` : ''}`

/** The game and version a leaderboard belongs to, or null when it is not one of a made game. */
export function parseForgeBoardId(boardId: string): { publicId: string; version: number } | null {
  const parts = /^forge:([a-z0-9-]{6,24})(?:@([2-9]|[1-9]\d{1,5}))?$/.exec(boardId)
  return parts && { publicId: parts[1], version: Number(parts[2] ?? 1) }
}

/**
 * Names a mini-game never needs. This is a quality check and a second fence. The real wall is the
 * sandboxed frame with no network access.
 */
const FORBIDDEN_CODE: readonly RegExp[] = [
  /\bfetch\b/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\bRTCPeerConnection\b/,
  /\bsendBeacon\b/,
  /\bimport\b/,
  /\beval\b/,
  /\bFunction\s*\(/,
  /\blocalStorage\b/,
  /\bsessionStorage\b/,
  /\bindexedDB\b/,
  /\bcookie\b/,
  /\bpostMessage\b/,
  /\blocation\b/,
  /\bwindow\s*\.\s*(open|parent|top)\b/,
  /\bWorker\b/,
  /<\/script/i,
]

/** Problems found by reading the code, without running it. Empty means it may go to the sandbox. */
export function codeProblems(code: string): string[] {
  const problems: string[] = []
  if (new TextEncoder().encode(code).length > MAX_CODE_BYTES)
    problems.push('The code is over 40 KB.')
  if (!/\bfunction\s+createGame\s*\(/.test(code)) problems.push('There is no createGame function.')
  if (!/\bgameOver\s*\(/.test(code)) problems.push('The game never ends.')
  for (const pattern of FORBIDDEN_CODE) {
    const match = pattern.exec(code)
    if (match) problems.push(`The code uses "${match[0]}", which is not allowed.`)
  }
  return problems
}

const VERBS = ['hold', 'tap', 'swipe', 'rotate', 'place', 'aim', 'drag']
const ENDINGS = ['failure', 'timer', 'completion']

/** Checks a spec from the model before anything is built from it. */
export function parseForgeSpec(raw: unknown): ForgeSpec {
  const spec = raw as Record<string, unknown> | null
  const text = (key: string, max: number): string => {
    const value = spec?.[key]
    if (typeof value !== 'string' || (value.trim() === '' && key !== 'scoreUnit')) {
      throw new Error(`The game plan is missing "${key}"`)
    }
    return value.trim().slice(0, max)
  }
  const verb = text('verb', 20)
  const ending = text('ending', 20)
  const direction = text('direction', 4)
  if (!VERBS.includes(verb) || !ENDINGS.includes(ending) || !['asc', 'desc'].includes(direction)) {
    throw new Error(
      `The game plan has an unknown verb, ending or direction: ${verb}, ${ending}, ${direction}`,
    )
  }
  return {
    title: text('title', MAX_TITLE_CHARS),
    instructions: text('instructions', 120),
    verb: verb as ForgeSpec['verb'],
    ending: ending as ForgeSpec['ending'],
    scoreLabel: text('scoreLabel', 20),
    scoreUnit: text('scoreUnit', 8),
    direction: direction as ForgeSpec['direction'],
    design: text('design', 2000),
  }
}

export function formatForgeScore(spec: Pick<ForgeSpec, 'scoreUnit'>, score: number): string {
  const number = Number.isInteger(score) ? score.toLocaleString('en-US') : score.toFixed(1)
  if (!spec.scoreUnit) return number
  return spec.scoreUnit.length === 1 ? `${number}${spec.scoreUnit}` : `${number} ${spec.scoreUnit}`
}
