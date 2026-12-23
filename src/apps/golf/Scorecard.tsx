import { skinsByHole } from '../../../shared/golf/engine'
import type { GolfHole, GolfRound } from '../../../shared/golf/types'

const total = (values: (number | undefined)[]) =>
  values.reduce<number>((sum, value) => sum + (value ?? 0), 0)

function Nine({
  round,
  holes,
  skins,
  label,
  onOpenHole,
}: {
  round: GolfRound
  holes: GolfHole[]
  skins: ({ id: string } | null)[]
  label: string
  onOpenHole: (index: number) => void
}) {
  return (
    <div className="mb-8 overflow-x-auto">
      <table className="w-full min-w-[30rem] text-center">
        <thead>
          <tr className="text-sm">
            <th className="sticky left-0 bg-page text-left font-semibold">Hole</th>
            {holes.map((hole) => (
              <th key={hole.number}>
                <button
                  type="button"
                  aria-label={`Open hole ${hole.number}`}
                  onClick={() => onOpenHole(hole.number - 1)}
                  className="min-h-11 w-full min-w-9 rounded-lg font-bold text-accent hover:bg-soft"
                >
                  {hole.number}
                </button>
              </th>
            ))}
            <th className="font-semibold text-muted">{label}</th>
          </tr>
          <tr className="border-b border-line text-sm text-muted">
            <th className="sticky left-0 bg-page py-1 text-left font-normal">Par</th>
            {holes.map((hole) => (
              <td key={hole.number}>{hole.par}</td>
            ))}
            <td>{total(holes.map((hole) => hole.par))}</td>
          </tr>
        </thead>
        <tbody>
          {round.players.map((player) => (
            <tr key={player.id} className="border-b border-line">
              <th className="sticky left-0 max-w-24 truncate bg-page py-2.5 pr-2 text-left font-semibold">
                {player.name}
              </th>
              {holes.map((hole) => {
                const hasSkin =
                  round.settings.skins.isOn && skins[hole.number - 1]?.id === player.id
                return (
                  <td key={hole.number}>
                    <span
                      className={`inline-grid size-7 place-items-center rounded-full ${hasSkin ? 'bg-accent font-bold text-on-accent' : ''}`}
                    >
                      {hole.strokes[player.id] ?? <span className="text-muted">·</span>}
                    </span>
                  </td>
                )
              })}
              <td className="font-bold">
                {total(holes.map((hole) => hole.strokes[player.id])) || ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The whole card at a glance. Tap a hole to change it. */
export function Scorecard({
  round,
  onOpenHole,
}: {
  round: GolfRound
  onOpenHole: (index: number) => void
}) {
  const skins = skinsByHole(round)
  const shared = { round, skins, onOpenHole }
  return (
    <>
      <Nine {...shared} holes={round.holes.slice(0, 9)} label="Out" />
      {round.holes.length > 9 && <Nine {...shared} holes={round.holes.slice(9)} label="In" />}
      <p className="text-muted">
        Tap a hole number to change it.{round.settings.skins.isOn && ' A filled circle is a skin.'}
      </p>
    </>
  )
}
