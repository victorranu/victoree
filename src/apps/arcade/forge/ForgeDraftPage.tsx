import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  formatForgeScore,
  type ForgeDraft,
  type ForgeGame,
  type MakerInfo,
} from '../../../../shared/forge'
import { ApiError } from '../../../api/client'
import { doAsMaker, getForgeDraft, getForgeGame, type MakerAction } from '../../../api/forge'
import { ConfirmButton } from '../../../design/ConfirmButton'
import { Button, Notice, Sheet } from '../../../design/ui'
import { ArcadeNav } from '../ArcadeNav'
import { ChangeForm } from './ChangeForm'
import { SandboxFrame, type SandboxHandle } from './SandboxFrame'
import { useEdit } from './useEdit'

/** Plays a draft. Nothing here is saved to a leaderboard. */
function Draft({
  draft,
  game,
  maker,
  onNewDraft,
}: {
  draft: ForgeDraft
  game: ForgeGame
  maker: MakerInfo
  onNewDraft: () => void
}) {
  const navigate = useNavigate()
  const sandbox = useRef<SandboxHandle>(null)
  const [isBroken, setIsBroken] = useState(false)
  const [score, setScore] = useState<number | null>(null)
  const [isChanging, setIsChanging] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const editing = useEdit(game.publicId, (isDone) => isDone && onNewDraft())
  const path = `/arcade/forge/${game.publicId}`

  const run = async (action: MakerAction) => {
    setProblem(null)
    try {
      await doAsMaker(game.publicId, action)
      void navigate(path, { replace: true })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
    }
  }
  const again = () => {
    setScore(null)
    sandbox.current?.restart()
  }

  return (
    <>
      <header className="py-5 text-center">
        <p className="text-sm font-semibold text-accent">Draft, only you can see this</p>
        <h1 className="text-2xl font-bold tracking-tight">{draft.title}</h1>
        <p className="mt-0.5 text-[15px] text-muted">{draft.spec.instructions}</p>
      </header>
      {isBroken ? (
        <Notice tone="warn">
          This draft did not start. Ask for the change in other words, or throw it away. The game
          everyone plays is fine.
        </Notice>
      ) : (
        <div className="game-screen mx-auto max-w-[min(600px,calc(100dvh-var(--top)-var(--tabs)-19rem))] rounded-2xl bg-(--wc-bg) p-2">
          <SandboxFrame
            ref={sandbox}
            code={draft.code}
            title={draft.title}
            isPaused={isChanging}
            onPress={() => {}}
            onOver={setScore}
            onFail={(reason) => {
              console.warn(`Draft of ${game.publicId} failed: ${reason}`)
              setIsBroken(true)
            }}
          />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2 pt-4">
        {!isBroken && (
          <Button onClick={() => void run({ action: 'publish', draftId: draft.id })}>
            Use this version
          </Button>
        )}
        <Button kind="quiet" onClick={() => setIsChanging(true)}>
          Change more
        </Button>
        <ConfirmButton
          isSubtle
          label="Throw away"
          onConfirm={() => void run({ action: 'discard' })}
        />
      </div>
      <p className="mx-auto max-w-sm pt-3 text-center text-sm text-balance text-muted">
        {maker.otherPlayers > 0
          ? `${maker.otherPlayers} other ${maker.otherPlayers === 1 ? 'person has a score' : 'people have scores'} on the version out now. This one starts a new leaderboard.`
          : 'This version starts its own leaderboard. The link, likes and comments stay.'}
      </p>
      {problem && (
        <div className="mt-4">
          <Notice tone="warn">{problem}</Notice>
        </div>
      )}
      {isChanging && (
        <Sheet title="Change this draft" onClose={() => setIsChanging(false)}>
          <ChangeForm editing={editing} left={maker.editsLeft} perDay={maker.editsPerDay} />
        </Sheet>
      )}
      {score !== null && (
        <Sheet title={draft.title} onClose={again}>
          <div className="mb-6 text-center">
            <p className="text-6xl font-bold tracking-tight">
              {formatForgeScore(draft.spec, score)}
            </p>
            <p className="mt-2 text-muted">Drafts do not save scores.</p>
          </div>
          <Button data-focus-first className="w-full" onClick={again}>
            Play again
          </Button>
        </Sheet>
      )}
    </>
  )
}

export default function ForgeDraftPage() {
  const { publicId = '' } = useParams()
  const [loaded, setLoaded] = useState<{
    draft: ForgeDraft
    game: ForgeGame
    maker: MakerInfo
  } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(
    (signal?: AbortSignal) =>
      Promise.all([getForgeDraft(publicId, signal), getForgeGame(publicId, signal)]).then(
        ([draft, { maker, ...game }]) => maker && setLoaded({ draft, game, maker }),
        (error: unknown) => {
          if (error instanceof ApiError) setProblem(error.message)
        },
      ),
    [publicId],
  )
  useEffect(() => {
    const abort = new AbortController()
    void load(abort.signal)
    return () => abort.abort()
  }, [load])

  return (
    <div className="mx-auto max-w-[632px] px-4 pb-8">
      <ArcadeNav />
      {loaded && <Draft key={loaded.draft.id} {...loaded} onNewDraft={() => void load()} />}
      {problem && (
        <div className="space-y-4 pt-8">
          <Notice tone="warn">{problem}</Notice>
          <Link to={`/arcade/forge/${publicId}`} className="font-semibold text-accent">
            Go to the game
          </Link>
        </div>
      )}
    </div>
  )
}
