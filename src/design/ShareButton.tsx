import { useState } from 'react'
import { shareText } from './share'
import { Button, Icon } from './ui'

const CONFIRM_MS = 1800

export function ShareButton({
  text,
  url,
  label = 'Share',
  kind = 'quiet',
  className,
  isDisabled = false,
}: {
  /** Leave out to send only the link, so chat apps show its preview. */
  text?: string
  url?: string
  label?: string
  kind?: 'primary' | 'quiet'
  className?: string
  isDisabled?: boolean
}) {
  const [message, setMessage] = useState<string | null>(null)
  const share = async () => {
    try {
      if ((await shareText(text, url)) !== 'copied') return
      setMessage('Copied')
    } catch {
      setMessage('Could not copy')
    }
    setTimeout(() => setMessage(null), CONFIRM_MS)
  }
  return (
    <Button kind={kind} className={className} onClick={share} disabled={isDisabled}>
      <Icon name={message === 'Copied' ? 'check' : 'share'} size={18} />
      <span aria-live="polite">{message ?? label}</span>
    </Button>
  )
}
