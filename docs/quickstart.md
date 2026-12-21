# Minister Frame quickstart

[简体中文](quickstart.zh-CN.md)

Minister Frame embeds an existing Web application in a React host. The child keeps its pages, router and deployment. Opt into host URL synchronization and communication when the application needs them.

## Install from npm

The current npm release is `0.1.0-beta.2`. Its React host component is `MinisterApp`. Use your application's React and React DOM.

```sh
npm install @norejs/next-microapp@0.1.0-beta.2
```

```tsx
import { MinisterApp } from '@norejs/next-microapp/react'

export function CatalogWorkspace() {
  return <MinisterApp mode="plain" url="/admin/catalog/" title="Catalog" height={600} />
}
```

Point `url` at a browser-accessible entry that allows embedding. The child can run as it is, with navigation handled in the iframe. [Published release integration guide](integration.md)

## Try the current `MicroApp` API

`MicroApp` and the new host navigation adapter are available in the current source as a release preview.

```tsx
import { MicroApp } from '@norejs/next-microapp/react'

export function CatalogWorkspace() {
  return <MicroApp src="/admin/catalog/" title="Catalog" height={600} />
}
```

Omitting `routing` keeps navigation inside the iframe. To synchronize the host address bar, add `routing={{ base: '/catalog', fallback: '/products' }}`. A host URL of `/catalog/products/42` then maps to `/admin/catalog/products/42` inside the iframe.

Run the preview from the repository root. If dependencies are installed, use the second command.

```sh
npm ci
npm run demo
```

Open the [unified showcase](http://127.0.0.1:4327/showcase) to start in the full catalog application. Switch examples from the sidebar and open **SDK usage** in the header for the host and child code. The site uses shadcn/ui. Run `npm run test:acceptance` for the same build and browser checks used by CI.

| Demo | What to try |
| --- | --- |
| [Native and controlled routing](http://127.0.0.1:4327/showcase/routing/products/2?tag=one&tag=two#stock) | Click the host's **Catalog list** to check that the address and list agree. Switch to **Controlled** and check that a workspace-level draft survives a route change |
| [React Router workspaces](http://127.0.0.1:4327/showcase/router/catalog/products/2?tag=one&tag=two#stock) | Switch between the catalog and reports via the host menu, then go back and forward |
| [React Admin catalog](http://127.0.0.1:4327/showcase/catalog/products/1) | Edit a product, select shared metadata, save, and check overlays and history |
| [Overlay modes](http://127.0.0.1:4327/showcase/overlay) | Compare an iframe dialog, host-wide dialog and right-side drawer. Try the selector and press Escape to check focus restoration |

The [detailed guide to the current API](micro-app.md) covers host navigation, shared state, communication, height and overlays.
