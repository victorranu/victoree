import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { MAX_PROMPT_CHARS, type ForgeGameSummary, type ForgeStage } from '../../../../shared/forge'
import { ApiError } from '../../../api/client'
import { buildGame, getForge } from '../../../api/forge'
import { useVisitor } from '../../../app/visitor-context'
import { useNow } from '../../../design/useNow'
import { Button, Icon, Notice } from '../../../design/ui'
import { ArcadeNav } from '../ArcadeNav'

const IDEAS = [
  'Vent heat from a battery pack before it boils over',
  'Catch falling lemons in a bucket, miss three and you are out',
  'Park a tiny EV on the charger before time runs out',
]

interface Progress {
  startedAtMs: number
  stage: ForgeStage
  title: string | null
  lines: number
}

const STAGES: readonly ForgeStage[] = ['read', 'build', 'check']

function stageLabel(stage: ForgeStage, progress: Progress): string {
  if (stage === 'read') return progress.title ? `Planned “${progress.title}”` : 'Reading your idea'
  if (stage === 'check') return 'Checking that it is safe to play'
  return progress.lines > 0
    ? `Writing the game, ${progress.lines} lines so far`
    : 'Writing the game'
}

/** Real steps with real numbers, straight from the server. */
function BuildProgress({ progress }: { progress: Progress }) {
  const now = useNow(1000)
  const current = STAGES.indexOf(progress.stage)
  return (
    <div className="animate-rise rounded-3xl bg-soft p-6" role="status">
      <ol className="space-y-4">
        {STAGES.map((stage, index) => (
          <li
            key={stage}
            className={`flex items-center gap-3 ${index > current ? 'text-muted' : 'font-semibold'}`}
          >
            <span
              className={`grid size-7 shrink-0 place-items-center rounded-full ${index < current ? 'bg-accent text-on-accent' : index === current ? 'animate-pulse border-2 border-accent' : 'border-2 border-line'}`}
            >
              {index < current && <Icon name="check" size={16} />}
            </span>
            {stageLabel(stage, progress)}
          </li>
        ))}
      </ol>
      <p aria-hidden className="mt-5 text-sm text-muted">
        {Math.max(0, Math.round((now - progress.startedAtMs) / 1000))} seconds. Most games take
        about a minute.
      </p>
    </div>
  )
}

function GameList({ games }: { games: ForgeGameSummary[] }) {
  return (
    <section className="mt-12">
      <h2 className="mb-1 text-xl font-bold tracking-tight">Play one people made</h2>
      <ul>
        {games.map((game) => (
          <li key={game.publicId} className="border-b border-line">
            <Link
              to={`/arcade/forge/${game.publicId}`}
              className="flex min-h-14 items-center gap-3 hover:text-accent"
            >
              <span className="flex-1 font-semibold">{game.title}</span>
              <span className="text-muted">{game.creator}</span>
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
    setProgress({ startedAtMs: Date.now(), stage: 'read', title: null, lines: 0 })
    try {
      const publicId = await buildGame(prompt.trim(), (update) =>
        setProgress((previous) => {
          if (!previous) return previous
          if (update.type === 'progress') return { ...previous, lines: update.lines }
          if (update.type !== 'stage') return previous
          return {
            ...previous,
            stage: update.stage,
            title: update.title ?? previous.title,
            lines: update.stage === 'build' ? 0 : previous.lines,
          }
        }),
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
        <BuildProgress progress={progress} />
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
      {info && !progress && <GameList games={info.recent} />}
    </div>
  )
}
