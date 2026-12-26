import type { Social } from '../../../api/social'
import { Button, Icon } from '../../../design/ui'
import { formatCount } from './count'

export function LikeButton({ social, onToggle }: { social: Social | null; onToggle: () => void }) {
  const likes = social?.likes ?? 0
  return (
    <Button
      kind="quiet"
      className="gap-1.5! px-3!"
      disabled={!social}
      aria-pressed={social?.isLiked ?? false}
      aria-label={`Like, ${likes} ${likes === 1 ? 'like' : 'likes'}`}
      onClick={onToggle}
    >
      <span className={social?.isLiked ? 'text-(--like) [&_path]:fill-current' : ''}>
        <Icon name="heart" size={20} />
      </span>
      {social ? formatCount(likes) : ''}
    </Button>
  )
}
