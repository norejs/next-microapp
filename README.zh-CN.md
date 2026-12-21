# MFrame

<img src="docs/brand/mframe.svg" width="56" height="56" alt="">

[English](README.md)

MFrame 是面向 React 宿主的独立 Web 应用接入 SDK。宿主通过 `<MFrame src="…" />` 加载已有 URL，浏览器在 iframe 中打开子应用。宿主保留页面外壳，子应用继续使用自己的构建、路由和后端。

固定展示的页面可直接用原生 iframe。需要宿主参与路由、状态、消息、高度和失败恢复时，可以使用 MFrame。可信同源 React 子应用还能按需把界面通过 Portal 渲染到宿主。 [对比原生 iframe、Wujie、qiankun 3 与 ESMApp](docs/comparison.zh-CN.md)

![MFrame 架构图](docs/architecture.svg)

[快速开始](docs/quickstart.zh-CN.md) · [接入指南](docs/mframe.zh-CN.md) · [部署与排障](docs/deployment.zh-CN.md) · [更新日志](CHANGELOG.md)

## 开始使用

```sh
npm install @norejs/mframe@0.1.0-beta.4
```

```tsx
import { MFrame } from '@norejs/mframe/react'

export function Catalog() {
  return <MFrame src="/apps/catalog/" title="商品管理" height={620} />
}
```

## 统一体验站

在仓库根目录安装依赖后运行 `npm run demo`。[快速开始](docs/quickstart.zh-CN.md#统一体验站)列出了路由、商品管理和弹层的演示入口。

[协议规范](docs/iframe-spec.zh-CN.md) · [架构图解](docs/architecture.html) · [兼容性验收](docs/compatibility/README.zh-CN.md) · [贡献指南](CONTRIBUTING.md) · [安全政策](SECURITY.md) · [MIT 许可证](LICENSE)
