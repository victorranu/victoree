// A small driver for the Chrome that is already installed, over its debugging protocol. It keeps
// browser tests out of the dependency list (CLAUDE.md rule 10). Used only by scripts/showcase.mjs.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'

const CHROME = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((path) => path && existsSync(path))
const WAIT_MS = 6000

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

/** Runs in every page. Finds things the way a person does: by the name they can see. */
function pageHelpers() {
  const NAMED =
    'button, a, summary, input, select, textarea, [role=radio], [role=switch], [role=tab]'
  const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim()
  const nameOf = (element) =>
    clean(
      element.getAttribute('aria-label') ||
        (element.labels?.length ? element.labels[0].textContent : element.textContent),
    )
  const isShown = (element) => {
    const box = element.getBoundingClientRect()
    return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden'
  }
  window.__named = (name, isExact = true) => {
    const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
    const matches = [...root.querySelectorAll(NAMED)].filter(isShown)
    return (
      matches.find((element) => nameOf(element) === name) ??
      (isExact ? undefined : matches.find((element) => nameOf(element).includes(name)))
    )
  }
  window.__center = (element) => {
    element.scrollIntoView({ block: 'center', behavior: 'instant' })
    const box = element.getBoundingClientRect()
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
  }
}

export async function launchChrome(profileDir) {
  if (!CHROME) throw new Error('Google Chrome was not found. Set CHROME_PATH to its program file.')
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--mute-audio',
      // Set for the whole browser, because sandboxed frames ignore a per-page setting.
      '--force-device-scale-factor=2',
      // Several people play at once, and every tab must run at full speed.
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  const url = await new Promise((resolve, reject) => {
    let log = ''
    chrome.stderr.on('data', (chunk) => {
      log += chunk
      const match = /DevTools listening on (\S+)/.exec(log)
      if (match) resolve(match[1])
    })
    chrome.on('exit', () => reject(new Error(`Chrome closed early: ${log}`)))
  })
  const socket = new WebSocket(url)
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = () => reject(new Error('Could not reach Chrome'))
  })

  let lastId = 0
  const waiting = new Map()
  const listeners = new Set()
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id === undefined) return listeners.forEach((listener) => listener(message))
    const { resolve, reject, method } = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.error) reject(new Error(`${method}: ${message.error.message}`))
    else resolve(message.result)
  }
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      lastId += 1
      waiting.set(lastId, { resolve, reject, method })
      socket.send(JSON.stringify({ id: lastId, method, params, sessionId }))
    })

  return {
    newDevice: (size) => openDevice({ send, listeners }, size),
    close: async () => {
      await send('Browser.close').catch(() => {})
      chrome.kill()
    },
  }
}

export const PHONE = { width: 390, height: 844, isPhone: true }
export const DESKTOP = { width: 1280, height: 860, isPhone: false }

/** A separate person: own cookies, storage and tab. */
async function openDevice({ send, listeners }, size) {
  const { browserContextId } = await send('Target.createBrowserContext')
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const page = (method, params) => send(method, params, sessionId)
  const problems = []
  listeners.add(({ method, params, sessionId: from }) => {
    if (from !== sessionId) return
    if (method === 'Runtime.exceptionThrown')
      problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'Log.entryAdded' && params.entry.level === 'error')
      problems.push(`${params.entry.text} ${params.entry.url ?? ''}`)
  })
  await Promise.all([page('Page.enable'), page('Runtime.enable'), page('Log.enable')])
  await page('Page.addScriptToEvaluateOnNewDocument', { source: `(${pageHelpers})()` })
  await page('Emulation.setFocusEmulationEnabled', { enabled: true })

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await page('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
    if (exceptionDetails)
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const waitFor = async (expression, timeoutMs = WAIT_MS) => {
    const endsAt = Date.now() + timeoutMs
    for (;;) {
      const value = await evaluate(expression).catch(() => null) // the page may be changing
      if (value) return value
      if (Date.now() > endsAt) {
        const seen = await evaluate(
          '(document.querySelector("dialog[open]") ?? document.body).innerText.slice(0, 600)',
        ).catch(() => '')
        throw new Error(`Gave up waiting for: ${expression}\nThe page says: ${seen}`)
      }
      await sleep(40)
    }
  }
  const mouse = (type, { x, y }) =>
    page('Input.dispatchMouseEvent', {
      type,
      x,
      y,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: 1,
    })
  let isTouch = size.isPhone
  /** A finger on phones, a mouse on a desktop. */
  const press = (point) =>
    isTouch
      ? page('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      : mouse('mousePressed', point)
  const release = (point) =>
    isTouch
      ? page('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      : mouse('mouseReleased', point)
  const tapAt = async (point) => {
    await press(point)
    await release(point)
  }
  const find = (name, isExact) => `window.__named(${JSON.stringify(name)}, ${isExact})`

  const device = {
    problems,
    evaluate,
    waitFor,
    press,
    release,
    tapAt,
    page,
    async resize({ width, height, isPhone }) {
      isTouch = isPhone
      await page('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 0,
        mobile: isPhone,
      })
      await page('Emulation.setTouchEmulationEnabled', { enabled: isPhone })
    },
    async open(url) {
      await page('Page.navigate', { url })
      await waitFor(
        // The address asked for, not the one showing: Odds puts the bet into it once it has loaded.
        `performance.getEntriesByType('navigation')[0]?.name === ${JSON.stringify(url)} && document.readyState === 'complete' && !!document.querySelector('main') && !document.querySelector('[aria-busy=true]')`,
      )
    },
    async tap(name, { isExact = true } = {}) {
      await waitFor(`!!${find(name, isExact)}`)
      await tapAt(await evaluate(`window.__center(${find(name, isExact)})`))
    },
    async type(name, text) {
      await waitFor(`!!${find(name, true)}`)
      await evaluate(
        `(() => { const field = ${find(name, true)}; field.focus(); field.select?.() })()`,
      )
      await page('Input.insertText', { text: String(text) })
    },
    async choose(name, optionText) {
      await waitFor(`!!${find(name, true)}`)
      await evaluate(`(() => {
        const field = ${find(name, true)}
        const option = [...field.options].find((o) => o.textContent.trim() === ${JSON.stringify(optionText)})
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(field, option.value)
        field.dispatchEvent(new Event('change', { bubbles: true }))
      })()`)
    },
    async key(key, code = key) {
      const event = { key, code, text: key === ' ' ? ' ' : undefined }
      await page('Input.dispatchKeyEvent', { type: 'keyDown', ...event })
      await page('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
    },
    seesText: (text, timeoutMs) =>
      waitFor(
        `document.body.innerText.replace(/\\s+/g, ' ').includes(${JSON.stringify(text)})`,
        timeoutMs,
      ),
    /** Cuts the network for the page and for its offline helper, like losing signal. */
    async setOffline(isOffline) {
      const { targetInfos } = await send('Target.getTargets')
      const workers = targetInfos.filter(
        (target) =>
          target.type === 'service_worker' && target.browserContextId === browserContextId,
      )
      const sessions = [sessionId]
      for (const worker of workers) {
        const attached = await send('Target.attachToTarget', {
          targetId: worker.targetId,
          flatten: true,
        })
        sessions.push(attached.sessionId)
      }
      for (const session of sessions) {
        await send('Network.enable', {}, session)
        await send(
          'Network.emulateNetworkConditions',
          {
            offline: isOffline,
            latency: 0,
            downloadThroughput: -1,
            uploadThroughput: -1,
          },
          session,
        )
      }
      return workers.length
    },
    async screenshot(path) {
      const { data } = await page('Page.captureScreenshot', { format: 'jpeg', quality: 82 })
      await writeFile(path, Buffer.from(data, 'base64'))
    },
  }
  await device.resize(size)
  return device
}
