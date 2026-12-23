import { useEffect, useState } from 'react'

/** Small things kept on this device. Blocked or full storage must never break the page. */

export function readStored<T>(key: string, isValid: (value: unknown) => value is T): T | null {
  try {
    const text = localStorage.getItem(key)
    if (text === null) return null
    const value: unknown = JSON.parse(text)
    return isValid(value) ? value : null
  } catch (error) {
    console.warn(`Could not read ${key} from this device`, error)
    return null
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn(`Could not save ${key} on this device`, error)
  }
}

/** State that saves itself on every change, so a locked phone loses nothing. */
export function useStored<T>(
  key: string,
  isValid: (value: unknown) => value is T,
  initial: () => T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readStored(key, isValid) ?? initial())
  useEffect(() => writeStored(key, value), [key, value])
  return [value, setValue]
}
