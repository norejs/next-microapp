# Minister Frame

Minister Frame embeds independently deployed web applications as components. It uses an iframe for the child application and an SDK for routing, sizing, communication, shared state, and host-rendered overlays. The host owns its navigation and can delegate a URL prefix to the child. The child keeps its build, backend, and native document.

**Version 0.1.0-beta.2** is the first public preview. The SDK client is framework-independent. React host components and a React Router 7 Declarative adapter are available as separate entry points.

![Minister Frame architecture](docs/architecture.svg)

[Illustrated architecture and integration](docs/architecture.html) (download to open offline) · [Protocol](docs/iframe-spec.md) · [Changelog](CHANGELOG.md)

## Install and embed

Install the verified `@norejs/next-microapp` tarball from [GitHub Releases](https://github.com/norejs/next-microapp/releases), or build it from source:

```sh
npm ci
npx playwright install chromium webkit
npm run pack:release
```

In a consuming project:

```sh
npm install /absolute/path/to/dist/norejs-next-microapp-0.1.0-beta.2.tgz
```

When the version is available on npm, use `npm install @norejs/next-microapp@0.1.0-beta.2`.

A React host can mount an existing app without any child SDK:

```tsx
import { MinisterApp } from '@norejs/next-microapp/react'

export function Catalog() {
  return (
    <MinisterApp
      mode="plain"
      title="Catalog"
      url="https://catalog.example.com/products"
      height={620}
    />
  )
}
```

Use connected mode when the child needs route synchronization, host actions, or shared state. See the [integration guide](docs/integration.md) for host and child setup and the [deployment guide](docs/deployment.md) for supported topology, session checks and rollback.

## Run the example

```sh
npm ci
npm run demo
```

Open http://127.0.0.1:4311/ and switch between cross-origin messages and same-origin Portal. Open a detail page, change the shared language, open a selector, or expand the records to check automatic sizing. The child listens on a separate local origin for the cross-origin path.

## Verification and support

- `npm test` runs protocol tests and browser acceptance in Chromium and Playwright WebKit.
- `npm run test:package` installs the npm tarball outside the workspace and checks exports, TypeScript declarations, and the client entry without React.
- `npm run pack:release` builds the acceptance host and child against the installed tarball, runs the browser acceptance, and writes the verified tarball and SHA-256 checksum into `dist/`.

Verified scope includes React 19, React Router 7 Declarative, same-origin trusted Portal and same-site cross-origin embedding in Chromium and Playwright WebKit. Safari devices, cross-site identity providers, React Router Data Mode, and Next.js router adapters have separate verification requirements. The host and child still own deployment and business authorization.

[SDK API](packages/iframe-sdk/README.md) · [Requirements](docs/requirements.md) · [Specification](docs/iframe-spec.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT License](LICENSE)

## Compatibility

See the [React compatibility suite and upstream issue review](docs/compatibility/README.md).

[ESMApp](https://github.com/norejs/ESMApp) is the separate full-stack SSR option for applications that adopt the fragment and ESM contract at build time.
