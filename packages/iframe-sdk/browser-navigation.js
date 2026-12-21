import { isRoute } from './wire.js'

const ports = new WeakMap()

export function readLocation({ pathname, search, hash }) {
  return pathname + search + hash
}

export function getBrowserNavigation(browser) {
  let port = ports.get(browser)
  if (!port) {
    port = createBrowserNavigation(browser)
    ports.set(browser, port)
  }
  return port
}

function createBrowserNavigation(browser) {
  const listeners = new Set()
  let snapshot = Object.freeze({ path: readLocation(browser.location), revision: 0 })

  function refresh(force = false) {
    const path = readLocation(browser.location)
    if (force || path !== snapshot.path) {
      snapshot = Object.freeze({ path, revision: snapshot.revision + 1 })
      for (const listener of [...listeners]) listener()
    }
  }

  const pop = () => refresh(true)
  const locationChanged = () => refresh()

  return {
    getSnapshot() {
      if (!listeners.size) refresh()
      return snapshot
    },
    subscribe(listener) {
      if (!listeners.size) {
        refresh()
        browser.addEventListener('popstate', pop)
        browser.addEventListener('hashchange', locationChanged)
        browser.addEventListener('pageshow', locationChanged)
      }
      listeners.add(listener)
      return () => {
        if (!listeners.delete(listener) || listeners.size) return
        browser.removeEventListener('popstate', pop)
        browser.removeEventListener('hashchange', locationChanged)
        browser.removeEventListener('pageshow', locationChanged)
      }
    },
    navigate(intent) {
      const { action } = intent
      if (action === 'go') {
        if (!Number.isSafeInteger(intent.delta) || intent.delta === 0) return false
        browser.history.go(intent.delta)
        return true
      }
      if ((action !== 'push' && action !== 'replace') || !isRoute(intent.path)) return false
      const path = readLocation(new URL(intent.path, browser.location.href))
      if (path === readLocation(browser.location)) return true
      if (action === 'push') browser.history.pushState(null, '', path)
      else browser.history.replaceState(browser.history.state, '', path)
      refresh()
      return true
    },
    refresh,
  }
}
