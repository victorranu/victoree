import { useEffect, useState, type FormEvent } from 'react'
import {
  cleanComment,
  commentLength,
  commentProblem,
  MAX_COMMENT_CHARS,
  type GameComment,
} from '../../../../shared/comments'
import { ApiError } from '../../../api/client'
import { actOnComment, getComments, postComment } from '../../../api/social'
import { useVisitor } from '../../../app/visitor-context'
import { ConfirmButton } from '../../../design/ConfirmButton'
import { useNow } from '../../../design/useNow'
import { Button, FIELD, Notice, Sheet } from '../../../design/ui'
import { timeAgo } from './time-ago'

const COUNT_SHOWN_FROM = 150

/** Everything here is drawn as plain text. React never treats a comment as code. */
function Comment({
  comment,
  canDelete,
  nowMs,
  onAct,
}: {
  comment: GameComment
  canDelete: boolean
  nowMs: number
  onAct: (action: 'delete' | 'report') => void
}) {
  return (
    <li className="flex items-start justify-between gap-3 border-b border-line py-3">
      <div className="min-w-0">
        <p className="text-sm text-muted">
          <span className="font-semibold text-ink">{comment.moniker}</span>
          {comment.isYours && ' (you)'} · {timeAgo(comment.createdAtMs, nowMs)}
        </p>
        <p className="mt-0.5 wrap-anywhere">{comment.body}</p>
      </div>
      {canDelete ? (
        <ConfirmButton isSubtle label="Delete" onConfirm={() => onAct('delete')} />
      ) : (
        <ConfirmButton isSubtle label="Report" onConfirm={() => onAct('report')} />
      )}
    </li>
  )
}

export function CommentsSheet({
  gameId,
  gameTitle,
  onChange,
  onClose,
}: {
  gameId: string
  gameTitle: string
  /** Something was posted or removed, so the count on the game is old. */
  onChange: () => void
  onClose: () => void
}) {
  const { visit } = useVisitor()
  const now = useNow(30_000)
  const [openedAtMs] = useState(() => Date.now())
  const [comments, setComments] = useState<GameComment[] | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [draft, setDraft] = useState('')
  const [isPosting, setIsPosting] = useState(false)
  const [message, setMessage] = useState<{ text: string; isBad: boolean } | null>(null)

  const showProblem = (error: unknown) => {
    if (!(error instanceof ApiError)) throw error
    setMessage({ text: error.message, isBad: true })
  }

  useEffect(() => {
    const abort = new AbortController()
    getComments(gameId, null, abort.signal).then(
      (page) => {
        setComments(page.comments)
        setHasMore(page.hasMore)
      },
      (error: unknown) => {
        if (!abort.signal.aborted) showProblem(error)
      },
    )
    return () => abort.abort()
  }, [gameId])

  const post = async (event: FormEvent) => {
    event.preventDefault()
    const body = cleanComment(draft)
    const problem = commentProblem(body)
    if (problem) return setMessage({ text: problem, isBad: true })
    setIsPosting(true)
    setMessage(null)
    try {
      const posted = await postComment(gameId, body)
      setComments((current) => [posted, ...(current ?? [])])
      setDraft('')
      onChange()
    } catch (error) {
      showProblem(error)
    } finally {
      setIsPosting(false)
    }
  }

  const act = async (comment: GameComment, action: 'delete' | 'report') => {
    try {
      await actOnComment(action, comment.id)
      setComments((current) => current?.filter((other) => other.id !== comment.id) ?? null)
      setMessage(
        action === 'report' ? { text: 'Thanks. We will take a look.', isBad: false } : null,
      )
      onChange()
    } catch (error) {
      showProblem(error)
    }
  }

  const loadMore = () =>
    getComments(gameId, comments?.at(-1)?.id ?? null).then((page) => {
      setComments((current) => [...(current ?? []), ...page.comments])
      setHasMore(page.hasMore)
    }, showProblem)

  const length = commentLength(draft)
  return (
    <Sheet title={`${gameTitle} comments`} onClose={onClose}>
      <form onSubmit={(event) => void post(event)}>
        <label htmlFor="comment" className="sr-only">
          Your comment
        </label>
        <textarea
          id="comment"
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={visit ? `Say something as ${visit.moniker}` : 'You are offline'}
          disabled={!visit}
          className={`${FIELD} resize-none py-2.5`}
        />
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm text-muted">
            {length >= COUNT_SHOWN_FROM ? (
              <span className={length > MAX_COMMENT_CHARS ? 'font-semibold text-bad' : ''}>
                {length} of {MAX_COMMENT_CHARS}
              </span>
            ) : (
              'Everyone can read this. No links, emails or phone numbers.'
            )}
          </p>
          <Button
            type="submit"
            disabled={!visit || isPosting || draft.trim() === '' || length > MAX_COMMENT_CHARS}
          >
            {isPosting ? 'Posting…' : 'Post'}
          </Button>
        </div>
      </form>
      <div aria-live="polite" className="mt-3">
        {message && <Notice tone={message.isBad ? 'warn' : 'plain'}>{message.text}</Notice>}
      </div>
      <ul className="mt-2 min-h-24">
        {comments?.map((comment) => (
          <Comment
            key={comment.id}
            comment={comment}
            canDelete={comment.isYours || visit?.isOwner === true}
            nowMs={Math.max(now, openedAtMs)}
            onAct={(action) => void act(comment, action)}
          />
        ))}
        {comments?.length === 0 && (
          <li className="py-8 text-center text-muted">No comments yet. Say the first thing.</li>
        )}
      </ul>
      {hasMore && (
        <Button kind="quiet" className="mt-4 w-full" onClick={() => void loadMore()}>
          Show older
        </Button>
      )}
    </Sheet>
  )
}
