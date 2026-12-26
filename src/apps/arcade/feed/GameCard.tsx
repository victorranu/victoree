import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ShareButton } from '../../../design/ShareButton'
import { Button, Sheet } from '../../../design/ui'
import { formatScore, formatTiebreak, instructionsFor } from '../format'
import type { GameDefinition, GameResult } from '../games/types'
import { Leaderboard } from '../score/Leaderboard'
import { ResultSheet } from '../score/ResultSheet'
import { CommentButton } from '../social/CommentButton'
import { CommentsSheet } from '../social/CommentsSheet'
import { LikeButton } from '../social/LikeButton'
import { useSocial } from '../social/useSocial'
import { useRun } from '../useRun'
import { GameFrame } from './GameFrame'

/**
 * How much taller than wide each game's board is, and the fixed size of any text above or beside
 * it, so the whole game always fits (Law 1).
 */
const SCREEN: Record<string, { ratio: number; extraPx: number; sidePx?: number }> = {
  'dendrite-dodge': { ratio: 1, extraPx: 36 },
  'electrolyte-flow': { ratio: 1, extraPx: 0 },
  'fast-charger': { ratio: 1.25, extraPx: 0 },
  'heat-sink': { ratio: 1, extraPx: 0 },
  'lithium-plating': { ratio: 2, extraPx: 0, sidePx: 160 },
}
const SCREEN_PADDING_PX = 16

function LearnMore({ definition, onClose }: { definition: GameDefinition; onClose: () => void }) {
  const { primary, tiebreak } = definition.scoring
  return (
    <Sheet title={definition.title} onClose={onClose}>
      <p className="text-lg leading-relaxed">{definition.tagline.replaceAll('\n', ' ')}</p>
      <p className="mt-4 text-muted">
        Scored by {primary.label.toLowerCase()}. {primary.direction === 'desc' ? 'Higher' : 'Lower'}{' '}
        is better.
        {tiebreak && ` Ties go to the smaller ${tiebreak.label.toLowerCase()}.`}
      </p>
    </Sheet>
  )
}

export function GameCard({ definition }: { definition: GameDefinition }) {
  const cardRef = useRef<HTMLElement>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [runKey, setRunKey] = useState(0)
  const [openSheet, setOpenSheet] = useState<'none' | 'about' | 'board' | 'comments'>('none')
  const [isTouch] = useState(() => matchMedia('(pointer: coarse)').matches)
  const run = useRun(definition.id)
  const { begin } = run
  const { social, problem, toggleLike, reload } = useSocial(definition.id, isVisible)
  const isPaused = !isVisible || openSheet !== 'none'

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), {
      threshold: 0.6,
    })
    observer.observe(cardRef.current!)
    return () => observer.disconnect()
  }, [])

  // Lithium Plating starts from the keyboard, so a key press also starts the clock.
  useEffect(() => {
    if (isPaused || definition.verb !== 'place') return
    const onKey = () => begin()
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [isPaused, definition, begin])

  const reset = () => {
    run.again()
    setRunKey((key) => key + 1)
  }
  const format = (score: number, tiebreak: number | null) => ({
    score: formatScore(definition, score),
    detail: formatTiebreak(definition, tiebreak),
  })
  const { ratio, extraPx, sidePx = 0 } = SCREEN[definition.id]
  const screenStyle = {
    maxWidth: `min(600px, calc((var(--feed) - 13.5rem - ${extraPx + SCREEN_PADDING_PX}px) / ${ratio} + ${SCREEN_PADDING_PX + sidePx}px))`,
  } as CSSProperties

  return (
    <section
      ref={cardRef}
      aria-label={definition.title}
      className="flex h-(--feed) snap-start snap-always flex-col items-center px-4"
    >
      <header className="flex h-24 w-full max-w-[600px] flex-col justify-center text-center">
        <h2 className="text-2xl font-bold tracking-tight">{definition.title}</h2>
        <p className="mt-0.5 text-[15px] leading-snug text-muted">
          {instructionsFor(definition, isTouch)}
        </p>
      </header>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <div
          style={screenStyle}
          onPointerDownCapture={begin}
          className="game-screen flex w-full items-center justify-center rounded-2xl bg-(--wc-bg) p-2 select-none"
        >
          <GameFrame
            definition={definition}
            runKey={runKey}
            isVisible={isVisible}
            isPaused={isPaused}
            onGameOver={(result: GameResult) => void run.finish(result)}
          />
        </div>
      </div>
      <div className="flex h-18 w-full max-w-[600px] items-center justify-center gap-2">
        <LikeButton social={social} onToggle={() => void toggleLike()} />
        <CommentButton social={social} onOpen={() => setOpenSheet('comments')} />
        <Button kind="quiet" className="px-3!" onClick={() => setOpenSheet('board')}>
          Leaderboard
        </Button>
        <ShareButton
          text={`Try ${definition.title}. It takes a minute.`}
          url={`${window.location.origin}/arcade/g/${definition.id}`}
          className="px-3!"
          isIconOnly
        />
      </div>
      <p aria-live="polite" className="h-6 text-sm whitespace-nowrap text-muted">
        {problem ?? (
          <>
            Made by {definition.creatorHandle} ·{' '}
            {/* Taller than it looks, so a thumb can hit it. */}
            <button
              type="button"
              className="-my-3 py-3 font-semibold text-ink underline underline-offset-2"
              onClick={() => setOpenSheet('about')}
            >
              Science
            </button>
          </>
        )}
      </p>

      {openSheet === 'about' && (
        <LearnMore definition={definition} onClose={() => setOpenSheet('none')} />
      )}
      {openSheet === 'comments' && (
        <CommentsSheet
          gameId={definition.id}
          gameTitle={definition.title}
          onChange={() => void reload()}
          onClose={() => setOpenSheet('none')}
        />
      )}
      {openSheet === 'board' && (
        <Sheet title={definition.title} onClose={() => setOpenSheet('none')}>
          <Leaderboard gameId={definition.id} format={format} />
        </Sheet>
      )}
      {run.state.status !== 'playing' && (
        <ResultSheet
          gameId={definition.id}
          gameTitle={definition.title}
          sharePath={`/arcade/g/${definition.id}`}
          run={run.state}
          format={format}
          message={definition.endMessage?.(run.state.result)}
          onAgain={reset}
          onClose={reset}
        />
      )}
    </section>
  )
}
