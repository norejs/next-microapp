# Minister Frame 宿主 SDK 规范

[English](host-sdk-spec.md)

本文描述当前源码中的 React 宿主组件 `MicroApp` 及其内部运行时契约。业务用法见[快速开始](quickstart.zh-CN.md)与[详细接入](micro-app.zh-CN.md)。消息格式以[现有协议](iframe-spec.zh-CN.md#2-生命周期协议和来源)为准。

## 1. 职责与组合

| 层 | 负责 |
| --- | --- |
| 宿主运行时 | 绑定由框架创建的 iframe，管理连接协议、状态投影、事件、能力调用、路由同步和高度通知 |
| React 适配层 | `MicroApp` 创建和管理 iframe，`MinisterApp` 保留现有接口，两者使用同一个宿主运行时。Portal 的 Outlet、Wrap、样式与容器生命周期继续由 React 层负责 |
| 宿主应用 | 决定入口 URL、布局、嵌入属性、权限、身份与主题策略。可定制状态视图与重试表现 |
| 子应用 | 普通同源原生路由继续使用自己的路由器。通讯在入口调用 `connectMinister`。受控路由在入口使用 `MinisterRouter` 或等价适配器 |

宿主直接渲染 `<MicroApp src="…" />`。应用登记、服务目录和 Gateway 都由调用方选择。每个元素同时只能绑定一个运行时实例，同一 URL 的多个 iframe 各有独立连接、订阅、路由状态和调用。

## 2. 公开入口与内部边界

`@norejs/next-microapp/react` 提供 `MicroApp`、宿主 Provider 和子应用入口组件。自定义路由器可以实现以下端口，并由宿主外壳通过 `MinisterProvider` 提供一次。默认浏览器端口和 React Router 适配见宿主示例。普通嵌入无需路由端口。

```ts
type HostLocation = Readonly<{ path: string; revision: number }>

type HostNavigation =
  | { action: 'push' | 'replace'; path: string }
  | { action: 'go'; delta: number }

interface HostNavigationPort {
  getSnapshot(): HostLocation
  subscribe(listener: () => void): () => void
  navigate(intent: HostNavigation): boolean
}
```

`attachMinisterHost` 是内部实现，首版没有公开的 `/host` 包入口。它接收组件创建的 iframe、解析后的入口与快照，管理消息连接、路由观察、动态投影及资源释放。入口必须能解析为 HTTP(S)，配置路由时将 `src` 视为不含 query 和 hash 的子应用目录。精确的子应用 origin 由入口 URL 得出。组件在开始目标文档导航前完成绑定，根据路由端口计算首个 `src`，之后随状态变化更新投影，卸载时释放。重试重新解析当前宿主地址，并由组件创建新实例。普通模式以浏览器的 load 信号为准，框架不能由此判断业务就绪。

状态视图读取只读连接快照与可选路由状态 `inactive`、`pending`、`synced`、`failed`。路由路径以子应用根为基准。`synced` 表示原生路由已观察到目标地址，或受控路由已向当前连接发送最新地址。应用渲染完成可通过业务事件报告。

## 3. 连接生命周期、协议与身份

| 场景 | 要求 |
| --- | --- |
| 普通挂载 | `loading → loaded → disposed`。`loaded` 表示浏览器报告 iframe 加载，业务就绪与 HTTP 状态需要独立信号 |
| SDK 挂载 | `loading → connecting → ready`。`ready` 表示协议握手成功。缺失 load 或握手最终归入 `START_TIMEOUT`，版本不兼容归入 `INCOMPATIBLE_PROTOCOL` |
| 文档更新 | 宿主观察到新 load 或收到有效 close 时撤销旧连接。由 SDK 发起原生路由重载时，在发起导航前撤销旧连接。跨源子文档自行开始导航时，最早可能只在 load 才可观察 |
| 重试 | `failed` 是本次绑定的终态。宿主可替换错误提示或使用默认重试入口，组件用当前有效入口创建新 iframe 并释放旧实例。入口权限仍由宿主决定 |
| 销毁 | `dispose` 幂等，终止消息、导航订阅、定时器与未完成调用。先发布一次 `disposed`，再清除订阅。旧实例与旧文档的迟到通知无效 |

首次截止时间从绑定开始，覆盖 load 和握手。`hello`、重复确认及首次 load 都不能延长它。已就绪后观察到新文档时重新计时。内部运行时复用现有协议主版本、精确 HTTP(S) 来源、目标窗口、连接代次以及子会话校验。普通及受控配置都应以实际嵌入策略为准，协议层保持现有对 opaque origin 的拒绝行为。

- **事件**用于通知，发送方不获得消费确认。事件名及可调用能力由宿主按实例开放。
- **状态**是宿主单向投影，主题和语言可以直接复用。撤下字段或关闭连接只影响后续访问。
- **能力调用**复用现有请求 ID、超时、取消和错误码。连接撤销、实例销毁或处理器被移除时，终止 SDK 等待并向仍在执行的处理器发出取消信号。调用不会重放，业务副作用由服务端确认。有效高度由 `onHeight` 交给宿主，布局尺寸和钳制策略由调用方决定。

Mosaic 在适配层保留服务发现、入口授权、Gateway、短期身份及续期策略。第一方试点可迁移主题、语言、事件和路由，通过平台定义的入口继续获取服务限定身份。业务 API 继续逐次授权。现有 opaque `srcDoc` 入口继续使用 Mosaic 自己的流程，待独立设计和验收后再迁移。

## 4. 路由模型

**宿主拥有顶层历史，同一时刻只有一个活动实例可写。** 调用方用 `active` 表达归属，默认开启。SDK 按完整路径段匹配 `base`。处于委托前缀内的 URL 移除前缀后交给子应用，正好命中前缀时使用 `fallback`，默认 `/`。拼接和校验复用现有子路由规则。只同步 pathname、原始 query 和 hash，保留重复参数、顺序与编码。宿主路由器继续持有自己的 history state。前缀外或非活动实例暂停同步，重新激活时用最新宿主快照校准。

导航端口发布的是**已提交地址**。快照内 `path` 为同源根相对地址，`revision` 在每次实际提交或 POP 后递增，包括回放到相同 URL。宿主菜单、程序式导航和历史回放都通过同一个订阅交付。首版要求 `push`、`replace` 成功时在返回 `true` 前更新快照，拒绝返回 `false` 并保留原地址。`go` 接受非零整数，返回值只表示是否已向浏览器提交请求，最终地址由后续 POP 发布。同地址且无实际提交的请求保持原 revision。框架不对宿主全局 History API 做补丁，异步宿主可以在路由实际提交后发布宿主发起的导航。异步提交子应用发出的 push/replace 留待单独的端口能力及验收。

`MinisterApp` 通过内部适配将现有属性转给共享运行时。现有受控 `path`、`routeEpoch` 和 `onNavigate` 的调用方可以继续使用原接口。`MicroApp` 通过外壳提供的端口读写导航。

| 方向 | 同源原生模式 | SDK 受控模式 |
| --- | --- | --- |
| 初次打开和刷新 | 由宿主地址算出 iframe 深链，并以它作为初始 URL | 使用同一映射启动 iframe，握手发送最新的权威路由 |
| 宿主主动切换 | 已挂载文档目标相同时保持原文档。不同则对同源子文档执行 `location.replace`，允许一次完整文档加载，避免新增 iframe 历史条目 | 向同一连接投影路由，子适配器更新视图与 iframe 地址。保留文档 |
| 子应用跳转 | 子应用先完成自身导航。SDK 观察 iframe 的 load、History API、popstate、hashchange，再请求宿主 `replace`，保留由浏览器管理的联合历史 | 子应用发出带 epoch 和请求 ID 的意图。宿主端口提交后再回放权威路由。拒绝、过期或非活动的意图按现有协议回放当前权威路径 |
| 浏览器前进后退 | 以宿主提交的快照为准。先合并同一次浏览器历史回放的顶层及 iframe 通知，再检查实际子地址。已到达目标则保留现有文档，否则执行宿主到子应用的同步 | 以宿主 POP 更新 epoch 并回放，子适配器应用后不发回导航意图 |

原生模式只在实际可访问的可信同源文档中观察和控制路由。SDK 产生的宿主镜像和 iframe 回放都要去重，按最新宿主 revision 处理外部导航。宿主主动同步时先进入 `route.pending`，宿主可统一显示过渡状态。只把与最新目标一致的文档视为同步完成。迟到的 load、保留实例的旧地址和 iframe 离开委托目录的地址都不能覆盖当前宿主 URL。超时或重定向到目标外时以 `NATIVE_ROUTE_UNAVAILABLE` 结束本次同步，保留宿主地址，并由宿主决定重试或退出。子端原生导航被宿主否决时，仍在活动委托范围内则按宿主当前路径校准。旧回调与旧导航不得覆盖新的操作。原生模式依赖浏览器的联合历史，回放对照列为验收项。需要保证工作区内无需重载时，使用受控模式。

## 5. React 业务接入

React 接入沿用 ESMApp 的消费方式，宿主在外壳注入共用上下文，工作区用一个组件声明应用。子应用在入口恢复自己的上下文。宿主与子应用的 Context 分属各自 React 树，中间由 Minister Frame 的连接传递显式投影。

### 宿主入口

普通嵌入只写 `<MicroApp src="https://reports.example.com/" title="报表" />`。该写法默认使用可见 iframe 与 plain 模式，可以独立于 Provider 使用。需要宿主路由、共享状态或能力时，外壳复用同一个 `MinisterProvider`。

**使用浏览器默认导航。** 直接传 `routing`。同一宿主窗口的工作区共用一个默认导航端口。宿主菜单用 `useMinisterNavigate()` 提交地址，该方法同时通知工作区。浏览器前进、后退和 hash 变化由端口监听。直接调用 `history.pushState`、`replaceState` 不会通知这个端口。[MDN 浏览器历史事件](https://developer.mozilla.org/en-US/docs/Web/API/Window/popstate_event)

```tsx
import { MicroApp, useMinisterNavigate } from '@norejs/next-microapp/react'

function CatalogWorkspace() {
  const navigate = useMinisterNavigate()
  return <>
    <button onClick={() => navigate({ action: 'push', path: '/embed/catalog/products' })}>
      商品列表
    </button>
    <MicroApp src="/admin/catalog/" routing={{ base: '/embed/catalog', fallback: '/products' }} />
  </>
}
```

**宿主已有 React Router 7 `BrowserRouter`。** 在路由器下面包一次 `MinisterRouterProvider`。菜单使用原来的 `Link` 或 `useNavigate`。组件根据宿主已提交的位置同步 iframe，iframe 的导航也走宿主路由器。传给 `routing.base` 的是地址栏中的完整前缀，包括宿主路由器的 basename。 [React Router BrowserRouter](https://reactrouter.com/7.18.8/api/declarative-routers/BrowserRouter)

```tsx
import { BrowserRouter } from 'react-router'
import { MinisterRouterProvider } from '@norejs/next-microapp/router'

<BrowserRouter>
  <MinisterRouterProvider sharedState={{ locale, theme }}>
    <AdminLayout />
  </MinisterRouterProvider>
</BrowserRouter>
```

其他宿主路由器可通过 `MinisterProvider navigation={mosaicNavigation}` 接入同一个端口契约：

```tsx
import { MicroApp, MinisterProvider } from '@norejs/next-microapp/react'

function AdminShell({ locale, theme }: AdminShellProps) {
  return (
    <MinisterProvider navigation={mosaicNavigation} sharedState={{ locale, theme }}>
      <AdminLayout>
        <MicroApp
          src="/admin/catalog/"
          title="商品管理"
          routing={{ base: '/embed/catalog', fallback: '/products' }}
          events={{ saved: showSavedToast }}
        />
      </AdminLayout>
    </MinisterProvider>
  )
}
```

- `src` 和 `title` 是和 iframe 一样的入口属性，支持常用的 `className`、`style`、`allow`、`sandbox`、`referrerPolicy` 和尺寸配置。无需传 iframe 元素、应用配置对象或预注册。状态视图和 Portal 按需配置。
- 普通嵌入只加载网页。同源应用传 `routing` 时默认使用原生路由，子应用可以保留自己的路由器。要走受控路由时将 `routing.mode` 设为 `'controlled'`。同源原生路由使用目录形式的 `src`，宿主挂载前缀由 `routing.base` 声明。跨源只声明 `src` 时显示普通 iframe。
- 最近的 Provider 提供 `sharedState`，或工作区声明事件、能力、自动高度、受控路由或 Portal 时，组件启用 SDK 连接。只需观测握手等场景可以显式启用 `connected`。
- 每个 iframe 有独立的连接和子路由状态。工作区用 `routing.base` 声明范围，共享的是宿主导航端口。只提供 `sharedState` 的嵌套 Provider 会沿用外层导航端口。多个工作区委托同一前缀时，宿主通过 `active` 指定当前实例。
- 最近的 `MinisterProvider` 将 `sharedState` 的完整 JSON 快照提供给该作用域内的每个 `MicroApp`。需要给某个工作区提供不同的数据时，用单独的 Provider 声明该工作区自己的快照。只将可以发给该作用域内子应用的数据放进 `sharedState`。更新主题、语言或处理器时保留 iframe。传 `sharedState={{}}` 可以清空投影并保留连接。入口变化、加载过渡、重试和旧实例清理由组件负责，菜单继续使用宿主路由器。

### 子应用入口

只使用同源原生路由的子应用可以照常运行 `BrowserRouter`。需要共享状态和事件时，在入口包一次 `MinisterChildProvider`。主题适配也集中在入口，业务页面继续使用现有 UI 库的 Context。

```tsx
import {
  MinisterChildProvider, useMinisterActions, useMinisterSharedState,
} from '@norejs/next-microapp/react'
import { BrowserRouter } from 'react-router'

export function CatalogEntry() {
  return (
    <MinisterChildProvider>
      <CatalogRoot />
    </MinisterChildProvider>
  )
}

function CatalogRoot() {
  const { locale, theme } = useMinisterSharedState()
  const { emit } = useMinisterActions()
  const language = typeof locale === 'string' ? locale : 'zh-CN'
  const colorMode = theme === 'dark' ? 'dark' : 'light'

  return (
    <CatalogThemeProvider locale={language} theme={colorMode}>
      <BrowserRouter basename="/admin/catalog">
        <CatalogRoutes onSaved={() => emit('saved')} />
      </BrowserRouter>
    </CatalogThemeProvider>
  )
}
```

- `MinisterChildProvider` 在浏览器端创建并清理一个 `connectMinister` 会话。同源使用子文档的 origin 作为期望宿主来源，跨源由入口传入明确的 `hostOrigin`。`urls` 沿用客户端的 permalink、资源和 API 配置。提供 `contentRef` 时，Provider 负责观察该内容根的高度及清理 observer，宿主可选择 `height="auto"`。独立打开时用空的宿主状态，子应用继续使用自己的主题、路由和 API。
- `useMinisterSharedState()` 通过 `useSyncExternalStore` 读取稳定的投影快照。`useMinisterActions()` 提供稳定的 `emit` 和 `invoke`，状态更新无需重建操作函数或连接。连接前或独立运行时，事件返回 `false`，能力调用沿用 `NOT_READY`。Hook 在 Provider 外使用时报出配置错误。
- 受控路由的子应用从 `@norejs/next-microapp/router` 导入 `MinisterChildRouter`，在入口以 `<MinisterChildRouter documentBase="/admin/catalog">…</MinisterChildRouter>` 提供路由上下文。它读取 Provider 中的连接和路由快照，复用既有 `MinisterRouter`。页面仍使用标准 `Link`、`useNavigate` 和路由参数，同一个入口只选择一种路由接法。

## 6. 交付与验收

| 门槛 | 可观察结果 |
| --- | --- |
| 包消费 | 从 npm 安装包，直接用 `<MicroApp src="…" />` 完成挂载；接入代码无需 iframe ref、手动绑定和销毁。现有 `MinisterApp` 与独立子应用客户端的公开用法回归通过 |
| 路由回归 | Chromium 和 Playwright WebKit 验证详情直达、刷新、只变 query/hash、子导航及前进后退。分别通过默认导航、React Router 菜单和程序式导航断言顶层地址、iframe 地址和可见内容一致。React Router 示例还验证 basename、宿主历史状态及两个工作区切换 |
| 历史与竞态 | 检查相同目标无重载、受控导航保持文档、原生宿主主动跳转不新增子历史条目、保留实例重新激活、快速切换、失配重定向、过期意图和宿主拒绝。同源非受控模式的普通子路由跳转无需接入子 SDK |
| 跨源和协议 | 验证没有子 SDK 时可见的普通 iframe。连接模式在不同 origin 验证双向事件、主题变更、能力取消与高度，在第二个 iframe、加载新文档、旧消息、超时和重试时验证隔离与释放 |
| 宿主自定义 | 用 `MicroApp` 的 iframe 属性、宿主路由端口和自定义加载视图演示完整流程。Mosaic 试点另验真实登录、权限、身份失效、旧链接及按产品规则回退 |
| React 体验 | URL-only 的 `MicroApp` 直接挂载。两个实例验证最近 Provider 的完整状态与嵌套作用域。仅提供共享状态也能连接，清空后保留草稿。主题切换、普通重渲染和 Strict Mode 下断言连接与文档生命周期正确。子应用独立打开时使用本地默认主题与路由 |

通过 `npm run demo` 启动本地服务，可访问 `/showcase/routing/products/2?tag=one&tag=two#stock` 或 `/showcase/controlled/products/2`。使用 `npm run test:compatibility -- --micro-only` 验证生产构建，加 `--react-development` 可检查 React Strict Mode 的 effect 重放。使用 `npm run test:package` 验证独立安装后的导出和类型。Mosaic 的真实登录、Gateway 和回退仍需在业务环境联验。
