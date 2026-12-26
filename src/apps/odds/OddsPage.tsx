import { useEffect, useState } from 'react'
import { useLocation, useMatch, useNavigate } from 'react-router'
import { formatCents, parseDollars } from '../../../shared/money'
import {
  betPath,
  formatOdds,
  parseBetLink,
  parseOdds,
  payout,
  stakeToWin,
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

/** Long enough to skip the numbers in between while someone is typing. */
const ADDRESS_DELAY_MS = 400

/** "10" or "18.52", the way a person would type it. */
const plainDollars = (cents: number) => (cents / 100).toFixed(2).replace(/\.00$/, '')

const draftOf = (bet: Bet): Draft => ({
  field: 'american',
  text: formatOdds(bet.odds).american,
  stakeText: plainDollars(bet.stakeCents),
})

/** Every field is live. Type in any one and the rest follow. */
export default function OddsPage() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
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
  const isWinTyped = draft.winText !== undefined
  const wantedCents = isWinTyped ? parseDollars(draft.winText!) : null
  const stakeCents = !isWinTyped
    ? parseDollars(draft.stakeText)
    : probability && wantedCents !== null
      ? stakeToWin(probability, wantedCents)
      : null
  const bet =
    probability && stakeCents !== null ? toBet(probability.num, probability.den, stakeCents) : null
  const result = bet && payout(bet.odds, bet.stakeCents)
  const isWinRounded = isWinTyped && result !== null && result.profitCents !== wantedCents
  const isSaved = bet !== null && bets.some((saved) => betPath(saved) === betPath(bet))

  // Phones share the address of the page, so it always names the bet on screen (DEC-039).
  // A broken link keeps its address, and its message, until something is typed.
  const isBrokenLink = link !== undefined && !linked
  const address = isBrokenLink ? null : bet ? betPath(bet) : '/odds'
  useEffect(() => {
    if (address === null || address === pathname) return
    const timer = setTimeout(
      () => navigate(address, { replace: true, state: { isSamePage: true } }),
      ADDRESS_DELAY_MS,
    )
    return () => clearTimeout(timer)
  }, [address, pathname, navigate])

  const change = (next: Draft, nextExact: Bet['odds'] | null) => {
    setDraft(next)
    setExact(nextExact)
    writeStored(DRAFT_KEY, next)
    if (isBrokenLink) navigate('/odds', { replace: true, state: { isSamePage: true } })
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

  const renderMoney = (
    label: string,
    value: string,
    onType: (text: string) => void,
    color = '',
  ) => (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[15px] font-semibold">{label}</span>
      <span className={`${BOX} py-3`}>
        <span className="text-2xl font-bold text-muted sm:text-4xl">$</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => onType(event.target.value)}
          className={`${INPUT} text-2xl sm:text-4xl ${color}`}
        />
      </span>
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
        <div className="grid grid-cols-2 gap-3">
          {renderMoney(
            'You risk',
            isWinTyped ? (bet ? plainDollars(bet.stakeCents) : '') : draft.stakeText,
            (stakeText) => change({ field: draft.field, text: draft.text, stakeText }, exact),
          )}
          {renderMoney(
            'You win',
            draft.winText ?? (result ? plainDollars(result.profitCents) : ''),
            (winText) => change({ ...draft, winText }, exact),
            'text-accent',
          )}
        </div>
        <p aria-live="polite" className="mt-3 text-muted">
          {result && bet
            ? `Risk ${formatCents(bet.stakeCents)} to win ${formatCents(result.profitCents)} profit, for a ${formatCents(result.totalCents)} total payout.`
            : 'Enter odds, then what you would risk or want to win.'}
          {isWinRounded && ' That is the closest whole cents allow.'}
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
