// Lets Golf, Poker and Focus open with no signal. Pages come from the network first, then the last
// saved copy. Built files have unique names, so a saved copy is always right. /api is never saved.
const CACHE = 'vr-1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

async function pageFirst(request) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    // A shared bet or game carries its own preview tags, so it must not become the saved front page.
    const isShared = /^\/(odds\/bet|arcade\/(g|forge))\//.test(new URL(request.url).pathname)
    if (response.ok && !isShared) await cache.put('/', response.clone())
    return response
  } catch (error) {
    const saved = await cache.match('/')
    if (saved) return saved
    throw error
  }
}

async function savedFirst(request) {
  const cache = await caches.open(CACHE)
  // These files never change, so headers that ask for separate copies per caller do not matter.
  const saved = await cache.match(request, { ignoreVary: true })
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'save') return
  event.waitUntil(Promise.all(event.data.urls.map((url) => savedFirst(new Request(url)))))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/forge-runtime')) return
  if (request.mode === 'navigate') event.respondWith(pageFirst(request))
  else if (url.pathname.startsWith('/assets/') || url.pathname === '/theme.js')
    event.respondWith(savedFirst(request))
})
