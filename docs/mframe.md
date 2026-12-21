# MFrame integration guide

[简体中文](mframe.zh-CN.md) · [Quickstart](quickstart.md)

This guide covers `MFrame` with `src`, available from beta.4. Confirm that the iframe entry is browser-accessible and allows the host to embed it. The child keeps its existing deployment. [Deployment and embedding policy](deployment.md) · [Advanced integration](integration.md)

## Entry points

| Import | Use |
| --- | --- |
| `@norejs/mframe/react` | Render `MFrame`, configure shared state, or use the React child provider and Portal components. |
| `@norejs/mframe` | Use `connectMFrame` in a child with or without React. |
| `@norejs/mframe/router` | Adapt React Router 7 Declarative in the host or controlled child. |

With `src`, plain embedding is the default. An explicit `connected` flag, a provider state snapshot, event handlers, capabilities, automatic height, Portal, or controlled routing activates the SDK connection. A child that only needs native same-origin routing can keep its existing router. [Package API](../packages/iframe-sdk/README.md)

## Choose a routing behavior

| `MFrame` configuration | Child integration | Navigation |
| --- | --- | --- |
| Omit `routing` | Use the existing app | The child navigates inside the iframe |
| `routing={{ base: '/catalog' }}` | Keep the child router. Use this mode for trusted same-origin apps | Child navigation updates the top URL. Host navigation may reload the child document |
| `routing={{ base: '/catalog', mode: 'controlled' }}` | Use `MFrameChildRouter` at the React Router child entry | The host commits navigation and the child applies the resulting route in its existing iframe document. Supports connected cross-origin apps |

With URL synchronization, use a child directory such as `/admin/catalog/` as `src`. Leave query and hash out of the directory URL. `routing.base` is the full host mount prefix. `fallback` defaults to `/` and selects the child route when the top URL matches the prefix exactly. For example, `/catalog/products/42?tab=stock#inventory` maps to `/admin/catalog/products/42?tab=stock#inventory` in the iframe. Serve both the host and child deep links so they can reload.

You can mount the same `src` under different host prefixes such as `/a/catalog` and `/b/catalog`. Pass the currently matched host prefix as `routing.base`. Each iframe has its own connection and child route, and workspaces share the host navigation port. Set `active={false}` for an inactive instance when keeping multiple workspaces mounted under the same prefix. [Route model and history](host-sdk-spec.md#4-navigation-model)

## Integrate host navigation

A simple host can use the built-in browser port. Call `useMFrameNavigate()` in host controls to publish navigation to the workspaces.

```tsx
import { MFrame, useMFrameNavigate } from '@norejs/mframe/react'

export function CatalogShell() {
  const navigate = useMFrameNavigate()
  return <>
    <button onClick={() => navigate({ action: 'push', path: '/catalog/products' })}>
      Catalog list
    </button>
    <MFrame src="/admin/catalog/" title="Catalog" height={600}
      routing={{ base: '/catalog', fallback: '/products' }} />
  </>
}
```

For a React Router 7 `BrowserRouter` host, mount one `MFrameRouterProvider` in the shell. Existing menus can keep using `Link` and `useNavigate`. Include the host router's `basename` in `routing.base`.

```tsx
import { BrowserRouter, Link, Route, Routes } from 'react-router'
import { MFrame } from '@norejs/mframe/react'
import { MFrameRouterProvider } from '@norejs/mframe/router'

export function Admin() {
  return <BrowserRouter basename="/admin">
    <MFrameRouterProvider sharedState={{ locale: 'en', theme: 'light' }}>
      <Link to="/catalog/products">Catalog list</Link>
      <Routes>
        <Route path="/catalog/*" element={
          <MFrame src="/apps/catalog/" title="Catalog" height={600}
            routing={{ base: '/admin/catalog', fallback: '/products', mode: 'controlled' }}
            events={{ saved: payload => console.info('Catalog saved', payload) }}
            capabilities={{ 'admin.locale': () => 'en' }}
          />
        } />
      </Routes>
    </MFrameRouterProvider>
  </BrowserRouter>
}
```

For a different router, pass its port once through `MFrameProvider navigation={port}`. The port exposes `getSnapshot()`, `subscribe()` and `navigate()` and publishes committed host locations. The built-in adapter has been tested against React Router 7 Declarative `BrowserRouter`. Next.js, React Router Data Mode and ports that asynchronously accept child navigation require separate verification. [Navigation port contract](host-sdk-spec.md#2-public-entry-and-internal-boundary)

## Subscribe to state and call the host

A child that only needs same-origin native routing can keep its own `BrowserRouter`. Add `MFrameChildProvider` once at the React child entry for shared state, communication or automatic height. For a cross-origin child, pass the trusted host origin, such as `hostOrigin="https://admin.example.com"`, from application configuration.

This child continues the controlled catalog example. After a successful save, the business route calls `onSaved`. Usual React Router links and hooks continue to work. The host receives the product ID through `events.saved`. Use `invoke()` when the child needs a result, such as calling `admin.locale` in the host example.

```tsx
import { useRef } from 'react'
import {
  MFrameChildProvider, useMFrameActions, useMFrameSharedState,
} from '@norejs/mframe/react'
import { MFrameChildRouter } from '@norejs/mframe/router'
import { CatalogRoutes } from './catalog-routes'

export function Entry() {
  const contentRef = useRef<HTMLElement>(null)
  return <MFrameChildProvider contentRef={contentRef}>
    <main ref={contentRef}>
      <MFrameChildRouter documentBase="/apps/catalog" fallback={<p>Connecting workspace</p>}>
        <Catalog />
      </MFrameChildRouter>
    </main>
  </MFrameChildProvider>
}

function Catalog() {
  const { locale, theme } = useMFrameSharedState()
  const { emit } = useMFrameActions()
  return <CatalogRoutes
    locale={typeof locale === 'string' ? locale : 'en'}
    theme={theme === 'dark' ? 'dark' : 'light'}
    onSaved={(id: string) => emit('saved', { id })}
  />
}
```

Each `MFrame` receives the full JSON `sharedState` snapshot from its nearest provider. Give a workspace a nested provider for a different snapshot. A nested provider can inherit the outer navigation port. An empty object clears the shared data while keeping the connection. Include only data intended for the children in that scope.

## Size, overlays and failures

| Need | Integration |
| --- | --- |
| Automatic height | Set `height="auto"` in the host and optionally set `minHeight` and `maxHeight`. Pass the child's content-sized root as `contentRef` in the entry example above. |
| Same-origin overlays | For a trusted same-origin child, render `<MFrameOutlet name="overlay" isolateInstances />` inside the host's `MFrameProvider` and set `portal` on `MFrame`. Use the `MFrameWrap` render function to obtain the container for a dialog and nested select. Render styles with the Portal content or inject them into its Shadow Root. |
| Cross-origin overlays | Render inside the iframe or use `invoke()` to ask the host to render its own overlay. |
| Loading and retry | Observe `onStatus` and customize `renderStatus(status, retry)`. `loaded` reports an iframe load event. `ready` reports a successful SDK handshake. Use a separate event for business readiness. |

For deployment failures, use the [troubleshooting guide](deployment.md#troubleshooting). The [host specification](host-sdk-spec.md) describes the navigation and connection contracts.

## Migrate from beta.3

1. Install [`@norejs/mframe@0.1.0-beta.4`](quickstart.md#install-from-npm) in the host and any SDK-enabled child. Update the import paths to `@norejs/mframe`, `@norejs/mframe/react` or `@norejs/mframe/router` as appropriate.
2. Prefer `MFrame` and `MFrameProvider` in new code. `MinisterApp`, `MicroApp` and the former helper names are compatibility aliases. Existing `url` integrations can keep their props. A change from `url` to `src` also changes when a changed entry remounts the frame. [Entry and version behavior](deployment.md#entry-and-versions)
3. Recheck deep links, reload, Back and Forward, and any linked host capability in your deployment. [Deployment acceptance](deployment.md#deployment-acceptance)
