'use client'

import { createElement, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BrowserRouter, Router, createPath, parsePath, useHref, useLocation, useNavigate } from 'react-router'
import { getBrowserNavigation, readLocation } from './browser-navigation.js'
import { isRoute, requirePathname } from './wire.js'
import { useMinisterChildConnection } from './child-react.js'
import { MinisterProvider } from './react.js'

export function MinisterRouterProvider({ sharedState, children }) {
  const location = useLocation()
  const navigate = useNavigate()
  const base = useHref('/').replace(/\/$/, '')
  const current = useRef({ base, navigate })
  const published = useRef(null)
  const [navigation] = useState(() => ({
    getSnapshot: () => getBrowserNavigation(window).getSnapshot(),
    subscribe: listener => getBrowserNavigation(window).subscribe(listener),
    navigate(intent) {
      const { base, navigate } = current.current
      if (intent.action === 'go') {
        if (!Number.isSafeInteger(intent.delta) || intent.delta === 0) return false
        navigate(intent.delta)
        return true
      }
      if ((intent.action !== 'replace' && intent.action !== 'push') || !isRoute(intent.path)) return false
      const target = new URL(intent.path, window.location.href)
      const inBase = target.pathname === base || target.pathname.startsWith(base + '/')
      if (!inBase) return false
      const path = readLocation(target)
      if (path === readLocation(window.location)) return true
      navigate({ pathname: target.pathname.slice(base.length) || '/', search: target.search, hash: target.hash }, {
        replace: intent.action === 'replace',
      })
      const port = getBrowserNavigation(window)
      port.refresh()
      return port.getSnapshot().path === path
    },
  }))

  useLayoutEffect(() => {
    current.current = { base, navigate }
    const path = base + readLocation(location)
    const actual = readLocation(window.location)
    // BrowserRouter can render an earlier location while another history change is pending.
    if (actual !== path && !(location.pathname === '/' && actual === base + location.search + location.hash)) return
    const port = getBrowserNavigation(window)
    const snapshot = port.getSnapshot()
    const samePathCommit = published.current && published.current.location !== location
      && published.current.snapshot === snapshot
    port.refresh(Boolean(samePathCommit))
    published.current = { location, snapshot: port.getSnapshot() }
  }, [base, location, navigate])

  return createElement(MinisterProvider, { navigation, sharedState }, children)
}

function routePath(to) {
  return typeof to === 'string' ? to : createPath(to)
}

function project(path, base, fallback, entry) {
  if (!isRoute(path)) return null
  const { pathname, search = '', hash = '' } = parsePath(path)
  if (entry === pathname || pathname === (base || '/')) return fallback + search + hash
  if (pathname.startsWith(base + '/')) return path.slice(base.length)
  return null
}

// The host attaches the delegate only to the instance that owns the active prefix.
export function createPathnameController(browser = window) {
  const listeners = new Set()
  const mounts = new Map()
  let snapshot = { path: readLocation(browser.location), epoch: 0 }

  function publish(epoch) {
    snapshot = { path: readLocation(browser.location), epoch }
    for (const listener of listeners) listener()
  }

  function pop() {
    publish(snapshot.epoch + 1)
  }

  function write(path, replace, epoch) {
    if (!isRoute(path)) return false
    const canonical = readLocation(new URL(path, browser.location.href))
    if (canonical === readLocation(browser.location)) return true
    if (replace) browser.history.replaceState(null, '', canonical)
    else browser.history.pushState(null, '', canonical)
    publish(epoch)
    return true
  }

  function owner(path) {
    let active
    let priority = -1
    for (const mount of mounts.values()) {
      const candidate = project(path, mount.prefix, mount.fallback, mount.entry)
      if (candidate === null) continue
      const exactEntry = mount.entry === parsePath(path).pathname
      const rank = exactEntry ? Infinity : mount.prefix.length
      if (rank <= priority) continue
      active = mount
      priority = rank
    }
    return active
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (!listeners.size) {
        if (readLocation(browser.location) !== snapshot.path) pop()
        browser.addEventListener('popstate', pop)
      }
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (!listeners.size) browser.removeEventListener('popstate', pop)
      }
    },
    navigate(path, { replace = false } = {}) {
      return write(path, replace, snapshot.epoch + 1)
    },
    delegate({ base, fallback = '/', entry, allows = () => true }) {
      requirePathname(base, 'Mount prefix')
      requirePathname(fallback, 'Default child path')
      if (entry !== undefined) requirePathname(entry, 'Entry alias')
      const prefix = base === '/' ? '' : base
      if (prefix.endsWith('/') || mounts.has(prefix)
        || (entry !== undefined && [...mounts.values()].some(mount => mount.entry === entry))) {
        throw new TypeError('Mount prefix and entry alias must be unique, with no trailing slash on the prefix')
      }
      const mount = { prefix, fallback, entry }
      mounts.set(prefix, mount)
      const pathFor = path => owner(path) === mount ? project(path, prefix, fallback, entry) : null

      return {
        childPath: view => pathFor(view.path),
        onNavigate(path, { action, delta, hostEpoch }) {
          if (hostEpoch !== snapshot.epoch || pathFor(snapshot.path) === null) return false
          if (action === 'go') {
            if (Number.isSafeInteger(delta) && delta !== 0) browser.history.go(delta)
            return
          }
          if ((action !== 'push' && action !== 'replace') || !isRoute(path) || !allows(path)) return false
          const target = prefix + path
          if (pathFor(target) === null) return false
          return write(target, action === 'replace', snapshot.epoch) ? pathFor(snapshot.path) : false
        },
      }
    },
  }
}

export function MinisterRouter({ client, route, documentBase = '', permalink, children }) {
  const embedded = client.embedded
  const configuredPermalink = client.urls?.permalink
  const navigator = useMemo(() => ({
    createHref(to) {
      const path = routePath(to)
      if (permalink) return permalink(path) ?? documentBase + path
      // React Router also calls createHref for external links before using their original URL.
      if (configuredPermalink && isRoute(path)) return configuredPermalink(path)
      return documentBase + path
    },
    push(to) {
      client.navigate(routePath(to))
    },
    replace(to) {
      client.navigate(routePath(to), { replace: true })
    },
    go(delta) {
      client.go(delta)
    },
  }), [client, documentBase, permalink, configuredPermalink])

  useLayoutEffect(() => {
    if (!embedded || !isRoute(route.path)) return
    const projected = documentBase + route.path
    if (projected !== readLocation(window.location)) {
      window.history.replaceState(null, '', projected)
    }
  }, [documentBase, embedded, route.path])

  if (!embedded) return createElement(BrowserRouter, { basename: documentBase || '/' }, children)

  const navigationType = route.action === 'push' ? 'PUSH' : route.action === 'replace' ? 'REPLACE' : 'POP'
  const location = { ...parsePath(route.path), key: String(route.revision ?? 'default') }
  return createElement(Router, { location, navigationType, navigator }, children)
}

export function MinisterChildRouter({ documentBase = '', permalink, fallback = null, children }) {
  const { client, route, routeAction, routeRevision } = useMinisterChildConnection()
  if (!client || (client.embedded && route === null)) return fallback
  return createElement(MinisterRouter, {
    client, documentBase, permalink, route: { path: route ?? '/', action: routeAction, revision: routeRevision },
  }, children)
}

export {
  MinisterRouterProvider as MFrameRouterProvider,
  MinisterRouter as MFrameRouter,
  MinisterChildRouter as MFrameChildRouter,
}
