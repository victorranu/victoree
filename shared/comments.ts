/** What a comment may say. The page checks as you type, and the server checks again (DEC-045). */

export const MAX_COMMENT_CHARS = 200

export interface GameComment {
  id: number
  moniker: string
  body: string
  createdAtMs: number
  isYours: boolean
}

// Endings people use in links and not at the end of a sentence with a missing space ("nice.so").
const SITE_ENDINGS =
  'com|net|org|edu|gov|io|co|app|dev|gg|ly|ai|xyz|info|biz|link|site|online|shop|store|tv|uk|ca|de|fr|ru|cn|cc'
const LINKS: readonly RegExp[] = [
  /\bhttps?\b\s*:/i,
  /\bwww\s*\./i,
  new RegExp(`[a-z0-9-]\\.(${SITE_ENDINGS})\\b`, 'i'),
  /[a-z0-9-]\.[a-z]{2,}\/\S/i, // t.me/name
  /\b(dot|\(dot\)|\[dot\])\s*(com|net|org|io|co|gg)\b/i,
]
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/
const PHONES: readonly RegExp[] = [
  /(?:\d[\s().-]{0,2}){10,}/, // (510) 555 0123, +1 510-555-0123
  /(?<!\d)\d{3}-\d{4}(?!\d)/, // 555-0123
]

/** One line of plain text, without the invisible characters that can hide or reverse words. */
export function cleanComment(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\p{Cf}\p{Co}]/gu, (character) => (character === '\u200d' ? character : ''))
    .trim()
}

/** Counted the way people count, so an emoji is one. */
export const commentLength = (text: string) => [...text].length

/** Why a comment cannot be posted, in words for the person who wrote it, or null when it can. */
export function commentProblem(text: string): string | null {
  // Look-alike letters and digits are turned into the plain ones first, only for checking.
  const plain = text.normalize('NFKC').replaceAll('\u200d', '')
  if (plain.trim() === '') return 'Write something first.'
  if (commentLength(text) > MAX_COMMENT_CHARS) return `Keep it to ${MAX_COMMENT_CHARS} characters.`
  if (EMAIL.test(plain)) return 'Please leave out email addresses. Everyone can read this.'
  if (LINKS.some((pattern) => pattern.test(plain)))
    return 'Links are not allowed here. Say it in your own words.'
  if (PHONES.some((pattern) => pattern.test(plain)))
    return 'Please leave out phone numbers. Everyone can read this.'
  return null
}
