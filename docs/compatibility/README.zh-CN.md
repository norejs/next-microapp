# MFrame 兼容性与验收

[English](README.md)

| 范围 | Beta.4 验收情况 |
| --- | --- |
| 浏览器 | Chromium 和 Playwright WebKit。Safari 实机与 Firefox 需要按目标环境单独验证。 |
| React | 验收使用 React 19。npm 声明兼容 React 18 和 19，当前浏览器矩阵仅覆盖 React 19。 |
| 路由 | 已验证默认浏览器端口和 React Router 7 Declarative 的 `BrowserRouter`。其他宿主集成需独立验证。 |
| 来源与会话 | 已验证可信同源和同站不同端口的跨源嵌入。真实跨站登录和生产嵌入策略需要在部署环境验证。 |
| 安装包 | 独立 tarball 安装、TypeScript 类型、历史导出和无需 React 的核心客户端均已验证。 |

## 历史议题快照

[Beta.2 验收报告（可离线阅读）](report.html) · [Wujie 逐条评估数据](wujie-assessment.json)

[Wujie 前 100 条](wujie.md) · [qiankun 前 100 条](qiankun.md)

采集日期为 2026-12-18。通过 GitHub API 查询开放和关闭的 issue，指定按评论数降序，保留 API 的快照返回顺序并排除 PR。评论数是关注度的代理指标。样本包含缺陷、功能诉求和讨论。JSONL 保留原始排序、状态和标签。MFrame 与其他方案的当前接入模型见[框架对比](../comparison.zh-CN.md)。

| 议题场景 | 对 MFrame 的排查参考 |
| --- | --- |
| [Wujie #434](https://github.com/Tencent/wujie/issues/434) 样式丢失、[Wujie #19](https://github.com/Tencent/wujie/issues/19) CSS 图片 | 原生 iframe 自己解析文档、样式和资源。Portal 样式仍然需要独立验证，尤其是 CSS 中的相对 URL 和主题。 |
| [qiankun #1092](https://github.com/umijs/qiankun/issues/1092) Webpack 5 加载、[qiankun #1515](https://github.com/umijs/qiankun/issues/1515) 模块联邦 | URL 挂载由浏览器加载完整应用，绕开生命周期导出和入口脚本重写。具体插件组合需实测。 |
| [Wujie #123](https://github.com/Tencent/wujie/issues/123) 弹窗内下拉、[Wujie #380](https://github.com/Tencent/wujie/issues/380) Firefox 下拉 | 已有 Radix Dialog/Select 的 Chromium 和 WebKit 测试。同类组件的定位算法和 Firefox 仍需独立覆盖。跨源弹层受 iframe 边界裁剪。 |
| [qiankun #1865](https://github.com/umijs/qiankun/issues/1865) 路由与重复实例 | 有 React Router 受控路由的双引擎回归。Vue Router 受控适配尚待验证。 |
| [qiankun #361](https://github.com/umijs/qiankun/issues/361) 多页签保活 | 当前卸载释放实例。重新挂载会创建新页面，会丢失仅存在于内存中的状态。 |
| [Wujie #71](https://github.com/Tencent/wujie/issues/71) 跨源访问 | iframe 原生同源策略仍适用，消息走 SDK。第三方服务可以主动禁止嵌入。React Admin 官方演示入口响应带有 X-Frame-Options: SAMEORIGIN。 |
| 富文本、地图、编辑器、后台回收、长时内存 | 需要独立测试。现有验收不覆盖这些场景。 |

## React 验收案例

运行 `npm run demo` 启动统一体验站，进入 `/showcase`。运行 `npm run test:acceptance` 验收该站点的生产构建。CI 使用同一命令，外部站点由专项回归覆盖。安装 Playwright Firefox 后可用 `npm run test:compatibility -- --firefox` 增加 Firefox。

- 商品工作区采用 React Admin、MUI 和 MFrame 连接模式。宿主与子应用在不同端口运行。宿主拥有商品路由前缀，React Admin 使用 SDK 的 React Router 上下文。
- 宿主通过共享状态同步明暗主题，使用能力调用返回共享元数据选择结果。商品下拉和抽屉在子应用中渲染，元数据弹层由宿主渲染。测试检查计算样式、表单状态、弹层清理和焦点返回。
- 同源商品工作区在入口通过 `MFrameWrap` 把整棵 React 页面树挂到宿主实例的 Shadow Root。应用入口配置一次 Emotion 缓存和 MUI 弹层容器，删除框、状态下拉和备注抽屉复用它。测试检查遮罩覆盖、样式作用域、焦点返回、退出后的清理和业务读写。跨源地址保留 iframe 内联工作区。
- 商品名称用 React Router 相对链接进入详情。SDK 按 `urls.hostBase` 生成 `/showcase/catalog/products/:id`，同源 Portal 用例检查前进后退、刷新、新标签页，以及带重复查询参数和 hash 的直接访问。`client.urls.asset()` 解析接口返回的缩略图路径，`client.urls.api()` 生成接口地址。测试检查图片解码与 HTTP 响应，并确认商品 API 由 iframe 发起。对照断言记录直接使用相对 URL 时浏览器按宿主文档解析出的路径。
- 保存调用子应用的 HTTP API，写入测试服务的内存数据，子应用用事件通知宿主。测试检查请求 origin，并从重新挂载的商品列表确认保存结果。测试还会中断子应用入口请求，再用工作区的重试按钮恢复。重启服务会恢复种子数据。
- Tasks 是接入高度上报的 React/MUI 子应用。自动化添加和移除任务，检查工作区撑开、内部无纵向溢出，以及恢复最小高度。
- [React TodoMVC](https://todomvc.com/examples/react/dist/) 以原样部署 URL 接入，验证新增、完成和筛选。
- 商品列表分页验证自动高度回落、1000 px 上限、内边距变化和溢出滚动。直接刷新子文档会重新进入稳定的子入口，部署时需配置该路径的 HTML 回退。演示通过入口传递宿主 origin，生产应从子应用可信配置读取。
- 独立发布 A → B → A、会话与权限和同源 Portal 由仓库既有验收覆盖。当前商品案例使用本地测试服务。

### 同源 iframe 原生路由验证

专项回归使用同一体验服务中的内部路由 `/showcase/checks/native/overview` 或 `/showcase/checks/native/catalog/products/1`。这个入口使用同一套商品页面和 API。子应用使用原生 `BrowserRouter`，宿主在首次打开与刷新时将 `/showcase/checks/native/catalog/*` 映射到真实 iframe 路由 `/frame/native/catalog/*`。

宿主用 `MFrame.nativeRouting` 配置映射。SDK 从同源 iframe 读取当前地址，监听文档加载、历史回放与 hash 变化，并在 iframe 文档中包装 `pushState` 和 `replaceState` 来观察 SPA 导航。原有调用先完成，SDK 随后用保留 `history.state` 的 `replaceState` 镜像地址。切到概览时只隐藏 iframe，使浏览器保留其内部历史。

运行 `npm run test:compatibility -- --native-only` 验证 Chromium 和 WebKit。该实验使用 iframe 内渲染，商品链接仍指向子应用自身路由。分享带宿主导航的页面时使用顶层地址栏。宿主通信、跨文档弹层和 Portal 由原有商品案例覆盖。

测试中，iframe 执行 `pushState` 后，Chromium 的新条目继承了顶层 `history.state`，WebKit 的新条目返回 `null`。两个浏览器回到原条目时都恢复了原有状态。宿主镜像保留浏览器为当前条目提供的状态。

[五项兼容性风险专项复测](focused-risks.md)覆盖弹层裁剪、页签保活、宿主历史状态、HTTPS 跨站会话和重复挂载。可用 `npm run test:risks` 复跑。
