# MFrame deployment and troubleshooting

[简体中文](deployment.zh-CN.md)

## Entry and versions

- Deploy the child as an independent Web application. Configure its public HTML entry and deep links in the host. Retain assets referenced during the rollback window.
- In plain mode, `loaded` reports the browser's iframe load event. In connected mode, the SDK handshake establishes readiness and provides a retry path. Business loading and authorization remain application concerns.
- With the `src` API, changing `src` remounts the frame. To keep active workspaces on their current version during a rollout, hold each instance's chosen entry until it closes or the host deliberately switches versions. With the advanced `url` API, mount and retry resolve the entry, and changing the React key replaces the active frame.
- Report the child build as `appVersion`. The SDK negotiates protocol compatibility separately. Configure entry caching for the rollout and cache content-addressed assets as immutable.

## Embedding and authorization

The host's CSP `frame-src` allows the configured child origin. The child's `frame-ancestors` allows the intended host. Review any `X-Frame-Options` on the child response. Use HTTPS and base entry access, shared state and callable host capabilities on the current session. The business API authorizes each operation independently. [CSP frame-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src) · [CSP frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) · [X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options)

`MFrame` accepts `allow`, `sandbox` and `referrerPolicy`. Choose sandbox permissions for the child workload. Connected mode requires the expected non-opaque origin. Enable Portal only for trusted same-origin applications. When style CSP requires a nonce, pass it to `MFrameOutlet` and configure the component library's own style injection.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Blank frame, or `loaded` with no usable app | Open the child URL directly. In browser tools, check the frame's document response, redirect destination and embedding policies. `loaded` records the browser event. |
| `START_TIMEOUT` | Check that the child loads and initializes `MFrameChildProvider` or `connectMFrame`. Verify the public child origin, the child's configured `hostOrigin`, and where sign-in redirects end. |
| `ready` but the feature is still loading | Inspect the child's own data and permissions. `ready` records the SDK handshake. The application can emit a separate readiness event. |
| Host URL changes but the child view stays put | Check `routing.base` and `src`. Use `useMFrameNavigate` with the browser port, `MFrameRouterProvider` with React Router Declarative, or a custom navigation port. The default port observes browser traversal and hash changes. Host calls directly to `history.pushState` or `replaceState` need to be published through a port. |
| Native routing fails on another origin | Keep navigation inside the iframe, or configure `mode: 'controlled'` and use the child SDK when the host needs to own the URL. |
| The frame keeps growing or adds an inner scrollbar | Measure a root sized by its content. Avoid viewport-relative minimum heights on the measured root. Content above `maxHeight` scrolls in the iframe. |
| A dialog stays inside the iframe | For trusted same-origin React, connect `portal`, `MFrameOutlet` and `MFrameWrap`. For cross-origin, use a host capability if the host should display its own dialog. |

## Deployment acceptance

1. Verify that a signed-out user cannot mount a protected entry or call its API directly.
2. Test read and write roles, expiry, capability denial, sign-out cleanup and sign-in again.
3. Exercise deep links, reload, retry and A → B → A against one host build.
4. Record target browsers, public origins, site relationship and session policy. Verify real cross-site IdP behavior and mobile browsers in that environment.

The reference tests use same-site loopback origins, real HTTP, a test HttpOnly session, viewer/editor authorization and independent builds. Use the deployment's actual identity provider in production. [Integration guide](integration.md) · [Compatibility evidence](compatibility/README.md)
