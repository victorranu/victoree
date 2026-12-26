import { useState } from 'react'
import { share, type Shared } from './share'
import { Button, Icon } from './ui'

const CONFIRM_MS = 1800

export function ShareButton({
  text,
  url,
  drawPicture,
  label = 'Share',
  kind = 'quiet',
  className,
  isDisabled = false,
}: Shared & {
  label?: string
  kind?: 'primary' | 'quiet'
  className?: string
  isDisabled?: boolean
}) {
  const [message, setMessage] = useState<string | null>(null)
  const send = async () => {
    try {
      if ((await share({ text, url, drawPicture })) !== 'copied') return
      setMessage('Copied')
    } catch {
      setMessage('Could not copy')
    }
    setTimeout(() => setMessage(null), CONFIRM_MS)
  }
  return (
    <Button kind={kind} className={className} onClick={send} disabled={isDisabled}>
      <Icon name={message === 'Copied' ? 'check' : 'share'} size={18} />
      <span aria-live="polite">{message ?? label}</span>
    </Button>
  )
}
