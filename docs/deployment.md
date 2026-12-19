# Deployment and rollback

[简体中文](deployment.zh-CN.md)

## Entry and versions

- Deploy the child as an independent Web application. Configure its public HTML entry and deep links in the host. Retain assets referenced during the rollback window.
- In plain mode, `loaded` reports the browser's iframe load event. In connected mode, the SDK handshake establishes readiness and provides a retry path. Business loading and authorization remain application concerns.
- Registration changes apply to newly mounted instances and retries. Change the instance key to replace an active frame immediately.
- Report the child build as `appVersion`. The SDK negotiates protocol compatibility separately. Configure entry caching for the rollout and cache content-addressed assets as immutable.

## Embedding and authorization

The host's CSP `frame-src` allows the configured child origin. The child's `frame-ancestors` allows the intended host. Use HTTPS and make entry registration, shared state and callable host capabilities depend on the current session. The business API must continue to authorize each operation. [CSP frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) · [iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe)

`MinisterApp` accepts `allow`, `sandbox` and `referrerPolicy`. Choose sandbox permissions for the child workload. Connected mode requires the expected non-opaque origin. Enable Portal only for trusted same-origin applications. When style CSP requires a nonce, pass it to `MinisterOutlet` and configure the component library's own style injection.

## Deployment acceptance

1. Verify that a signed-out user cannot mount a protected entry or call its API directly.
2. Test read and write roles, expiry, capability denial, sign-out cleanup and sign-in again.
3. Exercise deep links, reload, retry and A → B → A against one host build.
4. Record target browsers, public origins, site relationship and session policy. Verify real cross-site IdP behavior and mobile browsers in that environment.

The reference tests use same-site loopback origins, real HTTP, a test HttpOnly session, viewer/editor authorization and independent builds. Use the deployment's actual identity provider in production. [Integration guide](integration.md) · [Compatibility evidence](compatibility/README.md)
