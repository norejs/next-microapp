# MicroApp 接入指南

[English](micro-app.md) · [快速开始](quickstart.zh-CN.md)

本指南对应当前源码的 `MicroApp` API。使用 npm 的 `0.1.0-beta.2` 时，请参考该版本的 [MinisterApp 接入指南](integration.zh-CN.md)。接入前先确认 iframe 的入口 URL 可以打开并允许宿主嵌入。部署子应用的方式沿用原有流程。 [部署与嵌入策略](deployment.zh-CN.md)

## 选择路由行为

| `MicroApp` 配置 | 子应用怎么接 | 地址变化 |
| --- | --- | --- |
| 省略 `routing` | 原样运行 | 子应用继续在 iframe 内独立导航 |
| `routing={{ base: '/catalog' }}` | 保留原有路由器；要求宿主和子应用可信同源 | 子应用跳转后同步顶层地址，宿主主动导航时可能重载子文档 |
| `routing={{ base: '/catalog', mode: 'controlled' }}` | React Router 子应用在入口用 `MinisterChildRouter` | 宿主提交导航，子应用按投影更新并保留 iframe 文档。可用于已连接的跨源应用 |

启用路由同步时，`src` 使用无 query、hash 的子应用目录，如 `/admin/catalog/`。 `routing.base` 是宿主完整挂载前缀，`fallback` 是恰好访问该前缀时使用的子路由，缺省为 `/`。例如宿主 `/catalog/products/42?tab=stock#inventory` 对应 iframe `/admin/catalog/products/42?tab=stock#inventory`。两个服务都需要支持各自的深链和刷新。

同一个 `src` 可以挂在不同宿主前缀，例如 `/a/catalog` 和 `/b/catalog`。可把宿主匹配出的前缀作为 `routing.base`。每个 iframe 有自己的连接和子路由，工作区共用宿主导航端口。保留多个同前缀实例时，把非活动实例设为 `active={false}`。 [路由模型和历史语义](host-sdk-spec.zh-CN.md#4-路由模型)

## 接入宿主导航

简单宿主直接使用默认浏览器端口。宿主菜单通过 `useMinisterNavigate()` 改地址，端口会通知当前工作区。

```tsx
import { MicroApp, useMinisterNavigate } from '@norejs/next-microapp/react'

export function CatalogShell() {
  const navigate = useMinisterNavigate()
  return <>
    <button onClick={() => navigate({ action: 'push', path: '/catalog/products' })}>
      商品列表
    </button>
    <MicroApp src="/admin/catalog/" title="商品管理" height={600}
      routing={{ base: '/catalog', fallback: '/products' }} />
  </>
}
```

已有 React Router 7 `BrowserRouter` 的宿主，在外壳包一次 `MinisterRouterProvider`。已有的 `Link`、`useNavigate` 仍可使用。宿主设置了 `basename` 时，`routing.base` 要包含它。

```tsx
import { BrowserRouter, Link, Route, Routes } from 'react-router'
import { MicroApp } from '@norejs/next-microapp/react'
import { MinisterRouterProvider } from '@norejs/next-microapp/router'

export function Admin() {
  return <BrowserRouter basename="/admin">
    <MinisterRouterProvider sharedState={{ locale: 'zh-CN', theme: 'light' }}>
      <Link to="/catalog/products">商品列表</Link>
      <Routes>
        <Route path="/catalog/*" element={
          <MicroApp src="/apps/catalog/" title="商品管理" height={600}
            routing={{ base: '/admin/catalog', fallback: '/products', mode: 'controlled' }}
            events={{ saved: payload => console.info('商品已保存', payload) }}
            capabilities={{ 'admin.locale': () => 'zh-CN' }}
          />
        } />
      </Routes>
    </MinisterRouterProvider>
  </BrowserRouter>
}
```

其他宿主路由通过 `MinisterProvider navigation={port}` 接入一次。端口提供 `getSnapshot()`、`subscribe()` 与 `navigate()`，同时交付宿主已提交的地址。现有适配已验证 React Router 7 Declarative `BrowserRouter`。Next.js、React Router Data Mode 和异步接受子应用导航的端口仍需单独验证。 [导航端口契约](host-sdk-spec.zh-CN.md#2-公开入口与内部边界)

## 接入子应用状态、事件和能力

同源原生模式只做路由同步时，保留子应用现有的 `BrowserRouter` 即可。需要共享状态、通讯或自动高度时，在 React 子应用入口加一次 `MinisterChildProvider`。跨源时传可信配置中的宿主 origin，如 `hostOrigin="https://admin.example.com"`。

下面接续上面的受控商品应用。业务保存成功后调用传入的 `onSaved`，页面链接继续使用 React Router。宿主的 `events.saved` 会收到商品 ID。需要等待宿主返回值时用 `invoke()`，例如调用上面声明的 `admin.locale`。

```tsx
import { useRef } from 'react'
import {
  MinisterChildProvider, useMinisterActions, useMinisterSharedState,
} from '@norejs/next-microapp/react'
import { MinisterChildRouter } from '@norejs/next-microapp/router'
import { CatalogRoutes } from './catalog-routes'

export function Entry() {
  const contentRef = useRef<HTMLElement>(null)
  return <MinisterChildProvider contentRef={contentRef}>
    <main ref={contentRef}>
      <MinisterChildRouter documentBase="/apps/catalog" fallback={<p>正在连接工作区</p>}>
        <Catalog />
      </MinisterChildRouter>
    </main>
  </MinisterChildProvider>
}

function Catalog() {
  const { locale, theme } = useMinisterSharedState()
  const { emit } = useMinisterActions()
  return <CatalogRoutes
    locale={typeof locale === 'string' ? locale : 'zh-CN'}
    theme={theme === 'dark' ? 'dark' : 'light'}
    onSaved={(id: string) => emit('saved', { id })}
  />
}
```

每个 `MicroApp` 收到最近 Provider 的完整 `sharedState` JSON 快照。给某个工作区单独设置数据时，用嵌套 Provider。嵌套 Provider 可沿用外层导航。传入空对象会清空已共享的数据并保留连接。工作区只应接收适合公开给它的数据。

## 高度、弹层和失败处理

| 需求 | 接入 |
| --- | --- |
| 自动高度 | 宿主设置 `height="auto"`，可选 `minHeight` 和 `maxHeight`。子应用把随内容增减的根节点通过 `contentRef` 告知 Provider，见上面的入口示例。 |
| 同源弹层 | 可信同源时，宿主在 `MinisterProvider` 内放置 `<MinisterOutlet name="overlay" isolateInstances />`，并为 `MicroApp` 开启 `portal`。子应用通过 `MinisterWrap` 的渲染函数取得弹层容器，传给 Dialog 和嵌套 Select。样式随 Portal 内容渲染，或注入对应 Shadow Root。 |
| 跨源弹层 | 在子 iframe 内渲染，或通过 `invoke()` 请求宿主渲染自己的弹层。 |
| 加载与重试 | 用 `onStatus` 观察状态，根据 `renderStatus(status, retry)` 定制界面。 `loaded` 表示浏览器触发 load，`ready` 表示 SDK 握手成功。业务就绪可以发独立事件。 |

遇到空白或连接超时时，先检查子入口、浏览器嵌入策略及实际 origin，再确认子应用已开始握手。路由不同步时，核对宿主前缀、子应用入口和宿主导航提交入口。宿主负责入口授权，业务 API 继续校验自己的权限。 [排障与部署边界](deployment.zh-CN.md) · [底层协议与验收](host-sdk-spec.zh-CN.md)
