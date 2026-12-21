const react = "from '@norejs/mframe/react'"
const router = "from '@norejs/mframe/router'"

export const examples = [
  {
    id: 'catalog',
    title: 'React Admin workspace',
    description: 'Edit the product catalog in a complete React Admin workspace.',
    hint: 'Open a product, change its status, choose shared metadata, and save. Try the notes drawer and delete confirmation. Demo data resets when the preview restarts.',
    host: `import { MFrame, MFrameOutlet, MFrameProvider } ${react}

<MFrameProvider>
  <MFrameOutlet name="workspace" isolateInstances />
  <MFrame url={entry} title="Workspace" portal
    path={path}
    routeEpoch={epoch}
    onNavigate={commitRoute}
    capabilities={{ 'metadata.pick': pickMetadata }}
  />
</MFrameProvider>`,
    child: `import { MFrameWrap } ${react}

<MFrameWrap outlet="workspace">
  {target => <CatalogApplication target={target} />}
</MFrameWrap>`,
  },
  {
    id: 'embed',
    title: 'Basic embed',
    description: 'Mount an existing page and let it keep its own routes.',
    hint: 'Open the inventory link inside the frame. Watch the child page change while the address above it stays put.',
    host: `import { MFrame } ${react}

<MFrame
  src="/frame/showcase/embed/"
  title="Inventory"
  height={260}
/>`,
    child: `// Serve the page at the iframe URL.
export function Inventory() {
  return <a href="./item">Open inventory item</a>
}`,
  },
  {
    id: 'routing',
    title: 'Route synchronization',
    description: 'Keep the host address and the catalog route in sync.',
    hint: 'Open a product, then use the host’s Catalog list button or browser Back. In controlled mode, compare the draft before and after the switch.',
    host: `import { MFrame, useMFrameNavigate } ${react}

function Catalog() {
  const navigate = useMFrameNavigate()
  return <>
    <button onClick={() => navigate({
      action: 'push', path: '/showcase/routing/products',
    })}>Catalog list</button>
    <MFrame
      src="/frame/micro/native-plain"
      title="Catalog"
      routing={{ base: '/showcase/routing', fallback: '/products' }}
    />
  </>
}`,
    child: `import { BrowserRouter } from 'react-router'

<BrowserRouter basename="/frame/micro/native-plain">
  <CatalogRoutes />
</BrowserRouter>`,
    controlled: {
      host: `import { MFrame } ${react}

<MFrame
  src="/frame/micro/controlled"
  title="Catalog"
  routing={{
    base: '/showcase/controlled',
    fallback: '/products',
    mode: 'controlled',
  }}
/>`,
      child: `import { MFrameChildProvider } ${react}
import { MFrameChildRouter } ${router}

<MFrameChildProvider>
  <MFrameChildRouter documentBase="/frame/micro/controlled">
    <CatalogRoutes />
  </MFrameChildRouter>
</MFrameChildProvider>`,
    },
  },
  {
    id: 'router',
    title: 'React Router workspaces',
    description: 'Connect a native workspace and a controlled workspace to one host router.',
    hint: 'Switch between Catalog and Reports. Use the host filter button and browser Back to check the committed path and router state.',
    host: `import { BrowserRouter } from 'react-router'
import { MFrame } ${react}
import { MFrameRouterProvider } ${router}

<BrowserRouter basename="/showcase/router">
  <MFrameRouterProvider>
    <MFrame src="/frame/micro/native-plain" title="Catalog"
      routing={{ base: '/showcase/router/catalog', fallback: '/products' }} />
    <MFrame src="/frame/micro/controlled" title="Reports"
      routing={{ base: '/showcase/router/reports', mode: 'controlled', fallback: '/products' }} />
  </MFrameRouterProvider>
</BrowserRouter>`,
    child: `import { MFrameChildProvider } ${react}
import { MFrameChildRouter } ${router}

// The controlled Reports entry.
<MFrameChildProvider>
  <MFrameChildRouter documentBase="/frame/micro/controlled">
    <Reports />
  </MFrameChildRouter>
</MFrameChildProvider>`,
  },
  {
    id: 'bridge',
    title: 'State and messages',
    description: 'Share live context, receive events, and expose host capabilities.',
    hint: 'Change theme or language in the host, then save an item or request the host workspace name.',
    host: `import { MFrame, MFrameProvider } ${react}

<MFrameProvider sharedState={{ locale, theme }}>
  <MFrame
    src="/frame/showcase/bridge"
    title="Inventory"
    events={{ saved: payload => setLastEvent(payload) }}
    capabilities={{ 'workspace.name': () => 'Inventory operations' }}
  />
</MFrameProvider>`,
    child: `import {
  MFrameChildProvider, useMFrameActions, useMFrameSharedState,
} ${react}

function Inventory() {
  const { locale, theme } = useMFrameSharedState()
  const { emit, invoke } = useMFrameActions()
  return <>
    <p>{String(locale)} · {String(theme)}</p>
    <button onClick={() => emit('saved', { id: 'SKU-002' })}>
      Save item
    </button>
    <button onClick={async () => {
      console.log(await invoke('workspace.name'))
    }}>Read workspace name</button>
  </>
}

<MFrameChildProvider><Inventory /></MFrameChildProvider>`,
  },
  {
    id: 'height',
    title: 'Automatic height',
    description: 'Resize the iframe to fit changing child content.',
    hint: 'Add and remove inventory rows. The host reports the measured iframe height and caps it at 420 px.',
    host: `import { MFrame } ${react}

<MFrame
  src="/frame/showcase/height"
  title="Inventory rows"
  height="auto"
  minHeight={170}
  maxHeight={420}
  onHeight={height => setHeight(height)}
/>`,
    child: `import { useRef } from 'react'
import { MFrameChildProvider } ${react}

function InventoryEntry() {
  const root = useRef(null)
  return <MFrameChildProvider contentRef={root}>
    <main ref={root}><InventoryRows /></main>
  </MFrameChildProvider>
}`,
  },
  {
    id: 'overlay',
    title: 'Overlay modes',
    description: 'Compare an iframe dialog with a host-wide dialog and drawer.',
    hint: 'Open the same approval form in each mode and compare the backdrop. Use the reason selector, then press Escape to return focus to the opening button.',
    host: `import { MFrame, MFrameOutlet, MFrameProvider } ${react}

<MFrameProvider>
  <MFrame src="/frame/showcase/overlay" title="Approval" portal />
  <MFrameOutlet name="overlay" isolateInstances />
</MFrameProvider>`,
    child: `import {
  MFrameChildProvider, MFrameWrap,
} ${react}

<MFrameChildProvider>
  {mode === 'frame' && <ApprovalDialog />}
  {(mode === 'host' || mode === 'drawer') && <MFrameWrap outlet="overlay">
    <ApprovalDialog side={mode === 'drawer' ? 'right' : undefined} />
  </MFrameWrap>}
</MFrameChildProvider>`,
  },
  {
    id: 'retry',
    title: 'Failure and retry',
    description: 'Recover from a missing child handshake inside the workspace.',
    hint: 'Wait for the simulated connection timeout. Restore the child and retry without refreshing the host.',
    host: `import { MFrame } ${react}

<MFrame src="/frame/showcase/retry" title="Retry demo"
  connected timeout={1200}
  renderStatus={(status, retry) => (
    status.phase === 'failed' &&
      <button onClick={retry}>Retry connection</button>
  )}
/>`,
    child: `import { MFrameChildProvider } ${react}

<MFrameChildProvider>
  <p>Connection restored</p>
</MFrameChildProvider>`,
  },
]

export const defaultExample = examples[0]
