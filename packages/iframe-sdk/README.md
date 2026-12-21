# MFrame SDK

[简体中文](README.zh-CN.md)

MFrame embeds existing Web applications in iframes and provides optional routing, messages, state, capabilities, sizing and trusted same-origin Portal rendering.

```sh
npm install @norejs/mframe@0.1.0-beta.4
```

| Import | Purpose |
| --- | --- |
| `@norejs/mframe` | Framework-independent `connectMFrame` client |
| `@norejs/mframe/react` | `MFrame`, host and child providers, Portal components and hooks |
| `@norejs/mframe/router` | `MFrameRouterProvider`, `MFrameChildRouter` and the React Router 7 Declarative adapters |

## Host

```tsx
import { MFrame } from '@norejs/mframe/react'

<MFrame src="https://catalog.example.com/products" title="Catalog" />
```

Add `routing={{ base: '/catalog', fallback: '/products' }}` to synchronize native routes for a trusted same-origin iframe. Use `MFrameProvider` for shared state and `MFrameChildProvider` at the React child entry. Existing integrations can continue passing `url` to `MFrame`. [MFrame guide](https://github.com/norejs/mframe/blob/main/docs/mframe.md)

## Child

```js
import { connectMFrame } from '@norejs/mframe'

const client = connectMFrame({ hostOrigin: 'https://admin.example.com' })
const unsubscribe = client.on('admin.ack', console.log)

// Call from the save handler after the connected SDK is ready.
function notifySaved(id) {
  client.emit('catalog.saved', { id })
}

function dispose() {
  unsubscribe()
  client.dispose()
}
```

Use `client.invoke()` for an allowed host capability. Use `getSnapshot/subscribe` or `useMFrameState` for shared state. `client.observeHeight(contentRoot)` reports an intrinsic content size. A trusted same-origin app can use `MFrameWrap` with a host-declared outlet. Use the instance container for nested overlays. `client.urls.asset()` and `client.urls.api()` resolve against the child resource bases.

[Integration guide](https://github.com/norejs/mframe/blob/main/docs/integration.md) · [Protocol](https://github.com/norejs/mframe/blob/main/docs/iframe-spec.md) · [Deployment](https://github.com/norejs/mframe/blob/main/docs/deployment.md)
