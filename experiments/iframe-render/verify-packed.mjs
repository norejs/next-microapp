import assert from 'node:assert/strict'
import { execFile as execFileCallback } from 'node:child_process'
import { cp, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { verifyRelease } from './verify-release.mjs'

const execFile = promisify(execFileCallback)
const require = createRequire(import.meta.url)
const sdkDirectory = fileURLToPath(new URL('../../packages/iframe-sdk/', import.meta.url))
const name = '@norejs/mframe'

async function pack(source, directory) {
  const { stdout } = await execFile('npm', ['pack', '--json', '--offline', '--ignore-scripts', source], { cwd: directory })
  const [artifact] = JSON.parse(stdout)
  return join(directory, artifact.filename)
}

async function installPacked(directory, archives) {
  await execFile('npm', ['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund',
    '--no-package-lock', ...archives], { cwd: directory })
}

export async function verifyPackedConsumer({ archive, browser = false } = {}) {
  const directory = await mkdtemp(join(await realpath(tmpdir()), 'minister-packed-'))
  try {
    const sdkArchive = archive ?? await pack(sdkDirectory, directory)
    await writeFile(join(directory, 'package.json'), JSON.stringify({ name: 'minister-packed-consumer',
      type: 'module', private: true }))
    const sdkInstallPath = join(directory, 'node_modules', name)
    await installPacked(directory, [sdkArchive])
    await execFile(process.execPath, ['--input-type=module', '-e', `
      import assert from 'node:assert/strict'
      import { connectMFrame } from '${name}'
      assert.throws(() => import.meta.resolve('react'), { code: 'ERR_MODULE_NOT_FOUND' })
      globalThis.window = new EventTarget()
      window.parent = window
      window.location = new URL('https://child.example/workspace/products/1')
      const client = connectMFrame({
        hostOrigin: 'https://host.example',
        urls: { hostBase: '/catalog', assetBase: '/media', apiBase: '/api' },
      })
      assert.equal(client.embedded, false)
      assert.equal(client.getSnapshot().status, 'disconnected')
      assert.equal(client.urls.asset('./item.png'), 'https://child.example/media/item.png')
      assert.equal(client.urls.api('./catalog/1'), 'https://child.example/api/catalog/1')
      assert.equal(client.urls.permalink('/products/1?tag=one&tag=two#details'),
        'https://host.example/catalog/products/1?tag=one&tag=two#details')
      client.dispose()
    `], { cwd: directory })
    await rm(join(directory, 'node_modules'), { recursive: true, force: true })

    const dependencies = ['react', 'react-dom', 'scheduler', 'react-router', 'cookie',
      'set-cookie-parser', '@types/react', 'csstype']
    const dependenciesPacked = []
    const lock = require('../../package-lock.json')
    for (const dependency of dependencies) {
      const artifact = lock.packages['node_modules/' + dependency]
      dependenciesPacked.push(await pack(artifact.resolved, directory))
    }
    await installPacked(directory, [sdkArchive, ...dependenciesPacked])
    assert.equal(await realpath(sdkInstallPath), join(await realpath(directory), 'node_modules', name))

    await execFile(process.execPath, ['--input-type=module', '-e', `
      import assert from 'node:assert/strict'
      import { connectMFrame } from '${name}'
      import { MicroApp, MinisterApp, MFrame, MFrameChildProvider, MFrameOutlet, MFrameProvider,
        MFrameWrap, useMFrameActions, useMFrameNavigate, useMFrameSharedState, useMFrameState } from '${name}/react'
      import { createPathnameController, MFrameChildRouter, MFrameRouter, MFrameRouterProvider } from '${name}/router'
      assert.throws(() => import.meta.resolve('${name}/host'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' })
      assert.equal(MicroApp, MFrame)
      assert.equal(MinisterApp, MFrame)
      assert.throws(() => MFrame({ src: '/new', url: '/old' }), /either src or url/)
      for (const value of [connectMFrame, MicroApp, MFrame, MFrameChildProvider, MFrameOutlet, MFrameProvider,
        MFrameWrap, useMFrameActions, useMFrameNavigate, useMFrameSharedState, useMFrameState,
        createPathnameController, MFrameChildRouter, MFrameRouter, MFrameRouterProvider]) {
        assert.equal(typeof value, 'function')
      }
    `], { cwd: directory })

    await writeFile(join(directory, 'consumer.tsx'), `
      import React from 'react'
      import { connectMFrame } from '${name}'
      import { MicroApp, MinisterApp, MFrame, MFrameChildProvider, MFrameOutlet, MFrameProvider,
        MFrameWrap, useMFrameActions, useMFrameNavigate, useMFrameSharedState, useMFrameState } from '${name}/react'
      import type { HostNavigationPort, MFrameProps } from '${name}/react'
      import { createPathnameController, MFrameChildRouter, MFrameRouter, MFrameRouterProvider } from '${name}/router'
      const client = connectMFrame({ hostOrigin: 'https://host.example', urls: {
        hostBase: '/catalog', assetBase: '/media', apiBase: new URL('https://child.example/api/'),
      } })
      const controller = createPathnameController(window)
      const routing = controller.delegate({ base: '/catalog' })
      const navigation: HostNavigationPort = {
        getSnapshot: () => ({ path: '/products', revision: 0 }),
        subscribe: () => () => {},
        navigate: intent => intent.action === 'go' || intent.path.startsWith('/products'),
      }
      function Host() {
        return <MFrameProvider navigation={navigation} sharedState={{ theme: 'dark' }}>
          <MFrame src="/apps/products" title="Products" routing={{ base: '/products' }}
            onStatus={status => status.route?.phase} />
          <MFrame src="https://reports.example/app" title="Reports" />
          <MicroApp src="/apps/legacy" />
          <MinisterApp url="/apps/legacy-url" mode="plain" />
          <MFrameOutlet name="modal" isolateInstances onContainer={element => element?.focus()} />
          <MFrame url="/apps/inventory" nativeRouting={{ base: '/inventory', fallback: '/items',
            onChange(childPath, hostPath) { void [childPath, hostPath] },
          }} />
          <MFrame
            url="https://child.example"
            path={routing.childPath(controller.getSnapshot())}
            onNavigate={routing.onNavigate}
            mode="connected"
            sharedState={{ permissions: ['read'] }}
            capabilities={{ check(value, { signal }) { return signal.aborted ? null : value } }}
            onStatus={status => Promise.resolve(status.instanceId)}
          />
        </MFrameProvider>
      }
      function Child() {
        const snapshot = useMFrameState(client)
        void client.invoke('check', null, { signal: new AbortController().signal })
        void fetch(client.urls.api('catalog?tag=one'))
        return <MFrameRouter client={client} route={{ path: snapshot.route ?? '/' }}>
          <MFrameWrap outlet="modal">{target => <img src={client.urls.asset('item.png')} alt={target.tagName} />}</MFrameWrap>
        </MFrameRouter>
      }
      function ProjectedChild() {
        const state = useMFrameSharedState()
        const { emit } = useMFrameActions()
        return <button onClick={() => emit('saved', state.theme)}>Save</button>
      }
      function ChildEntry() {
        const contentRef = React.useRef<HTMLElement>(null)
        return <MFrameChildProvider contentRef={contentRef}>
          <main ref={contentRef}><MFrameChildRouter><ProjectedChild /></MFrameChildRouter></main>
        </MFrameChildProvider>
      }
      function DefaultHost() {
        const navigate = useMFrameNavigate()
        return <>
          <button onClick={() => navigate({ action: 'push', path: '/products' })}>Products</button>
          <MFrame src="/apps/products" routing={{ base: '/products' }} />
        </>
      }
      function RouterHost() {
        return <MFrameRouterProvider sharedState={{ locale: 'en' }}>
          <DefaultHost />
        </MFrameRouterProvider>
      }
      const sourceProps: MFrameProps = { src: '/apps/products', routing: { base: '/products' } }
      const urlProps: MFrameProps = { url: '/apps/products', mode: 'plain' }
      void [Host, Child, ChildEntry, RouterHost, sourceProps, urlProps]
      // @ts-expect-error Shared state accepts JSON values only.
      const invalid = <MFrame url="https://child.example" sharedState={{ now: new Date() }} />
      // @ts-expect-error MFrame with src takes the provider state directly.
      const removed = <MFrame src="/apps/products" share={['theme']} />
      // @ts-expect-error The entry forms are mutually exclusive.
      const mixed = <MFrame src="/apps/products" url="/apps/legacy" />
      void [invalid, removed, mixed]
    `)
    const typescriptDirectory = dirname(require.resolve('typescript/package.json'))
    await execFile(process.execPath, [join(typescriptDirectory, 'bin', 'tsc'), '--noEmit',
      '--strict', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--jsx', 'react-jsx',
      'consumer.tsx'], { cwd: directory })
    console.log('packed SDK exports, declarations and no-React standalone client passed')
    if (browser) {
      const fixtureRoot = join(directory, 'consumer')
      await cp(new URL('./release-fixture/', import.meta.url), fixtureRoot, { recursive: true })
      await verifyRelease({ fixtureRoot })
    }
  } catch (error) {
    if (error.stdout || error.stderr) console.error(error.stdout, error.stderr)
    throw error
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}
