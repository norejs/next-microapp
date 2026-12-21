# Minister Frame protocol

[简体中文](iframe-spec.zh-CN.md)

This document describes `@norejs/next-microapp@0.1.0-beta.3`. The [requirements](requirements.md) define the acceptance scope. The [integration guide](integration.md) uses the published npm package.

The [Host SDK specification](host-sdk-spec.md) describes the `MicroApp` React component and its bidirectional navigation contract.

## 1. Integration and ownership

The host configures the app and instance IDs, child URL, mode, permitted capabilities and state projection. Instance IDs are unique within a provider. Instances at the same URL have their own frames, sessions, calls, subscriptions and Portal containers.

| Entry point | Behavior |
| --- | --- |
| `MinisterApp` with `mode="plain"` | URL-only embedding. `loaded` means the browser reported iframe load. |
| `MinisterApp.nativeRouting` | Trusted same-origin native history observation and deep link mapping |
| `MinisterApp` with `mode="connected"` | Handshake, optional controlled routing, status, sizing, calls, events and state |
| `connectMinister(options)` | Framework-independent `navigate`, `emit`, `on`, `invoke`, `observeHeight`, `getSnapshot/subscribe` and `dispose` |
| `MinisterApp.events` and `onClient` | Authorize child notifications and obtain a handle to emit events to the current instance |
| `MinisterOutlet` and `MinisterWrap` | Opt into trusted same-origin rendering in a host-controlled outlet, with optional fallback |

Plain mode observes `loading`, `loaded` and `disposed`. Load alone establishes no HTTP status or application readiness. Connected mode observes `loading`, `connecting`, `ready`, `failed` and `disposed`. Connected is the SDK default unless native routing is configured. `ready` confirms the SDK connection. A child can emit its own business readiness event.

Controlled route changes retain the iframe document. Initial URL changes apply to future mounts or retries. Change the instance key to replace a running frame immediately. A retry starts a new frame and uses the current route and URL.

## 2. Message envelope and lifecycle

Messages use an envelope with `protocol`, `type`, `version`, `generation`, `session` and type-specific fields. The family identifier remains stable across major versions. The host generation and child SDK session jointly identify the active connection. Route and state revisions are separate.

Both peers validate the exact HTTP(S) origin and the expected `WindowProxy`. Opaque origins and wildcard origin configurations are unsupported in connected mode. Messages are checked for the correct direction, fields, protocol version and active connection.

| Message | Direction | Purpose |
| --- | --- | --- |
| `hello` | Child → host | Request the existing challenge. It cannot grant access, rotate the connection or extend a deadline. |
| `challenge` | Host → child | After iframe load, issue a fresh challenge and invalidate the previous connection. |
| `confirm` | Child → host | Echo the challenge, SDK session and supported major version. Once bound, accept repeated confirms only from the same session. |
| `welcome` / `rejected` | Host → child | Deliver initial state and route or an incompatibility error. Repeated welcomes apply only newer revisions without creating another connection. |
| `close` | Child → host | Release the current generation and session. A persistent pagehide preserves the connection. |
| `navigate` / `route` | Child → host / host → child | Request and replay navigation through the host's authority. |
| `state` / `height` | Host → child / child → host | Project shared state or report content height. |
| `event` / `invoke` / `result` / `cancel` | Defined by each operation | Deliver events or manage bounded calls on the active connection. |

The startup deadline starts at mount, covers missing load events and is never extended by messages. After readiness, a new document load or valid close starts a fresh connection deadline. Failure is terminal for that mount until retry. For CSP, X-Frame-Options and other browser-level failures that cannot be distinguished, connected mode reports startup timeout.

A cross-origin navigation may be observable only after load. The host invalidates connections on frame replacement, a new load or a valid close. The child uses best-effort close and replays hello on BFCache restore. A new challenge clears stale projections and pending calls. Each document has one SDK session. Disposal and reconnection follow the same validation rules, including React Strict Mode remounts.

## 3. Routing and sizing

### Native routing

Trusted same-origin frames can use `nativeRouting`. The host maps its initial deep link to the child URL. The child then navigates using its router and browser History API. The SDK observes load, History API calls, popstate and hash changes, then mirrors the new address with a top-level replacement. Keeping the iframe mounted preserves its own history across menu switches. Native routing is mutually exclusive with SDK-controlled route props.

### Controlled routing

Host path delegation matches complete path segments. Initial URLs, direct links and refresh preserve pathname, query and hash. Reject scheme-relative addresses, backslashes, control characters, dot segments and encoded route separators. Query values and repeated keys remain intact.

One active delegate owns the top-level address. Child intents include an increasing ID, last observed host epoch and the action `push`, `replace` or nonzero `go`. External navigation, POP and reconnection advance the epoch. The host rejects an old-epoch intent and replays its authoritative path. Its reply carries revision, epoch, action and optional acknowledgement. Old revisions are ignored. Acknowledgements at an equal revision remain readable. Replayed routes do not produce new intents.

Publish the child route to its iframe with replace, keeping only the intended top-level history entry. Delegate `go(n)` to the browser and wait for the resulting POP, without an RPC. A missing POP preserves the current address. `go(0)` does not cause a refresh. Transfer URLs only. Router state stays in its document.

The reference adapter uses public React Router 7 Declarative APIs. Plain links can use a resolved host permalink for modified clicks and new tabs. Full document navigation causes a new handshake. Data Mode and Next.js Router integrations require separate acceptance.

### Height

Fixed height ignores measurements. Auto height observes a content root with ResizeObserver and batches deduplicated border-box measurements by frame. The host bounds finite measurements to its configured minimum and maximum. Beyond the maximum the iframe keeps its native scrolling. Use a content-sized root and dispose both the observer and pending work on unmount.

## 4. State, events and capabilities

- **Events** are scoped notifications. Either side can emit. Register permitted host handlers and unsubscribe when consumers leave.
- **Capabilities** are child-to-host calls with increasing positive IDs. The child timeout or AbortSignal clears the pending call and sends cancellation. The host has its own deadline and signals the handler when cancelled. Tearing down or reconnecting ignores late results. Outcomes include `NOT_READY`, `UNKNOWN_CAPABILITY`, `TIMEOUT`, `ABORTED`, `DISCONNECTED` and `CAPABILITY_FAILED`. Calls are never automatically replayed. Business APIs decide whether a side effect completed.
- **State** is a read-only JSON projection owned by the host. Welcome includes a full snapshot. Updates carry complete projections and increasing revisions. An empty object revokes delivered keys for future reads. A missing key and a null value are distinct. Reconnection clears the old projection. The client can read and subscribe through `getSnapshot/subscribe` or `useMinisterState`. Applications may already hold copies of prior values.

The host allows capabilities and events per instance. Two frames of one origin remain distinguishable by window and challenge. Host capabilities are an explicit place to request shared-state mutations.

## 5. Rendering and deployment

The normal workspace renders in its iframe. A cross-origin application can request a host-rendered overlay through a capability and restore trigger focus when it closes. The host must dispose its overlay on cancellation.

Trusted same-origin Portal requires an explicitly enabled application and declared outlet. Each instance has its own mount container. With `isolateInstances`, that container sits in a Shadow Root. Nested overlays use the instance's target. Late or removed outlets can use the supplied fallback. The host cleans up containers and synchronizes unmount on a best-effort basis. Verify focus, scroll lock, pointer handling and component-library behavior for the actual deployment.

The host owns entry authorization and caller-facing policy. The application API enforces business permissions. Test real sessions and embedding headers in the target deployment. Switch versions behind a stable entry or by updating host registration. Existing instances keep their current document until remounted. Retain build resources for the rollback window. Application versions and protocol versions are independent.

## 6. Verification

The repository exercises protocol validation, connection invalidation, retry, shared state, cancellation, cross-origin messaging, trusted same-origin Portal, native and controlled routing, height and A → B → A with a fixed host build. Chromium and Playwright WebKit are the initial automated matrix. Test Safari devices, cross-site login and additional adapters separately. [Acceptance and compatibility](compatibility/README.md) · [Contribution and verification commands](../CONTRIBUTING.md)
