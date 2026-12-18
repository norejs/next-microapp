import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connectMinister } from './client.js'
import { createHostConnection } from './host.js'
import { protocol } from './wire.js'

const hostOrigin = 'https://admin.example.com'
const childOrigin = 'https://catalog.example.com'

function runMicrotasks() {
  return new Promise(resolve => setImmediate(resolve))
}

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
    host, client, statuses, routes, heights, options, delivered,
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
