# 主从应用接入

## 依赖

从 release tarball 安装 `@norejs/next-microapp`。React 消费者同时安装项目所需的 React 与 React DOM；使用路由适配器时安装 React Router 7。核心 `connectMinister` 可独立使用。

```sh
npm install /path/to/norejs-next-microapp-0.1.0-beta.1.tgz
```

## 宿主

普通嵌入从 `<MinisterApp mode="plain" url={entry} />` 开始。需要路由同步、自动高度、共享状态或能力时使用 connected 模式。下面把 `/catalog` 下的路径交给 Catalog。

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
const client = connectMinister({ hostOrigin: 'https://admin.example.com' })
const initialPath = location.pathname + location.search + location.hash

function Child() {
  const snapshot = useMinisterState(client)
  useEffect(() => client.observeHeight(root), [])

  return (
    <MinisterRouter client={client}
      route={{ path: snapshot.route ?? initialPath, revision: snapshot.routeRevision }}
      permalink={path => 'https://admin.example.com/catalog' + path}>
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

## 弹层和样式

工作区自身使用 iframe 文档的样式。跨源弹层优先让宿主注册能力并渲染。需要将受信任同源子应用的 React 界面渲染到宿主时，宿主开启 `portal` 并注册 `MinisterOutlet`，子应用使用 `MinisterWrap`。Dialog 与内部 Select 的 Portal 都使用 Wrap 提供的目标，样式随 Outlet 声明加载。

完整的宿主、子应用与浏览器验收见 [运行案例](../experiments/iframe-render/README.md)。协议与支持边界见 [技术规范](iframe-spec.md)。
