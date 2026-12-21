# Minister Frame

[English](README.md)

Minister Frame 将独立 Web 应用嵌入 iframe。宿主保留页面外壳和主导航，子应用沿用原来的文档、构建和后端。可按需启用路由委托、事件、状态、宿主能力和自动高度。

![Minister Frame 架构图](docs/architecture.svg)

[快速开始](docs/quickstart.zh-CN.md) · [MicroApp 详细接入](docs/micro-app.zh-CN.md) · [MinisterApp 接入](docs/integration.zh-CN.md)

## 从 npm 安装

```sh
npm install @norejs/next-microapp@0.1.0-beta.3
```

React 宿主从 `@norejs/next-microapp/react` 导入 `MicroApp`，通过 `src` 传入可嵌入的 URL。跨源协作可以启用连接模式。同源可信应用可以启用原生路由同步和宿主 Portal。

## 统一体验站

在仓库根目录安装依赖后运行 `npm run demo`。[快速开始](docs/quickstart.zh-CN.md#统一体验站)列出了路由、商品管理和弹层的演示入口。

[协议规范](docs/iframe-spec.zh-CN.md) · [架构图解](docs/architecture.html) · [部署](docs/deployment.zh-CN.md) · [兼容性验收](docs/compatibility/README.zh-CN.md)
