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
