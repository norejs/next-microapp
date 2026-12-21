import {
  disposeEvent, duration, emptyState, error, httpOrigin, httpUrl, isName, isRequestId, isRevision,
  isRoute, isRouteState, isToken, receive, requirePathname, send, stateProjection, token, version,
} from './wire.js'

const rpcErrors = new Set(['UNKNOWN_CAPABILITY', 'TIMEOUT', 'ABORTED', 'DISCONNECTED', 'CAPABILITY_FAILED'])
const idleRoute = { path: null, epoch: 0, revision: -1, action: 'replace' }

function directory(value, base, name) {
  const url = httpUrl(value, base)
  if (url.search || url.hash) throw new TypeError(name + ' must be a directory URL without query or hash')
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.href
}

function configureUrls(child, hostOrigin, { hostBase, assetBase, apiBase } = {}) {
  let permalink
  if (hostBase !== undefined) {
    requirePathname(hostBase, 'Host mount prefix')
    const prefix = hostBase === '/' ? '' : hostBase
    if (prefix.endsWith('/')) throw new TypeError('Host mount prefix must have no trailing slash')
    const origin = hostOrigin === undefined ? child.location.origin : httpOrigin(hostOrigin)
    permalink = path => {
      if (!isRoute(path)) throw new TypeError('Expected an app-relative route')
      return new URL(prefix + path, origin).href
    }
  }

  const assets = assetBase === undefined ? undefined : directory(assetBase, child.location.origin, 'assetBase')
  const api = apiBase === undefined ? undefined : directory(apiBase, child.location.origin, 'apiBase')
  return Object.freeze({
    permalink,
    asset: path => httpUrl(path, assets ?? child.location.origin).href,
    api: path => httpUrl(path, api ?? child.location.origin).href,
  })
}

export function connectMFrame({ hostOrigin, appVersion, urls: urlOptions, onRoute, onDispose } = {}) {
  const child = window
  const parent = child.parent
  const embedded = parent !== child
  const origin = embedded ? httpOrigin(hostOrigin) : null
  const urls = configureUrls(child, origin ?? hostOrigin, urlOptions)
  const session = token()
  const pending = new Map()
  const events = new Map()
  const subscribers = new Set()
  const observers = new Set()
  const retired = new Set()
  let generation
  let status = embedded ? 'connecting' : 'disconnected'
  let connectionFailure
  let disposed = false
  let nextCallId = 0
  let nextRouteId = 0
  let stateRevision = -1
  let stateJson = '{}'
  let state = emptyState
  let route = idleRoute
  let lastRouteReceipt = 0
  let latestHeight
  let sentHeight
  let snapshot = readSnapshot()

  function readSnapshot() {
    return Object.freeze({
      status, state, route: route.path, routeEpoch: route.epoch, routeRevision: route.revision,
      routeAction: route.action,
    })
  }

  function notify() {
    if (snapshot.status === status && snapshot.state === state && snapshot.route === route.path
      && snapshot.routeEpoch === route.epoch && snapshot.routeRevision === route.revision) return
    snapshot = readSnapshot()
    for (const subscriber of [...subscribers]) subscriber()
  }

  function sendMessage(payload) {
    send(parent, origin, { ...payload, generation, session })
  }

  function hello() {
    sendMessage({ type: 'hello' })
  }

  function sendHeight() {
    if (status !== 'ready' || !latestHeight || latestHeight.value === sentHeight) return
    sendMessage({ type: 'height', height: latestHeight.value })
    sentHeight = latestHeight.value
  }

  function take(id) {
    const task = pending.get(id)
    if (!task) return
    pending.delete(id)
    clearTimeout(task.timer)
    task.signal?.removeEventListener('abort', task.abort)
    return task
  }

  function clearPending(code) {
    for (const id of pending.keys()) take(id).reject(error(code))
  }

  function reset(nextStatus, code = 'DISCONNECTED') {
    status = nextStatus
    connectionFailure = nextStatus === 'disconnected' ? code : undefined
    route = idleRoute
    state = emptyState
    stateRevision = -1
    stateJson = '{}'
    sentHeight = undefined
    nextCallId = 0
    nextRouteId = 0
    lastRouteReceipt = 0
    clearPending(code)
    notify()
  }

  function parseState(incoming) {
    if (!incoming || !isRevision(incoming.revision) || !Object.hasOwn(incoming, 'values')) return
    try {
      return { ...stateProjection(incoming.values), revision: incoming.revision }
    } catch {
      return undefined
    }
  }

  function applyState(next) {
    if (next.revision <= stateRevision) return
    stateRevision = next.revision
    if (next.json !== stateJson) {
      state = next.value
      stateJson = next.json
    }
  }

  function applyRoute(next) {
    if (!isRouteState(next) || next.revision < route.revision || next.epoch < route.epoch) return
    const previous = route
    if (next.revision > previous.revision) route = next
    const receipt = next.id !== undefined && next.id > lastRouteReceipt && next.id <= nextRouteId
    if (receipt) lastRouteReceipt = next.id
    if (route.path === null || (route === previous && !receipt)) return
    return {
      path: route.path,
      meta: { action: route.action, id: receipt ? next.id : undefined, epoch: route.epoch, revision: route.revision },
    }
  }

  function onMessage(event) {
    const message = receive(event, parent, origin)
    if (!message) return
    if (message.type === 'challenge' && isToken(message.generation)) {
      if (retired.has(message.generation)) return
      if (message.generation !== generation) {
        if (generation) retired.add(generation)
        generation = message.generation
        reset('connecting')
      }
      sendMessage({ type: 'confirm', appVersion })
      return
    }
    if (!generation || message.generation !== generation || message.session !== session) return
    if (message.type === 'rejected' && message.code === 'INCOMPATIBLE_PROTOCOL') {
      retired.add(generation)
      generation = undefined
      reset('disconnected', message.code)
      return
    }
    if (message.version !== version) return
    if (message.type === 'welcome') {
      const nextState = parseState(message.state)
      if (!nextState || !isRouteState(message.route)) return
      status = 'ready'
      connectionFailure = undefined
      const nextRoute = applyRoute(message.route)
      applyState(nextState)
      notify()
      if (nextRoute) onRoute?.(nextRoute.path, nextRoute.meta)
      sendHeight()
      return
    }
    if (status !== 'ready') return
    switch (message.type) {
      case 'route': {
        const nextRoute = applyRoute(message.route)
        notify()
        if (nextRoute) onRoute?.(nextRoute.path, nextRoute.meta)
        break
      }
      case 'state': {
        const next = parseState(message.state)
        if (!next) break
        applyState(next)
        notify()
        break
      }
      case 'event':
        if (isName(message.name)) for (const callback of [...(events.get(message.name) ?? [])]) callback(message.value)
        break
      case 'result':
        if (isRequestId(message.id) && typeof message.ok === 'boolean') {
          const task = take(message.id)
          if (message.ok) task?.resolve(message.value)
          else task?.reject(error(rpcErrors.has(message.code) ? message.code : 'CAPABILITY_FAILED'))
        }
        break
      case 'disconnect':
        retired.add(generation)
        generation = undefined
        reset('disconnected')
        break
    }
  }

  function pageHide(event) {
    if (!event.persisted) dispose()
  }

  function pageShow(event) {
    if (event.persisted) hello()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (generation && status !== 'disconnected') sendMessage({ type: 'close' })
    child.removeEventListener('message', onMessage)
    child.removeEventListener('pagehide', pageHide)
    child.removeEventListener('pageshow', pageShow)
    child.removeEventListener(disposeEvent, dispose)
    for (const stop of [...observers]) stop()
    events.clear()
    reset('disconnected')
    subscribers.clear()
    onDispose?.()
  }

  if (embedded) {
    child.addEventListener('message', onMessage)
    child.addEventListener('pagehide', pageHide)
    child.addEventListener('pageshow', pageShow)
    child.addEventListener(disposeEvent, dispose)
    hello()
  }

  function navigate(action, value) {
    if (!embedded) return undefined
    if (status !== 'ready') throw error(connectionFailure ?? 'NOT_READY')
    const id = ++nextRouteId
    sendMessage({ type: 'navigate', id, epoch: route.epoch, action, ...value })
    return id
  }

  return {
    embedded,
    urls,
    navigate(path, { replace = false } = {}) {
      if (!isRoute(path)) throw new TypeError('Expected an app-relative route')
      return navigate(replace ? 'replace' : 'push', { path })
    },
    go(delta) {
      if (!Number.isSafeInteger(delta)) throw new TypeError('Expected an integer history delta')
      if (delta !== 0) return navigate('go', { delta })
    },
    emit(name, value) {
      if (!isName(name)) throw new TypeError('Expected a Minister event name')
      if (status !== 'ready') return false
      sendMessage({ type: 'event', name, value })
      return true
    },
    on(name, callback) {
      if (!isName(name) || typeof callback !== 'function') throw new TypeError('Expected an event name and listener')
      if (disposed) return () => {}
      if (!events.has(name)) events.set(name, new Set())
      events.get(name).add(callback)
      return () => {
        const listeners = events.get(name)
        listeners?.delete(callback)
        if (!listeners?.size) events.delete(name)
      }
    },
    invoke(name, value, { signal, timeout } = {}) {
      if (status !== 'ready') return Promise.reject(error(connectionFailure ?? 'NOT_READY'))
      if (!isName(name)) return Promise.reject(new TypeError('Expected a Minister capability name'))
      if (signal?.aborted) return Promise.reject(error('ABORTED'))
      const id = ++nextCallId
      return new Promise((resolve, reject) => {
        function cancel(code) {
          const task = take(id)
          if (!task) return
          task.reject(error(code))
          sendMessage({ type: 'cancel', id })
        }
        const abort = () => cancel('ABORTED')
        const timer = setTimeout(() => cancel('TIMEOUT'), duration(timeout, 30_000))
        pending.set(id, { resolve, reject, timer, signal, abort })
        signal?.addEventListener('abort', abort, { once: true })
        try {
          sendMessage({ type: 'invoke', id, name, value })
        } catch (cause) {
          take(id)
          reject(cause)
        }
      })
    },
    observeHeight(element) {
      if (!embedded || disposed) return () => {}
      let frame = null
      const observer = new child.ResizeObserver(() => {
        if (frame !== null) return
        frame = child.requestAnimationFrame(() => {
          frame = null
          const height = element.getBoundingClientRect().height
          if (!Number.isFinite(height) || height < 0) return
          latestHeight = { value: height, source: stop }
          sendHeight()
        })
      })
      observer.observe(element, { box: 'border-box' })
      function stop() {
        observer.disconnect()
        if (frame !== null) child.cancelAnimationFrame(frame)
        if (latestHeight?.source === stop) latestHeight = undefined
        observers.delete(stop)
      }
      observers.add(stop)
      return stop
    },
    getSnapshot: () => snapshot,
    subscribe(callback) {
      if (disposed) return () => {}
      subscribers.add(callback)
      return () => subscribers.delete(callback)
    },
    dispose,
  }
}

export { connectMFrame as connectMinister }
