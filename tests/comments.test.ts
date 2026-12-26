import { describe, expect, it } from 'vitest'
import { cleanComment, commentProblem, MAX_COMMENT_CHARS } from '../shared/comments.js'
import { timeAgo } from '../src/apps/arcade/social/time-ago'

describe('comments', () => {
  it('allow ordinary talk, scores and emoji', () => {
    for (const text of [
      'So good.',
      'I got 41.3s, beat that!',
      'nice.great game',
      '1,000,000 lemons',
      'My runs: 41.3, 42.5 and 43.6',
      '3 hours at 2:30 pm... worth it',
      'who is @Mission',
      '100% heat, 0/10 chill',
      '🍋🍋🍋',
      '<b>bold</b> & "quotes"',
      'ñandú, 你好',
      'x'.repeat(MAX_COMMENT_CHARS),
      '🍋'.repeat(MAX_COMMENT_CHARS),
    ])
      expect([text, commentProblem(cleanComment(text))]).toEqual([text, null])
  })

  it('refuse links, emails and phone numbers, also when disguised', () => {
    for (const [text, reason] of [
      ['see https://example.com', /Links/],
      ['HTTP://x', /Links/],
      ['go to example.com now', /Links/],
      ['www.example.test', /Links/],
      ['t.me/someone', /Links/],
      ['example dot com', /Links/],
      ['ex\u200bample.c\u200bom', /Links/],
      ['ｅｘａｍｐｌｅ．ｃｏｍ', /Links/],
      ['me@example.org', /email/],
      ['write to a.b+c@mail.example.co', /email/],
      ['call (510) 555-0123', /phone/],
      ['+1 510.555.0123', /phone/],
      ['5105550123', /phone/],
      ['555-0123', /phone/],
      ['５１０ ５５５ ０１２３', /phone/],
      ['', /Write something/],
      ['\u200b\u202e', /Write something/],
      ['x'.repeat(MAX_COMMENT_CHARS + 1), /200/],
    ] as const)
      expect(commentProblem(cleanComment(text)), text).toMatch(reason)
  })

  it('become one tidy line without characters that hide or reverse words', () => {
    expect(cleanComment('  a\n\n b\u202e\u0000c ')).toBe('a bc')
  })

  it('say how long ago', () => {
    const now = Date.parse('2026-12-26T20:00:00Z')
    expect(timeAgo(now - 30_000, now)).toBe('Just now')
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5m ago')
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3h ago')
    expect(timeAgo(now - 3 * 86_400_000, now)).toBe('Dec 23')
  })
})
