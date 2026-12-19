# Minister Frame

[English](README.md)

Minister Frame 将独立 Web 应用嵌入 iframe。宿主保留页面外壳和主导航，子应用沿用原来的文档、构建和后端。可按需启用路由委托、事件、状态、宿主能力和自动高度。

![Minister Frame 架构图](docs/architecture.svg)

## 从 npm 安装

```sh
npm install @norejs/next-microapp@0.1.0-beta.2
```

React 宿主从 `@norejs/next-microapp/react` 导入 `MinisterApp`。普通挂载使用可嵌入的 URL。跨源协作使用 connected 模式。同源可信应用可以启用原生路由同步和宿主 Portal。

[接入指南](docs/integration.zh-CN.md) · [协议规范](docs/iframe-spec.zh-CN.md) · [架构图解](docs/architecture.html) · [部署](docs/deployment.zh-CN.md) · [兼容性验收](docs/compatibility/README.zh-CN.md)
