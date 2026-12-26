import { useState, type FormEvent } from 'react'
import { MAX_PROMPT_CHARS } from '../../../../shared/forge'
import { Button, FIELD, Notice } from '../../../design/ui'
import { BuildProgress } from './BuildProgress'
import type { useEdit } from './useEdit'

const MIN_CHANGE_CHARS = 4

/** "What should change?", then the real progress of making it. */
export function ChangeForm({
  editing,
  left,
  perDay,
}: {
  editing: ReturnType<typeof useEdit>
  left: number
  perDay: number
}) {
  const [change, setChange] = useState('')
  if (editing.progress)
    return (
      <>
        <BuildProgress progress={editing.progress} subject="change" />
        <p className="mt-3 text-sm text-muted">
          You can close this. Your draft will be waiting on the game’s page.
        </p>
      </>
    )
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void editing.edit(change.trim())
  }
  return (
    <form onSubmit={submit}>
      <label htmlFor="change" className="font-semibold">
        What should change?
      </label>
      <textarea
        id="change"
        rows={3}
        maxLength={MAX_PROMPT_CHARS}
        value={change}
        onChange={(event) => setChange(event.target.value)}
        placeholder="Swipe to steer instead of tapping"
        className={`${FIELD} mt-2 resize-none py-2.5`}
      />
      <p className="mt-2 text-sm text-muted">
        You get a draft to try first. Nobody else sees it until you say so.
      </p>
      {editing.problem && (
        <div className="mt-3">
          <Notice tone="warn">{editing.problem}</Notice>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-sm text-muted">
          {left} of {perDay} changes left today
        </span>
        <Button type="submit" disabled={change.trim().length < MIN_CHANGE_CHARS || left === 0}>
          Make a draft
        </Button>
      </div>
    </form>
  )
}
