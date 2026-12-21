# MFrame 与其他接入方式的对比

[English](comparison.md) · [快速开始](quickstart.zh-CN.md)

MFrame 是面向 React 宿主的独立 Web 应用接入 SDK。宿主渲染 `<MFrame src="…" />`，浏览器在 iframe 中打开子应用已有的 URL。子应用保留原有文档、构建、路由和 API。团队可以先按 URL 挂载，再按业务需要接入宿主协作能力。

## 和原生 iframe 有什么区别

| 需求 | 原生 iframe | MFrame |
| --- | --- | --- |
| 嵌入现有应用 | 浏览器加载 `src` 指向的文档。 | 沿用相同的文档边界，由 React 组件管理挂载和卸载。 |
| 分享深链接 | 子文档有自己的浏览上下文。需要分享宿主地址时，业务自行建立宿主与子路由的映射。 | 可信同源应用可以同步原生路由。接入 SDK 的应用可把导航委托给宿主，也适用于跨源。 |
| 共享状态或执行动作 | 应用可以自行约定 `postMessage` 协议。 | SDK 提供按实例的状态快照、事件、宿主能力调用和自动高度。需要这些能力时，双方接入连接。 |
| 失败恢复 | `load` 表示浏览器触发了加载事件。业务就绪和失败恢复由宿主自行判断。 | 连接模式提供握手期限、状态和重试入口。业务是否就绪仍由应用报告。 |
| 弹层 | 子应用在 iframe 内渲染自己的弹窗。 | 保留 iframe 内弹层，或由子应用请求宿主渲染弹层。可信同源 React 应用还可以显式通过 Portal 投影界面。 |

浏览器提供文档边界和同源规则。固定尺寸、无需宿主协作的报表，用原生 iframe 即可。需要同步菜单与地址、统一主题或语言、协调应用操作的独立工作区，适合用 MFrame。 [MDN iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) · [MDN postMessage](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage)

## 和其他微前端方案有什么区别

| 方案 | 子应用如何运行和渲染 | 子应用交付什么 | 适合评估的场景 |
| --- | --- | --- | --- |
| **MFrame** | 浏览器在 iframe 中加载子应用文档。可信同源 React 子应用可以显式将指定界面 Portal 到宿主。 | 一个可嵌入的部署 URL。需要协作时增加子端 SDK。 | 集成已有后台或独立发布的应用，继续沿用其入口、路由和 API。 [MFrame 接入指南](mframe.zh-CN.md) |
| **Wujie** | 标准模式用 iframe 环境执行 JS，将子应用 DOM 桥接到 Web Component 的 Shadow Root。 | 由 Wujie 加载的 Web 应用入口，官方也有相应的接入 API 和降级模式。 | 希望由运行时处理子应用 DOM 到宿主容器的桥接。按所选模式验证项目的路由、弹层和组件库。 [Wujie 架构](https://wujie-micro.github.io/doc/en/guide/) |
| **qiankun 3** | HTML Entry 加载器把内容渲染到宿主容器，3.x 支持 ESM 沙箱和可选的 CSS `@scope`。 | 官方快速开始采用 HTML 入口与生命周期导出，Vite 示例使用构建插件。 | 希望子应用在宿主容器内渲染，且能在子应用中接入加载器与生命周期约定。 [qiankun 3 架构](https://www.qiankunjs.com/blog/qiankun-3.0) · [qiankun 快速开始](https://www.qiankunjs.com/guide/getting-started) |
| **ESMApp** | 宿主组合 SSR 片段，浏览器加载子应用的 ESM 入口并激活。 | 符合片段、浏览器资源和激活契约的全栈应用。 | 可信第一方扩展需要宿主组合首屏 SSR，并在同一文档内激活。 [ESMApp](https://github.com/norejs/ESMApp) |

这张表对比接入模型。MFrame 的验收结论来自仓库自己的案例，其他框架的机制以链接的官方文档为准。具体应用仍需按接入方式验证。 [兼容性与验收](compatibility/README.zh-CN.md)

跨源子应用需要共用地址栏时，可选接入 SDK 的受控路由。弹层可留在 iframe 内，也可由宿主响应能力请求来渲染。会话与嵌入响应头仍由部署负责。同源 Portal 只适用于可以与宿主共享文档的受信任应用。 [部署与验收](deployment.zh-CN.md)
