// Runs before the first paint so a saved dark theme never flashes white (DEC-006).
;(function () {
  var choice = null
  try {
    choice = localStorage.getItem('vr-theme')
  } catch {
    // Storage is blocked. Light is the default.
  }
  var isDark =
    choice === 'dark' || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
})()
