import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Link } from 'react-router'
import { getBrowserNavigation } from './browser-navigation.js'
import { connectMinister } from './client.js'
import { createHostConnection } from './host.js'
import { createNativeRoute } from './native-route.js'
import { MinisterRouter } from './router.js'
import { protocol } from './wire.js'

const hostOrigin = 'https://admin.example.com'
const childOrigin = 'https://catalog.example.com'

function runMicrotasks() {
  return new Promise(resolve => setImmediate(resolve))
}

test('default navigation shares a committed snapshot across subscribers in one window', () => {
  const browser = new EventTarget()
  browser.location = new URL(hostOrigin + '/catalog')
  const write = (state, _title, path) => {
    browser.history.state = state
    browser.location = new URL(path, browser.location)
  }
  const scroll = { top: 120 }
  browser.history = { state: scroll, pushState: write, replaceState: write }
  const navigation = getBrowserNavigation(browser)
  assert.equal(getBrowserNavigation(browser), navigation)
  const first = []
  const second = []
  const unsubscribe = navigation.subscribe(() => first.push(navigation.getSnapshot()))
  const dispose = navigation.subscribe(() => second.push(navigation.getSnapshot()))
  assert.equal(navigation.navigate({ action: 'replace', path: '/catalog?tag=one&tag=two#stock' }), true)
  assert.deepEqual(first, [{ path: '/catalog?tag=one&tag=two#stock', revision: 1 }])
  assert.equal(second[0], first[0])
  assert.equal(browser.history.state, scroll)
  assert.equal(navigation.navigate({ action: 'push', path: '//elsewhere.example' }), false)
  assert.equal(navigation.navigate({ action: 'go', delta: 0 }), false)
  assert.equal(navigation.navigate({ action: 'push', path: first[0].path }), true)
  assert.equal(navigation.getSnapshot(), first[0])
  unsubscribe()
  browser.dispatchEvent(new Event('popstate'))
  browser.dispatchEvent(new Event('hashchange'))
  assert.equal(first.length, 1)
  assert.equal(second.length, 2)
  assert.equal(second[1].revision, 2)
  dispose()
  browser.dispatchEvent(new Event('popstate'))
  assert.equal(navigation.getSnapshot(), second[1])
  assert.equal(browser.history.pushState, write)
})

test('native routing maps deep links and observes native history until disposal', async () => {
  const browser = new EventTarget()
  browser.location = new URL(hostOrigin + '/catalog/products/1?tag=one&tag=two#details')
  browser.queueMicrotask = queueMicrotask
  browser.history = { state: { layout: 'grid' } }
  const changes = []
  const replacements = []
  const replace = path => {
    replacements.push(path)
    browser.location = new URL(path, browser.location)
  }
  const app = createNativeRoute('/apps/catalog/', { base: '/catalog', fallback: '/products' }, browser)
  assert.equal(app.source, hostOrigin + '/apps/catalog/products/1?tag=one&tag=two#details')
  assert.throws(() => createNativeRoute(childOrigin, { base: '/catalog' }, browser), /same-origin/)

  const child = new EventTarget()
  child.location = new URL(app.source)
  function write(_state, _title, path) { child.location = new URL(path, child.location) }
  child.history = Object.create({ pushState: write, replaceState: write })
  const frame = new EventTarget()
  frame.contentDocument = { defaultView: child }
  const options = { replace, onChange: (path, hostPath) => changes.push([path, hostPath]) }
  const dispose = app.observe(frame, () => options)
  try {
    assert.deepEqual(changes, [['/products/1?tag=one&tag=two#details', '/catalog/products/1?tag=one&tag=two#details']])
    child.history.pushState(null, '', '/apps/catalog/products/2')
    await runMicrotasks()
    assert.deepEqual(replacements, ['/catalog/products/2'])
    options.active = false
    child.history.replaceState(null, '', '/apps/catalog/products/3')
    await runMicrotasks()
    assert.deepEqual(replacements, ['/catalog/products/2'])
    assert.deepEqual(changes.at(-1), ['/products/3', '/catalog/products/3'])
    child.history.pushState(null, '', '/apps/catalogue/products/4')
    await runMicrotasks()
    assert.equal(changes.length, 3)
  } finally {
    dispose()
  }
  assert.equal(Object.hasOwn(child.history, 'pushState'), false)
  assert.equal(Object.hasOwn(child.history, 'replaceState'), false)
  child.history.pushState(null, '', '/apps/catalog/products/5')
  await runMicrotasks()
  assert.equal(changes.length, 3)
})

function setup(initialOptions = {}, clientOptions = {}) {
  const delivered = []
  const queue = []
  const hostWindow = new EventTarget()
  const childWindow = new EventTarget()
  const statuses = []
  const routes = []
  const heights = []
  const options = { path: '/products', ...initialOptions }
  const originalWindow = globalThis.window

  function enqueue(destination, source, origin, targetOrigin, data) {
    if (targetOrigin !== (destination === hostWindow ? hostOrigin : childOrigin)) return
    queue.push(() => dispatch(destination, source, origin, structuredClone(data)))
  }

  function dispatch(destination, source, origin, data) {
    const event = Object.assign(new Event('message'), { source, origin, data })
    delivered.push({ destination, data })
    destination.dispatchEvent(event)
  }

  hostWindow.postMessage = (data, origin) => enqueue(hostWindow, childWindow, childOrigin, origin, data)
  childWindow.postMessage = (data, origin) => enqueue(childWindow, hostWindow, hostOrigin, origin, data)
  childWindow.parent = hostWindow
  childWindow.location = new URL('/frame/workspace/products/1', childOrigin)

  const frame = { ownerDocument: { defaultView: hostWindow }, contentWindow: childWindow }
  const host = createHostConnection({
    frame, origin: childOrigin, getOptions: () => options,
    onStatus: status => statuses.push(status), onHeight: height => heights.push(height),
  })
  globalThis.window = childWindow
  let client
  try {
    client = connectMinister({ hostOrigin, onRoute: (path, meta) => routes.push({ path, ...meta }), ...clientOptions })
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }

  return {
    host, client, childWindow, statuses, routes, heights, options, delivered,
    flush() {
      while (queue.length) queue.shift()()
    },
    flushOne() {
      queue.shift()?.()
    },
    injectHost(data, origin = childOrigin, source = childWindow) {
      dispatch(hostWindow, source, origin, { protocol, version: 1, ...data })
    },
    injectChild(data) {
      dispatch(childWindow, hostWindow, hostOrigin, { protocol, version: 1, ...data })
    },
    stop() {
      client.dispose()
      host.dispose()
    },
  }
}

test('resolves shareable routes, assets and API URLs independently of the current child path', t => {
  const scope = setup({}, { urls: {
    hostBase: '/admin/catalog',
    assetBase: 'https://cdn.example.com/catalog/media',
    apiBase: '/api/catalog',
  } })
  t.after(() => scope.stop())
  const { urls } = scope.client
  assert.equal(urls.permalink('/products/1?tag=one&tag=two#details'), hostOrigin + '/admin/catalog/products/1?tag=one&tag=two#details')
  assert.equal(urls.asset('./photos/one.png'), 'https://cdn.example.com/catalog/media/photos/one.png')
  assert.equal(urls.asset('/shared/one.png'), 'https://cdn.example.com/shared/one.png')
  assert.equal(urls.asset(new URL('https://images.example.com/one.png')), 'https://images.example.com/one.png')
  assert.equal(urls.api('./1?view=stock'), childOrigin + '/api/catalog/1?view=stock')
  scope.childWindow.location.pathname = '/frame/workspace/products/1/notes'
  assert.equal(urls.api('./1?view=stock'), childOrigin + '/api/catalog/1?view=stock')
  assert.throws(() => urls.permalink('/../other'), TypeError)
  assert.throws(() => urls.permalink('//example.com/other'), TypeError)
  assert.throws(() => urls.asset('mailto:shop@example.com'), TypeError)
  assert.throws(() => urls.api('file:///data.json'), TypeError)

  const defaults = setup()
  t.after(() => defaults.stop())
  assert.equal(defaults.client.urls.permalink, undefined)
  assert.equal(defaults.client.urls.asset('./image.png'), childOrigin + '/image.png')
  assert.equal(defaults.client.urls.api('./api/catalog'), childOrigin + '/api/catalog')
  assert.throws(() => setup({}, { urls: { hostBase: '/catalog/' } }), TypeError)
  assert.throws(() => setup({}, { urls: { apiBase: '/api?tenant=one' } }), TypeError)
})

test('uses the configured permalink for app links and preserves React Router external links', t => {
  const scope = setup({}, { urls: { hostBase: '/catalog' } })
  t.after(() => scope.stop())
  const renderLink = (to, permalink) => renderToStaticMarkup(createElement(MinisterRouter, {
    client: scope.client, route: { path: '/products' }, permalink,
  }, createElement(Link, { to }, 'Open')))

  const href = (to, permalink) => /href="([^"]+)"/.exec(renderLink(to, permalink))?.[1]
  assert.equal(href('/products/1?tag=one#details'), hostOrigin + '/catalog/products/1?tag=one#details')
  const external = 'https://vendor.example/products/item%2F1'
  assert.equal(href(external), external)
  assert.equal(href('/products/1', path => '/custom' + path), '/custom/products/1')
})

test('requires a correlated handshake, ignores replays and rotates connections after document load', async t => {
  let calls = 0
  const scope = setup({ capabilities: { count: () => ++calls }, sharedState: { tenant: 'red' } })
  t.after(() => scope.stop())
  scope.flush()
  assert.equal(scope.client.getSnapshot().status, 'connecting')
  assert.equal(scope.host.emit('boot', true), false)
  scope.host.load()
  scope.flush()
  assert.equal(scope.statuses.at(-1).phase, 'ready')
  assert.equal(scope.client.getSnapshot().state.tenant, 'red')
  const oldConfirmation = scope.delivered.find(entry => entry.data.type === 'confirm').data
  const oldChallenge = scope.delivered.find(entry => entry.data.type === 'challenge').data
  scope.injectHost(oldConfirmation)
  scope.flush()
  assert.equal(scope.statuses.filter(status => status.phase === 'ready').length, 1)

  scope.options.sharedState = { tenant: 'blue' }
  scope.host.route()
  scope.flush()
  const original = scope.client.getSnapshot()
  const oldWelcome = scope.delivered.find(entry => entry.data.type === 'welcome').data
  scope.injectChild(oldWelcome)
  assert.equal(scope.client.getSnapshot(), original)
  assert.equal(original.state.tenant, 'blue')
  assert.ok(Object.isFrozen(original.state))

  scope.host.load()
  scope.injectHost(oldConfirmation)
  scope.injectHost({ ...oldConfirmation, type: 'invoke', name: 'count', id: 1 })
  scope.flush()
  scope.injectChild(oldChallenge)
  await runMicrotasks()
  assert.equal(calls, 0)
  assert.equal(scope.client.getSnapshot().status, 'ready')
  assert.equal(scope.client.getSnapshot().state.tenant, 'blue')
  assert.equal(scope.statuses.filter(status => status.phase === 'ready').length, 2)
})

test('client cancel and both timeout paths abort the host task and ignore late resolution', async t => {
  const tasks = []
  const scope = setup({
    requestTimeout: 70,
    capabilities: { wait: (_, { signal }) => new Promise(resolve => tasks.push({ signal, resolve })) },
  })
  t.after(() => scope.stop())
  scope.host.load()
  scope.flush()

  const controller = new AbortController()
  const cancelled = scope.client.invoke('wait', null, { signal: controller.signal })
  const rejection = assert.rejects(cancelled, { code: 'ABORTED' })
  scope.flush()
  await runMicrotasks()
  controller.abort()
  scope.flush()
  await rejection
  assert.equal(tasks.shift().signal.aborted, true)

  const localTimeout = scope.client.invoke('wait', null, { timeout: 5 })
  scope.flush()
  await assert.rejects(localTimeout, { code: 'TIMEOUT' })
  scope.flush()
  const local = tasks.shift()
  assert.equal(local.signal.aborted, true)
  local.resolve('late')
  await runMicrotasks()
  assert.equal(scope.delivered.filter(entry => entry.data.type === 'result').length, 0)

  const remoteTimeout = scope.client.invoke('wait', null, { timeout: 500 })
  const remoteRejection = assert.rejects(remoteTimeout, { code: 'TIMEOUT' })
  scope.flush()
  await new Promise(resolve => setTimeout(resolve, 90))
  scope.flush()
  await remoteRejection
  assert.equal(tasks.shift().signal.aborted, true)
})

test('no initial load times out, incompatible version is rejected against the challenge', async t => {
  const timed = setup({ timeout: 5 })
  t.after(() => timed.stop())
  timed.flush()
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.deepEqual(timed.statuses.at(-1), { phase: 'failed', code: 'START_TIMEOUT' })
  timed.host.load()
  timed.flush()
  assert.equal(timed.statuses.at(-1).phase, 'failed')

  const incompatible = setup()
  t.after(() => incompatible.stop())
  incompatible.host.load()
  incompatible.flush()
  const confirmation = incompatible.delivered.find(entry => entry.data.type === 'confirm').data
  incompatible.host.load()
  incompatible.flushOne()
  const generation = incompatible.delivered.filter(entry => entry.data.type === 'challenge').at(-1).data.generation
  incompatible.injectHost({ ...confirmation, generation, version: 2 })
  incompatible.flush()
  assert.deepEqual(incompatible.statuses.at(-1), { phase: 'failed', code: 'INCOMPATIBLE_PROTOCOL' })
})

test('accepts consecutive intents in one epoch and rejects an intent superseded by external navigation', t => {
  const intents = []
  const scope = setup({
    routeEpoch: 10,
    onNavigate(path, info) {
      intents.push({ path, ...info })
      return path
    },
  })
  t.after(() => scope.stop())
  scope.host.load()
  scope.flush()
  scope.client.navigate('/products/1')
  scope.client.navigate('/products/2?tag=a&tag=b#details', { replace: true })
  scope.flush()
  assert.equal(intents.length, 2)
  assert.equal(intents[0].epoch, intents[1].epoch)
  assert.equal(intents[1].hostEpoch, 10)
  assert.equal(scope.client.getSnapshot().route, '/products/2?tag=a&tag=b#details')
  assert.equal(scope.routes.at(-1).action, 'replace')

  scope.client.navigate('/products/3')
  scope.options.routeEpoch = 11
  scope.options.path = '/products'
  scope.host.route()
  scope.flush()
  assert.equal(intents.length, 2)
  assert.equal(scope.client.getSnapshot().route, '/products')
  assert.throws(() => scope.client.navigate('/products/%252e%252e/outside'), TypeError)
})
