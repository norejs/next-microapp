'use client'

import { createElement, Fragment, useCallback, useId, useLayoutEffect, useRef, useState,
  useSyncExternalStore } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createHostConnection } from './host.js'
import { createNativeRoute } from './native-route.js'
import { disposeEvent } from './wire.js'

const portalAccess = Symbol.for('minister:portal-access')

export function MinisterProvider({ children }) {
  return createElement('div', { 'data-minister-scope': '', style: { display: 'contents' } }, children)
}

export function MinisterOutlet({ name, css = '', nonce, onContainer, isolateInstances = false }) {
  const styles = useRef(null)
  const mount = useCallback(node => {
    if (!node) {
      styles.current = null
      onContainer?.(null)
      return
    }
    const root = node.shadowRoot ?? node.attachShadow({ mode: 'open' })
    if (!root.firstChild) {
      const style = node.ownerDocument.createElement('style')
      if (nonce) style.nonce = nonce
      root.append(style, node.ownerDocument.createElement('div'))
    }
    styles.current = root.firstChild
    onContainer?.(root.lastElementChild)
  }, [nonce, onContainer])

  useLayoutEffect(() => {
    if (styles.current) styles.current.textContent = css
  })

  return createElement('div', { ref: mount, 'data-minister-outlet': name,
    'data-minister-isolate-instances': isolateInstances ? '' : undefined })
}

export function MinisterWrap({ outlet, fallback = null, children }) {
  const [target, setTarget] = useState(null)

  useLayoutEffect(() => {
    const frame = window.frameElement
    const acquire = frame?.[portalAccess]
    const scope = frame?.closest('[data-minister-scope]')
    if (!acquire || !scope) return

    let lease
    let closed = false
    let suspended = false
    function sync() {
      if (closed || suspended || lease?.target.isConnected) return
      lease?.release()
      lease = acquire(outlet, document)
      setTarget(lease?.target ?? null)
    }

    const observer = new MutationObserver(sync)
    observer.observe(scope, { childList: true, subtree: true })
    // Release cross-document effects while the child document is still active.
    const detach = () => {
      flushSync(() => setTarget(null))
      lease?.release()
      lease = undefined
    }
    const close = () => {
      closed = true
      observer.disconnect()
      detach()
    }
    const pageHide = (event) => {
      if (!event.persisted) {
        close()
        return
      }
      suspended = true
      detach()
    }
    const pageShow = (event) => {
      if (!event.persisted || closed) return
      suspended = false
      sync()
    }
    window.addEventListener(disposeEvent, close)
    window.addEventListener('pagehide', pageHide)
    window.addEventListener('pageshow', pageShow)
    sync()
    return () => {
      observer.disconnect()
      window.removeEventListener(disposeEvent, close)
      window.removeEventListener('pagehide', pageHide)
      window.removeEventListener('pageshow', pageShow)
      lease?.release()
    }
  }, [outlet])

  return target ? createPortal(typeof children === 'function' ? children(target) : children, target) : fallback
}

function configurePortals(frame, instanceId, origin) {
  const slots = new Map()
  const scope = frame.closest('[data-minister-scope]')
  if (!scope) return null
  frame[portalAccess] = (name, document) => {
    if (frame.contentDocument !== document) return
    const outlet = [...scope.querySelectorAll('[data-minister-outlet]')].find(node =>
      node.dataset.ministerOutlet === name && node.closest('[data-minister-scope]') === scope)
    const mount = outlet?.shadowRoot?.lastElementChild
    if (!mount) return
    let entry = slots.get(name)
    if (entry?.node.parentNode !== mount || entry?.document !== document) {
      entry?.node.remove()
      const node = frame.ownerDocument.createElement('div')
      node.dataset.ministerInstance = instanceId
      let target = node
      if (outlet.hasAttribute('data-minister-isolate-instances')) {
        target = frame.ownerDocument.createElement('div')
        node.attachShadow({ mode: 'open' }).append(target)
      }
      mount.append(node)
      entry = { node, target, document, users: 0 }
      slots.set(name, entry)
    }
    entry.users++
    let active = true
    return {
      target: entry.target,
      release() {
        if (!active) return
        active = false
        if (--entry.users === 0) {
          entry.node.remove()
          if (slots.get(name) === entry) slots.delete(name)
        }
      },
    }
  }
  function prune() {
    const document = frame.contentDocument
    for (const [name, entry] of slots) {
      if (entry.document === document) continue
      entry.node.remove()
      slots.delete(name)
    }
  }
  function dispose() {
    try {
      const target = frame.contentWindow
      if (slots.size && target && target.location.origin === origin) {
        target.dispatchEvent(new target.Event(disposeEvent))
      }
    } catch (error) {
      if (error.name !== 'SecurityError') throw error
    } finally {
      delete frame[portalAccess]
      for (const entry of slots.values()) entry.node.remove()
      slots.clear()
    }
  }
  return { prune, dispose }
}

function Frame({ url, mode, nativeRouting, portal, instanceId, title, height, minHeight, maxHeight, allow, sandbox, referrerPolicy,
  onHeight, onClient, statusChanged, ...options }) {
  const [source] = useState(url)
  const [native, setNative] = useState(null)
  const frame = useRef(null)
  const connection = useRef(null)
  const portals = useRef(null)
  const props = useRef(null)
  const mirrorsNativeRoute = Boolean(nativeRouting)
  const nativeBase = nativeRouting?.base
  const nativeFallback = nativeRouting?.fallback
  const frameUrl = mirrorsNativeRoute ? native?.source : source

  useLayoutEffect(() => {
    props.current = { ...options, nativeRouting, height, minHeight, maxHeight, onHeight, onClient, statusChanged }
    connection.current?.route()
  })

  useLayoutEffect(() => {
    if (mirrorsNativeRoute) {
      setNative(createNativeRoute(source, { base: nativeBase, fallback: nativeFallback }, window))
    }
  }, [source, mirrorsNativeRoute, nativeBase, nativeFallback])

  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    const origin = new URL(frameUrl, window.location.href).origin
    if (!['http:', 'https:'].includes(new URL(origin).protocol)) {
      throw new TypeError('Minister requires an HTTP(S) iframe URL')
    }
    const stopNative = native?.observe(element, () => props.current.nativeRouting)
    if (mode === 'plain') return () => {
      stopNative?.()
      props.current.statusChanged({ phase: 'disposed' })
    }

    portals.current = portal && origin === window.location.origin
      ? configurePortals(element, instanceId, origin) : null
    const client = createHostConnection({
      frame: element,
      origin,
      getOptions: () => props.current,
      onStatus(status) {
        props.current.statusChanged(status)
        if (status.phase === 'failed') {
          portals.current?.dispose()
          portals.current = null
        }
      },
      onHeight(measured) {
        const current = props.current
        if (current.height !== 'auto') return
        const size = Math.max(current.minHeight, Math.min(current.maxHeight, Math.ceil(measured)))
        const cssHeight = size + 'px'
        if (element.style.height === cssHeight) return
        element.style.height = cssHeight
        current.onHeight?.(size)
      },
    })
    connection.current = client
    props.current.onClient?.({ emit: client.emit })
    return () => {
      stopNative?.()
      connection.current = null
      try {
        portals.current?.dispose()
        portals.current = null
      } finally {
        client.dispose()
        props.current.onClient?.(null)
      }
    }
  }, [frameUrl, native, portal, mode, instanceId])

  if (!frameUrl) return null
  return createElement('iframe', {
    ref: frame, title, src: frameUrl, allow, sandbox, referrerPolicy,
    style: { height: height === 'auto' ? minHeight : height },
    onLoad() {
      if (mode === 'plain') props.current.statusChanged({ phase: 'loaded' })
      else {
        portals.current?.prune()
        connection.current?.load()
      }
    },
  })
}

export function MinisterApp({ nativeRouting, mode = nativeRouting ? 'plain' : 'connected', appId, instanceId, portal = false, height = 235,
  minHeight = 235, maxHeight = 1500, onStatus, renderStatus, ...props }) {
  const generatedId = useId()
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState({ phase: 'loading' })
  const currentAttempt = useRef(attempt)
  currentAttempt.current = attempt
  const identity = { appId, instanceId: instanceId ?? generatedId }
  if (nativeRouting && (props.path !== undefined || props.routeEpoch !== undefined || props.onNavigate !== undefined)) {
    throw new TypeError('Use nativeRouting or controlled route props for a MinisterApp')
  }
  const retry = () => {
    currentAttempt.current++
    setStatus({ phase: 'loading' })
    setAttempt(currentAttempt.current)
  }
  function statusChanged(next) {
    onStatus?.({ ...identity, ...next })
    if (currentAttempt.current === attempt && next.phase !== 'disposed') setStatus(next)
  }

  return createElement(Fragment, null,
    createElement(Frame, { ...props, ...identity, key: nativeRouting
      ? JSON.stringify([attempt, nativeRouting.base, nativeRouting.fallback]) : attempt, mode, nativeRouting, portal,
      height, minHeight, maxHeight, statusChanged }),
    renderStatus ? renderStatus({ ...identity, ...status }, retry)
      : status.phase === 'failed' ? createElement('div', { role: 'alert' },
        status.code ?? 'Minister could not connect',
        createElement('button', { type: 'button', onClick: retry }, 'Retry')) : null,
  )
}

export function useMinisterState(client) {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot)
}
