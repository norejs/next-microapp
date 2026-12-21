# MFrame

<img src="docs/brand/mframe.svg" width="56" height="56" alt="">

[简体中文](README.zh-CN.md)

MFrame is a React SDK for integrating independently deployed Web applications. Mount an existing URL with `<MFrame src="…" />`. The browser loads the child in an iframe, the host owns its page shell, and the child keeps its build, router and backend.

A native iframe is enough when an embedded page only needs to display. MFrame adds routing, state, messages, sizing and recovery when the embedded app needs to work with the host. A trusted same-origin React child can also opt into host-rendered Portal content. [Compare native iframe, Wujie, qiankun 3 and ESMApp](docs/comparison.md)

![MFrame architecture](docs/architecture.en.svg)

[Quickstart](docs/quickstart.md) · [Integration guide](docs/mframe.md) · [Deployment and troubleshooting](docs/deployment.md) · [Protocol](docs/iframe-spec.md) · [Illustrated architecture](docs/architecture.en.html) · [Changelog](CHANGELOG.md)

## Get started

```sh
npm install @norejs/mframe@0.1.0-beta.4
```

```tsx
import { MFrame } from '@norejs/mframe/react'

export function Catalog() {
  return (
    <MFrame
      title="Catalog"
      src="https://catalog.example.com/products"
      height={620}
    />
  )
}
```

Add the child SDK for connected mode, or configure native routing for a trusted same-origin child that already has a router. [Integration examples](docs/mframe.md)

## Try the showcase

From the repository root, run `npm run demo` after installing dependencies. The [quickstart](docs/quickstart.md#try-the-showcase) links to the routing, catalog and overlay demos.

## Compatibility

The acceptance suite covers React 19, React Router 7 Declarative, same-origin Portal and same-site cross-origin embedding in Chromium and Playwright WebKit. Validate cross-site identity, Safari devices, non-reference router adapters and production embedding policies in your deployment. [Compatibility and evidence](docs/compatibility/README.md)

[SDK API](packages/iframe-sdk/README.md) · [Requirements](docs/requirements.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE)
