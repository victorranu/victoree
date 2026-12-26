import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { MAX_TITLE_CHARS, type ForgeGame, type MakerInfo } from '../../../../shared/forge'
import { ApiError } from '../../../api/client'
import { doAsMaker, type MakerAction } from '../../../api/forge'
import { ConfirmButton } from '../../../design/ConfirmButton'
import { Button, FIELD, Notice, Sheet } from '../../../design/ui'
import { ChangeForm } from './ChangeForm'
import type { useEdit } from './useEdit'

/** Everything the person who made a game can do with it (DEC-047). */
export function MakerSheet({
  game,
  maker,
  editing,
  onChanged,
  onClose,
}: {
  game: ForgeGame
  maker: MakerInfo
  editing: ReturnType<typeof useEdit>
  /** The game everyone plays is different now. */
  onChanged: () => void
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(game.title)
  const [problem, setProblem] = useState<string | null>(null)

  const run = async (action: MakerAction, after: () => void) => {
    setProblem(null)
    try {
      await doAsMaker(game.publicId, action)
      after()
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setProblem(error.message)
    }
  }
  const rename = (event: FormEvent) => {
    event.preventDefault()
    void run({ action: 'rename', title }, onChanged)
  }

  return (
    <Sheet title={`Edit ${game.title}`} onClose={onClose}>
      {maker.hasDraft && !editing.progress && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-soft py-3 pr-3 pl-4">
          <p>
            <span className="font-semibold">You have a draft.</span>{' '}
            <span className="text-muted">New changes build on it.</span>
          </p>
          <Button
            className="shrink-0 px-4"
            onClick={() => void navigate(`/arcade/forge/${game.publicId}/draft`)}
          >
            Try it
          </Button>
        </div>
      )}
      <ChangeForm editing={editing} left={maker.editsLeft} perDay={maker.editsPerDay} />

      <form onSubmit={rename} className="mt-6 border-t border-line pt-5">
        <label htmlFor="game-name" className="font-semibold">
          Name
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="game-name"
            value={title}
            maxLength={MAX_TITLE_CHARS}
            onChange={(event) => setTitle(event.target.value)}
            className={FIELD}
          />
          <Button
            type="submit"
            kind="quiet"
            disabled={title.trim() === '' || title.trim() === game.title}
          >
            Save
          </Button>
        </div>
      </form>
      {problem && (
        <div className="mt-4">
          <Notice tone="warn">{problem}</Notice>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
        {maker.canGoBack && (
          <ConfirmButton
            label="Go back a version"
            question="Go back, with its scores?"
            onConfirm={() => void run({ action: 'goBack', version: game.version }, onChanged)}
          />
        )}
        <ConfirmButton
          label="Delete game"
          question="Delete it for good?"
          onConfirm={() =>
            void run({ action: 'delete' }, () => void navigate('/arcade/forge', { replace: true }))
          }
        />
      </div>
    </Sheet>
  )
}
