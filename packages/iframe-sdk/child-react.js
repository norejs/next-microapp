'use client'

import { createContext, createElement, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { connectMinister } from './client.js'
import { emptyState, error } from './wire.js'

const ChildContext = createContext(null)
const disconnected = Object.freeze({
  client: null, status: 'disconnected', state: emptyState, route: null,
  routeEpoch: 0, routeRevision: -1, routeAction: 'replace',
})

function createChildStore() {
  const listeners = new Set()
  let view = disconnected
  let unsubscribe

  function update(client) {
    if (!client) view = disconnected
    else {
      const snapshot = client.getSnapshot()
      const retained = view.client === client && snapshot.status === 'ready' && snapshot.route === null
      view = { ...snapshot, client, ...(retained ? {
        route: view.route, routeRevision: view.routeRevision, routeAction: view.routeAction,
      } : {}) }
    }
    for (const listener of [...listeners]) listener()
  }

  return {
    getSnapshot: () => view,
    getSharedState: () => view.state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    attach(client) {
      unsubscribe?.()
      unsubscribe = client?.subscribe(() => update(client))
      update(client)
    },
    actions: Object.freeze({
      emit: (name, value) => view.client?.emit(name, value) ?? false,
      invoke: (name, value, options) => view.client?.invoke(name, value, options)
        ?? Promise.reject(error('NOT_READY')),
    }),
  }
}

export function MinisterChildProvider({ hostOrigin, appVersion, urls, contentRef, children }) {
  const [store] = useState(createChildStore)
  const hostBase = urls?.hostBase
  const assetBase = urls?.assetBase?.toString()
  const apiBase = urls?.apiBase?.toString()

  useEffect(() => {
    const client = connectMinister({
      hostOrigin: hostOrigin ?? window.location.origin, appVersion, urls: { hostBase, assetBase, apiBase },
    })
    store.attach(client)
    return () => {
      store.attach(null)
      client.dispose()
    }
  }, [store, hostOrigin, appVersion, hostBase, assetBase, apiBase])

  const client = useSyncExternalStore(store.subscribe, () => store.getSnapshot().client, () => null)
  useEffect(() => {
    if (client && contentRef?.current) return client.observeHeight(contentRef.current)
  }, [client, contentRef])

  return createElement(ChildContext.Provider, { value: store }, children)
}

function useChildStore() {
  const store = useContext(ChildContext)
  if (!store) throw new TypeError('Minister child hooks require a MinisterChildProvider')
  return store
}

export function useMinisterSharedState() {
  const store = useChildStore()
  return useSyncExternalStore(store.subscribe, store.getSharedState, () => emptyState)
}

export function useMinisterActions() {
  return useChildStore().actions
}

export function useMinisterChildConnection() {
  const store = useChildStore()
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => disconnected)
}
