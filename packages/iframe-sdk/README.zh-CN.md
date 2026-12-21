# @norejs/next-microapp

[English](README.md)

Minister 的 iframe SDK。基础客户端入口无需 React。`/react` 提供宿主与 Portal 组件。`/router` 是 React Router 7 Declarative 适配器。从 npm 安装 `npm install @norejs/next-microapp@0.1.0-beta.3`。

## 宿主接入

仅挂载应用 URL 时，可使用 `<MicroApp src={url} />`。需要同步可信同源 iframe 的原生路由时，传入 `routing={{ base: '/catalog', fallback: '/products' }}`。以下示例适用于使用 `MinisterApp` 的现有接入。[MicroApp 详细接入](https://github.com/norejs/next-microapp/blob/main/docs/micro-app.zh-CN.md)

```jsx
<MinisterProvider>
  <MinisterOutlet name="overlay" css={overlayCSS} />
  <MinisterApp
    key={app.id}
    appId={app.id}
    title={app.title}
    url={app.initialUrl}
    path={childPath}
    routeEpoch={hostRouteEpoch}
    onNavigate={commitHostRoute}
    height="auto"
    sharedState={{ locale }}
    portal={app.allowSameOriginPortal}
    capabilities={{
      "metadata.pick": (input, { signal }) => openPicker(input, signal),
    }}
    events={{
      "catalog.saved": (value, { emit }) => emit("admin.ack", value),
    }}
    renderStatus={(status, retry) => status.phase === "failed"
      ? <button onClick={retry}>重试</button> : null}
  />
</MinisterProvider>
```

`url` 用于首次加载和重试，受控的 `path` 用于挂载后的路由同步。宿主需要让当前实例立即切到新入口时，更换 React key。默认连接超时有界，`onStatus` 可订阅状态与错误，`onClient` 可取得向当前实例主动发事件的句柄。业务可单发应用就绪事件。

`createPathnameController().delegate({ base, fallback })` 提供路径前缀映射和历史提交。受控模式下将 `delegate.childPath(view)`、`view.epoch` 和 `delegate.onNavigate` 交给 `MinisterApp`。并存的多个实例由宿主选择其中哪个控制顶层路由。

同源子应用也可以保留原生路由。宿主配置子应用基址和挂载前缀，`MinisterApp` 会用宿主深链计算初始 iframe 地址，并在子应用导航后替换顶层地址。`nativeRouting` 默认使用 plain 模式，子应用无需接入 SDK。保留同一个 iframe 实例可继续回放它的历史。`nativeRouting` 与受控路由属性二选一。

```jsx
<MinisterApp url="/apps/catalog" nativeRouting={{ base: '/catalog', fallback: '/products' }} />
```

## 子应用接入

```js
const client = connectMinister({
  hostOrigin: "https://admin.example.com",
  appVersion: APP_VERSION,
  urls: { hostBase: "/catalog", assetBase: "/media/catalog/", apiBase: "/api/" },
})

client.observeHeight(workspaceRoot)
const stop = client.on("admin.ack", updateNotice)
client.emit("catalog.saved", { id: product.id })
const result = await client.invoke("metadata.pick", { selected: "standard" })

// 拆除应用入口时，dispose 会清理连接、测量、请求与订阅。
```

自动高度需要宿主使用 `height="auto"`，并按工作区设置 `minHeight`、`maxHeight`。子应用观察随文档流变化的内容根，包含边框和内边距。若根节点高度依赖 iframe 视口（例如 `min-height: 100vh`），请改用内容布局或固定高度。超出上限时由子文档提供滚动；子应用需要保留相应的 overflow 策略。原生 URL 模式使用宿主设定的高度。

客户端连接后可通过 `getSnapshot()` 和 `subscribe()` 读取投影。在 React 中使用 `useMinisterState(client)` 订阅。连接状态与共享键是否存在可分别判断，宿主维护共享值。数据、事件及请求结果用可传输值；共享状态采用 JSON 值。

业务页可继续使用 React Router 的 `Link`、`useNavigate` 和 `Navigate`。在应用入口将 `MinisterRouter` 与客户端权威路径绑定。`urls.hostBase` 对应宿主挂载前缀，`MinisterRouter` 使用它生成可分享的链接。自定义映射可通过 `permalink` 属性覆盖。`documentBase` 描述子文档的路由前缀。Data Mode、Next.js Router 和其他适配器分别验收。

`client.urls.asset('./product.png')` 解析 Portal 中的图片或下载地址，`fetch(client.urls.api('catalog/42'))` 使用子应用的接口基址。两种基址默认为子应用源的根目录，可以配置为子应用路径或独立 HTTP(S) 目录。 [商品案例](../../experiments/compatibility/catalog.jsx)

同源且宿主显式启用 `portal` 时，子应用可使用独立的 Outlet 容器。嵌套 Dialog、Select 使用函数子节点提供的容器。独立打开应用时可提供本地 fallback。

```jsx
<MinisterWrap outlet="overlay" fallback={<LocalProductDialog />}>
  {container => <ProductDialog portalContainer={container} />}
</MinisterWrap>
```

Shadow Root 加载 Outlet 指定样式。同源 Portal 面向受信任的应用。跨源子应用以宿主能力调用渲染共享界面。

[技术规范](../../docs/iframe-spec.md) · [案例与浏览器验收](../../experiments/iframe-render/README.md)
