import { httpUrl, isRoute, requirePathname } from './wire.js'

function readRoute({ pathname, search, hash }, base, fallback) {
  const path = pathname === (base || '/') ? fallback
    : pathname.startsWith(base + '/') ? pathname.slice(base.length) : null
  if (path === null) return null
  const route = path + search + hash
  return isRoute(route) ? route : null
}

export function createRoutePaths(entry, { base, fallback = '/' }) {
  requirePathname(base, 'Host route mount prefix')
  requirePathname(fallback, 'Default child path')
  if (base !== '/' && base.endsWith('/')) throw new TypeError('Host route mount prefix must have no trailing slash')
  if (entry.search || entry.hash) throw new TypeError('Routing requires an iframe base URL without query or hash')
  const hostBase = base === '/' ? '' : base
  const childBase = entry.pathname.replace(/\/$/, '')
  requirePathname(childBase || '/', 'Iframe route base')
  return {
    fallback,
    fromHost: path => isRoute(path) ? readRoute(new URL(path, entry.origin), hostBase, fallback) : null,
    fromChild: location => location.origin === entry.origin ? readRoute(location, childBase, '/') : null,
    toHost: path => hostBase + path,
    toChild: path => new URL(childBase + path, entry.origin).href,
  }
}

export function createNativeRoute(url, { base, fallback = '/' }, browser) {
  requirePathname(base, 'Native route mount prefix')
  requirePathname(fallback, 'Native default child path')
  const hostBase = base === '/' ? '' : base
  if (hostBase.endsWith('/')) throw new TypeError('Native route mount prefix must have no trailing slash')

  const entry = httpUrl(url, browser.location.href)
  if (entry.origin !== browser.location.origin) throw new TypeError('Native routing requires a same-origin iframe URL')
  if (entry.search || entry.hash) throw new TypeError('Native routing requires an iframe base URL without query or hash')
  const childBase = entry.pathname.replace(/\/$/, '')
  requirePathname(childBase || '/', 'Native iframe base')

  const initial = readRoute(browser.location, hostBase, fallback) ?? fallback
  const source = new URL(childBase + initial, entry.origin).href

  return {
    source,
    observe(frame, getOptions) {
      return watchFrame(frame, browser, childBase, route => {
        const hostPath = hostBase + route
        const current = readRoute(browser.location, hostBase, fallback)
        const { active, onChange, replace } = getOptions()
        if (active !== false && current !== null && current !== route) {
          if (replace) replace(hostPath)
          else browser.history.replaceState(browser.history.state, '', hostPath)
        }
        onChange?.(route, hostPath)
      })
    },
  }
}

function observeHistoryMethod(history, method, publish) {
  const own = Object.getOwnPropertyDescriptor(history, method)
  const original = history[method]
  function observed(...args) {
    const result = Reflect.apply(original, this, args)
    publish()
    return result
  }
  history[method] = observed
  return () => {
    if (history[method] !== observed) return
    if (own) Object.defineProperty(history, method, own)
    else delete history[method]
  }
}

function watchFrame(frame, browser, base, onRoute) {
  return observeFrameHistory(frame, browser, location => readRoute(location, base, '/'), route => {
    if (route !== null) onRoute(route)
  })
}

export function observeFrameHistory(frame, browser, read, onRoute) {
  let observedDocument
  let detach = () => {}

  function attach() {
    const document = readableFrameDocument(frame)
    if (document === observedDocument) return
    detach()
    observedDocument = document
    detach = () => {}
    const child = document?.defaultView
    if (!child || child.location.protocol === 'about:') return

    let previous
    let active = true
    function publish() {
      if (!active || readableFrameDocument(frame) !== document) return
      const route = read(child.location)
      if (route === previous) return
      previous = route
      onRoute(route)
    }

    // Publish after the child's native history write and let its router finish the call.
    const schedule = () => browser.queueMicrotask(publish)
    const restorePush = observeHistoryMethod(child.history, 'pushState', schedule)
    const restoreReplace = observeHistoryMethod(child.history, 'replaceState', schedule)
    const remove = child.removeEventListener.bind(child)
    child.addEventListener('popstate', publish)
    child.addEventListener('hashchange', publish)
    detach = () => {
      active = false
      remove('popstate', publish)
      remove('hashchange', publish)
      restorePush()
      restoreReplace()
    }
    publish()
  }

  frame.addEventListener('load', attach)
  browser.addEventListener('popstate', attach)
  attach()
  return () => {
    frame.removeEventListener('load', attach)
    browser.removeEventListener('popstate', attach)
    detach()
  }
}

export function readableFrameDocument(frame) {
  try {
    // WebKit can expose a WindowProxy whose Document is inaccessible after navigation.
    const document = frame.contentDocument
    return document?.defaultView?.location.href ? document : null
  } catch (error) {
    if (error.name !== 'SecurityError') throw error
    return null
  }
}
