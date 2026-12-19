# Minister Frame requirements

[简体中文](requirements.zh-CN.md)

Minister Frame embeds independently deployed Web apps in a host-owned workspace. The child maintains its build, data and routing. The host controls entry authorization, navigation and capabilities. The SDK handles message validation, request correlation, height measurement and per-instance cleanup.

| Requirement | Acceptance |
| --- | --- |
| **R01 Mount by URL** | Open an embeddable Web app in a React component using its existing URL. Removing the instance removes its frame and resources. |
| **R02 Instance lifecycle** | Observe load, connection, ready, failure and disposal. Two instances remain independent when one navigates, retries or unmounts. Stale responses are dropped. |
| **R03 Routing** | Delegate a prefix and preserve deep links, reload, repeated query keys and hash. Back and forward restore the expected child view. Ordinary navigation produces a single browser history step. |
| **R04 Height** | Measure growth and shrinkage within the host bounds. Keep iframe scrolling available beyond the maximum, and stop measurements on disposal. |
| **R05 Styles** | Normal iframe CSS stays in the child document. Trusted same-origin Portal can render into an instance Shadow Root. Verify scoped styles and theme variables in the selected components. |
| **R06 Overlays** | Use a host capability across origins or a configured same-origin Portal. Verify stacking, keyboard focus, Escape, focus return and cleanup. |
| **R07 Communication** | Deliver scoped events and correlated calls with timeout, abort and teardown. Concurrent responses reach only the originating instance. |
| **R08 Shared state** | Deliver a host-owned projection at connection and on updates. Keep revisions ordered, revoke keys for future reads, and refresh the projection on reconnect. |
| **R09 Recovery** | Show reusable instance failure and retry UI. The host remains navigable. Recover from a failed entry after the service returns. |
| **R10 Independent releases** | With one host build, launch the currently configured child version and verify A → B → A. Active instances can remain until replaced. |
| **R11 Authorization** | Gate host entry and capabilities. Reject messages outside the connection scope. Verify business authorization and session expiry independently. |
| **R12 Reference adapters** | Install from npm and mount via the React host. Demonstrate React Router Declarative, framework-independent messaging and independent application deployment. |

Form drafts, filters and cache remain application-owned. Shared state works for host context such as language, theme and tenant display. Actions that change host state use registered capabilities.

The automated matrix covers same-origin and same-site cross-origin scenarios in Chromium and Playwright WebKit. Real cross-site sessions, Safari devices, additional router adapters and production rollout need deployment-specific acceptance. Host-side SSR composition is covered by the separate [ESMApp](https://github.com/norejs/ESMApp) design. [Protocol](iframe-spec.md) · [Compatibility evidence](compatibility/README.md)
