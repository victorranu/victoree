import { useState } from 'react'
import { Link } from 'react-router'
import { formatWeekKey } from '../../../shared/week'
import { useVisitor } from '../../app/visitor-context'
import { ArcadeNav } from './ArcadeNav'
import { formatScore, formatTiebreak } from './format'
import { byId, GAMES } from './games/registry'
import { Leaderboard } from './score/Leaderboard'

export default function BoardsPage() {
  const { week } = useVisitor()
  const [gameId, setGameId] = useState(GAMES[0].id)
  const game = byId.get(gameId)!
  return (
    <div className="mx-auto max-w-[600px] px-4 pb-16">
      <ArcadeNav />
      <h1 className="pt-6 text-3xl font-bold tracking-tight">Leaderboards</h1>
      <p className="mt-1 mb-6 text-muted">
        {formatWeekKey(week.weekKey)}. Everyone starts fresh on Sunday at midnight, Pacific time.
      </p>
      <div role="tablist" aria-label="Game" className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {GAMES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={entry.id === gameId}
            onClick={() => setGameId(entry.id)}
            className={`min-h-11 rounded-2xl border px-2 text-[15px] font-semibold ${entry.id === gameId ? 'border-accent text-accent' : 'border-line text-muted hover:text-ink'}`}
          >
            {entry.title}
          </button>
        ))}
      </div>
      <Leaderboard
        gameId={gameId}
        format={(score, tiebreak) => ({
          score: formatScore(game, score),
          detail: formatTiebreak(game, tiebreak),
        })}
      />
      <Link
        to={`/arcade/g/${gameId}`}
        className="mt-6 flex min-h-12 items-center justify-center rounded-full bg-accent font-semibold text-on-accent"
      >
        Play {game.title}
      </Link>
    </div>
  )
}
