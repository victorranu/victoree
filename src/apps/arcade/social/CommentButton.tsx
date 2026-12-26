import type { Social } from '../../../api/social'
import { Button, Icon } from '../../../design/ui'
import { formatCount } from './count'

/** Not there at all while comments are off. */
export function CommentButton({ social, onOpen }: { social: Social | null; onOpen: () => void }) {
  if (social && !social.areCommentsOn) return null
  const count = social?.comments ?? 0
  return (
    <Button
      kind="quiet"
      className="gap-1.5! px-3!"
      disabled={!social}
      aria-label={`Comments, ${count}`}
      onClick={onOpen}
    >
      <Icon name="comment" size={20} />
      {social ? formatCount(count) : ''}
    </Button>
  )
}
