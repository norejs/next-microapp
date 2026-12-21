# Integrate MicroApp

[简体中文](micro-app.zh-CN.md) · [Quickstart](quickstart.md)

This guide covers the `MicroApp` API in the current source. For npm release `0.1.0-beta.2`, follow the [MinisterApp integration guide](integration.md). Confirm that the iframe entry is browser-accessible and allows the host to embed it. The child keeps its existing deployment. [Deployment and embedding policy](deployment.md)

## Choose a routing behavior

| `MicroApp` configuration | Child integration | Navigation |
| --- | --- | --- |
| Omit `routing` | Use the existing app | The child navigates inside the iframe |
| `routing={{ base: '/catalog' }}` | Keep the child router. Use this mode for trusted same-origin apps | Child navigation updates the top URL. Host navigation may reload the child document |
| `routing={{ base: '/catalog', mode: 'controlled' }}` | Use `MinisterChildRouter` at the React Router child entry | The host commits navigation and the child applies the resulting route in its existing iframe document. Supports connected cross-origin apps |

With URL synchronization, use a child directory such as `/admin/catalog/` as `src`. Leave query and hash out of the directory URL. `routing.base` is the full host mount prefix. `fallback` defaults to `/` and selects the child route when the top URL matches the prefix exactly. For example, `/catalog/products/42?tab=stock#inventory` maps to `/admin/catalog/products/42?tab=stock#inventory` in the iframe. Serve both the host and child deep links so they can reload.

You can mount the same `src` under different host prefixes such as `/a/catalog` and `/b/catalog`. Pass the currently matched host prefix as `routing.base`. Each iframe has its own connection and child route, and workspaces share the host navigation port. Set `active={false}` for an inactive instance when keeping multiple workspaces mounted under the same prefix. [Route model and history](host-sdk-spec.md#4-navigation-model)

## Integrate host navigation

A simple host can use the built-in browser port. Call `useMinisterNavigate()` in host controls to publish navigation to the workspaces.

```tsx
import { MicroApp, useMinisterNavigate } from '@norejs/next-microapp/react'

export function CatalogShell() {
  const navigate = useMinisterNavigate()
  return <>
    <button onClick={() => navigate({ action: 'push', path: '/catalog/products' })}>
      Catalog list
    </button>
    <MicroApp src="/admin/catalog/" title="Catalog" height={600}
      routing={{ base: '/catalog', fallback: '/products' }} />
  </>
}
```

For a React Router 7 `BrowserRouter` host, mount one `MinisterRouterProvider` in the shell. Existing menus can keep using `Link` and `useNavigate`. Include the host router's `basename` in `routing.base`.

```tsx
import { BrowserRouter, Link, Route, Routes } from 'react-router'
import { MicroApp } from '@norejs/next-microapp/react'
import { MinisterRouterProvider } from '@norejs/next-microapp/router'

export function Admin() {
  return <BrowserRouter basename="/admin">
    <MinisterRouterProvider sharedState={{ locale: 'en', theme: 'light' }}>
      <Link to="/catalog/products">Catalog list</Link>
      <Routes>
        <Route path="/catalog/*" element={
          <MicroApp src="/apps/catalog/" title="Catalog" height={600}
            routing={{ base: '/admin/catalog', fallback: '/products', mode: 'controlled' }}
            events={{ saved: payload => console.info('Catalog saved', payload) }}
            capabilities={{ 'admin.locale': () => 'en' }}
          />
        } />
      </Routes>
    </MinisterRouterProvider>
  </BrowserRouter>
}
```

For a different router, pass its port once through `MinisterProvider navigation={port}`. The port exposes `getSnapshot()`, `subscribe()` and `navigate()` and publishes committed host locations. The built-in adapter has been tested against React Router 7 Declarative `BrowserRouter`. Next.js, React Router Data Mode and ports that asynchronously accept child navigation require separate verification. [Navigation port contract](host-sdk-spec.md#2-public-entry-and-internal-boundary)

## Subscribe to state and call the host

A child that only needs same-origin native routing can keep its own `BrowserRouter`. Add `MinisterChildProvider` once at the React child entry for shared state, communication or automatic height. For a cross-origin child, pass the trusted host origin, such as `hostOrigin="https://admin.example.com"`, from application configuration.

This child continues the controlled catalog example. After a successful save, the business route calls `onSaved`. Usual React Router links and hooks continue to work. The host receives the product ID through `events.saved`. Use `invoke()` when the child needs a result, such as calling `admin.locale` in the host example.

```tsx
import { useRef } from 'react'
import {
  MinisterChildProvider, useMinisterActions, useMinisterSharedState,
} from '@norejs/next-microapp/react'
import { MinisterChildRouter } from '@norejs/next-microapp/router'
import { CatalogRoutes } from './catalog-routes'

export function Entry() {
  const contentRef = useRef<HTMLElement>(null)
  return <MinisterChildProvider contentRef={contentRef}>
    <main ref={contentRef}>
      <MinisterChildRouter documentBase="/apps/catalog" fallback={<p>Connecting workspace</p>}>
        <Catalog />
      </MinisterChildRouter>
    </main>
  </MinisterChildProvider>
}

function Catalog() {
  const { locale, theme } = useMinisterSharedState()
  const { emit } = useMinisterActions()
  return <CatalogRoutes
    locale={typeof locale === 'string' ? locale : 'en'}
    theme={theme === 'dark' ? 'dark' : 'light'}
    onSaved={(id: string) => emit('saved', { id })}
  />
}
```

Each `MicroApp` receives the full JSON `sharedState` snapshot from its nearest provider. Give a workspace a nested provider for a different snapshot. A nested provider can inherit the outer navigation port. An empty object clears the shared data while keeping the connection. Include only data intended for the children in that scope.

## Size, overlays and failures

| Need | Integration |
| --- | --- |
| Automatic height | Set `height="auto"` in the host and optionally set `minHeight` and `maxHeight`. Pass the child's content-sized root as `contentRef` in the entry example above. |
| Same-origin overlays | For a trusted same-origin child, render `<MinisterOutlet name="overlay" isolateInstances />` inside the host's `MinisterProvider` and set `portal` on `MicroApp`. Use the `MinisterWrap` render function to obtain the container for a dialog and nested select. Render styles with the Portal content or inject them into its Shadow Root. |
| Cross-origin overlays | Render inside the iframe or use `invoke()` to ask the host to render its own overlay. |
| Loading and retry | Observe `onStatus` and customize `renderStatus(status, retry)`. `loaded` reports an iframe load event. `ready` reports a successful SDK handshake. Use a separate event for business readiness. |

For a blank workspace or timeout, check the entry URL, embedding policy and actual browser origin, then confirm that the child starts its connection. For a route mismatch, check the host prefix, child entry and host navigation source. The host authorizes entry and the child API authorizes operations. [Deployment troubleshooting](deployment.md) · [Protocol and acceptance](host-sdk-spec.md)
