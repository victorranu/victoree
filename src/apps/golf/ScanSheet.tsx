import { useRef, useState } from 'react'
import {
  applyScan,
  matchPlayers,
  MAX_STROKES,
  type ScannedCard,
  type ScannedCell,
} from '../../../shared/golf/scan'
import type { GolfRound } from '../../../shared/golf/types'
import { ApiError } from '../../api/client'
import { scanCard } from '../../api/golf'
import { useVisitor } from '../../app/visitor-context'
import { CountField } from '../../design/fields'
import { Button, Icon, Notice, Sheet } from '../../design/ui'
import { photoToBase64 } from './photo'

const isUnsure = (cell: ScannedCell | undefined) => cell?.confidence === 'low'

function ReviewCell({
  label,
  cell,
  max,
  onChange,
}: {
  label: string
  cell: ScannedCell | undefined
  max: number
  onChange: (value: number | null) => void
}) {
  const unsure = isUnsure(cell)
  return (
    <td className="p-0.5">
      <CountField
        label={unsure ? `${label}, please check` : label}
        value={cell?.value ?? null}
        max={max}
        placeholder={unsure ? '?' : ''}
        onChange={onChange}
        className={`size-11 rounded-lg border-2 text-center font-bold focus:outline-2 focus:outline-accent ${unsure ? 'border-warn bg-warn-soft text-warn placeholder:text-warn' : 'border-transparent bg-soft'}`}
      />
    </td>
  )
}

function withCell(
  cells: readonly ScannedCell[],
  hole: number,
  value: number | null,
): ScannedCell[] {
  const fixed: ScannedCell = { hole, value, confidence: 'high' }
  return cells.some((cell) => cell.hole === hole)
    ? cells.map((cell) => (cell.hole === hole ? fixed : cell))
    : [...cells, fixed]
}

/** The person has the last word. Nothing reaches the round until they apply it. */
function Review({
  card,
  setCard,
  round,
  onApply,
  onRetake,
}: {
  card: ScannedCard
  setCard: (card: ScannedCard) => void
  round: GolfRound
  onApply: (round: GolfRound) => void
  onRetake: () => void
}) {
  const [assignments, setAssignments] = useState(() =>
    matchPlayers(
      card.players.map((p) => p.name),
      round.players,
    ),
  )
  const seen = [...card.pars, ...card.players.flatMap((p) => p.strokes)]
  const holeCount = Math.max(...seen.map((cell) => cell.hole)) > 9 ? 18 : 9
  const holes = Array.from({ length: holeCount }, (_, index) => index + 1)
  const unsureCount = [
    ...card.pars,
    ...card.players.flatMap((player, row) =>
      assignments[row] ? [...player.strokes, ...player.wolfPoints] : [],
    ),
  ].filter(isUnsure).length
  const setPlayer = (row: number, change: Partial<ScannedCard['players'][number]>) =>
    setCard({
      ...card,
      players: card.players.map((player, i) => (i === row ? { ...player, ...change } : player)),
    })
  const chosen = assignments.filter((id) => id !== null)
  const hasRepeat = new Set(chosen).size < chosen.length
  const skins = card.players.flatMap((player) =>
    player.skinHoles.map((hole) => `${player.name} on ${hole}`),
  )

  return (
    <>
      <p className="mb-4 text-muted">
        {unsureCount > 0
          ? `${unsureCount} ${unsureCount === 1 ? 'number needs' : 'numbers need'} a look. They are outlined.`
          : 'Everything has been read or checked. Compare it with the card, then apply.'}
      </p>
      <div className="mb-5 grid grid-cols-2 gap-3">
        {card.players.map((player, row) => (
          <label key={row} className="block">
            <span className="mb-1 block truncate text-sm text-muted">
              “{player.name}” on the card is
            </span>
            <select
              value={assignments[row] ?? ''}
              onChange={(event) =>
                setAssignments(
                  assignments.map((id, i) => (i === row ? event.target.value || null : id)),
                )
              }
              className="min-h-11 w-full rounded-xl bg-soft px-3 font-semibold"
            >
              <option value="">Nobody, skip it</option>
              {round.players.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="-mx-6 overflow-x-auto px-6 pb-2">
        <table>
          <thead>
            <tr className="text-sm text-muted">
              <th className="sticky left-0 z-10 bg-raised pr-3 text-left">Hole</th>
              {holes.map((hole) => (
                <th key={hole}>{hole}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th className="sticky left-0 z-10 bg-raised pr-3 text-left font-normal text-muted">
                Par
              </th>
              {holes.map((hole) => (
                <ReviewCell
                  key={hole}
                  label={`Par, hole ${hole}`}
                  max={6}
                  cell={card.pars.find((cell) => cell.hole === hole)}
                  onChange={(value) => setCard({ ...card, pars: withCell(card.pars, hole, value) })}
                />
              ))}
            </tr>
            {card.players.map((player, row) => (
              <tr key={row} className={assignments[row] ? '' : 'opacity-35'}>
                <th className="sticky left-0 z-10 max-w-20 truncate bg-raised pr-3 text-left font-semibold">
                  {player.name}
                </th>
                {holes.map((hole) => (
                  <ReviewCell
                    key={hole}
                    label={`${player.name}, hole ${hole}`}
                    max={MAX_STROKES}
                    cell={player.strokes.find((cell) => cell.hole === hole)}
                    onChange={(value) =>
                      setPlayer(row, { strokes: withCell(player.strokes, hole, value) })
                    }
                  />
                ))}
              </tr>
            ))}
            {card.players.map((player, row) =>
              player.wolfPoints.length === 0 ? null : (
                <tr key={`wolf-${row}`} className={assignments[row] ? '' : 'opacity-35'}>
                  <th className="sticky left-0 z-10 max-w-20 truncate bg-raised pr-3 text-left text-sm font-normal text-muted">
                    {player.name} wolf
                  </th>
                  {holes.map((hole) => (
                    <ReviewCell
                      key={hole}
                      label={`${player.name} wolf points, hole ${hole}`}
                      max={50}
                      cell={player.wolfPoints.find((cell) => cell.hole === hole)}
                      onChange={(value) =>
                        setPlayer(row, { wolfPoints: withCell(player.wolfPoints, hole, value) })
                      }
                    />
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {skins.length > 0 && (
        <p className="mt-3 text-[15px]">
          Skins marked on the card: {skins.join(', ')}. Skins will be counted by hand.{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() =>
              setCard({
                ...card,
                players: card.players.map((player) => ({ ...player, skinHoles: [] })),
              })
            }
          >
            Work them out from scores instead
          </button>
        </p>
      )}
      {hasRepeat && (
        <div className="mt-3">
          <Notice tone="warn">
            Two rows go to the same player. Pick a different name for one.
          </Notice>
        </div>
      )}
      <div className="mt-5 grid grid-cols-[auto_1fr] gap-3">
        <Button kind="quiet" onClick={onRetake}>
          Retake
        </Button>
        <Button
          disabled={hasRepeat || chosen.length === 0}
          onClick={() => onApply(applyScan(round, card, assignments))}
        >
          {unsureCount > 0 ? `Apply with ${unsureCount} unchecked` : 'Apply to the round'}
        </Button>
      </div>
    </>
  )
}

export function ScanSheet({
  round,
  onApply,
  onClose,
}: {
  round: GolfRound
  onApply: (round: GolfRound) => void
  onClose: () => void
}) {
  const { visit, isOffline } = useVisitor()
  const [card, setCard] = useState<ScannedCard | null>(null)
  const [isReading, setIsReading] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const isReady = visit?.isAiReady ?? false

  const read = async (file: File) => {
    setProblem(null)
    setIsReading(true)
    try {
      const photo = await photoToBase64(file).catch(() => {
        throw new ApiError(
          0,
          'bad_photo',
          'This browser could not open that photo. Try a JPEG or take a new one.',
        )
      })
      setCard(
        await scanCard(
          photo,
          round.players.map((player) => player.name),
        ),
      )
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
    } finally {
      setIsReading(false)
    }
  }

  return (
    <Sheet title={card ? 'Check the card' : 'Scan a scorecard'} onClose={onClose}>
      {card ? (
        <Review
          card={card}
          setCard={setCard}
          round={round}
          onApply={onApply}
          onRetake={() => setCard(null)}
        />
      ) : (
        <>
          <p className="mb-5 text-muted">
            Lay the card flat in good light and fill the frame. You check every number before it
            counts. The photo is read by Claude, an AI service, and we never store it.
          </p>
          {!isReady && (
            <Notice>
              {isOffline
                ? 'Scanning needs a connection. You can type scores in now and they will be saved on this phone.'
                : 'Scanning is not switched on yet. You can type scores in on the Holes tab.'}
            </Notice>
          )}
          {isReady && (
            <Button
              className="min-h-14 w-full text-lg"
              disabled={isReading}
              onClick={() => inputRef.current?.click()}
            >
              <Icon name="camera" />
              {isReading ? 'Reading the card…' : 'Take or choose a photo'}
            </Button>
          )}
          <p role="status" className="mt-3 min-h-6 text-center text-muted">
            {isReading && 'This takes about half a minute.'}
          </p>
          {problem && <Notice tone="warn">{problem}</Notice>}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Scorecard photo"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void read(file)
            }}
          />
        </>
      )}
    </Sheet>
  )
}
