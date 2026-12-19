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

## 长跑复查与归因

原风险用例将时长提高到 600 秒。Chromium 完成 3,319 轮，Playwright WebKit 完成 880 轮，两者均通过生命周期和事件应答断言。两边内存表现不同，功能通过无法作为内存通过的依据。

### Chromium

- 原风险用例 GC 后 JS 堆由 5,050,040 B 升至 5,984,684 B。大部分增长发生在前 300 轮，最后 1,500 轮的采样约在 5.69–5.74 MiB 之间。文档数始终是 3，监听器数始终是 502。
- 以同一套 Playwright 操作重跑 180 秒、1,166 轮，拍摄首尾堆快照。新增长主要包括 V8 代码类节点约 565 KB、字符串约 315 KB。字符串中约 305 KB 来自 Playwright 注入的 `injectedScript.ts` 代码。快照内标记为 detached 的节点总数前后都是 4，未见子文档或子 window 累积。V8 代码类包含运行时编译和反馈数据，无法仅凭类别把每个字节归给某个库。[Chrome 堆快照指南](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots)
- 原生 iframe 也能看到浏览器原生堆增加。去掉频繁的 Playwright 定位，用页面内批量挂载控制后，开启 JIT 的 connected 组仍有预热增长；关闭 JIT 后 JS 堆增长明显收敛。资源计时条目会到达约 250 的缓冲上限，在两组均完成 280 轮的对照中，禁用资源计时使条目由 250 降为 0，但原生堆末值仍为 727,520 B，开启时为 761,016 B。
- 另有两个 connected 实例持续挂载并保持页面空闲 600 秒。GC 后 JS 堆只增加 5,420 B，文档数、节点数和监听器数保持稳定，结束后两个实例均能应答。

8 分钟的等速对照每轮卸载两个 frame，然后采样宿主。下表是第 30 轮预热后至结束的数据。

| Chromium 对照 | 总轮次 | GC 后 JS 堆增量 | 浏览器原生堆末值 | 快照 detached 节点 |
| --- | ---: | ---: | ---: | ---: |
| 原生 iframe | 1,540 | +235,656 B | 2,401,344 B | 0 → 0 |
| connected | 1,530 | +361,140 B | 2,401,952 B | 0 → 0 |
| connected，关闭 JIT | 1,530 | +57,148 B | 2,431,768 B | 0 → 0 |

三组全程保留 1 份文档、15 个 DOM 节点和 158 个监听器。原生堆由约 0.38 MB 升至约 2.4 MB，三组都在增长；汇总 RSS 则随采样波动。脚本分别收集 V8 堆、embedder 堆和进程 RSS。进程 RSS 求和可能重复计算共享映射。

在 Chromium 145.0.7632.6 用例里，观察到的约 0.9 MiB JS 堆增长与 V8 代码预热、测试脚本注入和浏览器计时对象有关，没有发现卸载时持续保留子文档的证据。浏览器原生堆与进程内存单独观察。

### Playwright WebKit

原风险用例尾段用 macOS 14.7.1 的 `vmmap` 单独观测 Playwright WebKit 26.0 的 WebContent 进程，物理占用约 **3.7 GB**。其中 WebKit Malloc 区域有约 3.4 GB 的 swapped/compressed 记账。这个数字是进程的物理占用口径，不能与 Chromium 的 GC 后 JS 堆直接比较。

移除 Minister 的对照仍复现：

- React 宿主只使用原生 iframe，进程物理占用从约 180.5 MB 升到约 1 GB。另一个在原生 iframe 内加 Playwright locator 的对照约 186 秒、395 轮升到 1.7 GB。connected 对照约 185 秒、520 轮，从 210.6 MB 升到 1.9 GB。SDK 和 React 受控路由都不是增长的必要条件。
- 父页面用 DOM API 创建和销毁两个 iframe，子应用改成不含脚本的静态 HTML。没有 React 渲染、SDK 握手或对子文档的 Playwright locator，物理占用仍由 65.8 MB 升到 706.1 MB（约 189 秒、累计 590 轮）。
- 子文档进一步改成 `srcdoc`，资源计时条目仍为 1，物理占用从 63.8 MB 升到 472.1 MB（约 127 秒、累计 400 轮）。HTTP 请求、跨源部署和加载业务脚本都不是复现所必需的条件。

问题已缩小到本机 Playwright WebKit 的 iframe 文档反复创建和释放路径。当前 `vmmap` 因本地架构差异无法读取完整 malloc zone 细节，具体保留对象和分配栈仍未确定。没有实机 Safari 数据，不能将结果扩展为 Safari 版本结论。高频重建 iframe 应单独验收；子路由和工作区内普通交互使用已有实例即可。

### 诊断命令

```bash
MINISTER_SOAK_SECONDS=600 npm run test:risks
MINISTER_SOAK_SECONDS=180 MINISTER_RISK_HEAP_OUTPUT=dist/risk-profile npm run test:risks -- --chromium-only
npm run test:memory
MINISTER_MEMORY_SECONDS=180 npm run test:memory -- --webkit native connected
MINISTER_MEMORY_SECONDS=120 npm run test:memory -- --webkit dom-static srcdoc-static
```

`test:memory` 将 Chromium 首尾堆快照写到 `dist/memory-*`，并在 stdout 输出时间、轮次、DOM 计数、堆和进程 RSS。WebKit 对照串行启动，macOS 上尝试将 WebContent PID 与 `ps`、`vmmap` 数据对应；其他平台只提供工作负载结果。独立运行能避免别的 WebKit 进程干扰归属。长跑曾在较高并发下见到原生及 connected 两组的就绪超时，诊断脚本记录超时并使该组最终失败，降低压力后复跑用单独的日志记录。
