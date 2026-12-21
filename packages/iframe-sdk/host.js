import {
  duration, httpOrigin, isName, isRequestId, isRevision, isRoute,
  isToken, receive, send, stateProjection, token, version,
} from './wire.js'

export function createHostConnection({ frame, origin, getOptions, onStatus, onHeight }) {
  const owner = frame.ownerDocument.defaultView
  const target = frame.contentWindow
  if (!target) throw new TypeError('The Minister iframe must be attached')
  origin = httpOrigin(origin)
  const calls = new Map()
  let phase = 'loading'
  let deadline
  let generation
  let session
  let applicationVersion
  let lastCallId = 0
  let lastRouteId = 0
  let routePath = null
  let routeEpoch = 0
  let routeRevision = 0
  let routeAction = 'replace'
  let optionPath
  let optionEpoch
  let projected
  let stateRevision = 0

  function status(next, code) {
    phase = next
    onStatus?.({ phase: next, ...(code ? { code } : {}),
      ...(next === 'ready' && applicationVersion ? { appVersion: applicationVersion } : {}) })
  }

  function revoke() {
    generation = undefined
    session = undefined
    applicationVersion = undefined
    lastCallId = 0
    lastRouteId = 0
    const pending = [...calls.values()]
    calls.clear()
    for (const { controller, timer } of pending) {
      clearTimeout(timer)
      controller.abort()
    }
  }

  function fail(code) {
    if (phase === 'disposed' || phase === 'failed') return
    clearTimeout(deadline)
    revoke()
    status('failed', code)
  }

  function startDeadline() {
    deadline = setTimeout(() => fail('START_TIMEOUT'), duration(getOptions().timeout, 10_000))
  }

  function post(message, bound = true) {
    if (!generation || (bound && !session)) return false
    send(target, origin, { ...message, generation, ...(bound ? { session } : {}) })
    return true
  }

  function challenge() {
    post({ type: 'challenge' }, false)
  }

  function startGeneration() {
    const expired = phase === 'ready'
    revoke()
    generation = token()
    optionPath = undefined
    optionEpoch = undefined
    routeEpoch = 0
    routeRevision = 0
    routePath = null
    routeAction = 'replace'
    projected = undefined
    stateRevision = 0
    if (expired) startDeadline()
    status('connecting')
    challenge()
  }

  function updateRoute(options) {
    const next = isRoute(options.path) ? options.path : null
    const nextEpoch = isRevision(options.routeEpoch) ? options.routeEpoch : 0
    const changed = next !== routePath && next !== optionPath
    const epochChanged = optionEpoch !== undefined && nextEpoch !== optionEpoch
    optionPath = next
    optionEpoch = nextEpoch
    if (!changed && !epochChanged) return false
    routePath = next
    routeEpoch++
    routeRevision++
    routeAction = 'pop'
    return true
  }

  function readRoute(id) {
    return { path: routePath, epoch: routeEpoch, revision: routeRevision, action: routeAction, id }
  }

  function updateState(options) {
    const next = stateProjection(options.sharedState)
    if (next.json === projected?.json) return false
    projected = next
    stateRevision++
    return true
  }

  function readState() {
    return { values: projected.value, revision: stateRevision }
  }

  function route() {
    if (phase !== 'ready') return
    const options = getOptions()
    for (const [id, call] of calls) {
      if (options.capabilities && Object.hasOwn(options.capabilities, call.name)
        && typeof options.capabilities[call.name] === 'function') continue
      cancel(id)
      post({ type: 'result', id, ok: false, code: 'ABORTED' })
    }
    if (updateRoute(options)) post({ type: 'route', route: readRoute() })
    if (updateState(options)) post({ type: 'state', state: readState() })
  }

  function confirm(message) {
    if (message.generation !== generation || !isToken(message.session) || (session && session !== message.session)) return
    if (message.version !== version) {
      if (session) return
      post({ type: 'rejected', session: message.session, code: 'INCOMPATIBLE_PROTOCOL' }, false)
      fail('INCOMPATIBLE_PROTOCOL')
      return
    }
    const first = !session
    session = message.session
    applicationVersion = isName(message.appVersion) ? message.appVersion : undefined
    const options = getOptions()
    updateRoute(options)
    updateState(options)
    post({ type: 'welcome', route: readRoute(), state: readState() })
    if (first) {
      clearTimeout(deadline)
      status('ready')
    }
  }

  function navigate(message) {
    if (!isRequestId(message.id) || message.id <= lastRouteId || !isRevision(message.epoch)
      || !['push', 'replace', 'go'].includes(message.action)
      || (message.action === 'go' ? (!Number.isSafeInteger(message.delta) || message.delta === 0) : !isRoute(message.path))) return
    lastRouteId = message.id
    const options = getOptions()
    updateRoute(options)
    if (message.epoch === routeEpoch && routePath !== null && typeof options.onNavigate === 'function') {
      const targetPath = message.action === 'go' ? routePath : message.path
      const result = options.onNavigate(targetPath, {
        action: message.action, delta: message.delta, id: message.id, epoch: message.epoch,
        hostEpoch: isRevision(options.routeEpoch) ? options.routeEpoch : 0,
      })
      if (message.action !== 'go' && phase === 'ready') {
        const changedOptions = getOptions()
        const next = isRoute(result) ? result
          : (result !== false && changedOptions.path !== options.path && isRoute(changedOptions.path) ? changedOptions.path : null)
        if (next !== null && next !== routePath) {
          routePath = next
          optionPath = changedOptions.path
          routeRevision++
          routeAction = message.action
        }
      }
    }
    if (phase === 'ready') post({ type: 'route', route: readRoute(message.id) })
  }

  function cancel(id) {
    const call = calls.get(id)
    if (!call) return
    calls.delete(id)
    clearTimeout(call.timer)
    call.controller.abort()
  }

  function invoke(message) {
    if (!isRequestId(message.id) || message.id <= lastCallId || !isName(message.name)) return
    lastCallId = message.id
    const { capabilities, requestTimeout } = getOptions()
    const handler = capabilities && Object.hasOwn(capabilities, message.name) && capabilities[message.name]
    if (typeof handler !== 'function') {
      post({ type: 'result', id: message.id, ok: false, code: 'UNKNOWN_CAPABILITY' })
      return
    }
    const controller = new AbortController()
    const call = { name: message.name, controller, timer: setTimeout(() => {
      if (calls.get(message.id) !== call) return
      cancel(message.id)
      if (phase === 'ready' && generation === message.generation && session === message.session) {
        post({ type: 'result', id: message.id, ok: false, code: 'TIMEOUT' })
      }
    }, duration(requestTimeout, 30_000)) }
    calls.set(message.id, call)

    function finish(result) {
      if (calls.get(message.id) !== call) return
      calls.delete(message.id)
      clearTimeout(call.timer)
      try {
        post({ type: 'result', id: message.id, ...result })
      } catch {
        post({ type: 'result', id: message.id, ok: false, code: 'CAPABILITY_FAILED' })
      }
    }

    Promise.resolve().then(() => {
      if (!controller.signal.aborted) return handler(message.value, { signal: controller.signal })
    }).then(value => finish({ ok: true, value }), () => finish({ ok: false, code: 'CAPABILITY_FAILED' }))
  }

  function emit(name, value) {
    if (!isName(name)) throw new TypeError('Expected a Minister event name')
    if (phase !== 'ready') return false
    return post({ type: 'event', name, value })
  }

  function onMessage(event) {
    const message = receive(event, target, origin)
    if (!message || phase === 'disposed' || phase === 'failed') return
    if (message.type === 'hello') {
      challenge()
      return
    }
    if (!generation || message.generation !== generation) return
    if (message.type === 'confirm') {
      confirm(message)
      return
    }
    if (phase !== 'ready' || message.session !== session || message.version !== version) return

    switch (message.type) {
      case 'close':
        startGeneration()
        break
      case 'navigate':
        navigate(message)
        break
      case 'height':
        if (Number.isFinite(message.height) && message.height >= 0) onHeight?.(message.height)
        break
      case 'invoke':
        invoke(message)
        break
      case 'cancel':
        if (isRequestId(message.id)) cancel(message.id)
        break
      case 'event': {
        const { events } = getOptions()
        if (!isName(message.name) || !events || !Object.hasOwn(events, message.name)) break
        const handler = events[message.name]
        if (typeof handler === 'function') handler(message.value, {
          emit: (name, value) => generation === message.generation && session === message.session && emit(name, value),
        })
        break
      }
    }
  }

  owner.addEventListener('message', onMessage)
  startDeadline()
  status('loading')

  return {
    resume() {
      if (phase === 'connecting' && !generation) startGeneration()
    },
    suspend() {
      if (phase === 'disposed' || phase === 'failed') return
      if (phase === 'ready') {
        post({ type: 'disconnect' })
        startDeadline()
      }
      revoke()
      status('connecting')
    },
    load() {
      if (phase !== 'disposed' && phase !== 'failed') startGeneration()
    },
    dispose() {
      if (phase === 'disposed') return
      owner.removeEventListener('message', onMessage)
      clearTimeout(deadline)
      if (phase === 'ready') post({ type: 'disconnect' })
      revoke()
      status('disposed')
    },
    route,
    emit,
  }
}
