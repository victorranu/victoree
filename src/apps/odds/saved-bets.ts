import { toBet, type Bet, type OddsField } from '../../../shared/odds'

/** Bets kept on this device only. */

export const DRAFT_KEY = 'vr.odds.draft'
export const BETS_KEY = 'vr.odds.bets'
export const MAX_SAVED = 50

/** What is typed on the page right now. */
export interface Draft {
  field: OddsField
  text: string
  stakeText: string
  /** Set when the amount to win was typed. The stake then follows from it, and stakeText waits. */
  winText?: string
}

const FIELDS: readonly unknown[] = ['price', 'percent', 'american', 'decimal', 'fractional']

export function isDraft(value: unknown): value is Draft {
  const draft = value as Draft | null
  return (
    FIELDS.includes(draft?.field) &&
    typeof draft?.text === 'string' &&
    typeof draft.stakeText === 'string' &&
    (draft.winText === undefined || typeof draft.winText === 'string')
  )
}

export function isBetList(value: unknown): value is Bet[] {
  return (
    Array.isArray(value) &&
    value.every((bet: Bet | null) => bet?.odds && toBet(bet.odds.num, bet.odds.den, bet.stakeCents))
  )
}

export const HEDGE_KEY = 'vr.odds.hedge'

/** What is typed in the hedge section. */
export interface HedgeDraft {
  oddsText: string
  /** even: the same either way. cover: a miss costs nothing. own: ownText is the amount. */
  plan: 'even' | 'cover' | 'own'
  ownText: string
}

export function isHedgeDraft(value: unknown): value is HedgeDraft {
  const draft = value as HedgeDraft | null
  return (
    typeof draft?.oddsText === 'string' &&
    typeof draft.ownText === 'string' &&
    ['even', 'cover', 'own'].includes(draft.plan)
  )
}
