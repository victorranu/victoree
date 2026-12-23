import { useState } from 'react'
import { formatCents, parseDollars } from '../../../shared/money'
import { formatOdds, parseOdds, payout, type OddsField } from '../../../shared/odds'
import { PageTitle } from '../../design/ui'

const FIELDS: readonly { id: OddsField; label: string; hint: string; suffix?: string }[] = [
  { id: 'percent', label: 'Chance', hint: 'How likely it is', suffix: '%' },
  { id: 'american', label: 'American', hint: 'Profit on $100, or what wins $100' },
  { id: 'decimal', label: 'Decimal', hint: 'Total back per $1' },
  { id: 'fractional', label: 'Fractional', hint: 'Profit to stake' },
]
const QUICK_PRICES = ['10', '20', '25', '33.3', '50', '60', '75']

const BOX =
  'flex items-baseline rounded-2xl border-2 border-transparent bg-soft px-4 focus-within:border-accent'
const INPUT = 'w-full min-w-0 bg-transparent font-bold tracking-tight focus:outline-none'

/** Every field is live. Type in any one and the rest follow. */
export default function OddsPage() {
  const [edited, setEdited] = useState<{ field: OddsField; text: string }>({
    field: 'price',
    text: '20',
  })
  const [stakeText, setStakeText] = useState('10')
  const probability = parseOdds(edited.field, edited.text)
  const formatted = probability && formatOdds(probability)
  const stakeCents = parseDollars(stakeText)
  const result = probability && stakeCents !== null ? payout(probability, stakeCents) : null

  const valueOf = (field: OddsField) =>
    field === edited.field ? edited.text : (formatted?.[field] ?? '')
  const edit = (field: OddsField) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setEdited({ field, text: event.target.value })
  const isBad = edited.text.trim() !== '' && !probability
  const errorId = isBad ? 'odds-error' : undefined

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 sm:px-6">
      <PageTitle title="Odds" />
      <label className="block">
        <span className="mb-2 block font-semibold">Price of a $1 contract</span>
        <span className={`${BOX} py-2`}>
          <input
            inputMode="decimal"
            autoComplete="off"
            value={valueOf('price')}
            onChange={edit('price')}
            aria-invalid={isBad}
            aria-describedby={errorId}
            className={`${INPUT} text-7xl sm:text-8xl`}
          />
          <span className="text-5xl font-bold text-muted sm:text-6xl">¢</span>
        </span>
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK_PRICES.map((price) => (
          <button
            key={price}
            type="button"
            onClick={() => setEdited({ field: 'price', text: price })}
            className="min-h-10 rounded-full border border-line px-4 text-sm font-semibold hover:border-accent hover:text-accent"
          >
            {price}¢
          </button>
        ))}
      </div>
      <p id="odds-error" role="status" className="min-h-6 pt-2 text-[15px] text-bad">
        {isBad &&
          'That does not work as odds. A price is between 0 and 100¢, American odds start at 100, and decimal odds are above 1.'}
      </p>

      <div className="mt-2 grid grid-cols-2 gap-3">
        {FIELDS.map((field) => (
          <label key={field.id} className="block">
            <span className="mb-1.5 block text-[15px] font-semibold">{field.label}</span>
            <span className={`${BOX} py-3`}>
              <input
                inputMode={field.id === 'percent' || field.id === 'decimal' ? 'decimal' : 'text'}
                autoComplete="off"
                value={valueOf(field.id)}
                onChange={edit(field.id)}
                className={`${INPUT} text-3xl`}
              />
              {field.suffix && (
                <span className="text-2xl font-bold text-muted">{field.suffix}</span>
              )}
            </span>
            <span className="mt-1 block text-sm text-muted">{field.hint}</span>
          </label>
        ))}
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
                value={stakeText}
                onChange={(event) => setStakeText(event.target.value)}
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
          {result && stakeCents !== null
            ? `Risk ${formatCents(stakeCents)} to win ${formatCents(result.profitCents)} profit, for a ${formatCents(result.totalCents)} total payout.`
            : 'Enter a stake and a price to see the payout.'}
        </p>
      </section>
    </div>
  )
}
