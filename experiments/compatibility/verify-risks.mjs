import assert from 'node:assert/strict'
import { execFile as run } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:https'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { chromium, expect, webkit } from '@playwright/test'
import { build, preview } from 'vite'
import { writeHeapSnapshot } from './heap-snapshot.mjs'

const execFile = promisify(run)
const directory = await mkdtemp(join(tmpdir(), 'minister-risks-'))
const entry = '/experiments/compatibility/risks.html'
const heapOutput = process.env.MINISTER_RISK_HEAP_OUTPUT
const soakSeconds = Number(process.env.MINISTER_SOAK_SECONDS ?? 180)
if (!Number.isFinite(soakSeconds) || soakSeconds < 1) throw new Error('Expected a positive soak duration')

async function verifyCookie(browser, port) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  try {
    const page = await context.newPage()
    const child = 'https://127.0.0.1:' + port
    const host = 'https://localhost:' + port
    await page.goto(child + '/signin')
    const cookies = await context.cookies(child)
    assert.deepEqual(cookies.map(cookie => cookie.name).sort(), ['risk_lax', 'risk_none'])
    const directResponse = await page.goto(child + '/check')
    assert.equal(directResponse.status(), 200)
    const direct = JSON.parse(await page.locator('pre').textContent())
    assert.equal(direct.cookieLax, true)
    assert.equal(direct.cookieNone, true)
    const [embeddedResponse] = await Promise.all([
      page.waitForResponse(response => response.url() === child + '/check'),
      page.goto(host),
    ])
    const embedded = JSON.parse(await page.frameLocator('iframe').locator('pre').textContent())
    assert.equal(embedded.site, 'cross-site')
    assert.equal(embedded.cookieLax, false)
    assert.equal(embeddedResponse.status(), embedded.cookieNone ? 200 : 401)
    embedded.status = embeddedResponse.status()
    console.log(browser.browserType().name(), 'HTTPS session probe:', JSON.stringify({ direct, embedded }))
  } finally {
    await context.close()
  }
}

async function startCookieFixture() {
  const keyFile = join(directory, 'test-key.pem')
  const certFile = join(directory, 'test-cert.pem')
  await execFile('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-subj', '/CN=localhost', '-days', '1', '-keyout', keyFile, '-out', certFile])
  const [key, cert] = await Promise.all([readFile(keyFile), readFile(certFile)])
  const server = createServer({ key, cert }, (request, response) => {
    const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    if (request.url === '/signin') {
      response.writeHead(200, { ...headers, 'Set-Cookie': [
        'risk_lax=fixture; SameSite=Lax; Secure; HttpOnly; Path=/',
        'risk_none=fixture; SameSite=None; Secure; HttpOnly; Path=/',
      ] }).end('<p>Local fixture session established</p>')
    } else if (request.url === '/check') {
      const entries = (request.headers.cookie ?? '').split(/;\s*/)
      const site = request.headers['sec-fetch-site']
      const cookieLax = entries.includes('risk_lax=fixture')
      const cookieNone = entries.includes('risk_none=fixture')
      response.writeHead(cookieLax || cookieNone ? 200 : 401, headers).end('<pre>' + JSON.stringify({
        site: ['none', 'same-origin', 'same-site', 'cross-site'].includes(site) ? site : null,
        cookieLax,
        cookieNone,
      }) + '</pre>')
    } else {
      response.writeHead(200, headers).end('<iframe title="Session check" src="https://127.0.0.1:'
        + server.address().port + '/check"></iframe>')
    }
  })
  await once(server.listen(0, '127.0.0.1'), 'listening')
  return server
}

async function verifyWorkspaces(browser, url) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(url)
    const primary = page.frameLocator('iframe[title="Primary"]')
    const secondary = page.frameLocator('iframe[title="Secondary"]')
    const hostRoute = page.getByLabel('Host route')
    const hostState = page.getByLabel('Host state')
    const click = name => page.getByRole('button', { name, exact: true }).click()

    await click('Host list')
    await expect(primary.getByLabel('Connected route')).toHaveText('/list')
    const detail = '/detail?tab=stock#notes'
    await primary.getByRole('button', { name: 'Child detail' }).click()
    await expect(hostRoute).toHaveText(detail)
    await expect(hostState).toHaveText(JSON.stringify({ owner: 'host', route: detail }))
    await page.goBack()
    await expect(primary.getByLabel('Connected route')).toHaveText('/list')
    await expect(hostState).toHaveText(JSON.stringify({ owner: 'host', route: '/list' }))
    await page.goForward()
    await expect(primary.getByLabel('Connected route')).toHaveText(detail)
    await expect(hostState).toHaveText(JSON.stringify({ owner: 'host', route: detail }))

    await primary.getByRole('button', { name: 'Host overlay' }).click()
    await expect(page.getByRole('dialog', { name: 'Host overlay' })).toBeVisible()
    const outside = page.locator('#outside')
    const hitOutside = () => outside.evaluate(node => {
      const rect = node.getBoundingClientRect()
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === node
    })
    assert.equal(await hitOutside(), false)
    await click('Close overlay')
    await expect(primary.getByLabel('Overlay result')).toHaveText('shown')
    await primary.getByRole('button', { name: 'Child overlay' }).click()
    await expect(primary.getByRole('dialog', { name: 'Child overlay' })).toBeVisible()
    assert.equal(await hitOutside(), true)

    // Reset dialogs and retain two independent documents while switching host-owned tabs.
    await click('Close workspaces')
    await expect(page.locator('iframe')).toHaveCount(0)
    await click('Primary tab')
    await primary.getByRole('textbox', { name: 'Draft' }).fill('first draft')
    await click('Secondary tab')
    await secondary.getByRole('textbox', { name: 'Draft' }).fill('second draft')
    await expect(secondary.getByLabel('Connected route')).toHaveText('/secondary')
    await secondary.getByRole('button', { name: 'Child detail' }).click()
    await expect(hostRoute).toHaveText(detail)
    await click('Primary tab')
    await expect(primary.getByRole('textbox', { name: 'Draft' })).toHaveValue('first draft')
    await click('Secondary tab')
    await expect(secondary.getByRole('textbox', { name: 'Draft' })).toHaveValue('second draft')
    await click('Close workspaces')
    await click('Primary tab')
    await expect(primary.getByRole('textbox', { name: 'Draft' })).toHaveValue('')
    await expect(primary.getByLabel('Connected route')).toHaveText(detail)

    const session = browser.browserType().name() === 'chromium' ? await context.newCDPSession(page) : null
    const sample = async () => {
      if (!session) return null
      await session.send('HeapProfiler.collectGarbage')
      const heap = await session.send('Runtime.getHeapUsage')
      const dom = await session.send('Memory.getDOMCounters')
      return { usedBytes: heap.usedSize, documents: dom.documents, nodes: dom.nodes, listeners: dom.jsEventListeners }
    }
    const cycle = async () => {
      await click('Close workspaces')
      await expect(page.locator('iframe')).toHaveCount(0)
      await click('Primary tab')
      await expect(primary.getByLabel('Connected route')).toHaveText(detail)
    }
    for (let index = 0; index < 5; index++) await cycle()
    const samples = [await sample()]
    if (session && heapOutput) {
      await mkdir(heapOutput, { recursive: true })
      await writeHeapSnapshot(session, join(heapOutput, 'workspace-start.heapsnapshot'))
    }
    const start = performance.now()
    let cycles = 0
    let pingCount = 0
    while (performance.now() - start < soakSeconds * 1000) {
      await cycle()
      cycles++
      if (cycles % 100 === 0) {
        if (session) samples.push(await sample())
        await click('Ping primary')
        await expect(page.getByLabel('Ping result')).toHaveText('Primary: ' + ++pingCount)
      }
    }
    const seconds = Math.round((performance.now() - start) / 1000)
    samples.push(await sample())
    if (session && heapOutput) {
      await writeHeapSnapshot(session, join(heapOutput, 'workspace-end.heapsnapshot'))
    }
    assert.deepEqual(errors, [])
    await click('Secondary tab')
    await click('Ping primary')
    await expect(page.getByLabel('Ping result')).toHaveText('Primary: ' + ++pingCount)
    const rawUrl = new URL(url)
    rawUrl.searchParams.set('rawHistory', '1')
    await page.goto(rawUrl.href)
    await expect(page.getByLabel('Raw history state')).toHaveText('null')
    console.log(browser.browserType().name(), 'overlay, host history, tabs and lifecycle:',
      JSON.stringify({ cycles, seconds, samples }))
  } finally {
    await context.close()
  }
}

const servers = []
try {
  const outDir = join(directory, 'build')
  await build({ configFile: false, logLevel: 'error',
    build: { outDir, rollupOptions: { input: entry.slice(1) } } })
  const host = await preview({ configFile: false, build: { outDir }, preview: { host: '127.0.0.1', port: 0 } })
  servers.push(() => host.close())
  const child = await preview({ configFile: false, build: { outDir }, preview: { host: '127.0.0.1' } })
  servers.push(() => child.close())
  const cookie = await startCookieFixture()
  servers.push(() => new Promise((resolve, reject) => cookie.close(error => error ? reject(error) : resolve())))
  const url = new URL(entry, host.resolvedUrls.local[0])
  url.searchParams.set('child', new URL(child.resolvedUrls.local[0]).origin)

  const engines = process.argv.includes('--chromium-only') ? [chromium] : [chromium, webkit]
  const results = await Promise.allSettled(engines.map(async engine => {
    const browser = await engine.launch()
    try {
      await verifyCookie(browser, cookie.address().port)
      await verifyWorkspaces(browser, url.href)
    } catch (error) {
      console.error(engine.name(), error)
      throw error
    } finally {
      await browser.close()
    }
  }))
  const failures = results.filter(result => result.status === 'rejected').map(result => result.reason)
  if (failures.length) throw new AggregateError(failures, 'Compatibility risk checks failed')
} finally {
  try {
    await Promise.all(servers.map(close => close()))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
