import { formatCents } from '../../shared/money'
import type { Payment } from '../../shared/settle'
import { drawResults } from './results-picture'
import { ShareButton } from './ShareButton'

export interface PersonNet {
  id: string
  name: string
  cents: number
  detail?: string
}

function summaryText(
  title: string,
  people: readonly PersonNet[],
  payments: readonly Payment[],
): string {
  const nameOf = new Map(people.map((person) => [person.id, person.name]))
  const nets = people.map(
    (person) => `${person.name} ${formatCents(person.cents, { signed: true })}`,
  )
  const pays = payments.map(
    (p) => `${nameOf.get(p.fromId)} pays ${nameOf.get(p.toId)} ${formatCents(p.cents)}`,
  )
  return [title, '', ...nets, '', ...(pays.length > 0 ? pays : ['All square.'])].join('\n')
}

/** Who pays whom, then where everyone ended up. Golf and Poker finish the same way. */
export function Settlement({
  title,
  accent,
  people,
  payments,
}: {
  title: string
  /** Color of the shared picture, always from the light theme. */
  accent: string
  people: readonly PersonNet[]
  payments: readonly Payment[]
}) {
  const nameOf = new Map(people.map((person) => [person.id, person.name]))
  const ranked = [...people].sort((a, b) => b.cents - a.cents)
  return (
    <div className="animate-fade">
      {payments.length === 0 ? (
        <p className="py-8 text-center text-3xl font-bold tracking-tight">All square.</p>
      ) : (
        <ul className="space-y-2" aria-label="Payments">
          {payments.map((payment) => (
            <li
              key={`${payment.fromId}-${payment.toId}`}
              className="flex items-center justify-between gap-4 rounded-2xl bg-soft px-5 py-4"
            >
              <span className="min-w-0 text-lg">
                <span className="font-bold">{nameOf.get(payment.fromId)}</span>
                <span className="text-muted"> pays </span>
                <span className="font-bold">{nameOf.get(payment.toId)}</span>
              </span>
              <span className="text-2xl font-bold tracking-tight">
                {formatCents(payment.cents)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <ShareButton
        kind="primary"
        className="mt-4 min-h-12 w-full"
        label="Share the results"
        text={summaryText(title, people, payments)}
        drawPicture={() => drawResults(title, accent, people, payments)}
      />
      <ul className="mt-8" aria-label="Net for each player">
        {ranked.map((person) => (
          <li key={person.id} className="border-b border-line py-3">
            <span className="flex justify-between gap-4 text-lg font-semibold">
              <span className="truncate">{person.name}</span>
              <span
                className={
                  person.cents > 0 ? 'text-good' : person.cents < 0 ? 'text-bad' : 'text-muted'
                }
              >
                {formatCents(person.cents, { signed: true })}
              </span>
            </span>
            {person.detail && <span className="block text-sm text-muted">{person.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
