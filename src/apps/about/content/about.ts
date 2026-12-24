/** Everything on the About page. Edit the words here. The layout never needs to change. */

export interface Quote {
  text: string
  author?: string
  note?: string
}

export const BIO: readonly string[] = [
  'Fun tools make for fun projects. Enjoy your time here :) Comment, like, subscribe, and stay tuned for what’s next.',
  'This site is for the doers, for the square pegs in the round holes..',
]

export const QUOTES: readonly Quote[] = [
  {
    text: '""Good artists copy, great artists steal." - Pablo Picasso"',
    author: 'Steve Jobs',
    note: 'This was Steve Jobs’s favorite quote. I love it too. Absorb the great ideas, then use that knowledge and those experiences to create something new.',
  },
  { text: 'Learning comes from struggle, not memorization. Start the project.' },
  { text: 'You play the game, you get better at the game.' },
]

/** The video itself is set in public/video.html. */
export const VIDEO = {
  title: 'Fred again.. in SF',
  url: 'https://www.youtube.com/watch?v=GiXKukOtmeE&t=191220s',
}
