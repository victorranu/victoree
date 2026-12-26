/** Every server-side limit, in one place (U1.3). */
export const LIMITS = {
  /** A visit is a request after this much inactivity (DEC-002). */
  visitGapS: 30 * 60,
  /** A new name is held this long after the last thing its visitor did (DEC-042). */
  nameHoldS: 30 * 60,
  /** The longest a running Focus timer may hold a name. */
  focusHoldMaxS: 4 * 3600,
  /** A name kept only by coming back is freed after this long without a visit. */
  returnedNameKeptS: 90 * 24 * 3600,
  cookieMaxAgeS: 400 * 24 * 3600,
  newDevicesPerIp: { max: 30, windowS: 3600 },
  playsPerDevice: { max: 120, windowS: 600 },
  scoresPerDevice: { max: 30, windowS: 600 },
  likesPerDevice: { max: 60, windowS: 600 },
  commentsPerDevice: { max: 5, windowS: 600 },
  commentsPerDay: { max: 30, windowS: 24 * 3600 },
  commentsPerIp: { max: 20, windowS: 600 },
  reportsPerDevice: { max: 10, windowS: 3600 },
  forgePerDevice: { max: 3, windowS: 24 * 3600 },
  /** Changes to games already made, counted apart from new ones (DEC-047). */
  forgeEditsPerDevice: { max: 10, windowS: 24 * 3600 },
  forgeEditsPerIp: { max: 30, windowS: 24 * 3600 },
  forgePerIp: { max: 10, windowS: 24 * 3600 },
  focusWritesPerDevice: { max: 300, windowS: 600 },
  ownerLinkTriesPerIp: { max: 10, windowS: 3600 },
  boardSize: 10,
  focusPageSize: 30,
  focusBatchSize: 50,
  noteChars: 2000,
  jsonBodyBytes: 200_000,
} as const

const DEFAULT_AI_MONTHLY_CAP_USD = 10

/** Hard monthly limit on AI spending. A bad value stops the server instead of removing the limit. */
export function aiMonthlyCapUsd(): number {
  const raw = process.env.AI_MONTHLY_CAP_USD
  if (!raw) return DEFAULT_AI_MONTHLY_CAP_USD
  const cap = Number(raw)
  if (!Number.isFinite(cap) || cap < 0)
    throw new Error(`AI_MONTHLY_CAP_USD is not a number: ${raw}`)
  return cap
}
