import { formatCents } from '../../../shared/money'
import { buyInTotal, settlePoker, type PokerPlayer, type PokerTotals } from '../../../shared/poker'
import { CountField, MoneyField } from '../../design/fields'
import { Settlement } from '../../design/Settlement'
import { useStored } from '../../design/storage'
import { Button, FIELD, Icon, IconButton, Notice, PageTitle } from '../../design/ui'
import { useUndo } from '../../design/useUndo'
import {
  isPokerGame,
  MAX_POKER_PLAYERS,
  newPokerGame,
  newPokerPlayer,
  POKER_KEY,
} from './saved-game'

const chips = (count: number) =>
  `${count.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${count === 1 ? 'chip' : 'chips'}`

function PlayerRow({
  player,
  buyInCents,
  onChange,
  onRemove,
}: {
  player: PokerPlayer
  buyInCents: number
  onChange: (player: PokerPlayer) => void
  onRemove: (() => void) | null
}) {
  const { name, buyInsCents, chipsOut } = player
  const total = buyInTotal(player)
  return (
    <li className="border-b border-line py-4">
      <div className="flex items-center gap-2">
        <input
          aria-label="Player name"
          value={name}
          maxLength={24}
          onFocus={(event) => event.target.select()}
          onChange={(event) => onChange({ ...player, name: event.target.value })}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-transparent text-xl font-bold focus:outline-2 focus:outline-accent"
        />
        <span className={`text-xl font-bold ${total === 0 ? 'text-muted' : ''}`}>
          {formatCents(total)}
        </span>
        {onRemove && (
          <IconButton icon="close" label={`Remove ${name}`} className="-mr-3" onClick={onRemove} />
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {buyInsCents.map((cents, index) => (
          <button
            key={index}
            type="button"
            aria-label={`Remove ${formatCents(cents)} buy-in from ${name}`}
            onClick={() =>
              onChange({ ...player, buyInsCents: buyInsCents.filter((_, i) => i !== index) })
            }
            className="flex min-h-11 items-center gap-1 rounded-full bg-soft pr-2.5 pl-4 text-[15px] font-semibold"
          >
            {formatCents(cents).replace(/\.00$/, '')}
            <span className="text-muted">
              <Icon name="close" size={14} />
            </span>
          </button>
        ))}
        <Button
          kind={buyInsCents.length === 0 ? 'primary' : 'plain'}
          className="px-4"
          onClick={() => onChange({ ...player, buyInsCents: [...buyInsCents, buyInCents] })}
        >
          <Icon name="plus" size={16} />
          {buyInsCents.length === 0 ? 'Buy in' : 'Rebuy'}{' '}
          {formatCents(buyInCents).replace(/\.00$/, '')}
        </Button>
        <label className="ml-auto flex items-center gap-2 text-[15px] text-muted">
          Chips left
          <CountField
            label={`Chips ${name} has at the end`}
            value={chipsOut}
            onChange={(next) => onChange({ ...player, chipsOut: next })}
            className={`${FIELD} w-22! text-right font-semibold`}
          />
        </label>
      </div>
    </li>
  )
}

function Mismatch({
  totals,
  players,
  onShare,
  onGiveTo,
}: {
  totals: PokerTotals
  players: readonly PokerPlayer[]
  onShare: () => void
  onGiveTo: (playerId: string) => void
}) {
  const { difference } = totals
  const isShort = difference < 0
  const size = Math.abs(difference)
  const canFixOne = Number.isInteger(size)
  const candidates = players.filter((player) => isShort || (player.chipsOut ?? 0) >= size)
  return (
    <div className="animate-rise">
      <Notice tone="warn">
        <p className="text-lg font-bold">
          {chips(size)} {isShort ? 'missing' : 'too many'}
        </p>
        <p>
          {chips(totals.chipsIn)} went in and {chips(totals.chipsOut)} came out. Count again,
          starting with the biggest stack.{' '}
          {isShort ? 'Was a stack miscounted?' : 'Was a rebuy left out?'}
        </p>
      </Notice>
      <h3 className="mt-5 mb-2 font-semibold">Or fix it here</h3>
      <div className="flex flex-wrap gap-2">
        {canFixOne &&
          candidates.map((player) => (
            <Button
              key={player.id}
              kind="quiet"
              className="px-4"
              onClick={() => onGiveTo(player.id)}
            >
              {isShort
                ? `Give ${player.name} the missing ${size.toLocaleString('en-US')}`
                : `Take ${size.toLocaleString('en-US')} off ${player.name}`}
            </Button>
          ))}
        <Button kind="quiet" className="px-4" onClick={onShare}>
          Split the difference evenly
        </Button>
      </div>
    </div>
  )
}

export default function PokerPage() {
  const [game, setGame] = useStored(POKER_KEY, isPokerGame, () => newPokerGame())
  const { offerUndo, toast } = useUndo(setGame)
  const result = settlePoker(game)
  const { totals } = result
  const update = (change: Partial<typeof game>) => setGame((current) => ({ ...current, ...change }))
  const setPlayer = (next: PokerPlayer) =>
    setGame((current) => ({
      ...current,
      players: current.players.map((p) => (p.id === next.id ? next : p)),
    }))

  const removePlayer = (player: PokerPlayer) => {
    offerUndo(`Removed ${player.name}`, game)
    update({ players: game.players.filter((p) => p.id !== player.id) })
  }
  const startOver = () => {
    offerUndo('Started a new game', game)
    setGame(newPokerGame(game))
  }
  const giveDifferenceTo = (playerId: string) => {
    const player = game.players.find((p) => p.id === playerId)!
    offerUndo(`Changed ${player.name}’s chips`, game)
    setPlayer({ ...player, chipsOut: (player.chipsOut ?? 0) - totals.difference })
  }

  const isCountingChips = game.players.some((player) => player.chipsOut !== null)
  const uncounted = game.players.filter((player) => totals.uncountedIds.includes(player.id))
  return (
    <div className="mx-auto max-w-2xl px-4 pb-24 sm:px-6">
      <PageTitle title="Poker">
        <Button kind="quiet" onClick={startOver}>
          New game
        </Button>
      </PageTitle>

      <section aria-label="Table settings" className="grid grid-cols-3 gap-3">
        <MoneyField
          label="Usual buy-in"
          cents={game.buyInCents}
          onChange={(cents) => cents > 0 && update({ buyInCents: cents })}
        />
        <MoneyField
          label="Every"
          cents={game.rateCents}
          onChange={(cents) => cents > 0 && update({ rateCents: cents })}
        />
        <label className="block">
          <span className="mb-1 block text-sm font-semibold">gets you</span>
          <span className="relative block">
            <CountField
              label="Chips"
              value={game.rateChips}
              onChange={(next) => next && update({ rateChips: next })}
              className={`${FIELD} pr-14 font-semibold`}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted">
              chips
            </span>
          </span>
        </label>
      </section>

      <ul className="mt-4">
        {game.players.map((player) => (
          <PlayerRow
            key={player.id}
            player={player}
            buyInCents={game.buyInCents}
            onChange={setPlayer}
            onRemove={game.players.length > 2 ? () => removePlayer(player) : null}
          />
        ))}
      </ul>
      {game.players.length < MAX_POKER_PLAYERS && (
        <Button
          kind="plain"
          className="mt-2 -ml-3 px-3"
          onClick={() =>
            update({ players: [...game.players, newPokerPlayer(game.players.length + 1)] })
          }
        >
          <Icon name="plus" size={18} />
          Add a player
        </Button>
      )}

      <section aria-label="Results" className="mt-10">
        <h2 className="mb-4 flex items-baseline justify-between text-2xl font-bold tracking-tight">
          Settle up
          <span className="text-base font-semibold text-muted">
            {formatCents(totals.buyInCents)} in, {chips(totals.chipsIn)}
          </span>
        </h2>
        {result.status === 'counting' && (
          <p className="text-muted">
            {totals.buyInCents === 0
              ? 'Tap Buy in as people sit down. Everything saves itself.'
              : isCountingChips
                ? `Still to count: ${uncounted.map((player) => player.name).join(', ')}. Busted is 0.`
                : 'When the game ends, enter how many chips each player has left.'}
          </p>
        )}
        {result.status === 'mismatch' && (
          <Mismatch
            totals={totals}
            players={game.players}
            onGiveTo={giveDifferenceTo}
            onShare={() => update({ sharedDifference: totals.difference })}
          />
        )}
        {result.status === 'settled' && (
          <>
            {totals.difference !== 0 && (
              <div className="mb-4">
                <Notice>
                  {chips(Math.abs(totals.difference))} {totals.difference < 0 ? 'missing' : 'extra'}
                  , split evenly.{' '}
                  <button
                    type="button"
                    className="font-semibold underline"
                    onClick={() => update({ sharedDifference: null })}
                  >
                    Change
                  </button>
                </Notice>
              </div>
            )}
            <Settlement
              title="Poker night"
              accent="#9a2257"
              payments={result.payments}
              people={game.players.map((player) => ({
                id: player.id,
                name: player.name,
                cents: result.netCents[player.id],
                detail: `In for ${formatCents(buyInTotal(player))}, out with ${formatCents(buyInTotal(player) + result.netCents[player.id])}`,
              }))}
            />
          </>
        )}
      </section>
      {toast}
    </div>
  )
}
