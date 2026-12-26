import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  FORGE_GAME_ID_PREFIX,
  formatForgeScore,
  type ForgeGame,
  type MakerInfo,
} from '../../../../shared/forge'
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
import { MakerSheet } from './MakerSheet'
import { SandboxFrame, type SandboxHandle } from './SandboxFrame'
import { useEdit } from './useEdit'

function Player({
  game,
  maker,
  onChanged,
}: {
  game: ForgeGame
  /** Null for everyone but the person who made it. */
  maker: MakerInfo | null
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const gameId = FORGE_GAME_ID_PREFIX + game.publicId
  const path = `/arcade/forge/${game.publicId}`
  const sandbox = useRef<SandboxHandle>(null)
  const startedAtMs = useRef(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [openSheet, setOpenSheet] = useState<'none' | 'board' | 'comments' | 'maker'>('none')
  const run = useRun(game.boardId)
  const { social, problem: socialProblem, toggleLike, reload } = useSocial(gameId, true)

  const isMakerOpen = useRef(false)
  useEffect(() => {
    isMakerOpen.current = openSheet === 'maker'
  })
  const editing = useEdit(game.publicId, (isDone) => {
    // Never pulls the maker out of a run. If they closed the sheet, the button says it is ready.
    if (isDone && isMakerOpen.current) void navigate(`${path}/draft`)
    else onChanged()
  })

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
            {maker
              ? 'This one did not start. Edit it and say what should be simpler.'
              : 'This one did not start. Try another.'}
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
      {maker && (
        <div className="-mt-1 pb-2 text-center">
          <Button kind="plain" onClick={() => setOpenSheet('maker')}>
            {editing.progress
              ? 'Making your draft…'
              : maker.hasDraft
                ? 'Edit, your draft is ready'
                : 'Edit your game'}
          </Button>
        </div>
      )}
      <p aria-live="polite" className="min-h-6 text-center text-sm text-muted">
        {socialProblem}
      </p>
      {openSheet === 'maker' && maker && (
        <MakerSheet
          game={game}
          maker={maker}
          editing={editing}
          onChanged={() => {
            setOpenSheet('none')
            onChanged()
          }}
          onClose={() => setOpenSheet('none')}
        />
      )}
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
          <Leaderboard gameId={game.boardId} format={format} />
        </Sheet>
      )}
      {run.state.status !== 'playing' && (
        <ResultSheet
          gameId={game.boardId}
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
  const [loaded, setLoaded] = useState<{
    id: string
    game?: ForgeGame
    maker?: MakerInfo | null
    error?: string
  } | null>(null)
  const load = useCallback(
    (signal?: AbortSignal) =>
      getForgeGame(publicId, signal).then(
        ({ maker, ...game }) => setLoaded({ id: publicId, game, maker }),
        (error: unknown) => {
          if (error instanceof ApiError) setLoaded({ id: publicId, error: error.message })
        },
      ),
    [publicId],
  )
  useEffect(() => {
    const abort = new AbortController()
    void load(abort.signal)
    return () => abort.abort()
  }, [load])
  const current = loaded?.id === publicId ? loaded : null
  return (
    <div className="mx-auto max-w-[632px] px-4 pb-8">
      <ArcadeNav />
      {current?.game && (
        <Player
          key={current.game.boardId}
          game={current.game}
          maker={current.maker ?? null}
          onChanged={() => void load()}
        />
      )}
      {current?.error && (
        <div className="pt-8">
          <Notice tone="warn">{current.error}</Notice>
        </div>
      )}
    </div>
  )
}
