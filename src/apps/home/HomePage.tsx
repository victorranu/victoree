import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { formatWeekDates, formatWeekKey } from '../../../shared/week'
import { getArcadeSummary, type ArcadeSummary } from '../../api/arcade'
import { ApiError } from '../../api/client'
import { useVisitor } from '../../app/visitor-context'
import { useNow } from '../../design/useNow'
import { Icon } from '../../design/ui'
import { formatScore } from '../arcade/format'
import { byId, GAMES } from '../arcade/games/registry'
import { useFocus } from '../focus/focus-context'
import { formatClock, formatMinutes } from '../focus/timer'
import { describeSavedRound } from '../golf/saved-round'
import { describeSavedGame } from '../poker/saved-game'

const MINUTE_MS = 60_000

function timeLeft(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / MINUTE_MS))
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  if (days > 0) return `${days}d ${hours}h`
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`
}

function Hero() {
  const { visit, week } = useVisitor()
  const now = useNow(MINUTE_MS / 2)
  const isFirstVisit = visit !== null && visit.visitCount === 1
  return (
    <section className="grid gap-x-12 gap-y-6 pt-8 pb-10 sm:grid-cols-[auto_1fr] sm:items-end sm:pt-14">
      <div>
        <h1 aria-label={`Week ${week.weekNo}`}>
          <span className="mb-2 block text-lg font-semibold text-muted">Week</span>
          <span className="-ml-1 block text-[clamp(5.5rem,14vw,8.5rem)] leading-[0.78] font-bold tracking-[-0.06em]">
            {week.weekNo}
          </span>
        </h1>
        <p className="mt-4 text-lg font-semibold">{formatWeekDates(week)}</p>
      </div>
      <div className="sm:pb-1">
        {visit && (
          <div className="animate-fade">
            <p className="text-2xl font-bold tracking-tight sm:text-3xl">
              {isFirstVisit ? `Hi. You are ${visit.moniker}.` : `Welcome back, ${visit.moniker}.`}
            </p>
            <p className="mt-1 text-muted">
              {isFirstVisit
                ? 'That is your name here. No sign-up.'
                : `Visit ${visit.visitCount}, ${visit.weekVisits} this week.`}{' '}
              Boards reset in {timeLeft(week.endsAtMs - now)}.
            </p>
          </div>
        )}
        <Link
          to="/arcade"
          className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-(--arcade) px-6 font-semibold text-on-accent transition hover:opacity-90 active:scale-[0.98]"
        >
          Play a 60-second game
          <Icon name="chevron" size={18} />
        </Link>
      </div>
    </section>
  )
}

function AppCard({
  to,
  name,
  accent,
  big,
  children,
}: {
  to: string
  name: string
  accent: string
  big: string
  children: ReactNode
}) {
  return (
    <Link
      to={to}
      style={{ '--accent': accent } as CSSProperties}
      className="group flex min-h-40 flex-col justify-between rounded-3xl bg-soft p-5 transition hover:-translate-y-0.5 hover:shadow-float active:scale-[0.99]"
    >
      <span className="flex items-center justify-between font-semibold text-accent">
        {name}
        <span className="opacity-60 transition group-hover:translate-x-0.5">
          <Icon name="chevron" size={18} />
        </span>
      </span>
      <span>
        <span className="block truncate text-[1.65rem] leading-tight sm:text-[2rem] font-bold tracking-tight">
          {big}
        </span>
        <span className="block text-[15px] text-muted">{children}</span>
      </span>
    </Link>
  )
}

function yourBest(summary: ArcadeSummary | null): { big: string; line: string } {
  const best = summary?.games
    .filter((game) => game.you !== null)
    .sort((a, b) => a.you!.rank - b.you!.rank)[0]
  if (!best) return { big: `${GAMES.length} games`, line: 'One minute each. Or describe your own.' }
  const definition = byId.get(best.gameId)!
  return {
    big: formatScore(definition, best.you!.score),
    line: `Your best at ${definition.title}. #${best.you!.rank} this week.`,
  }
}

function AppCards({ summary }: { summary: ArcadeSummary | null }) {
  const focus = useFocus()
  const [round] = useState(describeSavedRound)
  const [poker] = useState(describeSavedGame)
  const arcade = yourBest(summary)
  const { running, todayS } = focus
  return (
    <section aria-label="Apps" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
      <div className="col-span-2 grid lg:col-span-1">
        <AppCard to="/arcade" name="World Circuit" accent="var(--arcade)" big={arcade.big}>
          {arcade.line}
        </AppCard>
      </div>
      <AppCard to="/golf" name="Golf" accent="var(--golf)" big={round?.big ?? 'Who pays?'}>
        {round?.line ?? 'Wolf, Skins, Snake and Flagstick, settled.'}
      </AppCard>
      <AppCard to="/poker" name="Poker" accent="var(--poker)" big={poker?.big ?? 'Cash out'}>
        {poker?.line ?? 'Buy-ins in, fewest payments out.'}
      </AppCard>
      <AppCard
        to="/focus"
        name="Focus"
        accent="var(--focus)"
        big={running ? formatClock(focus.remainingS) : todayS > 0 ? formatMinutes(todayS) : '25:00'}
      >
        {running ? 'On the clock now.' : todayS > 0 ? 'Focused today.' : 'A timer and a log.'}
      </AppCard>
      <AppCard to="/odds" name="Odds" accent="var(--odds)" big="20¢ = +400">
        Any price to any odds.
      </AppCard>
      <div className="col-span-2 grid lg:col-span-1">
        <AppCard to="/about" name="About" accent="var(--about)" big="Life Wisdom">
          Who made this, and the words behind it.
        </AppCard>
      </div>
    </section>
  )
}

function Leaders({ summary }: { summary: ArcadeSummary }) {
  const winners = summary.games.filter((game) => game.lastWinner !== null)
  return (
    <section className="py-12">
      <h2 className="mb-2 text-xl font-bold tracking-tight">This week’s leaders</h2>
      <ul>
        {GAMES.map((game) => {
          const leader = summary.games.find((entry) => entry.gameId === game.id)?.leader
          return (
            <li key={game.id} className="border-b border-line">
              <Link
                to={`/arcade/g/${game.id}`}
                className="flex min-h-14 items-center gap-4 hover:text-(--arcade)"
              >
                <span className="flex-1 font-semibold">{game.title}</span>
                {leader ? (
                  <>
                    <span className="text-muted">{leader.isYou ? 'You' : leader.moniker}</span>
                    <span className="min-w-16 text-right font-semibold">
                      {formatScore(game, leader.score)}
                    </span>
                  </>
                ) : (
                  <span className="text-muted">Be the first</span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      {winners.length > 0 && (
        <p className="mt-4 text-muted">
          {formatWeekKey(summary.lastWeekKey)} winners:{' '}
          {winners.map((game) => `${game.lastWinner} (${byId.get(game.gameId)!.title})`).join(', ')}
        </p>
      )}
    </section>
  )
}

export function HomePage() {
  const { visit } = useVisitor()
  const [summary, setSummary] = useState<ArcadeSummary | null>(null)
  const moniker = visit?.moniker
  useEffect(() => {
    if (!moniker) return
    const abort = new AbortController()
    getArcadeSummary(abort.signal).then(setSummary, (error: unknown) => {
      // The leaders are a bonus. Without them the page still works.
      if (error instanceof ApiError) console.warn('Leaders are not available', error.message)
    })
    return () => abort.abort()
  }, [moniker])
  return (
    <div className="mx-auto max-w-5xl px-4 pb-8 sm:px-6">
      <Hero />
      <AppCards summary={summary} />
      {summary && <Leaders summary={summary} />}
    </div>
  )
}
