import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { FORGE_GAME_ID_PREFIX, formatForgeScore, type ForgeGame } from '../../../../shared/forge'
import { ApiError } from '../../../api/client'
import { getForgeGame } from '../../../api/forge'
import { ShareButton } from '../../../design/ShareButton'
import { Button, Notice, Sheet } from '../../../design/ui'
import { ArcadeNav } from '../ArcadeNav'
import { Leaderboard } from '../score/Leaderboard'
import { ResultSheet } from '../score/ResultSheet'
import { CommentButton } from '../social/CommentButton'
import { CommentsSheet } from '../social/CommentsSheet'
import { LikeButton } from '../social/LikeButton'
import { useSocial } from '../social/useSocial'
import { useRun } from '../useRun'
import { SandboxFrame, type SandboxHandle } from './SandboxFrame'

function Player({ game }: { game: ForgeGame }) {
  const gameId = FORGE_GAME_ID_PREFIX + game.publicId
  const path = `/arcade/forge/${game.publicId}`
  const sandbox = useRef<SandboxHandle>(null)
  const startedAtMs = useRef(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [openSheet, setOpenSheet] = useState<'none' | 'board' | 'comments'>('none')
  const run = useRun(gameId)
  const { social, problem: socialProblem, toggleLike, reload } = useSocial(gameId, true)

  const begin = () => {
    if (startedAtMs.current === 0) startedAtMs.current = Date.now()
    run.begin()
  }
  const finish = (score: number) => {
    const durationMs = startedAtMs.current === 0 ? 0 : Date.now() - startedAtMs.current
    void run.finish({ score, durationMs, clicks: 0 })
  }
  const again = () => {
    startedAtMs.current = 0
    run.again()
    sandbox.current?.restart()
  }
  const format = (score: number) => ({ score: formatForgeScore(game.spec, score), detail: null })

  return (
    <>
      <header className="py-5 text-center">
        <h1 className="text-2xl font-bold tracking-tight">{game.title}</h1>
        <p className="mt-0.5 text-[15px] text-muted">{game.spec.instructions}</p>
        <p className="text-sm text-muted">Made by {game.creator}</p>
      </header>
      {problem ? (
        <div className="space-y-4">
          <Notice tone="warn">
            This one did not start. Try describing the idea in a simpler way.
          </Notice>
          <Link
            to="/arcade/forge"
            className="flex min-h-12 items-center justify-center rounded-full bg-accent font-semibold text-on-accent"
          >
            Back to Make a game
          </Link>
        </div>
      ) : (
        <div className="game-screen mx-auto max-w-[min(600px,calc(100dvh-var(--top)-var(--tabs)-17rem))] rounded-2xl bg-(--wc-bg) p-2">
          <SandboxFrame
            ref={sandbox}
            code={game.code}
            title={game.title}
            isPaused={openSheet !== 'none'}
            onPress={begin}
            onOver={finish}
            onFail={(reason) => {
              console.warn(`Forge game ${game.publicId} failed: ${reason}`)
              setProblem(reason)
            }}
          />
        </div>
      )}
      <div className="flex justify-center gap-2 py-4">
        <LikeButton social={social} onToggle={() => void toggleLike()} />
        <CommentButton social={social} onOpen={() => setOpenSheet('comments')} />
        <Button kind="quiet" className="px-3!" onClick={() => setOpenSheet('board')}>
          Leaderboard
        </Button>
        <ShareButton
          text={`Try ${game.title}, made on Sweet Victoree.`}
          url={window.location.origin + path}
          className="px-3!"
          isIconOnly
        />
      </div>
      <p aria-live="polite" className="min-h-6 text-center text-sm text-muted">
        {socialProblem}
      </p>
      {openSheet === 'comments' && (
        <CommentsSheet
          gameId={gameId}
          gameTitle={game.title}
          onChange={() => void reload()}
          onClose={() => setOpenSheet('none')}
        />
      )}
      {openSheet === 'board' && (
        <Sheet title={game.title} onClose={() => setOpenSheet('none')}>
          <Leaderboard gameId={gameId} format={format} />
        </Sheet>
      )}
      {run.state.status !== 'playing' && (
        <ResultSheet
          gameId={gameId}
          gameTitle={game.title}
          sharePath={path}
          run={run.state}
          format={format}
          onAgain={again}
          onClose={again}
        />
      )}
    </>
  )
}

export default function ForgeGamePage() {
  const { publicId = '' } = useParams()
  const [loaded, setLoaded] = useState<{ id: string; game?: ForgeGame; error?: string } | null>(
    null,
  )
  useEffect(() => {
    const abort = new AbortController()
    getForgeGame(publicId, abort.signal).then(
      (game) => setLoaded({ id: publicId, game }),
      (error: unknown) => {
        if (error instanceof ApiError) setLoaded({ id: publicId, error: error.message })
      },
    )
    return () => abort.abort()
  }, [publicId])
  const current = loaded?.id === publicId ? loaded : null
  return (
    <div className="mx-auto max-w-[632px] px-4 pb-8">
      <ArcadeNav />
      {current?.game && <Player key={publicId} game={current.game} />}
      {current?.error && (
        <div className="pt-8">
          <Notice tone="warn">{current.error}</Notice>
        </div>
      )}
    </div>
  )
}
