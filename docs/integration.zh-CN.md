# Minister Frame 主从应用接入

[English](integration.md)

本文使用 `MinisterApp`。从 `0.1.0-beta.3` 开始也可以使用 `MicroApp`，用法和演示入口见[快速开始](quickstart.zh-CN.md)和[详细接入](micro-app.zh-CN.md)。

## 依赖

从 npm 安装。React 消费者安装自己的 React 与 React DOM，使用路由适配器时安装 React Router 7。核心 `connectMinister` 可独立使用。

```sh
npm install @norejs/next-microapp@0.1.0-beta.3
```

## 宿主

按子应用的公开入口选择接入方式。同源要求协议、主机名和端口一致。

| 场景 | 接入方式 |
| --- | --- |
| 可信同源应用 | 使用 iframe。宿主可以显式开启 `nativeRouting` 来同步原生路由，或开启 `portal` 并配合子应用的 `MinisterWrap` 将 React 界面渲染到宿主。 |
| 跨源应用 | 用应用原 URL 和 `<MinisterApp mode="plain" url={entry} />` 挂载可见 iframe。页面、路由和弹层默认在 iframe 内运行。 |
| 跨源应用需要协作 | 保持 iframe 可见，双方接入 `connected` 模式。通过消息显式开放所需的受控路由、自动高度、共享状态或宿主能力。 |

同源应用具备浏览器授予的同源访问权限。只为可信第一方应用启用同源集成。跨源挂载仍由子应用的嵌入策略决定是否允许。

### 同源原生路由

```jsx
<MinisterApp
  url="/apps/catalog"
  title="Catalog"
  nativeRouting={{ base: '/catalog', fallback: '/products' }}
/>
```

`url` 是同源子应用的路由基址。`base` 是宿主挂载前缀。宿主需让 `/catalog/*` 返回宿主入口，子应用需让 `/apps/catalog/*` 返回自身入口。直接打开 `/catalog/products/42?tab=stock#details` 时，SDK 以 `/apps/catalog/products/42?tab=stock#details` 启动 iframe。子应用可继续使用自己的 `BrowserRouter` 和部署基址。`nativeRouting` 默认使用 plain 模式，子应用无需连接 SDK。

子应用先执行原生导航，SDK 观察完成后的路径，再用顶层 `replaceState` 同步地址。使用宿主路由器时，可传入 `replace(hostPath)`，由路由器执行替换。`onChange(childPath, hostPath)` 可用于记录最后访问的子路由。菜单切换时保留同一个 `MinisterApp` 实例，可以继续回放 iframe 历史。保留多个实例时，可以为隐藏实例传入 `active: false`，停止它写入顶层地址。

顶层的 `history.state` 按浏览器当前条目保留。WebKit 实测在 iframe 创建新条目后可能返回 `null`。新标签页链接遵循子应用原有行为，顶层地址可作为宿主工作区链接分享。 [商品验收](compatibility/README.zh-CN.md#同源-iframe-原生路由验证)

### SDK 受控路由

下面把 `/catalog` 下的路径交给 Catalog。受控路由使用 `path`、`routeEpoch` 和 `onNavigate`，与 `nativeRouting` 二选一。

```tsx
import { useSyncExternalStore } from 'react'
import { MinisterApp } from '@norejs/next-microapp/react'
import { createPathnameController } from '@norejs/next-microapp/router'

// 在宿主浏览器入口初始化一次。
const routes = createPathnameController(window)
const catalog = routes.delegate({ base: '/catalog', fallback: '/products' })

export function Catalog({ locale }: { locale: string }) {
  const view = useSyncExternalStore(routes.subscribe, routes.getSnapshot)
  const path = catalog.childPath(view)
  if (path === null) return null

  return (
    <MinisterApp
      appId="catalog"
      mode="connected"
      title="商品目录"
      url={new URL(path, 'https://catalog.example.com').href}
      path={path}
      routeEpoch={view.epoch}
      onNavigate={catalog.onNavigate}
      height="auto"
      sharedState={{ locale }}
      renderStatus={(status, retry) =>
        status.phase === 'failed' ? <button onClick={retry}>重试</button> : null
      }
    />
  )
}
```

宿主已有路由器时，可用受控 `path`、`routeEpoch` 和 `onNavigate` 接自己的路由层。一个顶层路径作者负责当前委托前缀。宿主应从当前 URL 生成初始 iframe URL，以支持直接打开和刷新。

## 子应用

在子应用浏览器入口创建连接，将连接放进业务应用自己的 Context 或组件。下面的页面链接仍使用 React Router。

```tsx
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Link, Route, Routes } from 'react-router'
import { connectMinister } from '@norejs/next-microapp'
import { useMinisterState } from '@norejs/next-microapp/react'
import { MinisterRouter } from '@norejs/next-microapp/router'

const root = document.getElementById('root')!
const client = connectMinister({
  hostOrigin: 'https://admin.example.com',
  urls: { hostBase: '/catalog', assetBase: '/media/catalog/', apiBase: '/api/' },
})
const initialPath = location.pathname + location.search + location.hash

function Child() {
  const snapshot = useMinisterState(client)
  useEffect(() => client.observeHeight(root), [])

  return (
    <MinisterRouter client={client}
      route={{ path: snapshot.route ?? initialPath, revision: snapshot.routeRevision }}>
      <p>{String(snapshot.state.locale ?? 'zh-CN')}</p>
      <Routes>
        <Route path="/products" element={<Link to="/products/42">打开详情</Link>} />
        <Route path="/products/42" element={<Link to="/products">返回列表</Link>} />
      </Routes>
    </MinisterRouter>
  )
}

createRoot(root).render(<Child />)
```

宿主注册能力后，子应用使用 `client.invoke(name, input)` 调用，共享状态通过 Hook 订阅，通知通过 `emit/on` 收发。只在嵌入时存在的能力应配置独立运行时的本地行为。卸载自定义应用根时调用 `client.dispose()`。SDK 还会处理非持久化的页面离开。

`urls.hostBase` 与宿主注册的路径前缀一致。`MinisterRouter` 使用它为 `Link` 生成可在新标签页直接打开的宿主链接。列表里的 `Link to="42"` 由 React Router 按子路由解析，SDK 保留 query 和 hash。`documentBase` 仍用于同步 iframe 自己的路径。需要自定义路径映射时，可以传入 `MinisterRouter.permalink` 覆盖默认逻辑。

Portal 中的原生 `href` 和 `src` 以节点所在的宿主文档为基准。接口返回相对资源路径时，用 `client.urls.asset(record.thumbnail)` 生成地址。API 请求可以写为 `fetch(client.urls.api('catalog/42'), options)`，请求仍由子应用发起。两个基址都接受 HTTP(S) 目录，也可以写成相对于子应用 origin 的路径。默认使用子应用 origin 的根目录。传给解析器的路径遵循浏览器 URL 规则，例如 `./42` 相对于配置的目录，`/42` 相对于该目录所在的 origin。请求选项与跨域策略继续遵循浏览器规则。 [商品验收](compatibility/README.zh-CN.md#react-验收案例)

## 弹层和样式

工作区自身使用 iframe 文档的样式。跨源弹层优先让宿主注册能力并渲染。需要将受信任同源子应用的 React 界面渲染到宿主时，宿主开启 `portal` 并注册 `MinisterOutlet`，子应用使用 `MinisterWrap`。Dialog 与内部 Select 的 Portal 都使用 Wrap 提供的目标，样式随 Outlet 声明加载。

用实例级样式隔离时，宿主声明通用 Outlet 并允许可信同源应用使用 Portal。

```jsx
<MinisterProvider>
  <MinisterOutlet name="overlay" isolateInstances />
  <MinisterApp appId="catalog" url={catalogUrl} portal />
</MinisterProvider>
```

子应用使用同一 React 树中的组件、状态和事件。

```jsx
<MinisterWrap outlet="overlay">
  {container => <ProductDialog container={container} onConfirm={deleteProduct} />}
</MinisterWrap>
```

`container` 是宿主文档里当前实例的挂载节点。组件库如果还会将弹层传送到 `document.body`，应向它传入该容器。开启 `isolateInstances` 后，各实例使用独立的 Shadow Root。组件的样式需随 Portal 内容渲染或注入该实例的 Root。Outlet 的 `css` 位于外层，不会进入实例级 Root。商品删除案例将弹窗样式随 Portal 一起渲染，并从子应用主题读取配色。

跨源 iframe 受浏览器同源策略限制，不能把真实 DOM 或 React Portal 直接挂入宿主。跨源部署的商品案例把同一确认框留在工作区内部。Shadow DOM 用于隔离选择器，Portal 模式要求宿主信任子应用。

### 将整个 React 工作区渲染到宿主

商品示例在宿主工作区放置 `<MinisterOutlet name="workspace" isolateInstances />`，为对应的同源 `MinisterApp` 启用 `portal`，将 iframe 隐藏并保留连接。子应用入口用 `MinisterWrap` 挂载整个页面。应用的 React Context、数据请求与路由桥接仍从子应用启动。

商品应用把 MUI 浮层挂载点放在同一个实例 Shadow Root 内，页面和浮层共用一个作用域。Emotion 以该 Shadow Root 为缓存容器。应用入口为 MUI Modal、Dialog、Drawer、Menu、Popover 和 Popper 设置容器，并为响应式查询提供宿主的 `matchMedia`。当前样例实测 Dialog、Select 和 Drawer；其他使用方式需要各自验证。第三方库如果自行向执行 iframe 的 `document.body` 挂 DOM，仍需要库级适配。

完整的宿主、子应用与浏览器验收见 [运行案例](../experiments/iframe-render/README.md)。协议与支持边界见 [技术规范](iframe-spec.zh-CN.md)。
