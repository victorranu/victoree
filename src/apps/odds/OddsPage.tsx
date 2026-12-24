import { useState } from 'react'
import { useMatch, useNavigate } from 'react-router'
import { formatCents, parseDollars } from '../../../shared/money'
import {
  betPath,
  formatOdds,
  parseBetLink,
  parseOdds,
  payout,
  toBet,
  type Bet,
  type OddsField,
} from '../../../shared/odds'
import { ShareButton } from '../../design/ShareButton'
import { readStored, useStored, writeStored } from '../../design/storage'
import { Button, Icon, Notice, PageTitle } from '../../design/ui'
import { useUndo } from '../../design/useUndo'
import { BETS_KEY, DRAFT_KEY, isBetList, isDraft, MAX_SAVED, type Draft } from './saved-bets'
import { SavedBets } from './SavedBets'

interface Field {
  id: OddsField
  label: string
  hint: string
  suffix?: string
}
const MAIN_FIELDS: readonly Field[] = [
  { id: 'american', label: 'US odds', hint: 'Like +270 or -150' },
  { id: 'percent', label: 'Chance', hint: 'How likely it is', suffix: '%' },
]
const OTHER_FIELDS: readonly Field[] = [
  { id: 'price', label: 'Price', hint: 'Of a $1 contract', suffix: '¢' },
  { id: 'decimal', label: 'Decimal', hint: 'Back per $1' },
  { id: 'fractional', label: 'Fractional', hint: 'Profit to stake' },
]
const QUICK_CHANCES = ['10', '20', '25', '33.3', '50', '60', '75']
const FIRST_DRAFT: Draft = { field: 'percent', text: '20', stakeText: '10' }

const BOX =
  'flex items-baseline rounded-2xl border-2 border-transparent bg-soft px-3 focus-within:border-accent sm:px-4'
const INPUT = 'w-full min-w-0 bg-transparent font-bold tracking-tight focus:outline-none'

const draftOf = (bet: Bet): Draft => ({
  field: 'american',
  text: formatOdds(bet.odds).american,
  stakeText: (bet.stakeCents / 100).toFixed(2).replace(/\.00$/, ''),
})

/** Every field is live. Type in any one and the rest follow. */
export default function OddsPage() {
  const navigate = useNavigate()
  const link = useMatch('/odds/bet/:odds/:stake')?.params
  const linked = link ? parseBetLink(link.odds ?? '', link.stake ?? '') : null

  const [draft, setDraft] = useState<Draft>(() =>
    linked ? draftOf(linked) : (readStored(DRAFT_KEY, isDraft) ?? FIRST_DRAFT),
  )
  // A saved or shared bet keeps its exact odds until something is typed, so nothing is rounded.
  const [exact, setExact] = useState<Bet['odds'] | null>(linked?.odds ?? null)
  const [bets, setBets] = useStored<Bet[]>(BETS_KEY, isBetList, () => [])
  const { offerUndo, toast } = useUndo<Bet[]>(setBets)

  const probability = exact ?? parseOdds(draft.field, draft.text)
  const formatted = probability && formatOdds(probability)
  const stakeCents = parseDollars(draft.stakeText)
  const bet =
    probability && stakeCents !== null ? toBet(probability.num, probability.den, stakeCents) : null
  const result = bet && payout(bet.odds, bet.stakeCents)
  const isSaved = bet !== null && bets.some((saved) => betPath(saved) === betPath(bet))

  const change = (next: Draft, nextExact: Bet['odds'] | null) => {
    setDraft(next)
    setExact(nextExact)
    writeStored(DRAFT_KEY, next)
    // The address no longer matches what is on the page.
    if (link) navigate('/odds', { replace: true, state: { isSamePage: true } })
  }
  const save = () => bet && setBets((saved) => [bet, ...saved].slice(0, MAX_SAVED))
  const remove = (gone: Bet) => {
    offerUndo('Bet removed', bets)
    setBets(bets.filter((saved) => saved !== gone))
  }
  const open = (saved: Bet) => {
    change(draftOf(saved), saved.odds)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const isBad = draft.text.trim() !== '' && !probability
  const errorId = isBad ? 'odds-error' : undefined
  const renderField = (field: Field, size: string) => (
    <label key={field.id} className="block min-w-0">
      <span className="mb-1.5 block text-[15px] font-semibold">{field.label}</span>
      <span className={`${BOX} py-3`}>
        <input
          inputMode={field.id === 'american' || field.id === 'fractional' ? 'text' : 'decimal'}
          autoComplete="off"
          value={field.id === draft.field ? draft.text : (formatted?.[field.id] ?? '')}
          onChange={(event) =>
            change({ ...draft, field: field.id, text: event.target.value }, null)
          }
          aria-invalid={isBad && field.id === draft.field}
          aria-describedby={field.id === draft.field ? errorId : undefined}
          className={`${INPUT} ${size}`}
        />
        {field.suffix && <span className="text-xl font-bold text-muted">{field.suffix}</span>}
      </span>
      <span className="mt-1 block text-sm text-muted">{field.hint}</span>
    </label>
  )

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 sm:px-6">
      <PageTitle title="Odds" />
      {link && !linked && (
        <div className="mb-6">
          <Notice tone="warn">That bet link is not complete. Ask for it again.</Notice>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {MAIN_FIELDS.map((field) => renderField(field, 'text-4xl sm:text-6xl'))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {QUICK_CHANCES.map((chance) => (
          <button
            key={chance}
            type="button"
            onClick={() => change({ ...draft, field: 'percent', text: chance }, null)}
            className="min-h-10 rounded-full border border-line px-4 text-sm font-semibold hover:border-accent hover:text-accent"
          >
            {chance}%
          </button>
        ))}
      </div>
      <p id="odds-error" role="status" className="min-h-6 pt-2 text-[15px] text-bad">
        {isBad &&
          'That does not work as odds. US odds start at 100, a chance is between 0 and 100%, and decimal odds are above 1.'}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-3">
        {OTHER_FIELDS.map((field) => renderField(field, 'text-xl sm:text-3xl'))}
      </div>

      <section className="mt-10 border-t border-line pt-6" aria-label="Payout">
        <div className="flex items-end gap-4">
          <label className="w-32 shrink-0">
            <span className="mb-1.5 block text-[15px] font-semibold">You risk</span>
            <span className={`${BOX} py-3`}>
              <span className="text-2xl font-bold text-muted">$</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                value={draft.stakeText}
                onChange={(event) => change({ ...draft, stakeText: event.target.value }, exact)}
                className={`${INPUT} text-2xl`}
              />
            </span>
          </label>
          <div aria-live="polite" className="min-w-0 pb-1">
            <p className="text-[15px] font-semibold">You win</p>
            <p className="truncate text-4xl font-bold tracking-tight text-accent">
              {result ? formatCents(result.profitCents) : '–'}
            </p>
          </div>
        </div>
        <p className="mt-3 text-muted">
          {result && bet
            ? `Risk ${formatCents(bet.stakeCents)} to win ${formatCents(result.profitCents)} profit, for a ${formatCents(result.totalCents)} total payout.`
            : 'Enter a stake and odds to see the payout.'}
        </p>
        <div className="mt-5 flex gap-3">
          <ShareButton
            kind="primary"
            label="Share bet"
            className="flex-1"
            url={bet ? location.origin + betPath(bet) : undefined}
            isDisabled={!bet}
          />
          <Button kind="quiet" className="flex-1" onClick={save} disabled={!bet || isSaved}>
            {isSaved && <Icon name="check" size={18} />}
            {isSaved ? 'Saved' : 'Save bet'}
          </Button>
        </div>
      </section>

      {bets.length > 0 && <SavedBets bets={bets} onOpen={open} onRemove={remove} />}
      {toast}
    </div>
  )
}
