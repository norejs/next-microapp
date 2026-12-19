# @norejs/next-microapp

[简体中文](README.zh-CN.md)

Minister Frame embeds existing Web applications in iframes and provides optional routing, messages, state, capabilities, sizing and trusted same-origin Portal rendering.

```sh
npm install @norejs/next-microapp@0.1.0-beta.2
```

| Import | Purpose |
| --- | --- |
| `@norejs/next-microapp` | Framework-independent `connectMinister` client |
| `@norejs/next-microapp/react` | `MinisterApp`, `MinisterProvider`, `MinisterOutlet`, `MinisterWrap` and `useMinisterState` |
| `@norejs/next-microapp/router` | `MinisterRouter` and `createPathnameController` for React Router 7 Declarative |

## Host

```tsx
import { MinisterApp } from '@norejs/next-microapp/react'

<MinisterApp mode="plain" url="https://catalog.example.com/products" title="Catalog" />
```

Use `mode="connected"` to configure events, state, calls or height updates. Set `renderStatus` for application-specific retry UI and `onStatus` for connection status. Configure `nativeRouting` for a trusted same-origin iframe that keeps its own router.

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
