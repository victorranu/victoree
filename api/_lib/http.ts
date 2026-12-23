import { LIMITS } from './config.js'

/** An error whose message is safe and useful to show to the visitor. */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers)
  headers.set('cache-control', 'no-store')
  return Response.json(body, { ...init, headers })
}

/** Wraps a function so known problems become clear answers and unknown ones are logged, not leaked. */
export function route(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    try {
      return await handler(request)
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ code: error.code, error: error.message }, { status: error.status })
      }
      console.error(`${request.method} ${new URL(request.url).pathname} failed`, error)
      return json(
        { code: 'server_error', error: 'Something went wrong on our side. Please try again.' },
        { status: 500 },
      )
    }
  }
}

/**
 * Reads a JSON object. Requiring the JSON content type also blocks form posts from other sites.
 * @throws HttpError 415, 413 or 400
 */
export async function readJson(
  request: Request,
  maxBytes: number = LIMITS.jsonBodyBytes,
): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    throw new HttpError(415, 'bad_type', 'Send JSON.')
  }
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) {
    throw new HttpError(413, 'too_big', 'That is too big to send.')
  }
  const text = await request.text()
  if (text.length > maxBytes) throw new HttpError(413, 'too_big', 'That is too big to send.')
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    throw new HttpError(400, 'bad_json', 'That was not valid JSON.')
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'bad_json', 'Expected a JSON object.')
  }
  return body as Record<string, unknown>
}

export function requireString(
  body: Record<string, unknown>,
  key: string,
  maxLength: number,
): string {
  const value = body[key]
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
    throw new HttpError(400, 'bad_field', `"${key}" must be text of 1 to ${maxLength} characters.`)
  }
  return value
}

export function requireNumber(body: Record<string, unknown>, key: string): number {
  const value = body[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new HttpError(400, 'bad_field', `"${key}" must be a number.`)
  }
  return value
}
