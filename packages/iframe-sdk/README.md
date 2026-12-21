# @norejs/next-microapp

[简体中文](README.zh-CN.md)

Minister Frame embeds existing Web applications in iframes and provides optional routing, messages, state, capabilities, sizing and trusted same-origin Portal rendering.

```sh
npm install @norejs/next-microapp@0.1.0-beta.3
```

| Import | Purpose |
| --- | --- |
| `@norejs/next-microapp` | Framework-independent `connectMinister` client |
| `@norejs/next-microapp/react` | `MicroApp`, host and child providers, Portal components and hooks |
| `@norejs/next-microapp/router` | `MinisterRouterProvider`, `MinisterChildRouter` and the React Router 7 Declarative adapters |

## Host

```tsx
import { MicroApp } from '@norejs/next-microapp/react'

<MicroApp src="https://catalog.example.com/products" title="Catalog" />
```

Add `routing={{ base: '/catalog', fallback: '/products' }}` to synchronize native routes for a trusted same-origin iframe. Use `MinisterProvider` for shared state and `MinisterChildProvider` at the React child entry. Existing integrations can continue using `MinisterApp`. [MicroApp guide](https://github.com/norejs/next-microapp/blob/main/docs/micro-app.md)

## Child

```js
import { connectMinister } from '@norejs/next-microapp'

const client = connectMinister({ hostOrigin: 'https://admin.example.com' })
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

Use `client.invoke()` for an allowed host capability. Use `getSnapshot/subscribe` or `useMinisterState` for shared state. `client.observeHeight(contentRoot)` reports an intrinsic content size. A trusted same-origin app can use `MinisterWrap` with a host-declared outlet. Use the instance container for nested overlays. `client.urls.asset()` and `client.urls.api()` resolve against the child resource bases.

[Integration guide](https://github.com/norejs/next-microapp/blob/main/docs/integration.md) · [Protocol](https://github.com/norejs/next-microapp/blob/main/docs/iframe-spec.md) · [Deployment](https://github.com/norejs/next-microapp/blob/main/docs/deployment.md)
