import { createRoutePaths, observeFrameHistory, readableFrameDocument } from './native-route.js'
import { duration } from './wire.js'

export function createHostRouting(frame, entry, routing, hooks) {
  const browser = frame.ownerDocument.defaultView
  const { mode, port } = routing
  if (mode !== 'native' && mode !== 'controlled') throw new TypeError('Invalid MicroApp routing mode')
  if (mode === 'native' && entry.origin !== browser.location.origin) {
    throw new TypeError('Native routing requires a same-origin iframe URL')
  }
  const paths = createRoutePaths(entry, routing)
  const initial = paths.fromHost(port.getSnapshot().path) ?? paths.fallback
  const getPath = () => hooks.active() ? paths.fromHost(port.getSnapshot().path) : null
  let state

  function publish(phase, path, code) {
    if (state?.phase === phase && (state.path ?? null) === path && state.code === code) return
    state = { phase, ...(path !== null ? { path } : {}), ...(code ? { code } : {}) }
    hooks.status(state)
  }

  const methods = mode === 'native'
    ? nativeRouting({ frame, browser, port, paths, getPath, hooks, publish, initial })
    : controlledRouting({ port, paths, getPath, hooks, publish })
  return { ...methods, source: paths.toChild(initial) }
}

function controlledRouting({ port, paths, getPath, hooks, publish }) {
  let epoch = 0
  let revision = port.getSnapshot().revision
  let dispatching = false
  let previousPath = getPath()

  function project() {
    const path = getPath()
    publish(path === null ? 'inactive' : hooks.ready() ? 'synced' : 'pending', path)
  }

  function refresh() {
    const location = port.getSnapshot()
    const path = getPath()
    if (revision !== location.revision || (path === null) !== (previousPath === null)) epoch++
    revision = location.revision
    previousPath = path
    hooks.project()
    project()
  }

  function navigate(path, intent) {
    if (getPath() === null) return false
    if (intent.action === 'go') {
      port.navigate({ action: 'go', delta: intent.delta })
      return
    }
    dispatching = true
    try {
      if (!port.navigate({ action: intent.action, path: paths.toHost(path) })) return false
      revision = port.getSnapshot().revision
      previousPath = getPath()
      project()
      return previousPath ?? false
    } finally {
      dispatching = false
    }
  }

  const unsubscribe = port.subscribe(() => { if (!dispatching) refresh() })
  project()
  return {
    options: () => ({ path: getPath(), routeEpoch: epoch, onNavigate: navigate }),
    refresh, connectionChanged: project, dispose: unsubscribe,
  }
}

function nativeRouting({ frame, browser, port, paths, getPath, hooks, publish, initial }) {
  let expected = getPath()
  let revision = port.getSnapshot().revision
  let pending = expected === null ? null : initial
  let failed = false
  let timeout
  let scheduled
  let projectHost = false

  function settle() {
    browser.clearTimeout(timeout)
    pending = null
    failed = false
  }

  function fail(path) {
    pending = null
    failed = true
    publish('failed', path, 'NATIVE_ROUTE_UNAVAILABLE')
  }

  function waitFor(path) {
    browser.clearTimeout(timeout)
    pending = path
    publish('pending', path)
    timeout = browser.setTimeout(() => fail(path), duration(hooks.timeout(), 10_000))
  }

  function apply(path, supersededTarget = null) {
    waitFor(path)
    try {
      const document = readableFrameDocument(frame)
      if (!document) return fail(path)
      const child = document.defaultView
      const current = new URL(child.location.href)
      const next = new URL(paths.toChild(path))
      const sameResource = current.pathname === next.pathname && current.search === next.search
      const hashNavigation = sameResource && next.hash !== ''
      const supersededDocument = supersededTarget !== null
        && paths.toChild(supersededTarget).split('#', 1)[0] !== current.href.split('#', 1)[0]
      if (supersededDocument && (hashNavigation || current.href === next.href)) {
        // A pending document must not commit after the host has returned to this location.
        child.stop()
        if (current.hash !== next.hash) child.location.replace(next.href)
        hooks.resume()
      } else {
        if (!hashNavigation) hooks.beforeNavigate()
        child.location.replace(next.href)
      }
      schedule()
    } catch (error) {
      if (error.name !== 'SecurityError') throw error
      fail(path)
    }
  }

  function reconcile() {
    scheduled = undefined
    const hostWins = projectHost
    projectHost = false
    const target = getPath()
    if (target === null) {
      settle()
      publish('inactive', null)
      return
    }
    const document = readableFrameDocument(frame)
    const child = document ? paths.fromChild(document.defaultView.location) : null
    if (child === target && !(hostWins && pending !== null && pending !== target)) {
      settle()
      publish('synced', target)
      return
    }
    if (hostWins) {
      if (pending === target) return
      const superseded = pending
      settle()
      apply(target, superseded)
      return
    }
    if (pending !== null || failed || child === null) return
    port.navigate({ action: 'replace', path: paths.toHost(child) })
    const committed = getPath()
    if (committed !== null && committed !== child) apply(committed)
    else publish(committed === null ? 'inactive' : 'synced', committed)
  }

  // Let the browser finish a joint history traversal before comparing the two locations.
  function schedule() {
    if (scheduled === undefined) scheduled = browser.setTimeout(reconcile, 0)
  }

  function refresh() {
    const path = getPath()
    const nextRevision = port.getSnapshot().revision
    if (path === expected && nextRevision === revision) return
    expected = path
    revision = nextRevision
    projectHost = true
    schedule()
  }

  if (expected === null) publish('inactive', null)
  else waitFor(initial)
  const unsubscribe = port.subscribe(refresh)
  const stopObserving = observeFrameHistory(frame, browser, paths.fromChild, schedule)
  return {
    refresh, loaded: schedule,
    dispose() {
      unsubscribe()
      stopObserving()
      browser.clearTimeout(timeout)
      browser.clearTimeout(scheduled)
    },
  }
}
