# Minister Frame

[简体中文](README.zh-CN.md)

Embed independently deployed Web applications in an iframe. The host keeps its page shell and browser navigation. The child keeps its existing document, build and backend. Opt into route delegation, events, shared state, host capabilities and automatic height through the SDK.

![Minister Frame architecture](docs/architecture.en.svg)

[Quickstart](docs/quickstart.md) · [MicroApp guide](docs/micro-app.md) · [Published release integration](docs/integration.md) · [Protocol](docs/iframe-spec.md) · [Illustrated architecture](docs/architecture.en.html) · [Changelog](CHANGELOG.md)

## Install from npm

```sh
npm install @norejs/next-microapp@0.1.0-beta.2
```

Use `@norejs/next-microapp/react` in a React host. A plain iframe can load any URL that permits embedding, with no SDK setup in the child.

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

Use connected mode for SDK communication across origins. Trusted same-origin applications can use native iframe route observation and opt into React Portal rendering in a host outlet. [Integration examples](docs/integration.md) · [Deployment and permissions](docs/deployment.md)

## Try the current MicroApp preview

From the repository root, run `npm run demo` after installing dependencies. The [quickstart](docs/quickstart.md#try-the-current-microapp-api) links to the native, controlled and React Router demos. The [MicroApp guide](docs/micro-app.md) describes the API implemented in the current source.

## Compatibility

The verified preview covers React 19, React Router 7 Declarative, same-origin Portal and same-site cross-origin embedding in Chromium and Playwright WebKit. Validate cross-site identity, Safari devices, non-reference router adapters and production embedding policies in your deployment. [Compatibility and evidence](docs/compatibility/README.md)

[SDK API](packages/iframe-sdk/README.md) · [Requirements](docs/requirements.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)

[ESMApp](https://github.com/norejs/ESMApp) provides a separate application contract for full-stack SSR workspaces.
