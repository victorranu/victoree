import { useEffect, useState } from 'react'
import { formatWeekKey } from '../../../../shared/week'
import { getBoard, type Board, type BoardRow } from '../../../api/arcade'
import { Segmented } from '../../../design/ui'

type Scope = 'week' | 'all'

export interface ScoreText {
  score: string
  detail: string | null
}

const SCOPES: readonly { value: Scope; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'all', label: 'All time' },
]

function Row({
  row,
  place,
  scope,
  text,
}: {
  row: BoardRow
  place: number
  scope: Scope
  text: ScoreText
}) {
  return (
    <tr className={`border-b border-line ${row.isYou ? 'font-bold text-accent' : ''}`}>
      <td className="w-8 py-3 align-top text-muted">{place}</td>
      <td className="py-3 pr-2">
        {row.moniker}
        {row.isYou && ' (you)'}
        <span className="block text-sm font-normal text-muted">
          {formatWeekKey(row.weekKey, scope === 'all')}, {row.visitCount}{' '}
          {row.visitCount === 1 ? 'visit' : 'visits'}
        </span>
      </td>
      <td className="py-3 text-right align-top font-bold whitespace-nowrap">
        {text.score}
        {text.detail && <span className="block text-sm font-normal text-muted">{text.detail}</span>}
      </td>
    </tr>
  )
}

/** The top 10 for one game, one row per device. */
export function Leaderboard({
  gameId,
  format,
  refreshKey = 0,
}: {
  gameId: string
  format: (score: number, tiebreak: number | null) => ScoreText
  refreshKey?: string | number
}) {
  const [scope, setScope] = useState<Scope>('week')
  const [loaded, setLoaded] = useState<{ key: string; board: Board | null } | null>(null)
  const key = `${gameId}|${scope}|${refreshKey}`

  useEffect(() => {
    const abort = new AbortController()
    getBoard(gameId, scope, abort.signal).then(
      (board) => setLoaded({ key, board }),
      () => !abort.signal.aborted && setLoaded({ key, board: null }),
    )
    return () => abort.abort()
  }, [gameId, scope, key])

  const isLoading = loaded?.key !== key
  const board = loaded?.board
  const isOutsideTop = board?.you && !board.rows.some((row) => row.isYou)
  return (
    <div>
      <Segmented label="Leaderboard" options={SCOPES} value={scope} onChange={setScope} />
      <div
        aria-busy={isLoading}
        className={`mt-2 min-h-24 transition-opacity ${isLoading ? 'opacity-40' : ''}`}
      >
        {board && board.rows.length > 0 && (
          <table className="w-full text-left">
            <thead className="sr-only">
              <tr>
                <th>Place</th>
                <th>Neighborhood, week and visits</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((row, index) => (
                <Row
                  key={row.moniker}
                  row={row}
                  place={index + 1}
                  scope={scope}
                  text={format(row.score, row.tiebreak)}
                />
              ))}
            </tbody>
          </table>
        )}
        {board && board.rows.length > 0 && (
          <p className="pt-3 text-sm text-muted">
            Each neighborhood shows once, with its best score.
          </p>
        )}
        {isOutsideTop && board.you && (
          <p className="py-3 font-semibold text-accent">
            You are #{board.you.rank} with {format(board.you.score, board.you.tiebreak).score}
          </p>
        )}
        {board?.rows.length === 0 && (
          <p className="py-8 text-center text-muted">
            {scope === 'week'
              ? 'No scores yet this week. Be the first.'
              : 'No scores yet. Be the first.'}
          </p>
        )}
        {loaded && !isLoading && !board && (
          <p className="py-8 text-center text-muted">
            The leaderboard did not load. Check your connection.
          </p>
        )}
      </div>
    </div>
  )
}
