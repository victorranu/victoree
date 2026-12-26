import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { MAX_PROMPT_CHARS, type ForgeGameSummary } from '../../../../shared/forge'
import { ApiError } from '../../../api/client'
import { buildGame, getForge } from '../../../api/forge'
import { useVisitor } from '../../../app/visitor-context'
import { Button, Icon, Notice } from '../../../design/ui'
import { ArcadeNav } from '../ArcadeNav'
import { BuildProgress } from './BuildProgress'
import { advanceProgress, startProgress, type Progress } from './progress'

const IDEAS = [
  'Vent heat from a battery pack before it boils over',
  'Hop a cable car over potholes, one crash and you are out',
  'Park a tiny EV on the charger before time runs out',
]

function GameList({
  title,
  games,
  isMine = false,
}: {
  title: string
  games: ForgeGameSummary[]
  isMine?: boolean
}) {
  return (
    <section aria-label={title} className="mt-12">
      <h2 className="mb-1 text-xl font-bold tracking-tight">{title}</h2>
      <ul>
        {games.map((game) => (
          <li key={game.publicId} className="border-b border-line">
            <Link
              to={`/arcade/forge/${game.publicId}`}
              className="flex min-h-14 items-center gap-3 hover:text-accent"
            >
              <span className="flex-1 font-semibold">{game.title}</span>
              {!isMine && <span className="text-muted">{game.creator}</span>}
              <Icon name="chevron" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function ForgePage() {
  const { visit } = useVisitor()
  const navigate = useNavigate()
  const [info, setInfo] = useState<Awaited<ReturnType<typeof getForge>> | null>(null)
  const [prompt, setPrompt] = useState('')
  const [progress, setProgress] = useState<Progress | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const isOff = visit !== null && !visit.isAiReady

  const moniker = visit?.moniker
  useEffect(() => {
    if (!moniker) return
    const abort = new AbortController()
    getForge(abort.signal).then(setInfo, (error: unknown) => {
      if (error instanceof ApiError) setProblem(error.message)
    })
    return () => abort.abort()
  }, [moniker])

  const build = async (event: FormEvent) => {
    event.preventDefault()
    setProblem(null)
    setProgress(startProgress())
    try {
      const publicId = await buildGame(prompt.trim(), (update) =>
        setProgress((previous) => previous && advanceProgress(previous, update)),
      )
      void navigate(`/arcade/forge/${publicId}`)
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
      setProgress(null)
      getForge().then(setInfo, () => {})
    }
  }

  return (
    <div className="mx-auto max-w-[600px] px-4 pb-16">
      <ArcadeNav />
      <h1 className="pt-6 text-4xl font-bold tracking-tight text-balance">
        Describe a game. Then play it.
      </h1>
      <p className="mt-2 mb-6 text-muted">
        One sentence is plenty: what you do, how you lose, what counts as a good score.
      </p>

      {isOff && (
        <div className="mb-6">
          <Notice>
            Making new games is not switched on yet. You can still play the ones below.
          </Notice>
        </div>
      )}
      {progress ? (
        <BuildProgress progress={progress} subject="idea" />
      ) : (
        <form onSubmit={build}>
          <label htmlFor="idea" className="sr-only">
            Your game idea
          </label>
          <textarea
            id="idea"
            rows={3}
            maxLength={MAX_PROMPT_CHARS}
            disabled={isOff}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={IDEAS[0]}
            className="block w-full resize-none rounded-3xl border-2 border-transparent bg-soft p-5 text-xl leading-snug placeholder:text-muted focus:border-accent focus:outline-none disabled:opacity-60"
          />
          {!isOff && (
            <div className="mt-3 flex flex-wrap gap-2">
              {IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setPrompt(idea)}
                  className="rounded-2xl border border-line px-3 py-2 text-left text-sm font-medium text-muted hover:border-accent hover:text-accent"
                >
                  {idea}
                </button>
              ))}
            </div>
          )}
          <div className="mt-5 flex items-center justify-between gap-4">
            <span className="text-sm text-muted">
              {info && !isOff && `${info.left} of ${info.perDay} left today`}
            </span>
            <Button
              type="submit"
              className="px-8"
              disabled={isOff || prompt.trim().length < 8 || info?.left === 0}
            >
              <Icon name="sparkle" size={18} />
              Build it
            </Button>
          </div>
        </form>
      )}
      {problem && (
        <div className="mt-5">
          <Notice tone="warn">{problem}</Notice>
        </div>
      )}
      {info && !progress && info.mine.length > 0 && (
        <GameList title="Your games" games={info.mine} isMine />
      )}
      {info && !progress && (
        <GameList
          title="Play one people made"
          games={info.recent.filter(
            (game) => !info.mine.some((own) => own.publicId === game.publicId),
          )}
        />
      )}
    </div>
  )
}
