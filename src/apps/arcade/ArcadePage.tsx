import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { ArcadeNav } from './ArcadeNav'
import { GameCard } from './feed/GameCard'
import { getOrCreateSeed, orderFeed } from './feed/order'
import { GAMES } from './games/registry'

/** The feed: one game per screen, snapping as you scroll. */
export default function ArcadePage() {
  const { slug } = useParams()
  const games = useMemo(() => orderFeed(GAMES, getOrCreateSeed(), slug), [slug])
  return (
    <div className="[--feed:calc(100dvh-var(--top)-var(--tabs)-3rem)]">
      <ArcadeNav />
      <div className="h-(--feed) snap-y snap-mandatory overflow-y-scroll overscroll-contain [scrollbar-width:none]">
        {games.map((game) => (
          <GameCard key={game.id} definition={game} />
        ))}
        <section className="flex h-(--feed) snap-start flex-col items-center justify-center px-6 text-center">
          <h2 className="max-w-md text-4xl font-bold tracking-tight text-balance">
            The next game is the one you describe.
          </h2>
          <p className="mt-3 max-w-sm text-muted">
            Write one sentence and play it about a minute later.
          </p>
          <Link
            to="/arcade/forge"
            className="mt-6 inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-semibold text-on-accent"
          >
            Make a game
          </Link>
        </section>
      </div>
    </div>
  )
}
