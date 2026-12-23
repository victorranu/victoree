import type { LocalSession } from './types'

/** The log on this device. It is written before anything is sent, so being offline loses nothing. */

const DB_NAME = 'vr-focus'
const STORE_NAME = 'sessions'

function settled<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

let database: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  database ??= (() => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE_NAME, { keyPath: 'clientId' })
    return settled(request)
  })()
  return database
}

export async function loadLocal(): Promise<LocalSession[]> {
  const db = await open()
  return settled(
    db.transaction(STORE_NAME).objectStore(STORE_NAME).getAll() as IDBRequest<LocalSession[]>,
  )
}

export async function saveLocal(sessions: readonly LocalSession[]): Promise<void> {
  if (sessions.length === 0) return
  const db = await open()
  const transaction = db.transaction(STORE_NAME, 'readwrite')
  for (const session of sessions) transaction.objectStore(STORE_NAME).put(session)
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB write failed'))
  })
}
