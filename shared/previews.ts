/** What chat apps show for each address: a title, a line of text and a picture. */

export const SITE_NAME = 'Sweet Victoree'
export const SITE_ORIGIN = 'https://www.sweetvictoree.com'

export interface Preview {
  title: string
  text: string
  /** Address of the page, starting with a slash. */
  path: string
  /** Address of the picture, starting with a slash. Always 1200 by 630. */
  picture: string
}

const page = (path: string, name: string, title: string, text: string): Preview => ({
  path,
  title,
  text,
  picture: `/share/${name}.png`,
})
const game = (slug: string, title: string, text: string) =>
  page(`/arcade/g/${slug}`, slug, title, text)

/** Pages whose preview never changes. The words here match the pictures in public/share. */
export const PAGE_PREVIEWS: readonly Preview[] = [
  page('/', 'home', SITE_NAME, 'Games, golf bets, poker nights and a little focus. No sign-up.'),
  page(
    '/arcade',
    'arcade',
    'Got a minute?',
    'Five tiny battery games. New champions every Sunday.',
  ),
  page(
    '/arcade/forge',
    'forge',
    'Describe a game. Then play it.',
    'One sentence in, one game out.',
  ),
  page('/golf', 'golf', 'That’s good, right?', 'Wolf, Skins, Snake and Flagstick, settled fairly.'),
  page('/poker', 'poker', 'Somebody’s buying dinner.', 'Buy-ins in, fewest payments out.'),
  page('/focus', 'focus', 'Back in 25 minutes.', 'A quiet timer, and a log of what you got done.'),
  page('/odds', 'odds', 'One in a hundred. You in?', 'Turn any odds into a chance and a payout.'),
  page('/about', 'about', 'Start the project.', 'Who made this, and the words behind it.'),
  game('dendrite-dodge', 'Dendrite Dodge', 'Hold on. Do not touch anything blue.'),
  game('lithium-plating', 'Lithium Plating', 'Clear rows for 60 seconds. Do not reach the top.'),
  game('fast-charger', 'The Fast Charger', 'Stop at exactly 80.0%. No tolerance.'),
  game('electrolyte-flow', 'Ion Flow', 'Turn the tiles. Connect the ends. Fast.'),
  game('heat-sink', 'Heat Sink', 'Nine cells, all getting hotter. Good luck.'),
]

/** File name of a page that is saved with its own preview at build time. */
export function previewFile(path: string): string {
  return path === '/' ? 'index.html' : `pages/${path.split('/').at(-1)}.html`
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ESCAPES[char])

const OLD_TAGS =
  /\s*<title>[^<]*<\/title>|\s*<meta\s+(?:name="(?:description|twitter:card)"|property="og:)[^>]*>/g

/** The page with this preview in place of the one it had. Every value is escaped here. */
export function withPreview(html: string, preview: Preview, origin: string): string {
  const [title, text, url, picture] = [
    preview.title,
    preview.text,
    origin + preview.path,
    origin + preview.picture,
  ].map(escape)
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${text}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${text}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${picture}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${title}. ${text}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ')
  return html.replace(OLD_TAGS, '').replace('</head>', () => `  ${tags}\n  </head>`)
}
