import { createHostConnection } from './host.js'
import { createHostRouting } from './host-routing.js'
import { httpUrl } from './wire.js'

export function attachMinisterHost(frame, { url, mode, routing, getOptions, onStatus, onHeight, onLoad }) {
  const entry = httpUrl(url, frame.ownerDocument.baseURI)
  const sameOrigin = entry.origin === frame.ownerDocument.defaultView.location.origin
  let status = { phase: 'loading' }
  let route
  let connection
  let routes
  let disposed = false

  function publish(next) {
    status = next
    onStatus(Object.freeze({ ...next, ...(route ? { route } : {}) }))
  }

  if (routing) routes = createHostRouting(frame, entry, routing, {
    active: () => getOptions().active !== false,
    timeout: () => getOptions().timeout,
    ready: () => status.phase === 'ready',
    project: () => connection?.route(),
    beforeNavigate: () => connection?.suspend(),
    resume: () => connection?.resume(),
    status(next) {
      if (status.phase === 'failed' || disposed) return
      route = Object.freeze(next)
      publish(status)
    },
  })

  if (mode === 'connected') connection = createHostConnection({
    frame, origin: entry.origin,
    getOptions: () => ({ ...getOptions(), ...routes?.options?.() }),
    onHeight,
    onStatus(next) {
      publish(next)
      routes?.connectionChanged?.()
      if (next.phase === 'failed') routes?.dispose()
    },
  })

  function loaded() {
    if (disposed || status.phase === 'failed') return
    if (sameOrigin && isInitialBlank(frame)) return
    onLoad()
    routes?.loaded?.()
    if (connection) connection.load()
    else publish({ phase: 'loaded' })
  }

  frame.addEventListener('load', loaded)
  return {
    source: routes?.source ?? entry.href,
    loaded,
    refresh() {
      if (disposed || status.phase === 'failed') return
      routes?.refresh()
      connection?.route()
    },
    emit: (name, value) => connection?.emit(name, value) ?? false,
    dispose() {
      if (disposed) return
      disposed = true
      frame.removeEventListener('load', loaded)
      if (status.phase !== 'failed') routes?.dispose()
      if (connection) connection.dispose()
      else publish({ phase: 'disposed' })
    },
  }
}

function isInitialBlank(frame) {
  try {
    return frame.contentDocument?.URL === 'about:blank'
  } catch (error) {
    if (error.name !== 'SecurityError') throw error
    return false
  }
}
