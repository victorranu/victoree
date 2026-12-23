/**
 * Everything on the About page. Edit the words here. The layout never needs to change.
 * Anything with isPlaceholder: true shows a "placeholder" tag on the page until it is replaced.
 */

export interface Quote {
  text: string
  author: string
  note?: string
  isPlaceholder?: boolean
}

export const BIO: { isPlaceholder: boolean; paragraphs: string[] } = {
  isPlaceholder: true,
  paragraphs: [
    'Two or three sentences about Victor go here: the work, where home is, and what is worth being curious about right now.',
    'Then a line about why this site exists, and what to try first.',
  ],
}

export const QUOTES: Quote[] = [
  {
    text: 'Victor’s favorite quote goes here. It is set large, like a poster.',
    author: 'Author',
    note: 'Why it matters, in one line.',
    isPlaceholder: true,
  },
  { text: 'A second quote goes here.', author: 'Author', isPlaceholder: true },
  { text: 'A third quote goes here.', author: 'Author', isPlaceholder: true },
]
