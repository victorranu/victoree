/** The only place in the browser code that talks to the network. */

const TOKEN_KEY = 'vr-device'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** The browser's own copy of the device token. It brings the name back if cookies are cleared. */
function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function storeToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // Storage is blocked. The cookie still carries the name.
  }
}

/** @throws ApiError with a message that can be shown as it is */
export async function send(
  path: string,
  options: { body?: unknown; signal?: AbortSignal } = {},
): Promise<Response> {
  const headers = new Headers()
  const token = storedToken()
  if (token) headers.set('x-vr-device', token)
  if (options.body !== undefined) headers.set('content-type', 'application/json')
  let response: Response
  try {
    response = await fetch(path, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, 'offline', 'You seem to be offline.')
  }
  if (response.ok) return response
  const problem = (await response.json().catch(() => ({}))) as { code?: string; error?: string }
  throw new ApiError(
    response.status,
    problem.code ?? 'unknown',
    problem.error ?? 'Something went wrong. Please try again.',
  )
}

export async function sendJson<T>(
  path: string,
  options?: { body?: unknown; signal?: AbortSignal },
): Promise<T> {
  return (await send(path, options)).json() as Promise<T>
}
