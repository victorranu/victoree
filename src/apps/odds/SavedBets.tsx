import { formatCents } from '../../../shared/money'
import { betPath, formatOdds, payout, type Bet } from '../../../shared/odds'
import { IconButton } from '../../design/ui'

export function SavedBets({
  bets,
  onOpen,
  onRemove,
}: {
  bets: readonly Bet[]
  onOpen: (bet: Bet) => void
  onRemove: (bet: Bet) => void
}) {
  return (
    <section className="mt-10 border-t border-line pt-6" aria-labelledby="saved-bets">
      <h2 id="saved-bets" className="font-semibold">
        Saved bets
      </h2>
      <p className="text-sm text-muted">Kept on this device. Tap one to open it.</p>
      <ul className="mt-2">
        {bets.map((bet) => {
          const { percent, american } = formatOdds(bet.odds)
          const { totalCents } = payout(bet.odds, bet.stakeCents)
          return (
            <li key={betPath(bet)} className="flex items-center gap-2 border-b border-line">
              <button
                type="button"
                onClick={() => onOpen(bet)}
                className="min-w-0 flex-1 py-3 text-left hover:text-accent"
              >
                <span className="block text-lg font-bold tracking-tight">
                  {american} <span className="font-medium text-muted">({percent}%)</span>
                </span>
                <span className="block truncate text-[15px] text-muted">
                  {formatCents(bet.stakeCents)} pays {formatCents(totalCents)}
                </span>
              </button>
              <IconButton
                icon="close"
                label={`Remove ${american} for ${formatCents(bet.stakeCents)}`}
                onClick={() => onRemove(bet)}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
