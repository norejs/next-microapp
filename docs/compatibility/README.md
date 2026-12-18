# 兼容性验收

[Wujie 前 100 条](wujie.md) · [qiankun 前 100 条](qiankun.md)

采集日期为 2026-12-18。通过 GitHub API 对开放和关闭的 issue 按评论数降序排名，排除 PR。评论数是关注度的代理指标。样本包含缺陷、功能诉求和讨论。JSONL 保留原始排序、状态和标签。逐条索引基于标题，以下结论按共同机制和已有证据给出。

| 场景 | Minister 当前结论 |
| --- | --- |
| [Wujie #434](https://github.com/Tencent/wujie/issues/434) 样式丢失、[Wujie #19](https://github.com/Tencent/wujie/issues/19) CSS 图片 | 原生 iframe 自己解析文档、样式和资源。Portal 样式仍然需要独立验证，尤其是 CSS 中的相对 URL 和主题。 |
| [qiankun #1092](https://github.com/umijs/qiankun/issues/1092) Webpack 5 加载、[qiankun #1515](https://github.com/umijs/qiankun/issues/1515) 模块联邦 | URL 挂载由浏览器加载完整应用，绕开生命周期导出和入口脚本重写。具体插件组合需实测。 |
| [Wujie #123](https://github.com/Tencent/wujie/issues/123) 弹窗内下拉、[Wujie #380](https://github.com/Tencent/wujie/issues/380) Firefox 下拉 | 已有 Radix Dialog/Select 的 Chromium 和 WebKit 测试。同类组件的定位算法和 Firefox 仍需独立覆盖。跨源弹层受 iframe 边界裁剪。 |
| [qiankun #1865](https://github.com/umijs/qiankun/issues/1865) 路由与重复实例 | 有 React Router 受控路由的双引擎回归。Vue Router 受控适配尚待验证。 |
| [qiankun #361](https://github.com/umijs/qiankun/issues/361) 多页签保活 | 当前卸载释放实例。重新挂载会创建新页面，会丢失仅存在于内存中的状态。 |
| [Wujie #71](https://github.com/Tencent/wujie/issues/71) 跨源访问 | iframe 原生同源策略仍适用，消息走 SDK。第三方服务可以主动禁止嵌入。React Admin 官方演示入口响应带有 X-Frame-Options: SAMEORIGIN。 |
| 富文本、地图、编辑器、后台回收、长时内存 | 需要独立测试。现有验收不覆盖这些场景。 |

## 外部应用与组件库

从仓库根目录运行 `npm run test:compatibility`。商品管理使用 React Admin、MUI 和内存数据源，验证列表路由、详情编辑、选择器、等待保存和卸载后重新进入。宿主路由联动和 Portal 由既有 connected 用例覆盖。

Chromium 和 WebKit 均通过 React Admin 5.15.9 / MUI 9.6.0 的生产构建验收。宿主需明确给 iframe 设置工作区宽度，案例使用 `width: 100%`。数据源为内存实现，切出后重建实例会恢复种子数据。非模拟 API 的权限与发布回滚由仓库现有 HTTP 验收覆盖。

两种浏览器也通过 [React TodoMVC](https://todomvc.com/examples/react/dist/) 原样跨源接入，验证新增、完成和筛选，宿主 URL 保持原值。默认测试访问该外部站点。CI 用 `npm run test:compatibility -- --local-only` 跑本地生产构建，避免外部站点故障影响回归结果。

当前样本覆盖两套 React 应用。复杂控件库与 connected 模式的组合、Next.js 路由适配、Firefox、真实跨站登录和长期运行属于待验证范围。
