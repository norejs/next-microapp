import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, webkit, expect } from '@playwright/test'
import { build } from 'vite'

const fixture = fileURLToPath(new URL('./release-fixture/', import.meta.url))
const appVersions = ['A', 'B']

function origin(server) {
  return 'http://127.0.0.1:' + server.address().port
}

function close(server) {
  if (server.listening) return new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()))
}

function serve(handler) {
  return createServer((request, response) => {
    handler(request, response).catch(error => {
      if (!response.headersSent) response.writeHead(error.code === 'ENOENT' ? 404 : 500)
      response.end()
    })
  })
}

async function serveFile(response, directory, file, headers = {}) {
  if (file !== 'index.html' && !/^assets\/[\w.-]+\.js$/.test(file)) {
    response.writeHead(404).end()
    return
  }
  const content = await readFile(join(directory, file))
  response.writeHead(200, {
    'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript',
    'Cache-Control': file.endsWith('.html') ? 'no-store' : 'public, max-age=31536000, immutable',
    ...headers,
  }).end(content)
}

function buildRelease(fixtureRoot, root, outDir, define = {}) {
  return build({
    configFile: false,
    root: join(fixtureRoot, root),
    base: './',
    define,
    build: {
      outDir,
      emptyOutDir: true,
      rollupOptions: {
        onwarn(warning, warn) {
          if (warning.code !== 'MODULE_LEVEL_DIRECTIVE' || !warning.message.includes('"use client"')) warn(warning)
        },
      },
    },
  })
}

export async function verifyRelease({ fixtureRoot = fixture } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'minister-release-'))
  let currentRelease
  let quantity = 1
  const sessions = new Map()
  function session(request) {
    return request.headers.cookie?.match(/(?:^|; )fixture_session=([\w-]+)/)?.[1]
  }
  function json(response, code, data, headers = {}) {
    response.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers })
      .end(JSON.stringify(data))
  }

  const host = serve(async (request, response) => {
    const url = new URL(request.url, origin(host))
    if (url.pathname === '/fixture/session' && request.method === 'POST' && request.headers.origin === origin(host)) {
      const role = url.searchParams.get('role')
      // Fixed identities for acceptance only. The fixture uses no production identity provider.
      if (!['viewer', 'editor'].includes(role)) return json(response, 400, {})
      sessions.delete(session(request))
      const id = randomUUID()
      sessions.set(id, role)
      return json(response, 200, { role }, { 'Set-Cookie': 'fixture_session=' + id + '; HttpOnly; SameSite=Lax; Path=/' })
    }
    if (url.pathname === '/registry') {
      const role = sessions.get(session(request))
      if (!role) return json(response, 401, { error: 'Sign in required' })
      const entry = new URL('/' + currentRelease + '/index.html', origin(child))
      entry.searchParams.set('hostOrigin', origin(host))
      json(response, 200, { version: currentRelease, url: entry.href, role })
      return
    }
    await serveFile(response, join(directory, 'host'), url.pathname === '/' ? 'index.html' : url.pathname.slice(1),
      { 'Content-Security-Policy': "frame-src " + origin(child) })
  })
  const child = serve(async (request, response) => {
    const url = new URL(request.url, origin(child))
    if (url.pathname === '/api/item') {
      const role = sessions.get(session(request))
      if (!role) return json(response, 401, { error: 'Sign in required' })
      if (request.method === 'GET') return json(response, 200, { quantity })
      if (request.method !== 'POST') return json(response, 405, {})
      if (role !== 'editor' || request.headers.origin !== origin(child)) return json(response, 403, {})
      return json(response, 200, { quantity: ++quantity })
    }
    const [release, ...file] = url.pathname.slice(1).split('/')
    if (release === 'offline') {
      response.writeHead(503, { 'Content-Type': 'text/html' }).end('<p>Application unavailable</p>')
      return
    }
    if (!appVersions.includes(release)) {
      response.writeHead(404).end()
      return
    }
    if (file.join('/') === 'index.html' && !sessions.has(session(request))) {
      response.writeHead(401, { 'Cache-Control': 'no-store' }).end('Sign in required')
      return
    }
    await serveFile(response, join(directory, release), file.join('/'),
      { 'Content-Security-Policy': 'frame-ancestors ' + origin(host) })
  })

  try {
    await buildRelease(fixtureRoot, 'host', join(directory, 'host'))
    for (const release of appVersions) {
      await buildRelease(fixtureRoot, 'child', join(directory, release), {
        __MINISTER_FIXTURE_APP_VERSION__: JSON.stringify(release),
      })
    }
    const entryA = await readFile(join(directory, 'A', 'index.html'), 'utf8')
    const entryB = await readFile(join(directory, 'B', 'index.html'), 'utf8')
    assert.notEqual(entryA, entryB, 'A and B must point to different independently built JS assets')
    await once(host.listen(0, '127.0.0.1'), 'listening')
    await once(child.listen(0, '127.0.0.1'), 'listening')

    for (const engine of [chromium, webkit]) {
      currentRelease = 'A'
      quantity = 1
      sessions.clear()
      const browser = await engine.launch()
      try {
        const page = await browser.newPage()
        const refresh = page.getByRole('button', { name: 'Refresh registry' })
        const mount = page.getByRole('button', { name: 'Mount current release' })
        const release = instance => page.frameLocator('iframe[title="' + instance + '"]').locator('#build')
        const phase = instance => page.getByTestId(instance + '-phase')

        async function register(version) {
          currentRelease = version
          await refresh.click()
          await expect(page.getByTestId('entry-version')).toHaveText(version)
        }

        await page.goto(origin(host))
        await expect(page.getByRole('alert')).toHaveText('Sign in required')
        await expect(page.locator('iframe')).toHaveCount(0)
        assert.equal((await page.request.get(origin(child) + '/api/item')).status(), 401)
        assert.equal((await page.request.post(origin(child) + '/api/item')).status(), 401)
        await page.getByRole('button', { name: 'Sign in as viewer' }).click()
        const initial = page.frameLocator('iframe[title=existing]')
        await expect(initial.locator('#role')).toHaveText('viewer')
        await initial.getByRole('button', { name: 'Read inventory' }).click()
        await expect(initial.locator('#inventory')).toHaveText('200:1')
        await initial.getByRole('button', { name: 'Save inventory' }).click()
        await expect(initial.locator('#inventory')).toHaveText('403:-')
        sessions.clear()
        await initial.getByRole('button', { name: 'Read inventory' }).click()
        await expect(initial.locator('#inventory')).toHaveText('401:-')
        await initial.getByRole('button', { name: 'Check host session' }).click()
        await expect(initial.locator('#capability')).toHaveText('CAPABILITY_FAILED')
        await refresh.click()
        await expect(page.locator('iframe')).toHaveCount(0)
        await page.getByRole('button', { name: 'Sign in as editor' }).click()
        await expect(initial.locator('#role')).toHaveText('editor')
        await initial.getByRole('button', { name: 'Save inventory' }).click()
        await expect(initial.locator('#inventory')).toHaveText('200:2')
        await expect(phase('existing')).toHaveText('ready')
        await expect(release('existing')).toHaveText('A')
        await page.evaluate(() => { window.releaseFixtureHostDocument = true })
        await release('existing').evaluate(() => { window.releaseFixtureChildDocument = true })

        await register('B')
        await mount.click()
        await expect(phase('mount-1')).toHaveText('ready')
        await expect(release('mount-1')).toHaveText('B')
        await expect(release('existing')).toHaveText('A')
        assert.equal(await release('existing').evaluate(() => window.releaseFixtureChildDocument), true)

        await register('offline')
        await mount.click()
        await expect(phase('mount-2')).toHaveText('failed', { timeout: 20_000 })
        await register('A')
        await page.getByRole('button', { name: 'Retry mount-2' }).click()
        await expect(phase('mount-2')).toHaveText('ready')
        await expect(release('mount-2')).toHaveText('A')
        await expect(release('mount-1')).toHaveText('B')
        await mount.click()
        await expect(release('mount-3')).toHaveText('A')
        assert.equal(await page.evaluate(() => window.releaseFixtureHostDocument), true)
        await expect(page.getByTestId('host-build')).toHaveText('fixed-host-build')
        console.log(engine.name(), 'session, business API authorization, independent A/B/A release and retry passed')
      } finally {
        await browser.close()
      }
    }
  } finally {
    await Promise.all([close(host), close(child)])
    await rm(directory, { recursive: true, force: true })
  }
}
