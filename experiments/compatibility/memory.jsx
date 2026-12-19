import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { connectMinister } from '@norejs/next-microapp'
import { MinisterApp } from '@norejs/next-microapp/react'

const params = new URLSearchParams(location.search)
const element = document.getElementById('root')
const srcdoc = params.has('srcdocStatic')
const raw = srcdoc || params.has('domStatic')
const root = raw ? null : createRoot(element)
const connected = params.get('mode') === 'connected'
const parentOrigin = params.get('parent')
if (params.has('noResourceTiming')) {
  performance.clearResourceTimings()
  performance.setResourceTimingBufferSize(0)
}

if (parentOrigin) {
  if (connected) {
    const client = connectMinister({ hostOrigin: parentOrigin, appVersion: 'memory-fixture' })
    client.on('ping', value => client.emit('pong', value))
  }
  flushSync(() => root.render(<label>Draft <input /></label>))
} else {
  const childPath = raw ? 'memory-static.html' : location.pathname
  const url = new URL(childPath, new URL(location.pathname, params.get('child')))
  url.searchParams.set('parent', location.origin)
  url.searchParams.set('mode', params.get('mode'))
  if (params.has('noResourceTiming')) url.searchParams.set('noResourceTiming', '1')
  const instances = ['primary', 'secondary']
  const clients = new Map()
  let pingId = 0
  let activePing

  function frame(id, ready, status) {
    return connected
      ? <MinisterApp key={id} appId={id} title={id} url={url.href} height={140}
          onStatus={value => {
            status[id] = value.phase + (value.code ? ':' + value.code : '')
            if (value.phase === 'ready') ready(id)
          }}
          onClient={client => client ? clients.set(id, client) : clients.delete(id)}
          events={{ pong: value => {
            if (activePing?.id === value) activePing.reply(id)
          } }} />
      : <iframe key={id} title={id} src={url.href} height={140} onLoad={() => ready(id)} />
  }

  function mount() {
    return new Promise((resolve, reject) => {
      const pending = new Set(instances)
      const status = {}
      const deadline = setTimeout(() => reject(new Error('Frame readiness timed out: '
        + JSON.stringify({ pending: [...pending], status }))), 15_000)
      function ready(id) {
        pending.delete(id)
        if (!pending.size) {
          clearTimeout(deadline)
          resolve()
        }
      }
      if (raw) {
        for (const id of instances) {
          const iframe = document.createElement('iframe')
          iframe.title = id
          if (srcdoc) iframe.srcdoc = '<!doctype html><label>Draft <input></label>'
          else iframe.src = url.href
          iframe.addEventListener('load', () => ready(id), { once: true })
          element.append(iframe)
        }
      } else {
        flushSync(() => root.render(instances.map(id => frame(id, ready, status))))
      }
    })
  }

  function unmount() {
    if (raw) element.replaceChildren()
    else flushSync(() => root.render(null))
    if (clients.size || document.querySelector('iframe')) throw new Error('Frame cleanup incomplete')
  }

  function ping() {
    if (!connected) return
    return new Promise((resolve, reject) => {
      const id = ++pingId
      const pending = new Set(instances)
      const deadline = setTimeout(() => {
        activePing = undefined
        reject(new Error('Ping timed out'))
      }, 5000)
      activePing = {
        id,
        reply(instance) {
          pending.delete(instance)
          if (!pending.size) {
            clearTimeout(deadline)
            activePing = undefined
            resolve()
          }
        },
      }
      for (const instance of instances) clients.get(instance).emit('ping', id)
    })
  }

  window.memoryFixture = {
    mount, unmount, ping,
    async run(count, delay) {
      for (let index = 0; index < count; index++) {
        try {
          await mount()
        } finally {
          unmount()
        }
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    },
  }
}
