import { scoreRound, type GolfResult } from '../../../shared/golf/engine'
import type { GolfRound } from '../../../shared/golf/types'
import { formatCents } from '../../../shared/money'
import { Settlement } from '../../design/Settlement'

function breakdown(round: GolfRound, result: GolfResult, id: string): string {
  const { wolf, skins, snake, flagstick } = round.settings
  const signed = (cents: number) => formatCents(cents, { signed: true })
  return [
    wolf.isOn && `Wolf ${signed(result.wolfCents[id])} (${result.wolfPoints[id]} pts)`,
    skins.isOn && `Skins ${signed(result.skinsCents[id])} (${result.skins[id]})`,
    snake.isOn && `Snake ${signed(result.snake.netCents[id])}`,
    flagstick.isOn && `Flagstick ${signed(result.flagstick.netCents[id])}`,
  ]
    .filter(Boolean)
    .join('  ·  ')
}

export function PayoutTab({ round }: { round: GolfRound }) {
  const result = scoreRound(round)
  return (
    <Settlement
      title="Golf"
      accent="#14733f"
      payments={result.payments}
      people={round.players.map((player) => ({
        id: player.id,
        name: player.name,
        cents: result.netCents[player.id],
        detail: breakdown(round, result, player.id),
      }))}
    />
  )
}
