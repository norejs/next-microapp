# Integrate MFrame

[简体中文](integration.zh-CN.md)

This guide covers existing `MFrame` integrations that use `url` and need per-instance control over routing and state. To start an integration with `src`, use the [quickstart](quickstart.md) and [MFrame guide](mframe.md).

## Dependencies

Follow the [installation steps](quickstart.md#install-from-npm). The core `connectMFrame` entry works without React. The React entry uses your application's React and React DOM. Install React Router 7 to use the Declarative router adapter.

## Choose the host mode

| Use case | Integration |
| --- | --- |
| Embed an existing page | Render `<MFrame mode="plain" url={entry} />`. The iframe uses the application's original URL, document and router. |
| Observe native routes in a trusted same-origin iframe | Enable `nativeRouting`. The child keeps its existing router. |
| Exchange state, events or route updates | Use `mode="connected"` and initialize `connectMFrame()` in the child. This works across origins where embedding is permitted. |
| Render child overlays in the host | Use host capabilities across origins. For trusted same-origin React apps, opt into `portal` and pair `MFrameOutlet` with `MFrameWrap`. |

Same origin requires the same scheme, hostname and port. Restrict same-origin Portal and route observation to trusted applications. The child's embedding policy still applies. [Deployment and policies](deployment.md)

### Same-origin native routing

```tsx
import { MFrame } from '@norejs/mframe/react'

export function Catalog() {
  return (
    <MFrame
      url="/apps/catalog"
      title="Catalog"
      nativeRouting={{ base: '/catalog', fallback: '/products' }}
    />
  )
}
```

The host serves its shell at `/catalog/*`. The child deployment serves its own application at `/apps/catalog/*`. A deep link to `/catalog/products/42?tab=stock#details` starts the iframe at `/apps/catalog/products/42?tab=stock#details`. The child can keep `BrowserRouter` and its deployment base.

When the child navigates, the SDK observes the new address and mirrors it to the top-level URL using replacement. Supply `replace(hostPath)` to use the host router's replacement API, and `onChange(childPath, hostPath)` to observe the mapping. Keep the same iframe instance mounted when switching menus if its history needs to survive. Use `active: false` for a retained iframe that should stop writing the top-level URL.

Native routing defaults to plain mode and needs no child SDK. Top-level `history.state` follows the browser's current entry. WebKit may return `null` after a child push creates a new entry. Use the top-level address when sharing a host workspace. [Browser evidence](compatibility/README.md#same-origin-native-routing)

### SDK-controlled routing

Use `path`, `routeEpoch` and `onNavigate` for SDK-controlled routing. Choose one routing mode per instance.

```tsx
import { useSyncExternalStore } from 'react'
import { MFrame } from '@norejs/mframe/react'
import { createPathnameController } from '@norejs/mframe/router'

// Initialize once in the host browser entry.
const routes = createPathnameController(window)
const catalog = routes.delegate({ base: '/catalog', fallback: '/products' })

export function Catalog({ locale }: { locale: string }) {
  const view = useSyncExternalStore(routes.subscribe, routes.getSnapshot)
  const path = catalog.childPath(view)
  if (path === null) return null

  return (
    <MFrame
      appId="catalog"
      mode="connected"
      title="Catalog"
      url={new URL(path, 'https://catalog.example.com').href}
      path={path}
      routeEpoch={view.epoch}
      onNavigate={catalog.onNavigate}
      height="auto"
      sharedState={{ locale }}
      renderStatus={(status, retry) =>
        status.phase === 'failed' ? <button onClick={retry}>Retry</button> : null
      }
    />
  )
}
```

An existing host router can supply the same controlled props. Use one top-level history writer for the active prefix. Compute the initial iframe URL from the current host URL so refreshes and direct links enter the correct child route.

## Connect the child

Initialize the SDK once in the child's browser entry. Pass the client through the application's own Context or component props. Business pages continue to use React Router links and navigation.

```tsx
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Link, Route, Routes } from 'react-router'
import { connectMFrame } from '@norejs/mframe'
import { useMFrameState } from '@norejs/mframe/react'
import { MFrameRouter } from '@norejs/mframe/router'

const root = document.getElementById('root')!
const client = connectMFrame({
  hostOrigin: 'https://admin.example.com',
  urls: { hostBase: '/catalog', assetBase: '/media/catalog/', apiBase: '/api/' },
})
const initialPath = location.pathname + location.search + location.hash

function Child() {
  const snapshot = useMFrameState(client)
  useEffect(() => client.observeHeight(root), [])

  return (
    <MFrameRouter client={client}
      route={{ path: snapshot.route ?? initialPath, revision: snapshot.routeRevision }}>
      <p>{String(snapshot.state.locale ?? 'en-US')}</p>
      <Routes>
        <Route path="/products" element={<Link to="/products/42">Open product</Link>} />
        <Route path="/products/42" element={<Link to="/products">Back to catalog</Link>} />
      </Routes>
    </MFrameRouter>
  )
}

createRoot(root).render(<Child />)
```

Set `height="auto"` and optionally `minHeight` and `maxHeight` in the host. Measure a content root sized by document flow. If its size depends on the iframe viewport, use content-driven layout or configure a fixed height. Preserve child scrolling beyond the maximum.

Use `client.on()` and `client.emit()` for events. Use `client.invoke()` for a registered host capability. Shared state is a host-owned read-only projection, available through `useMFrameState(client)` or `getSnapshot/subscribe`. Dispose the client when you tear down the application root. Provide standalone behavior for optional host capabilities.

Configure `urls.hostBase` to generate shareable host links. Configure `MFrameRouter.documentBase` when the child document has its own route prefix. Use `permalink` for custom link mapping. Query strings and hashes follow the selected route.

## Assets, styles and overlays

When a node is rendered into the host document, the browser resolves its ordinary relative `href` and `src` there. Use `client.urls.asset(record.thumbnail)` for a child resource URL and `fetch(client.urls.api('catalog/42'), options)` for a business API request. These helpers resolve URLs against the configured child bases. They use the child origin's root by default. Normal Fetch options and cross-origin policies apply.

A cross-origin iframe can request a host-rendered picker or dialog through a capability. For a trusted same-origin React application, pass `portal` to `MFrame` and declare an outlet.

```tsx
import { MFrame, MFrameOutlet, MFrameProvider } from '@norejs/mframe/react'

<MFrameProvider>
  <MFrameOutlet name="overlay" isolateInstances />
  <MFrame appId="catalog" url="/apps/catalog" portal />
</MFrameProvider>
```

In the child, render into the instance container supplied to `MFrameWrap`.

```tsx
import { MFrameWrap } from '@norejs/mframe/react'

<MFrameWrap outlet="overlay" fallback={<LocalProductDialog />}>
  {container => <ProductDialog container={container} onConfirm={deleteProduct} />}
</MFrameWrap>
```

Pass that container to nested overlays such as a Dialog's Select. With `isolateInstances`, the instance uses its own Shadow Root. Include component styles with the portal content or inject them into that root. Outlet-level `css` lives outside the instance root.

The [catalog example](../experiments/compatibility/catalog.jsx) also portals the entire workspace. React still starts inside the iframe. Emotion and the MUI overlay components target the same instance Shadow Root. Verify your component library's portal targets, styles, focus return and cleanup. [Protocol](iframe-spec.md) · [Reference acceptance](compatibility/README.md)
