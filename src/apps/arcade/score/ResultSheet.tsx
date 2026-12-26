import type { ReactNode } from 'react'
import { Button, Notice, Sheet } from '../../../design/ui'
import { ShareButton } from '../../../design/ShareButton'
import type { RunState } from '../useRun'
import { Leaderboard, type ScoreText } from './Leaderboard'

/** What happened, where it ranks, and "again" one tap away. */
export function ResultSheet({
  gameId,
  gameTitle,
  sharePath,
  run,
  format,
  message,
  onAgain,
  onClose,
  children,
}: {
  gameId: string
  gameTitle: string
  /** The game's own page. A saved score is shared as an address under it. */
  sharePath: string
  run: Exclude<RunState, { status: 'playing' }>
  format: (score: number, tiebreak: number | null) => ScoreText
  message?: string | null
  onAgain: () => void
  onClose: () => void
  children?: ReactNode
}) {
  const text = format(run.result.score, run.result.tiebreak ?? null)
  const saved = run.status === 'saved' ? run.saved : null
  return (
    <Sheet title={gameTitle} onClose={onClose}>
      <div className="mb-5 text-center">
        <p className="text-6xl font-bold tracking-tight">{text.score}</p>
        {text.detail && <p className="mt-1 text-muted">{text.detail}</p>}
        {message && <p className="mt-2 font-medium text-warn">{message}</p>}
        <p aria-live="polite" className="mt-2 min-h-6 font-semibold text-accent">
          {run.status === 'saving' && <span className="text-muted">Saving…</span>}
          {saved &&
            `${saved.isWeekBest ? 'Your best this week.' : `Your best this week is still ${format(saved.week.score, saved.week.tiebreak).score}.`} #${saved.week.rank} this week, #${saved.allTime.rank} all time`}
        </p>
      </div>
      {run.status === 'unsaved' && (
        <div className="mb-5">
          <Notice tone="warn">{run.reason}</Notice>
        </div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3">
        <Button data-focus-first onClick={onAgain}>
          Play again
        </Button>
        <ShareButton
          label="Challenge"
          text={`I got ${text.score} in ${gameTitle}. Beat that.`}
          url={`${window.location.origin}${sharePath}${saved ? `/score/${saved.playId}` : ''}`}
          isDisabled={run.status === 'saving'}
          className="px-3"
        />
      </div>
      {run.status !== 'saving' && (
        <Leaderboard gameId={gameId} format={format} refreshKey={run.status} />
      )}
      {children}
    </Sheet>
  )
}
