import React, { lazy, Suspense, useId, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Braces, Copy, Gauge, Layers3, MessageSquare, PanelTop, Route, RotateCcw, ShoppingBag, Workflow, X } from 'lucide-react'
import { MicroApp, MinisterOutlet, MinisterProvider, useMinisterNavigate } from '@norejs/next-microapp/react'
import { defaultExample, examples } from './showcase-examples.js'
import { controlledBase, routingBase, showcaseBase } from './showcase-paths.mjs'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { NativeSelect, NativeSelectOption } from './ui/native-select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import './showcase.css'

const CatalogWorkspace = lazy(async () => ({
  default: (await import('./catalog-workspace.jsx')).CatalogWorkspace,
}))
const RouterWorkspace = lazy(async () => ({
  default: (await import('./micro-app.jsx')).RouterWorkspace,
}))
const routeEntry = {
  native: '/frame/micro/native-plain',
  controlled: '/frame/micro/controlled',
}

const icons = {
  embed: PanelTop,
  routing: Route,
  bridge: MessageSquare,
  height: Gauge,
  overlay: Layers3,
  retry: RotateCcw,
  catalog: ShoppingBag,
  router: Workflow,
}

function CodePanel({ example, snippets }) {
  const [side, setSide] = useState('host')
  const [copyMessage, setCopyMessage] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippets[side])
      setCopyMessage('Copied')
    } catch {
      setCopyMessage('Select the example text to copy it.')
    }
  }

  return <Dialog.Root onOpenChange={open => {
    if (!open) setCopyMessage('')
  }}>
    <Dialog.Trigger asChild>
      <Button variant="outline" size="sm" type="button"><Braces /> SDK usage</Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="mf-sdk-backdrop" />
      <Dialog.Content className="mf-sdk">
        <div className="mf-sdk-header">
          <Dialog.Title>SDK usage</Dialog.Title>
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon-sm" type="button" aria-label="Close SDK usage"><X /></Button>
          </Dialog.Close>
        </div>
        <Dialog.Description>{example.hint}</Dialog.Description>
        <Tabs value={side} onValueChange={value => {
          setSide(value)
          setCopyMessage('')
        }}>
          <div className="mf-sdk-actions">
            <TabsList aria-label="SDK example">
              <TabsTrigger value="host">Host app</TabsTrigger>
              <TabsTrigger value="child">Child app</TabsTrigger>
            </TabsList>
            <Button variant="outline" size="sm" type="button" onClick={copy}><Copy /> Copy code</Button>
          </div>
          <TabsContent value="host"><pre tabIndex={0} aria-label="Host code"><code>{snippets.host}</code></pre></TabsContent>
          <TabsContent value="child"><pre tabIndex={0} aria-label="Child code"><code>{snippets.child}</code></pre></TabsContent>
        </Tabs>
        <div className="mf-code-footer">
          <span role="status">{copyMessage}</span>
          <a href="https://github.com/norejs/next-microapp" target="_blank" rel="noreferrer">View repository <ArrowUpRight /></a>
        </div>
        <details className="mf-code-more">
          <summary>Package and version</summary>
          <p>These examples run on the MicroApp source preview. The published npm beta uses MinisterApp.</p>
          <code>npm install @norejs/next-microapp@0.1.0-beta.2</code>
        </details>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

function RoutingExample({ mode }) {
  const navigate = useMinisterNavigate()
  const base = mode === 'controlled' ? controlledBase : routingBase
  const [route, setRoute] = useState(location.pathname + location.search + location.hash)
  const go = path => navigate({ action: 'push', path: base + path })

  return <>
    <div className="mf-controls">
      <Button type="button" variant="outline" size="sm" onClick={() => go('/products')}>Catalog list</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => go('/products/2?tag=one&tag=two#stock')}>Product detail</Button>
      <Button type="button" variant="outline" size="sm" onClick={() => navigate({ action: 'go', delta: -1 })}>Back</Button>
    </div>
    <output className="mf-path" aria-label="Host address">{route}</output>
    <MicroApp key={mode} src={routeEntry[mode]} title="Catalog" height={mode === 'native' ? 295 : 355}
      routing={{ base, fallback: '/products', mode }}
      onStatus={status => {
        if (status.phase !== 'disposed') setRoute(location.pathname + location.search + location.hash)
      }}
    />
  </>
}

function BridgeExample() {
  const [theme, setTheme] = useState('light')
  const [locale, setLocale] = useState('en')
  const [lastEvent, setLastEvent] = useState(null)

  return <>
    <div className="mf-controls">
      <Button variant={theme === 'dark' ? 'default' : 'outline'} size="sm" type="button" aria-pressed={theme === 'dark'}
        onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>Dark theme</Button>
      <label>Language <NativeSelect size="sm" value={locale} onChange={event => setLocale(event.target.value)}>
        <NativeSelectOption value="en">English</NativeSelectOption><NativeSelectOption value="zh-CN">简体中文</NativeSelectOption>
      </NativeSelect></label>
    </div>
    <MinisterProvider sharedState={{ locale, theme }}>
      <MicroApp src="/frame/showcase/bridge" title="Inventory" height={262}
        events={{ saved: payload => setLastEvent(payload) }}
        capabilities={{ 'workspace.name': () => 'Inventory operations' }} />
    </MinisterProvider>
    <div className="mf-result">
      <span>Last host event</span>
      <output aria-label="Last host event">{lastEvent ? JSON.stringify({ event: 'saved', ...lastEvent }) : 'Waiting for an event'}</output>
    </div>
  </>
}

function HeightExample() {
  const [height, setHeight] = useState(170)
  return <>
    <div className="mf-result">
      <span>Iframe height</span>
      <output aria-label="Iframe height">{height} px</output>
    </div>
    <MicroApp src="/frame/showcase/height" title="Inventory rows"
      height="auto" minHeight={170} maxHeight={420} onHeight={setHeight} />
  </>
}

function OverlayExample() {
  const [decision, setDecision] = useState('Waiting for approval')
  return <MinisterProvider>
    <MicroApp src="/frame/showcase/overlay" title="Approval" height={380}
      portal events={{ approved: value => setDecision(String(value)) }} />
    <div className="mf-result">
      <span>Child response</span>
      <output aria-label="Child response">{decision}</output>
    </div>
    <MinisterOutlet name="overlay" isolateInstances />
  </MinisterProvider>
}

function RetryExample() {
  const instance = useId()
  const [attempt, setAttempt] = useState(0)
  const key = 'minister-showcase:' + instance + ':' + attempt
  const src = '/frame/showcase/retry?' + new URLSearchParams({ key })
  return <>
    <MicroApp key={key} src={src} title="Retry demo" connected timeout={1500} height={170}
      renderStatus={(status, retry) => status.phase === 'failed'
        ? <Alert variant="destructive" className="mf-retry-alert">
          <AlertDescription>Connection timed out</AlertDescription>
          <Button variant="outline" size="sm" type="button" onClick={() => {
            sessionStorage.setItem(key, 'ready')
            retry()
          }}>Restore and retry</Button>
        </Alert>
        : status.phase === 'ready'
          ? <div className="mf-result" role="status">
            <span>Connected</span>
            <Button variant="outline" size="sm" type="button" onClick={() => {
              sessionStorage.removeItem(key)
              setAttempt(attempt + 1)
            }}>Simulate failure</Button>
          </div>
          : <div className="mf-result" role="status">Waiting for handshake</div>}
    />
  </>
}

function LiveExample({ example, routeMode }) {
  switch (example.id) {
    case 'routing': return <RoutingExample mode={routeMode} />
    case 'bridge': return <BridgeExample />
    case 'height': return <HeightExample />
    case 'overlay': return <OverlayExample />
    case 'retry': return <RetryExample />
    case 'catalog': return <CatalogWorkspace />
    case 'router': return <RouterWorkspace />
    default: return <MicroApp src="/frame/showcase/embed/" title="Inventory" height={260} />
  }
}

export function Showcase() {
  const section = location.pathname.split('/')[2]
  const routeMode = section === 'controlled' ? 'controlled' : 'native'
  const example = examples.find(item => item.id === (section === 'controlled' ? 'routing' : section)) ?? defaultExample
  const snippets = example.controlled && routeMode === 'controlled' ? example.controlled : example
  document.title = 'Minister Frame · ' + example.title

  function setRouteMode(mode) {
    if (routeMode === mode) return
    const current = routeMode === 'controlled' ? controlledBase : routingBase
    const next = mode === 'controlled' ? controlledBase : routingBase
    location.assign(next + location.pathname.slice(current.length) + location.search + location.hash)
  }

  return <div className="mf-site">
    <header className="mf-top">
      <a className="mf-brand" href={showcaseBase}><span><Layers3 aria-hidden="true" /></span>Minister Frame</a>
      <nav aria-label="Project links">
        <CodePanel key={example.id + routeMode} example={example} snippets={snippets} />
        <Button asChild variant="outline" size="sm">
          <a href="https://github.com/norejs/next-microapp" target="_blank" rel="noreferrer" aria-label="GitHub">
            <span className="mf-repository-label">GitHub</span><ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
      </nav>
    </header>
    <div className="mf-shell">
      <aside className="mf-sidebar">
        <nav aria-label="Feature demos">
          {examples.map(item => {
            const Icon = icons[item.id]
            const active = example.id === item.id
            return <Button key={item.id} asChild variant={active ? 'secondary' : 'ghost'} size="sm" className="mf-nav-link">
              <a href={showcaseBase + '/' + item.id} aria-current={active ? 'page' : undefined}>
                <Icon aria-hidden="true" />{item.title}
              </a>
            </Button>
          })}
        </nav>
      </aside>
      <main className="mf-workspace">
        <div className="mf-intro">
          <div>
            <h1>{example.title}</h1>
            <p>{example.description}</p>
          </div>
          {example.id === 'routing' && <Tabs value={routeMode} onValueChange={setRouteMode}>
            <TabsList aria-label="Routing mode">
              <TabsTrigger value="native">Native</TabsTrigger>
              <TabsTrigger value="controlled">Controlled</TabsTrigger>
            </TabsList>
          </Tabs>}
        </div>
        <section className="mf-live" aria-label="Application workspace">
          <Suspense fallback={<p className="mf-hint" role="status">Loading workspace</p>}>
            <LiveExample example={example} routeMode={routeMode} />
          </Suspense>
        </section>
      </main>
    </div>
  </div>
}
