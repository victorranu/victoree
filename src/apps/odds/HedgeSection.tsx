import { useState } from 'react'
import { formatCents, parseDollars, plainDollars } from '../../../shared/money'
import {
  coverHedge,
  evenHedge,
  formatOdds,
  hedgePath,
  hedgeResult,
  parseOdds,
  toHedge,
  type Bet,
  type Hedge,
} from '../../../shared/odds'
import { ShareButton } from '../../design/ShareButton'
import { readStored, writeStored } from '../../design/storage'
import { Segmented } from '../../design/ui'
import { BOX, INPUT, MoneyField } from './MoneyField'
import { HEDGE_KEY, isHedgeDraft, type HedgeDraft } from './saved-bets'

const PLANS: readonly { value: HedgeDraft['plan']; label: string }[] = [
  { value: 'even', label: 'Lock it in' },
  { value: 'cover', label: 'Cover my bet' },
  { value: 'own', label: 'My amount' },
]
const FIRST_DRAFT: HedgeDraft = { oddsText: '', plan: 'even', ownText: '' }

function draftOf(hedge: Hedge): HedgeDraft {
  const { bet, other } = hedge
  const isSame = (planned: Hedge | null) => planned?.other.stakeCents === other.stakeCents
  return {
    oddsText: formatOdds(other.odds).american,
    plan: isSame(evenHedge(bet, other.odds))
      ? 'even'
      : isSame(coverHedge(bet, other.odds))
        ? 'cover'
        : 'own',
    ownText: plainDollars(other.stakeCents),
  }
}

function plan(bet: Bet, odds: Bet['odds'], draft: HedgeDraft): Hedge | null {
  if (draft.plan === 'even') return evenHedge(bet, odds)
  if (draft.plan === 'cover') return coverHedge(bet, odds)
  const stakeCents = parseDollars(draft.ownText)
  return stakeCents === null ? null : toHedge(bet, odds, stakeCents)
}

function verdict(hitCents: number, missCents: number): string {
  const worst = Math.min(hitCents, missCents)
  if (Math.max(hitCents, missCents) < 0) return 'At these odds, hedging loses money either way.'
  if (worst > 0) return `You make at least ${formatCents(worst)}, whoever wins.`
  if (worst === 0) return 'You cannot lose money, whoever wins.'
  return `You could still lose ${formatCents(-worst)}.`
}

function Outcome({ label, cents }: { label: string; cents: number }) {
  const color = cents > 0 ? 'text-good' : cents < 0 ? 'text-bad' : ''
  return (
    <div className="min-w-0">
      <dt className="text-[15px] font-semibold">{label}</dt>
      <dd className={`text-3xl font-bold tracking-tight break-words sm:text-5xl ${color}`}>
        {formatCents(cents, { signed: true })}
      </dd>
    </div>
  )
}

/** A second bet, on the other side, that turns a maybe into a sure thing. */
export function HedgeSection({
  bet,
  linked,
  onChange,
}: {
  bet: Bet
  linked: Hedge | null
  /** Called when something here is typed, because a shared link then no longer matches. */
  onChange: () => void
}) {
  const [draft, setDraft] = useState<HedgeDraft>(() =>
    linked ? draftOf(linked) : (readStored(HEDGE_KEY, isHedgeDraft) ?? FIRST_DRAFT),
  )
  // Shared odds stay exact until new ones are typed.
  const [exact, setExact] = useState(linked?.other.odds ?? null)

  const odds = exact ?? parseOdds('american', draft.oddsText)
  const hedge = odds && plan(bet, odds, draft)
  const result = hedge && hedgeResult(hedge)
  const isBad = draft.oddsText.trim() !== '' && !odds

  const change = (next: Partial<HedgeDraft>) => {
    const changed = { ...draft, ...next }
    setDraft(changed)
    if (next.oddsText !== undefined) setExact(null)
    writeStored(HEDGE_KEY, changed)
    onChange()
  }

  return (
    <section className="mt-10 border-t border-line pt-6" aria-labelledby="hedge">
      <h2 id="hedge" className="text-xl font-bold tracking-tight">
        Hedge this bet
      </h2>
      <p className="mt-1 text-muted">
        Down to the last leg? Bet the other side too, and get paid whoever wins.
      </p>
      <label className="mt-4 block">
        <span className="mb-1.5 block text-[15px] font-semibold">US odds on the other side</span>
        <span className={BOX}>
          <input
            autoComplete="off"
            placeholder="−110"
            value={draft.oddsText}
            onChange={(event) => change({ oddsText: event.target.value })}
            aria-invalid={isBad}
            aria-describedby={isBad ? 'hedge-error' : undefined}
            className={`${INPUT} text-2xl placeholder:text-muted placeholder:opacity-50 sm:text-4xl`}
          />
        </span>
      </label>
      {isBad && (
        <p id="hedge-error" role="status" className="pt-2 text-[15px] text-bad">
          US odds start at 100, like −110 or +130.
        </p>
      )}

      {odds && (
        <div className="mt-5 animate-fade">
          <Segmented
            label="How to hedge"
            options={PLANS}
            value={draft.plan}
            onChange={(next) =>
              change({
                plan: next,
                ownText: hedge ? plainDollars(hedge.other.stakeCents) : draft.ownText,
              })
            }
          />
          <div className="mt-4">
            <MoneyField
              label="Bet on the other side"
              value={
                draft.plan === 'own'
                  ? draft.ownText
                  : hedge
                    ? plainDollars(hedge.other.stakeCents)
                    : ''
              }
              onType={(ownText) => change({ plan: 'own', ownText })}
            />
          </div>
          {hedge && result ? (
            <>
              <dl className="mt-5 grid grid-cols-2 gap-3">
                <Outcome label="Your bet hits" cents={result.hitCents} />
                <Outcome label="Your bet misses" cents={result.missCents} />
              </dl>
              <p aria-live="polite" className="mt-3 font-semibold">
                {verdict(result.hitCents, result.missCents)}
              </p>
              <p className="mt-1 text-sm text-muted">
                Both bets are counted. This only holds if one of them has to win, so check for ties
                and for a different point spread.
              </p>
              <ShareButton
                label="Share hedge"
                className="mt-5 w-full"
                url={location.origin + hedgePath(hedge)}
              />
            </>
          ) : (
            <p className="mt-3 text-muted">Enter an amount to see both results.</p>
          )}
        </div>
      )}
    </section>
  )
}
