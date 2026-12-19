# Minister iframe 渲染实验

[English](README.md)

从本目录运行 `npm run demo`，打开 http://127.0.0.1:4311/ 可手动验证。运行 `npm test` 会构建到临时目录并用独立端口运行 Chromium 和 WebKit 验收。默认测试自动启动和关闭服务，可与手动演示同时运行。

| 路径 | 选择器运行方式 |
| --- | --- |
| 跨源消息 | 子应用在 4312。父子检查消息来源与 origin，宿主用自己的 React 渲染，结果发回 iframe。 |
| 同源 Portal | 子应用在 4311。子应用的 React 持有选择器组件和状态，通过 Portal 把界面放进宿主的 Shadow Root。关闭和卸载仍由 iframe 内的 React 处理。 |

两条路径使用针对本案例调整的 shadcn New York Dialog 和 Select，底层是 Radix，样式由 Tailwind 编译。Dialog 和 Select 的 Portal 都显式接到宿主的 Shadow Root。WebKit 默认的 Tab 顺序在此案例中会跳过弹窗内的按钮，演示给这三个焦点控件提供了显式 Tab 顺序。按 Esc 先关下拉，再关弹窗。确认和取消后焦点回到 iframe 的打开按钮。宿主导航卸载时清理两层弹窗并恢复宿主的指针交互。卸载测试用宿主程序发起导航。

「展开记录」和「收起记录」展示 iframe 高度。子应用用 ResizeObserver 测量内容根节点，两种模式都通过 postMessage 上报。宿主验证消息来源，限制演示高度为 235–1500 px。展开后的内容没有 iframe 内部纵向滚动，弹窗和下拉打开时工作区高度不变。

组件来源见 [shadcn Dialog](https://ui.shadcn.com/docs/components/dialog) 和 [shadcn Select](https://ui.shadcn.com/docs/components/select)。

## 路由同步

宿主路径示例为 `/apps/message/items/sku-101?tag=one&tag=two#details`。将 `message` 换成 `portal` 可打开同一个详情的同源版本。子应用内部路径为 `/frame/<mode>/items/sku-101`，保留相同查询串和 hash。

子应用通过 React Router 7 的 `Link`、`useNavigate` 或 `Navigate` 跳转，SDK 以导航意图通知宿主。宿主校验来源和演示路径，使用 `pushState` 添加一条历史，然后通知 iframe。iframe 通过 `replaceState` 更新子地址并渲染对应页面。宿主在 `popstate` 时重新下发路由。从地址栏直接访问或刷新时，宿主从当前 URL 读取模式、路径、查询串与 hash，并用它们生成初始 iframe 地址。列表和详情之间的导航复用同一个 iframe 文档。

默认测试中的路由验收覆盖两种模式的列表详情切换、主子 URL 一致、重复查询参数、hash、深链、刷新、浏览器前进后退以及跨宿主概览的往返。另外验证程序式 push/replace、组件重定向、历史遍历和独立打开。Data Mode loader 与 Next.js Router 属于独立适配。

## 通过 SDK 接入

宿主使用 `MinisterApp` 和 `MinisterOutlet`；子应用使用 `connectMinister` 与 `MinisterWrap`。消息校验、路由传递、高度更新、调用与取消都由 [SDK](../../packages/iframe-sdk/README.md) 处理。业务保留路由映射、选择器和提交逻辑。

「测试通信」用 `emit` 发送事件，经宿主回发后由子应用用 `on` 接收。跨源选择器经 `invoke` 执行。选择器打开时移除跨源 iframe，测试断言能力收到取消信号。同源切换时，测试断言宿主中的 Dialog 与 Select 都清理，宿主恢复可交互。

## 运行时与发布验收

根目录的 `npm test` 加验消息来源、挑战与连接代次、RPC 取消、超时、状态投影和普通 iframe 加载。浏览器案例覆盖两实例并发隔离、同源 Portal 卸载、失败重试，以及固定宿主产物下的独立子应用 A → B → A。测试在本机同站双来源运行，实际生产会话和跨站环境需单独验收。

`npm run test:package` 打包 SDK 并从独立临时项目安装，检查公开入口、类型和无 React 客户端导入。
