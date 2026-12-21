# Minister Frame Host SDK specification

[简体中文](host-sdk-spec.zh-CN.md)

This specification covers the React `MicroApp` component in the current source and the contract of its internal host runtime. See the [quickstart](quickstart.md) and [MicroApp integration guide](micro-app.md) for application examples. The [existing protocol](iframe-spec.md#2-message-envelope-and-lifecycle) defines the wire format.

## 1. Ownership

| Layer | Responsibilities |
| --- | --- |
| Host runtime | Bind the iframe created by the framework and manage protocol connections, state projection, events, capabilities, route synchronization and height reports |
| React adapter | Create and manage the iframe for `MicroApp`. Preserve the existing `MinisterApp` API and use the same runtime for both. Keep Portal outlets, style containers and their lifecycle in the React adapter |
| Host application | Own the entry URL, layout, embedding attributes, authorization, identity and theme policy. Customize status and retry UI when needed |
| Child application | Keep its own router for native navigation, call `connectMinister` at its entry for communication, and integrate `MinisterRouter` or an equivalent adapter once for controlled routing |

The host renders `<MicroApp src="…" />`. Any service catalog, application registration and gateway remain host application concerns. An element has at most one active binding. Two elements at the same URL have independent connections, subscriptions, route state and calls.

## 2. Public entry and internal boundary

`@norejs/next-microapp/react` exposes `MicroApp` and the host and child integration components. A custom router can implement the following port once in the shell and pass it to `MinisterProvider`. See the host examples for the default browser port and the React Router adapter. A plain embed requires no port.

```ts
type HostLocation = Readonly<{ path: string; revision: number }>

type HostNavigation =
  | { action: 'push' | 'replace'; path: string }
  | { action: 'go'; delta: number }

interface HostNavigationPort {
  getSnapshot(): HostLocation
  subscribe(listener: () => void): () => void
  navigate(intent: HostNavigation): boolean
}
```

`attachMinisterHost` is internal. The first release has no public `/host` entry. The internal binding receives the iframe created by the component, its resolved entry and snapshots, and owns message connections, routing observation, projection updates and cleanup. The entry resolves to HTTP(S). With routing, `src` defines a child directory without query or hash. The resolved URL determines the exact child origin. The component binds before navigating to the target document, resolves the initial `src` from the router port, updates the projection as state changes, and disposes on unmount. Retry resolves the current host location and creates a fresh instance. In plain mode the browser load event establishes only that the browser reported a load.

Status UI reads a read-only connection snapshot and optional route status of `inactive`, `pending`, `synced` or `failed`. Route paths are app-relative. `synced` means the SDK observed the requested native route or sent the latest controlled projection to the active connection. The child can report its own rendering readiness through an application event.

## 3. Lifecycle, protocol and identity

| Scenario | Required behavior |
| --- | --- |
| Plain startup | `loading → loaded → disposed`. `loaded` records a browser load event. Use separate signals for HTTP status and application readiness |
| Connected startup | `loading → connecting → ready`. `ready` means the SDK handshake succeeded. Report `START_TIMEOUT` for a missing load or handshake, and `INCOMPATIBLE_PROTOCOL` for an unsupported version |
| Document change | Revoke the connection on observed load or valid close. Revoke before an SDK-initiated native route reload. A cross-origin child may start its own navigation before the host can observe it |
| Retry | `failed` is terminal for the binding. The host can use the default retry or customize its UI. The component uses the current authorized entry, replaces the iframe and releases the old instance |
| Disposal | `dispose` is idempotent. Release listeners, subscriptions, timers and pending calls. Publish `disposed` once, then clear subscribers. Ignore notifications from stale documents and bindings |

The startup deadline starts at binding and covers load and handshake. The first load, `hello` and repeated confirms leave the deadline unchanged. Observing a new document after readiness starts a new deadline. Reuse the existing protocol major version and validate the exact HTTP(S) origin, window, generation and child session. Connected mode retains the existing rejection of opaque origins. The host and deployment control the iframe embedding policy.

- **Events** are notifications without processing acknowledgements. The host exposes event handlers and capabilities per instance.
- **State** is a one-way host projection. Locale and theme can use it directly. Clearing a field or disconnecting affects future access.
- **Capabilities** reuse the existing request IDs, errors, timeouts and cancellation semantics. Revoke the SDK wait and signal the handler when the connection is revoked, the binding is disposed or the handler is removed. Calls have no automatic replay. The business service determines whether a side effect completed. The SDK passes valid height measurements to `onHeight`. The caller owns size and clamping.

The Mosaic adapter owns service discovery, entry authorization, Gateway, scoped identity and renewal. A first-party pilot can migrate locale, theme, events and routing through this SDK. Scoped identity stays behind a platform-defined entry and business APIs continue authorizing each request. Keep Mosaic's existing opaque `srcDoc` path until a separate integration is designed and verified.

## 4. Navigation model

**The host owns top-level history. One active instance can write at a time.** The caller sets `active`, which defaults to true. The SDK compares complete path segments, removes `base` inside the delegate, and uses `fallback` or `/` at the exact base. Use the existing child route validation. Preserve the pathname, query and hash, including encoding, repeated keys and query order. The host router owns its history state. Route synchronization pauses outside the prefix or while inactive. On activation, reconcile with the latest host snapshot.

The navigation port publishes **committed locations** as same-origin root-relative paths. Revisions advance on every commit or POP, including traversal to the same URL. Its subscription delivers host menu navigation, programmatic navigation and browser traversal. In this first release an accepted `push` or `replace` updates the snapshot before returning `true`. Rejection returns `false` and preserves the current location. `go` accepts nonzero integers and its return value indicates dispatch. A later POP reports the result. A no-op to the current URL preserves the revision. The SDK leaves top-level History API methods intact. An asynchronous host can publish host-initiated navigation after its router commits. Asynchronous acceptance of child-initiated push/replace requires a separately verified port capability.

`MinisterApp` adapts existing props into the shared runtime. Existing controlled consumers can keep `path`, `routeEpoch` and `onNavigate`. `MicroApp` uses the navigation port supplied by the host shell.

| Direction | Same-origin native routing | SDK-controlled routing |
| --- | --- | --- |
| Direct entry and refresh | Resolve the iframe deep link from the host location | Start at the same mapping and send the latest authoritative route in the handshake |
| Host-initiated navigation | Keep a matching document. For a different target use the child's `location.replace`, which allows one full document load and avoids an added iframe history entry | Send a route projection to the existing connection and let the child adapter update its view and document URL |
| Child-initiated navigation | The child navigates first. Observe iframe load, History API, popstate and hashchange, then request a host replace to preserve the browser's joint history | Receive an intent with epoch and request ID. Replay the authoritative route after the port commits. Rejected, stale or inactive intents get the current route according to the existing protocol |
| Back and forward | Use the committed host snapshot. Reconcile notifications from the same browser traversal before checking the child location. Keep the document if it already matches. Otherwise apply host-to-child synchronization | Advance the epoch on host POP and project the route. Applying a projection does not produce another intent |

Native routing observes and controls only trusted same-origin documents that the browser allows it to access. Deduplicate SDK-generated host mirrors and iframe replays, and use the newest host revision for external navigation. Host-driven synchronization publishes `route.pending` before navigating so the host can render a transition state. Only the latest target can complete the transition. Late loads, retained inactive locations and child addresses outside the delegated directory cannot overwrite the current host URL. Timeout or a redirect away from the target ends the attempt with `NATIVE_ROUTE_UNAVAILABLE`. Keep the host location so the caller can retry or leave. If the host vetoes a child-native navigation, reconcile to the current host path while the delegate remains active. New attempts supersede old callbacks and updates. Browser joint-history behavior is an acceptance requirement. Controlled mode is the durable document option for workspaces that require navigation without reloads.

## 5. React integration

Follow the ESMApp consumption model. The host shell supplies common context and a single component declares the workspace. The child recreates context at its entry point. Each React tree has its own Context. The Minister connection carries the explicit projection between them.

### Host entry

`<MicroApp src="https://reports.example.com/" title="Reports" />` uses a visible plain iframe by default and works without a provider. The shell supplies routing, state and capabilities when the application needs to collaborate.

**Default browser navigation.** Pass `routing` directly. Workspaces in the same host window share the default port. Use `useMinisterNavigate()` in host controls so navigation commits also notify the workspaces. The port observes back, forward and hash changes. Direct calls to `history.pushState` or `replaceState` do not notify it. [MDN history events](https://developer.mozilla.org/en-US/docs/Web/API/Window/popstate_event)

```tsx
import { MicroApp, useMinisterNavigate } from '@norejs/next-microapp/react'

function CatalogWorkspace() {
  const navigate = useMinisterNavigate()
  return <>
    <button onClick={() => navigate({ action: 'push', path: '/embed/catalog/products' })}>
      Catalog list
    </button>
    <MicroApp src="/admin/catalog/" routing={{ base: '/embed/catalog', fallback: '/products' }} />
  </>
}
```

**React Router 7 `BrowserRouter` host.** Add one `MinisterRouterProvider` inside the router. Menus keep using `Link` and `useNavigate`. The provider projects committed host locations to the iframe and sends iframe navigation through the host router. Set `routing.base` to the full address bar prefix, including the router basename. [React Router BrowserRouter](https://reactrouter.com/7.18.8/api/declarative-routers/BrowserRouter)

```tsx
import { BrowserRouter } from 'react-router'
import { MinisterRouterProvider } from '@norejs/next-microapp/router'

<BrowserRouter>
  <MinisterRouterProvider sharedState={{ locale, theme }}>
    <AdminLayout />
  </MinisterRouterProvider>
</BrowserRouter>
```

Other host routers can supply the same port through `MinisterProvider navigation={mosaicNavigation}`.

```tsx
import { MicroApp, MinisterProvider } from '@norejs/next-microapp/react'

function AdminShell({ locale, theme }: AdminShellProps) {
  return (
    <MinisterProvider navigation={mosaicNavigation} sharedState={{ locale, theme }}>
      <AdminLayout>
        <MicroApp
          src="/admin/catalog/"
          title="Catalog"
          routing={{ base: '/embed/catalog', fallback: '/products' }}
          events={{ saved: showSavedToast }}
        />
      </AdminLayout>
    </MinisterProvider>
  )
}
```

- Use `src` and `title` as on an iframe, with familiar `className`, `style`, `allow`, `sandbox`, `referrerPolicy` and sizing props. The component creates its iframe. It needs neither an application object nor prior registration. Customize the status UI and Portal as needed.
- A plain embed loads the page directly. Supplying `routing` uses native routing by default, which lets a trusted same-origin child keep its own router. For controlled routing set `routing.mode` to `'controlled'`. With native routing, use a directory URL as `src` and declare the host mount prefix as `routing.base`. A cross-origin `src` on its own renders a plain iframe.
- The component connects when the nearest provider supplies `sharedState`, or when the workspace enables events, capabilities, automatic height, controlled routing or Portal. Use the optional `connected` flag to observe readiness with none of those options.
- Each iframe has its own connection and child route state. Each workspace declares its range in `routing.base` and shares the host navigation port. A nested provider with only `sharedState` inherits the outer navigation port. When workspaces delegate the same prefix, the host selects one with `active`.
- The nearest `MinisterProvider` sends the complete JSON `sharedState` snapshot to each `MicroApp` in its scope. Give a workspace a separate provider for a different snapshot. Put only data intended for that scope's children in `sharedState`. Theme, locale and handler updates preserve the iframe. Pass `sharedState={{}}` to clear the projection while keeping the connection. The component handles entry changes, cleanup, transition UI and retry. Host menus continue using their existing router.

### Child entry

A child using same-origin native routing can keep its original `BrowserRouter`. For shared state and events, add `MinisterChildProvider` once at the entry point. Map host theme data to the child component library at that boundary and keep using the library's context inside business pages.

```tsx
import {
  MinisterChildProvider, useMinisterActions, useMinisterSharedState,
} from '@norejs/next-microapp/react'
import { BrowserRouter } from 'react-router'

export function CatalogEntry() {
  return (
    <MinisterChildProvider>
      <CatalogRoot />
    </MinisterChildProvider>
  )
}

function CatalogRoot() {
  const { locale, theme } = useMinisterSharedState()
  const { emit } = useMinisterActions()
  const language = typeof locale === 'string' ? locale : 'en'
  const colorMode = theme === 'dark' ? 'dark' : 'light'

  return (
    <CatalogThemeProvider locale={language} theme={colorMode}>
      <BrowserRouter basename="/admin/catalog">
        <CatalogRoutes onSaved={() => emit('saved')} />
      </BrowserRouter>
    </CatalogThemeProvider>
  )
}
```

- `MinisterChildProvider` creates and disposes one `connectMinister` session in the browser. The default expected host origin is the child document's own origin. A cross-origin child supplies an explicit `hostOrigin` at its entry. `urls` reuses the client permalink, asset and API options. When given a `contentRef`, the provider observes that root and disposes the observer. The host can use `height="auto"`. Standalone startup starts with empty host state and keeps the application's own theme, routing and APIs.
- `useMinisterSharedState()` reads stable projections through `useSyncExternalStore`. `useMinisterActions()` returns stable `emit` and `invoke` functions across state updates. Before readiness or in standalone mode, events return `false` and capability calls report `NOT_READY`. These hooks report a configuration error outside their provider.
- For controlled routing import `MinisterChildRouter` from `@norejs/next-microapp/router` and use `<MinisterChildRouter documentBase="/admin/catalog">…</MinisterChildRouter>` at the child entry. It gets the connection and route snapshot from the provider and reuses `MinisterRouter`. Pages keep standard React Router links, navigation and route parameters. Each entry selects one router integration.

## 6. Delivery and acceptance

| Gate | Observable result |
| --- | --- |
| Package consumption | Install the package and mount with `<MicroApp src="…" />` alone. The consumer uses no iframe ref, hand-written binding or disposal. Existing public usage of `MinisterApp` and the standalone child client passes regression |
| Route regression | Chromium and Playwright WebKit cover detail deep links, refresh, query-only and hash-only changes, child navigation and browser history. Check top URL, frame URL and visible content with the default navigation port, React Router menu links and programmatic navigation. The React Router fixture also covers its basename, host history state and two workspaces |
| History and races | Check no reload for matching targets, retained document for controlled routing, no added child history entry for native host navigation, retained instance reactivation, rapid changes, unexpected redirects, stale intents and host vetoes. The standard same-origin native case works without a child SDK |
| Cross-origin and protocol | Confirm a visible plain iframe works without a child SDK. A different-origin connected fixture verifies state, events in both directions, capability cancellation and height. Verify isolation and cleanup with a second iframe, new document load, stale messages, timeout and retry |
| Host customization | Demonstrate custom iframe attributes, a navigation port and status UI through `MicroApp`. The Mosaic pilot additionally verifies real sign-in, authorization, credential expiry, legacy links and fallback under platform policy |
| React ergonomics | Mount a URL-only `MicroApp`. Verify complete snapshots and nested provider scope across two instances. Verify that state alone starts a connection and clearing state preserves drafts. Check theme updates, normal rerenders and Strict Mode lifecycle. Direct opening uses the child's local theme and routing defaults |

Run `npm run demo` and open `/showcase/routing/products/2?tag=one&tag=two#stock` or `/showcase/controlled/products/2`. Run `npm run test:compatibility -- --micro-only` for the production browser check, and add `--react-development` to check React Strict Mode effect replays. Run `npm run test:package` to verify the exports and types of the installed package. Mosaic sign-in, Gateway and fallback still need verification in the business environment.
