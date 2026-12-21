# MFrame quickstart

[简体中文](quickstart.zh-CN.md)

MFrame embeds an existing Web application in a React host. The child keeps its pages, router and deployment. Opt into host URL synchronization and communication when the application needs them.

## Install from npm

Install the beta in your React host. Use your application's React and React DOM.

```sh
npm install @norejs/mframe@0.1.0-beta.4
```

## Embed a page

```tsx
import { MFrame } from '@norejs/mframe/react'

export function CatalogWorkspace() {
  return <MFrame src="/admin/catalog/" title="Catalog" height={600} />
}
```

Point `src` at a browser-accessible entry that allows embedding. Omitting `routing` keeps navigation inside the iframe. For a trusted same-origin child, add `routing={{ base: '/catalog', fallback: '/products' }}` to synchronize the host address bar. A host URL of `/catalog/products/42` then maps to `/admin/catalog/products/42` inside the iframe. For cross-origin route synchronization, integrate the child SDK and use controlled routing. [Routing and communication](mframe.md)

## Try the showcase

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

[Integration guide](mframe.md) · [Compare approaches](comparison.md) · [Deployment and troubleshooting](deployment.md)
