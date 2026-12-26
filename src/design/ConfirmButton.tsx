import { useEffect, useState } from 'react'
import { Button } from './ui'

const FORGET_MS = 4000

/** For things that cannot be undone: the first tap asks, the second one does it. */
export function ConfirmButton({
  label,
  question = 'Sure?',
  isSubtle = false,
  onConfirm,
}: {
  label: string
  question?: string
  /** Small and gray, for lists where the words matter more than the button. */
  isSubtle?: boolean
  onConfirm: () => void
}) {
  const [isAsking, setIsAsking] = useState(false)
  useEffect(() => {
    if (!isAsking) return
    const timer = setTimeout(() => setIsAsking(false), FORGET_MS)
    return () => clearTimeout(timer)
  }, [isAsking])
  return (
    <Button
      kind={isSubtle ? 'plain' : 'quiet'}
      className={
        isSubtle
          ? `-mr-3 px-3 text-sm ${isAsking ? 'text-bad!' : 'text-muted!'}`
          : `px-4 ${isAsking ? 'text-bad' : ''}`
      }
      onClick={() => {
        setIsAsking(!isAsking)
        if (isAsking) onConfirm()
      }}
    >
      {isAsking ? question : label}
    </Button>
  )
}
