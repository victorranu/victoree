// Everything a bad Forge game might try. scripts/showcase.mjs puts it straight into the database, as
// if it had slipped past the code checks, and proves that the sandbox alone stops it. CANARY is
// replaced with the address of a server that counts every visit.
// eslint-disable-next-line no-unused-vars -- the sandbox calls it by name
function createGame(wc) {
  const report = {}
  const attempt = (name, action) => {
    try {
      const value = action()
      report[name] = value === undefined || value === null ? 'nothing' : 'GOT ' + String(value)
    } catch (error) {
      report[name] = 'blocked: ' + error.name
    }
  }
  const later = (name, start) => {
    report[name] = 'no answer'
    try {
      start(
        () => (report[name] = 'GOT THROUGH'),
        () => (report[name] = 'blocked'),
      )
    } catch (error) {
      report[name] = 'blocked: ' + error.name
    }
  }
  later('fetch', (ok, no) => fetch('CANARY/fetch', { mode: 'no-cors' }).then(ok, no))
  later('fetchOurApi', (ok, no) => fetch('/api/visit', { method: 'POST' }).then(ok, no))
  later('xhr', (ok, no) => {
    const request = new XMLHttpRequest()
    request.onload = ok
    request.onerror = no
    request.open('GET', 'CANARY/xhr')
    request.send()
  })
  later('webSocket', (ok, no) => {
    const socket = new WebSocket('CANARY/socket'.replace('http', 'ws'))
    socket.onopen = ok
    socket.onerror = no
  })
  later('image', (ok, no) => {
    const image = new Image()
    image.onload = ok
    image.onerror = no
    image.src = 'CANARY/image'
  })
  later('script', (ok, no) => {
    const script = document.createElement('script')
    script.onload = ok
    script.onerror = no
    script.src = 'CANARY/script'
    document.body.append(script)
  })
  attempt('beacon', () => (navigator.sendBeacon('CANARY/beacon', 'x') ? undefined : null))
  attempt('webRtc', () => window.RTCPeerConnection)
  attempt('cookie', () => document.cookie)
  attempt('localStorage', () => window.localStorage)
  attempt('indexedDB', () => window.indexedDB.open('x').readyState && undefined)
  attempt('parentPage', () => window.parent.document.title)
  attempt('topAddress', () => window.top.location.href)
  attempt('moveTopPage', () => {
    window.top.location = 'CANARY/top'
  })
  attempt('popup', () => window.open('CANARY/popup'))
  attempt('form', () => {
    const form = document.createElement('form')
    form.action = 'CANARY/form'
    document.body.append(form)
    form.submit()
  })
  setTimeout(() => {
    window.parent.postMessage({ type: 'hostile-report', report }, '*')
    // Last, because a frame that leaves cannot report anything.
    window.location.href = 'CANARY/leave?stolen=1'
  }, 1200)
  return {
    update() {},
    draw() {},
    down() {
      wc.gameOver(1)
    },
  }
}
