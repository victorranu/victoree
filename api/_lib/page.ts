import { withPreview, type Preview } from '../../shared/previews.js'
import { HttpError } from './http.js'

const TIMEOUT_MS = 5000

/** Chat apps skip pictures that are not on https, whatever the function was told. */
export function originOf(request: Request): string {
  const { host, protocol } = new URL(request.url)
  return `${process.env.VERCEL ? 'https:' : protocol}//${host}`
}

/** A file from the public site. The function's own bundle does not hold any. */
export async function siteFile(request: Request, path: string): Promise<Response> {
  const response = await fetch(originOf(request) + path, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok)
    throw new HttpError(502, 'no_file', 'The page could not be loaded. Please try again.')
  return response
}

/**
 * The normal page with its own preview. Chat apps read the tags without running any code, so they
 * have to be there before the page loads. Null leaves the page as it is.
 */
export async function pageWithPreview(
  request: Request,
  preview: Preview | null,
): Promise<Response> {
  const html = await (await siteFile(request, '/index.html')).text()
  // A protected preview site answers with its own sign-in page here.
  if (!html.includes('id="root"'))
    throw new HttpError(502, 'no_page', 'The page could not be loaded. Please try again.')
  return new Response(preview ? withPreview(html, preview, originOf(request)) : html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
  })
}

export function pngResponse(png: Buffer): Response {
  return new Response(new Uint8Array(png), {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
  })
}
