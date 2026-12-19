# Minister 五项兼容性风险复测

本轮用真实 Chromium 和 Playwright WebKit 检验五个关键边界。复测使用单独编译的 React 宿主和两个已连接 iframe。HTTPS 会话探针使用另一个本地夹具。原商品工作区仍用于复杂组件和业务流程验收。

## 1. 跨源浮层会被裁剪

**仍有此限制。** 子应用打开 `position: fixed; inset: 0` 的覆盖层，使用很高的 `z-index`。测试在宿主用 `elementFromPoint` 检查 iframe 外的按钮，命中仍是该按钮。子应用改用 SDK 能力调用，请宿主渲染覆盖层后，同一坐标被宿主浮层接管。

工作区内部的下拉和抽屉留在子文档。跨源应用需要覆盖整个宿主时，由宿主定义弹层能力和数据契约。受信任同源 Portal 的 React/Radix 验收另有独立用例。 [Wujie #947](https://github.com/Tencent/wujie/issues/947) · [Wujie #725](https://github.com/Tencent/wujie/issues/725)

## 2. 宿主标签保活取决于实例是否仍挂载

**当前没有内置保活策略。** 测试创建两个实例，分别输入不同草稿，来回切换时由宿主隐藏非活动页签并保留其 iframe。两份草稿各自保留。关闭工作区使 iframe 真正卸载，重新打开后草稿为空。只有当前获授权的实例可以改动宿主地址，另一个实例的导航意图不会改写它。

页签可按这一路径保留少量仍挂载的实例。关闭后应保留的草稿由业务持久化。浏览器主动丢弃后台页面、保活上限与淘汰策略仍需单独处理。 [Wujie #391](https://github.com/Tencent/wujie/issues/391) · [Wujie #585](https://github.com/Tencent/wujie/issues/585)

## 3. 现有路由器必须拥有自己的 history.state

**原生 pathname 控制器不能与已有路由器同时写历史。** 复现先给宿主当前条目设置状态，再通过 `createPathnameController` 替换地址，实际得到 `history.state === null`。覆盖是当前控制器拥有浏览器历史时的行为。

正向用例让 React Router `BrowserRouter` 持有历史。子应用发送详情导航意图，宿主通过 `navigate` 提交并写入自己的状态。验证了包含 query 和 hash 的地址、宿主状态、后退和前进后的地址及状态。SDK 只同步 URL，React Router 的 state 由宿主维护。Next.js、宿主 HashRouter 和路由阻止器仍需各自验证。 [Wujie #329](https://github.com/Tencent/wujie/issues/329) · [MDN History.pushState](https://developer.mozilla.org/en-US/docs/Web/API/History/pushState)

## 4. 跨站 Cookie 的结果因浏览器而异

使用 HTTPS，把宿主放在 `localhost`，子应用放在 `127.0.0.1`，并断言子请求的 `Sec-Fetch-Site` 是 `cross-site`。先在子站顶层建立两个测试 Cookie，再嵌入同一会话端点。

| 浏览器 | 子站顶层 Lax / None | 跨站 iframe Lax / None | 受保护端点 |
| --- | --- | --- | --- |
| Playwright Chromium | 都收到 | 未收到 / 收到 | 200 |
| Playwright WebKit | 都收到 | 都未收到 | 401 |

两个 Cookie 均使用 Secure 和 HttpOnly，None 指 `SameSite=None`。结论限定于此次浏览器默认测试配置和本地自签名 TLS。当前不应把可用性建立在所有浏览器都会发送第三方 Cookie 的前提上。第一方上线优先在实际同站域名和目标 Cookie 策略下验收；必须跨站时，需要针对目标浏览器验证自己的认证和重新授权流程。此夹具未连接真实 IdP，未验证移动 Safari 或线上 SSO。 [Wujie #335](https://github.com/Tencent/wujie/issues/335) · [MDN Cookie 指南](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)

## 5. 循环释放与长时运行

自动化不断关闭两个实例、确认 iframe 从 DOM 移除、重开并等待握手。每 100 轮和运行结束发送带递增序号的事件，检查当前实例响应。Chromium 使用 CDP 先做 GC 再采样检查目标的 JS 堆、文档、节点和监听器数量。WebKit 检查生命周期和通讯，当前用例未采集它的内存。

本次两种浏览器各运行 180 秒，Chromium 完成 993 轮，WebKit 完成 450 轮。两者均通过卸载、重新连接和事件应答断言，未收集到页面未捕获异常。

| Chromium 采样点 | GC 后 JS 堆 | 文档 | DOM 节点 | JS 监听器 |
| --- | ---: | ---: | ---: | ---: |
| 预热后 | 4,979,840 B | 3 | 118 | 502 |
| 第 100 轮 | 5,602,360 B | 3 | 118 | 502 |
| 第 900 轮 | 5,923,460 B | 3 | 120 | 502 |
| 第 993 轮 | 5,941,588 B | 3 | 120 | 502 |

文档数和监听器数保持不变。堆比预热后增加约 0.92 MiB，采样末段仍有增长，当前证据不足以归因或排除泄漏。这些指标来自 Chromium 的 CDP 页面目标，既没有测进程 RSS，也未覆盖数小时后台空闲、真实浏览器回收、富文本或 Worker。 [Wujie #881](https://github.com/Tencent/wujie/issues/881) · [Wujie #529](https://github.com/Tencent/wujie/issues/529)

## 复跑

从仓库根目录运行 `npm run test:risks`。本地需安装 Playwright Chromium、WebKit 和 OpenSSL。测试生成临时自签名证书，浏览器仅在隔离测试上下文中跳过该证书的信任校验；服务只监听回环地址。默认每个引擎运行 180 秒，可用 `MINISTER_SOAK_SECONDS` 调整时长。

专项用例覆盖独立生产构建中的 React 宿主和 SDK 接入。原框架回归 `npm test` 也已通过，其中包含已有会话、权限、Portal 和发布回滚验收。
