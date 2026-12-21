'use client'

import { createContext, createElement, Fragment, useCallback, useContext, useId, useLayoutEffect, useRef, useState,
  useSyncExternalStore } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { getBrowserNavigation } from './browser-navigation.js'
import { attachMinisterHost } from './host-runtime.js'
import { createNativeRoute } from './native-route.js'
import { disposeEvent } from './wire.js'

export {
  MinisterChildProvider,
  MinisterChildProvider as MFrameChildProvider,
  useMinisterActions,
  useMinisterActions as useMFrameActions,
  useMinisterSharedState,
  useMinisterSharedState as useMFrameSharedState,
} from './child-react.js'

const portalAccess = Symbol.for('minister:portal-access')

const MinisterHostContext = createContext(null)

export function MinisterProvider({ children, navigation, sharedState }) {
  const parent = useContext(MinisterHostContext)
  return createElement(MinisterHostContext.Provider, { value: {
    navigation: navigation ?? parent?.navigation, sharedState,
  } },
    createElement('div', { 'data-minister-scope': '', style: { display: 'contents' } }, children))
}

export function useMinisterNavigate() {
  const navigation = useContext(MinisterHostContext)?.navigation
  return useCallback(intent => (navigation ?? getBrowserNavigation(window)).navigate(intent), [navigation])
}

function ManagedFrame({ src, routing, connected, ...props }) {
  const host = useContext(MinisterHostContext)
  const routeMode = routing?.mode ?? 'native'
  const sharedState = host?.sharedState
  const mode = connected || sharedState !== undefined || props.events || props.capabilities
    || props.height === 'auto' || props.portal || routing?.mode === 'controlled' ? 'connected' : 'plain'
  const route = routing && { ...routing, mode: routeMode, port: host?.navigation }

  return createElement(FrameInstance, {
    ...props, height: props.height ?? props.style?.height,
    managed: true, url: src, mode, routing: route, sharedState,
    key: JSON.stringify([src, routing?.base, routing?.fallback, routing && routeMode]),
  })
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

function Frame({ url, mode, nativeRouting, routing, managed, portal, instanceId, title, height, minHeight, maxHeight,
  allow, sandbox, referrerPolicy, className, style, onHeight, onClient, statusChanged, pending, ...options }) {
  const [source] = useState(url)
  const [native, setNative] = useState(null)
  const frame = useRef(null)
  const assigned = useRef(null)
  const connection = useRef(null)
  const props = useRef(null)
  const mirrorsNativeRoute = Boolean(nativeRouting)
  const nativeBase = nativeRouting?.base
  const nativeFallback = nativeRouting?.fallback
  const frameUrl = mirrorsNativeRoute ? native?.source : source
  const routePort = routing?.port
  const routeMode = routing?.mode
  const routeBase = routing?.base
  const routeFallback = routing?.fallback

  useLayoutEffect(() => {
    props.current = { ...options, nativeRouting, height, minHeight, maxHeight, onHeight, onClient, statusChanged }
    connection.current?.refresh()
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
      throw new TypeError('MFrame requires an HTTP(S) iframe URL')
    }
    const stopNative = native?.observe(element, () => props.current.nativeRouting)
    let portals = mode === 'connected' && portal && origin === window.location.origin
      ? configurePortals(element, instanceId, origin) : null
    const replacing = assigned.current?.element !== element || assigned.current.port !== routePort
    if (replacing) assigned.current = { element, port: routePort, loaded: false }
    const route = routeMode && { mode: routeMode, base: routeBase, fallback: routeFallback,
      port: routePort ?? getBrowserNavigation(element.ownerDocument.defaultView) }
    let client
    try {
      client = attachMinisterHost(element, {
        url: frameUrl, mode, routing: route,
        getOptions: () => props.current,
        onLoad() {
          assigned.current.loaded = true
          portals?.prune()
        },
        onStatus(status) {
          props.current.statusChanged(status)
          if (status.phase === 'failed') {
            portals?.dispose()
            portals = null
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
    } catch (error) {
      stopNative?.()
      portals?.dispose()
      throw error
    }
    connection.current = client
    if (mode === 'connected') props.current.onClient?.({ emit: client.emit })
    if (managed && replacing) element.src = client.source
    else if (assigned.current.loaded) client.loaded()
    return () => {
      stopNative?.()
      connection.current = null
      try {
        portals?.dispose()
      } finally {
        client.dispose()
        if (mode === 'connected') props.current.onClient?.(null)
      }
    }
  }, [frameUrl, native, portal, mode, instanceId, managed, routePort, routeMode, routeBase, routeFallback])

  if (!frameUrl) return null
  return createElement('iframe', {
    ref: frame, title, className, src: managed ? undefined : frameUrl, allow, sandbox, referrerPolicy,
    style: { ...style, height: height === 'auto' ? minHeight : height, ...(pending ? { visibility: 'hidden' } : {}) },
  })
}

export function MFrame(props) {
  if (props.src !== undefined) {
    if (props.url !== undefined) throw new TypeError('MFrame accepts either src or url')
    return createElement(ManagedFrame, props)
  }
  return createElement(FrameInstance, props)
}

export { MFrame as MinisterApp, MFrame as MicroApp }

function FrameInstance({ nativeRouting, mode = nativeRouting ? 'plain' : 'connected', appId, instanceId, portal = false,
  height = 235, minHeight = 235, maxHeight = 1500, onStatus, renderStatus, ...props }) {
  const generatedId = useId()
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState({ phase: 'loading' })
  const currentAttempt = useRef(attempt)
  currentAttempt.current = attempt
  const identity = { appId, instanceId: instanceId ?? generatedId }
  if (nativeRouting && (props.path !== undefined || props.routeEpoch !== undefined || props.onNavigate !== undefined)) {
    throw new TypeError('Use nativeRouting or controlled route props for MFrame')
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

  const routePhase = status.route?.phase
  const pending = routePhase === 'pending'
  const failed = status.phase === 'failed' || routePhase === 'failed'

  return createElement(Fragment, null,
    createElement(Frame, { ...props, ...identity, key: nativeRouting
      ? JSON.stringify([attempt, nativeRouting.base, nativeRouting.fallback]) : attempt, mode, nativeRouting, portal,
      height, minHeight, maxHeight, statusChanged, pending: pending || routePhase === 'failed' }),
    renderStatus ? renderStatus({ ...identity, ...status }, retry)
      : failed ? createElement('div', { role: 'alert' },
        status.code ?? status.route?.code ?? 'MFrame could not connect',
        createElement('button', { type: 'button', onClick: retry }, 'Retry'))
        : pending ? createElement('div', { role: 'status' }, 'Loading application') : null,
  )
}

export function useMinisterState(client) {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot)
}

export {
  MinisterProvider as MFrameProvider,
  MinisterOutlet as MFrameOutlet,
  MinisterWrap as MFrameWrap,
  useMinisterNavigate as useMFrameNavigate,
  useMinisterState as useMFrameState,
}
