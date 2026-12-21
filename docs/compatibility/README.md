# Compatibility and acceptance

[简体中文](README.zh-CN.md)

The tested baseline is React 19 and React Router 7 Declarative on Chromium and Playwright WebKit. Browser acceptance covers trusted same-origin embedding and same-site cross-origin embedding. Validate deployment-specific permissions, Safari devices, cross-site login and additional router adapters in the target environment.

Run `npm run demo` for the [unified showcase](http://127.0.0.1:4327/showcase) and `npm run test:acceptance` for its Chromium and WebKit suite. The suite uses local child origins so that it can verify both embedding modes without relying on an external demo. [Contributor commands](../../CONTRIBUTING.md)

## React cases

- **React Admin and MUI.** The cross-origin catalog uses SDK-controlled routes, shared theme state and a host metadata picker. The iframe owns its business API requests. Tests exercise edit, select, save, focus return and recovery after an entry failure.
- **Trusted same-origin Portal.** The full catalog tree and MUI overlays render into an instance Shadow Root. Tests verify CSS, relative asset URL resolution, child API routing, reload, deep links, history and cleanup.
- **Auto height.** The catalog grows and shrinks within configured bounds. A Tasks app adds and removes rows without an inner scrollbar while content fits. The iframe scrolls when it exceeds the maximum height.
- **Independent Web app.** The external React TodoMVC case uses its original URL. The repository checks add, complete and filter when the external site is reachable.
- **Release and session.** The acceptance host uses a test HttpOnly session and runs A → B → A against independent child builds. Browser tests check viewer/editor permissions, expiry and recovery.

## Same-origin native routing

The native catalog uses its own `BrowserRouter`. The host maps the internal regression route `/showcase/checks/native/catalog/*` to the iframe's `/frame/native/catalog/*` and retains the same iframe across menu switches. Automated cases verify push, replace, repeated query parameters, hash, direct URLs, reload and browser history. WebKit can expose `null` for the top-level state after an iframe push. Both tested browsers restored the old state when returning to the previous entry.

## Upstream issue review

The snapshot ranks Wujie and qiankun issues by comment count as an indicator of interest. It includes bugs, feature requests and discussions. Applying the findings to Minister requires checking the actual integration path. Native iframes preserve document-level style and URL rules. Portal, overlay geometry and browser history still have integration-specific limits.

[Wujie issue snapshot](wujie.md) · [qiankun issue snapshot](qiankun.md) · [Beta.2 report in Chinese](report.html) · [Detailed risk checks](focused-risks.md)

For maintainer test commands, see [Contributing](../../CONTRIBUTING.md). For setup, install the [published npm package](../integration.md).
