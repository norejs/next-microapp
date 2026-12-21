# Changelog

## 0.1.0-beta.4

- Adopt MFrame across the repository, documentation, showcase and logo. Publish the SDK as `@norejs/mframe`.
- Use `MFrame` for both the iframe-style `src` API and existing `url` integrations. Keep `MinisterApp`, `MicroApp` and the existing SDK helpers as compatibility aliases. Retain the `minister:iframe` protocol.

## 0.1.0-beta.3

- Add `MicroApp` with an iframe-style `src` prop, shell-level shared state and opt-in routing.
- Send the nearest `MinisterProvider` state snapshot to each `MicroApp` in scope. Use a nested provider for a different snapshot.
- Share default browser navigation across workspaces in a window. Add `useMinisterNavigate` for host controls and `MinisterRouterProvider` for React Router 7 `BrowserRouter` hosts.
- Add `MinisterChildProvider`, React hooks and a controlled router adapter for child application entry points.
- Synchronize host-initiated navigation into mounted iframes and preserve the current document for controlled routing and native fragment navigation.
- Consolidate the React Admin catalog, routing, communication and overlay demos in the shadcn/ui showcase. Run the same showcase build for Chromium and WebKit acceptance.

## 0.1.0-beta.2

- Add opt-in same-origin native route observation, with deep links, query strings and hashes.
- Support per-instance Shadow Roots, whole-workspace Portal rendering and unified overlay containers for trusted applications.
- Expose separate host link, asset and API URL resolution for apps that portal into the host document.
- Observe border-box size so padding and border changes trigger automatic height updates.
- Exercise bounded growth and shrinkage in the React Admin compatibility workspace.

## 0.1.0-beta.1

- URL-only iframe mounting and connected mode with startup deadlines, retry, and scoped child instances.
- Framework-independent client and React host components with shared state, events, cancellable capabilities, and height synchronization.
- React Router 7 Declarative route delegation and local navigation adapter.
- Cross-origin host-rendered overlays and opt-in same-origin portals with per-instance cleanup.
- Browser acceptance for session expiry, business API permissions, reconnect and independent release rollback.
- npm package with typed entry points and an isolated consumer release check.
