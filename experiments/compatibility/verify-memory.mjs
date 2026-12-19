import { execFile as run } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { chromium, webkit } from '@playwright/test'
import { build, preview } from 'vite'
import { writeHeapSnapshot } from './heap-snapshot.mjs'

const execFile = promisify(run)
const entry = '/experiments/compatibility/memory.html'
const seconds = Number(process.env.MINISTER_MEMORY_SECONDS ?? 600)
const interval = Number(process.env.MINISTER_MEMORY_SAMPLE_SECONDS ?? 60)
if (!Number.isFinite(seconds) || seconds < 1 || !Number.isFinite(interval) || interval < 1) {
  throw new Error('Memory test durations must be positive')
}
const configurations = [
  { name: 'native', connected: false },
  { name: 'connected', connected: true },
  { name: 'connected-jitless', connected: true, args: ['--js-flags=--jitless'] },
  { name: 'connected-idle', connected: true, idle: true },
  { name: 'connected-no-timing', connected: true, noResourceTiming: true },
  { name: 'native-locators', connected: false, locators: true },
  { name: 'dom-static', connected: false, domStatic: true },
  { name: 'srcdoc-static', connected: false, srcdocStatic: true },
]
const useWebKit = process.argv.includes('--webkit')
const requested = process.argv.slice(2).filter(argument => argument !== '--webkit')
const cases = configurations.filter(item => requested.length
  ? requested.includes(item.name) : !item.noResourceTiming && !item.locators && !item.domStatic && !item.srcdocStatic && (!useWebKit || !item.args))
if ((useWebKit && cases.some(item => item.args)) || !cases.length || requested.some(name => !cases.some(item => item.name === name))) {
  throw new Error('Unsupported memory test case: ' + requested.join(', '))
}
const output = resolve('dist', 'memory-' + Date.now())
await mkdir(output, { recursive: true })
const directory = await mkdtemp(join(tmpdir(), 'minister-memory-'))

async function processRss(browserSession) {
  try {
    const { processInfo } = await browserSession.send('SystemInfo.getProcessInfo')
    const { stdout } = await execFile('ps', ['-o', 'pid=,rss=', '-p', processInfo.map(item => item.id).join(',')])
    const rssByPid = new Map(stdout.trim().split('\n').map(line => line.trim().split(/\s+/).map(Number)))
    const rss = { browserBytes: 0, rendererBytes: 0, allBytes: 0 }
    for (const { id, type } of processInfo) {
      const bytes = (rssByPid.get(id) ?? 0) * 1024
      if (type === 'browser') rss.browserBytes += bytes
      if (type === 'renderer') rss.rendererBytes += bytes
      rss.allBytes += bytes
    }
    return rss
  } catch (error) {
    return { unavailable: error.message }
  }
}

async function webContentProcesses() {
  if (process.platform !== 'darwin') return []
  const { stdout } = await execFile('ps', ['-ww', '-axo', 'pid=,rss=,comm='])
  return stdout.trim().split('\n').flatMap(line => {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+.*webkit-\d+\/.*WebKit\.WebContent\.Development$/)
    return match ? [{ pid: Number(match[1]), rssBytes: Number(match[2]) * 1024 }] : []
  })
}

async function webKitFootprint(previous, trackedPid) {
  const processes = (await webContentProcesses())
    .filter(item => trackedPid ? item.pid === trackedPid : !previous.has(item.pid))
  if (processes.length !== 1) return { unavailable: 'Expected one new WebContent process', processes }
  const [process] = processes
  try {
    const { stdout } = await execFile('vmmap', ['-summary', String(process.pid)], { timeout: 4000 })
    return { ...process, footprint: stdout.match(/^Physical footprint:\s*(.+)$/m)?.[1] ?? null }
  } catch {
    return process
  }
}

async function measure(configuration, host, child) {
  const { name, connected, args, idle, noResourceTiming, locators, domStatic, srcdocStatic } = configuration
  const previous = useWebKit ? new Set((await webContentProcesses()).map(item => item.pid)) : null
  const browser = await (useWebKit ? webkit : chromium).launch({ args })
  try {
    const browserSession = useWebKit ? null : await browser.newBrowserCDPSession()
    const page = await browser.newPage()
    const pageSession = useWebKit ? null : await page.context().newCDPSession(page)
    const errors = []
    const networkFailures = []
    page.on('requestfailed', request => {
      networkFailures.push(request.url() + ': ' + request.failure()?.errorText)
      if (networkFailures.length > 10) networkFailures.shift()
    })
    page.on('pageerror', error => errors.push(error.message))
    const url = new URL(entry, host)
    url.searchParams.set('child', new URL(child).origin)
    url.searchParams.set('mode', connected ? 'connected' : 'native')
    if (srcdocStatic) url.searchParams.set('srcdocStatic', '1')
    if (domStatic) url.searchParams.set('domStatic', '1')
    if (noResourceTiming) url.searchParams.set('noResourceTiming', '1')
    await page.goto(url.href)
    await page.waitForFunction(() => window.memoryFixture)
    await page.evaluate(() => window.memoryFixture.run(30, 20))
    if (idle) {
      await page.evaluate(async () => {
        await window.memoryFixture.mount()
        await window.memoryFixture.ping()
      })
    }
    let cycles = 30
    let timeouts = 0
    let webContentPid
    async function sample(start) {
      await delay(250)
      if (pageSession) await pageSession.send('HeapProfiler.collectGarbage')
      const [heap, dom, rss, workspace] = await Promise.all([
        pageSession?.send('Runtime.getHeapUsage'),
        pageSession?.send('Memory.getDOMCounters'),
        browserSession ? processRss(browserSession) : webKitFootprint(previous, webContentPid),
        page.evaluate(() => ({
          frames: document.querySelectorAll('iframe').length,
          resourceEntries: performance.getEntriesByType('resource').length,
          historyLength: history.length,
        })),
      ])
      if (useWebKit && rss.pid) webContentPid = rss.pid
      if (workspace.frames !== (idle ? 2 : 0) || errors.length) {
        throw new Error('Unexpected frame or error state: ' + JSON.stringify({ ...workspace, errors }))
      }
      console.log(JSON.stringify({ name, cycles, timeouts, seconds: Math.round((performance.now() - start) / 1000),
        ...heap, ...dom, rss, ...workspace }))
    }

    console.log(JSON.stringify({ name, engine: browser.browserType().name(), version: browser.version(), seconds, interval, output }))
    await sample(performance.now())
    if (pageSession) await writeHeapSnapshot(pageSession, join(output, name + '-start.heapsnapshot'))
    const start = performance.now()
    let next = interval * 1000
    while (performance.now() - start < seconds * 1000) {
      if (idle) {
        await delay(Math.max(0, Math.min(next, seconds * 1000) - (performance.now() - start)))
      } else {
        try {
          if (locators) {
            await page.evaluate(() => window.memoryFixture.mount())
            try {
              for (const instance of ['primary', 'secondary']) {
                await page.frameLocator('iframe[title="' + instance + '"]').getByRole('textbox', { name: 'Draft' }).waitFor()
              }
            } finally {
              await page.evaluate(() => window.memoryFixture.unmount())
            }
            await delay(250)
            cycles++
          } else {
            await page.evaluate(() => window.memoryFixture.run(10, 250))
            cycles += 10
          }
        } catch (error) {
          if (!error.message.includes('Frame readiness timed out') || ++timeouts > 5) throw error
          console.warn(name, error.message, JSON.stringify({ cycles, networkFailures }))
        }
      }
      if (performance.now() - start >= next) {
        await sample(start)
        next += interval * 1000
      }
    }
    if (idle) await page.evaluate(() => window.memoryFixture.ping())
    await sample(start)
    if (pageSession) await writeHeapSnapshot(pageSession, join(output, name + '-end.heapsnapshot'))
    if (timeouts) throw new Error(name + ' had ' + timeouts + ' readiness timeouts')
  } finally {
    await browser.close()
  }
}

const servers = []
try {
  const outDir = join(directory, 'build')
  await build({ configFile: false, logLevel: 'error',
    build: { outDir, rollupOptions: { input: [entry.slice(1), 'experiments/compatibility/memory-static.html'] } } })
  for (let index = 0; index < 2; index++) {
    servers.push(await preview({ configFile: false, build: { outDir }, preview: { host: '127.0.0.1' } }))
  }
  const [host, child] = servers.map(server => server.resolvedUrls.local[0])
  const runCase = async item => {
    try {
      await measure(item, host, child)
      return null
    } catch (error) {
      console.error(item.name, error)
      return error
    }
  }
  const results = []
  if (useWebKit) {
    for (const item of cases) results.push(await runCase(item))
  } else {
    results.push(...await Promise.all(cases.map(runCase)))
  }
  const failures = results.filter(Boolean)
  if (failures.length) throw new AggregateError(failures, 'Memory test failed')
} finally {
  try {
    await Promise.all(servers.map(server => server.close()))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
