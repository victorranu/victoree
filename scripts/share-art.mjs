// The designs behind public/share: one idea per page, readable at the size of a chat message.
// Used only by scripts/make-share-pictures.mjs. Sizes are half of the finished 1200 by 630.

const range = (count) => Array.from({ length: count }, (_, index) => index)

const STYLE = `
  * { box-sizing: border-box; margin: 0 }
  html, body { width: 600px; height: 315px; overflow: hidden }
  body { position: relative; font: 800 20px/1 'Mukta Mahee'; color: #fff; letter-spacing: -0.02em }
  h1 { position: absolute; left: 36px; font-size: 66px; line-height: 0.98; font-weight: 800 }
  .by { position: absolute; left: 37px; bottom: 26px; font-size: 17px; font-weight: 600; letter-spacing: 0; opacity: 0.8 }
  .abs { position: absolute }
  svg { position: absolute; inset: 0 }
`
const page = (background, body, by = 'Sweet Victoree') =>
  `<style>${STYLE} body { background: ${background} }</style>${body}${by ? `<p class="by">${by}</p>` : ''}`
const svg = (body) => `<svg width="600" height="315" viewBox="0 0 600 315">${body}</svg>`

/** The o in Victoree is a gold medal, with its ribbon coming down from the top edge. */
const home = () =>
  page(
    '#fff',
    `${svg('<path d="M260 0h28v190h-28z" fill="#2456d6"/><path d="M269.5 0h9v190h-9z" fill="#dfe8ff"/>')}
    <div class="abs" style="left:34px;top:34px;font-size:126px;line-height:0.94;color:#111114;letter-spacing:-0.045em;white-space:nowrap">
      Sweet<br>Vict<span id="medal" style="display:inline-block;width:72px;height:72px;position:relative;margin:0 5px 0 4px">
        <svg style="overflow:visible;inset:auto;left:0;top:7px" width="72" height="72" viewBox="0 0 72 72">
          <circle cx="36" cy="36" r="36" fill="#d99a16"/><circle cx="36" cy="36" r="29" fill="#f7c948"/>
          <path d="M36 17l5.600 12 13.200 1.600-9.700 9 2.500 13L36 46.200 24.400 52.600l2.500-13-9.700-9L30.400 29z" fill="#fff"/>
        </svg></span>ree</div>`,
    '<span style="color:#62626b">Play a little. Win a lot.</span>',
  )

const arcade = (boards) =>
  page(
    '#0f1117',
    `${boards
      .map(
        (board, index) =>
          `<div class="abs" style="left:${26 + index * 109}px;top:${[46, 24, 15, 24, 46][index]}px;width:112px;height:140px;border-radius:14px;overflow:hidden;transform:rotate(${(index - 2) * 5}deg);background:#151821 url(${board.image}) ${board.position} / ${board.zoom === 'cover' ? 'cover' : `auto ${board.zoom}`};box-shadow:0 0 0 2.500px ${board.color},0 12px 30px #000a"></div>`,
      )
      .join('')}<h1 style="top:212px;font-size:68px">Got a minute?</h1>`,
    '',
  )

const golf = () =>
  page(
    'linear-gradient(#1b8a4d, #0f5f34)',
    `${svg(`
      <ellipse cx="470" cy="236" rx="190" ry="60" fill="#fff" opacity="0.070"/>
      <path d="M452 238L596 300" stroke="#0a3f22" stroke-width="7" opacity="0.500" stroke-linecap="round"/>
      <ellipse cx="452" cy="238" rx="38" ry="12.500" fill="#06291570"/><ellipse cx="452" cy="238" rx="36" ry="11" fill="#062915"/>
      <path d="M452 238V24" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
      <path d="M454.500 26l78 25-78 27z" fill="#ffd23f"/>
      <ellipse cx="535" cy="263" rx="21" ry="6" fill="#0a3f22" opacity="0.600"/>
      <circle cx="529" cy="246" r="18" fill="#fff"/>
      ${[
        [523, 240],
        [532, 238],
        [527, 248],
        [537, 246],
        [533, 255],
        [519, 249],
      ]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.700" fill="#c9d6ce"/>`)
        .join('')}`)}
     <h1 style="top:48px;font-size:68px">That’s good,<br>right?</h1>`,
  )

const chip = (x, y, color) => `
  <path d="M${x - 44} ${y}v11a44 15 0 0088 0v-11z" fill="${color}" stroke="#0003"/>
  ${[-30, 0, 30].map((at) => `<path d="M${x + at - 6} ${y + 13 - Math.abs(at) / 7}h12v11h-12z" fill="#fff" opacity="0.900"/>`).join('')}
  <ellipse cx="${x}" cy="${y}" rx="44" ry="15" fill="${color}" stroke="#0003"/>
  <ellipse cx="${x}" cy="${y}" rx="29" ry="9.500" fill="none" stroke="#fff" stroke-width="2.500" opacity="0.850"/>`
const stack = (x, count, color) =>
  range(count)
    .map((index) => chip(x, 254 - index * 13, color))
    .join('')
const poker = () =>
  page(
    'linear-gradient(135deg, #a92760, #6f1540)',
    `${svg(`${stack(366, 1, '#e8b130')}${stack(464, 16, '#1f2937')}${stack(530, 11, '#2456d6')}`)}
     <h1 style="top:44px;font-size:64px">Somebody’s<br>buying<br>dinner.</h1>`,
  )

/** A shop sign on a nail. */
const focus = () =>
  page(
    'linear-gradient(#d8482a, #b5331a)',
    `${svg(`<path d="M300 22L128 92M300 22L472 92" stroke="#fff" stroke-width="3" opacity="0.850"/><circle cx="300" cy="22" r="7" fill="#fff"/>`)}
     <div class="abs" style="left:92px;top:78px;width:416px;height:184px;border-radius:22px;background:#fff;color:#b5331a;transform:rotate(-2.500deg);box-shadow:0 16px 34px #0004;text-align:center;padding-top:24px">
       <div style="font-size:42px;color:#111114">Back in</div>
       <div style="font-size:96px;line-height:0.920;letter-spacing:-0.040em">25<span style="font-size:42px;letter-spacing:-0.020em"> minutes</span></div>
     </div>`,
    '',
  )

const odds = () =>
  page(
    '#1c1206',
    `${svg(
      range(100)
        .map((index) => {
          const [x, y] = [342 + (index % 10) * 25, 45 + Math.floor(index / 10) * 25]
          return index === 63
            ? `<circle cx="${x}" cy="${y}" r="21" fill="#f7b731" opacity="0.250"/><circle cx="${x}" cy="${y}" r="12" fill="#f7b731"/>`
            : `<circle cx="${x}" cy="${y}" r="7" fill="#fff" opacity="0.170"/>`
        })
        .join(''),
    )}<h1 style="top:52px;font-size:74px">One in a<br>hundred.<br><span style="color:#f7b731">You in?</span></h1>`,
  )

const about = () =>
  page(
    'linear-gradient(135deg, #7450d8, #4a2ba0)',
    `<h1 style="top:62px;font-size:100px;letter-spacing:-0.035em">Start the<br>project.<span style="display:inline-block;width:7px;height:84px;border-radius:4px;background:#ffd23f;margin-left:12px;vertical-align:-12px"></span></h1>`,
    'Life wisdom, on Sweet Victoree',
  )

const forge = () =>
  page(
    'linear-gradient(135deg, #2456d6, #6440c4)',
    `<h1 style="top:40px;font-size:62px">Describe a game.<br>Then play it.</h1>
     <div class="abs" style="left:36px;top:184px;width:528px;height:66px;border-radius:33px;background:#fff;color:#111114;display:flex;align-items:center;padding:6px 8px 4px 28px;font-size:26px;font-weight:600;letter-spacing:-0.010em">
       A lemon that dodges seagulls<span style="width:3px;height:30px;background:#2456d6;margin-left:4px"></span>
       <span style="margin-left:auto;width:50px;height:50px;border-radius:25px;background:#2456d6;display:grid;place-items:center"><svg style="position:static" width="22" height="22" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="#fff"/></svg></span>
     </div>`,
  )

const board = ({ image, position, zoom, color }) =>
  `<div class="abs" style="right:-60px;top:-60px;width:460px;height:460px;background:radial-gradient(${color}55, transparent 65%)"></div>
   <div class="abs" style="right:32px;top:26px;width:263px;height:263px;border-radius:22px;background:#151821 url(${image}) ${position} / ${zoom};box-shadow:0 0 0 3px ${color},0 18px 40px #000a"></div>`

const game = (capture) =>
  page(
    '#0f1117',
    `${board(capture)}<h1 style="top:42px;width:266px;font-size:${capture.titleSize}px;line-height:0.940">${capture.title}</h1>
     <p class="abs" style="left:37px;bottom:62px;width:250px;font-size:22px;line-height:1.150;font-weight:600;color:${capture.color};letter-spacing:-0.010em">${capture.hook}</p>`,
  )

/** Empty on the left. The server writes the score there. */
const score = (capture) => page('#0f1117', board(capture), '')

const BATTERY = [
  '....####....',
  '.##########.',
  '.#........#.',
  '.#.oo..oo.#.',
  '.#.oo..oo.#.',
  '.#........#.',
  '.#.g....g.#.',
  '.#.gggggg.#.',
  '.#gggggggg#.',
  '.#gggggggg#.',
  '.##########.',
]
const PIXEL = { '#': '#e2e4ea', o: '#ffd23f', g: '#22c55e' }
/** A pixel battery, for games that have no picture of their own. The server writes the name. */
const madeGame = () =>
  page(
    'radial-gradient(circle at 78% 48%, #3a2a78, #0f1117 62%)',
    svg(
      BATTERY.flatMap((row, y) =>
        [...row].map((char, x) =>
          char === '.'
            ? ''
            : `<rect x="${342 + x * 19}" y="${50 + y * 19}" width="17.500" height="17.500" rx="3" fill="${PIXEL[char]}"/>`,
        ),
      ).join(''),
    ),
    '',
  )

/** Every picture by file name. Captures are real boards, keyed by game. */
export function designs(captures) {
  const all = Object.entries(captures)
  return {
    home: home(),
    arcade: arcade(all.map(([, capture]) => capture)),
    golf: golf(),
    poker: poker(),
    focus: focus(),
    odds: odds(),
    about: about(),
    forge: forge(),
    'made-game': madeGame(),
    ...Object.fromEntries(all.map(([slug, capture]) => [slug, game(capture)])),
    ...Object.fromEntries(all.map(([slug, capture]) => [`${slug}-score`, score(capture)])),
  }
}
