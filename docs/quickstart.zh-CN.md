# Minister Frame 快速开始

[English](quickstart.md)

Minister Frame 让 React 宿主用一个 iframe 挂载现有 Web 应用。子应用保留自己的页面、路由和部署。需要时再开启宿主路由同步和跨应用通讯。

## 从 npm 接入

当前 npm 版为 `0.1.0-beta.2`，React 宿主使用 `MinisterApp`。宿主项目使用自己的 React 与 React DOM。

```sh
npm install @norejs/next-microapp@0.1.0-beta.2
```

```tsx
import { MinisterApp } from '@norejs/next-microapp/react'

export function CatalogWorkspace() {
  return <MinisterApp mode="plain" url="/admin/catalog/" title="商品管理" height={600} />
}
```

把 `url` 换成浏览器可以打开、且允许嵌入的子应用入口。子应用可以原样运行，自己的链接和前进后退由 iframe 处理。[已发布版接入指南](integration.zh-CN.md)

## 体验当前 `MicroApp` API

`MicroApp` 和新的宿主导航适配已实现于当前源码，仍处于发布前预览。基本写法如下：

```tsx
import { MicroApp } from '@norejs/next-microapp/react'

export function CatalogWorkspace() {
  return <MicroApp src="/admin/catalog/" title="商品管理" height={600} />
}
```

省略 `routing` 时，导航留在 iframe 内。希望同步宿主地址栏时，添加 `routing={{ base: '/catalog', fallback: '/products' }}`。宿主 URL `/catalog/products/42` 会映射到 iframe URL `/admin/catalog/products/42`。

在仓库根目录启动演示。依赖已安装时可直接执行第二行。

```sh
npm ci
npm run demo
```

打开[统一体验站](http://127.0.0.1:4327/showcase)，右侧默认呈现完整商品管理应用。通过左侧菜单切换场景，点击顶部 **SDK usage** 查看当前场景的宿主和子应用代码。站点使用 shadcn/ui。本地自动验收和 CI 都运行 `npm run test:acceptance`，使用同一站点构建。

| 演示 | 可以试什么 |
| --- | --- |
| [体验原生与受控路由](http://127.0.0.1:4327/showcase/routing/products/2?tag=one&tag=two#stock) | 点击宿主 **Catalog list** 验证地址和列表同步。切换 **Controlled** 后，测试详情和列表切换时的草稿保留 |
| [React Router 双工作区](http://127.0.0.1:4327/showcase/router/catalog/products/2?tag=one&tag=two#stock) | 用宿主菜单切换商品和报表，再用浏览器前进后退 |
| [React Admin 商品工作区](http://127.0.0.1:4327/showcase/catalog/products/1) | 编辑商品、选择共享元数据、保存，验证宿主弹层和页面返回 |
| [弹层模式](http://127.0.0.1:4327/showcase/overlay) | 对比 iframe 内弹窗、覆盖宿主的全局弹窗和右侧抽屉。使用弹层内的选择器，再用 Escape 验证焦点返回 |

[当前 API 的详细接入指南](micro-app.zh-CN.md)涵盖宿主导航、共享状态、通讯、高度和弹层。
