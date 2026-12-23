import { useEffect } from 'react'

/** Keeps the screen on while active. Phones drop the lock when hidden, so it is taken again after. */
export function useWakeLock(isActive: boolean): void {
  useEffect(() => {
    if (!isActive || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let isDone = false
    const take = async () => {
      if (document.hidden) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (isDone) await lock.release()
      } catch (error) {
        console.warn('The screen could not be kept on', error) // low battery, usually
      }
    }
    void take()
    document.addEventListener('visibilitychange', take)
    return () => {
      isDone = true
      document.removeEventListener('visibilitychange', take)
      void lock?.release()
    }
  }, [isActive])
}
