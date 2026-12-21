# Minister Frame 技术规范

[English](iframe-spec.md)

本文落实 [R01–R12](requirements.zh-CN.md) 和 [Wujie](https://github.com/Tencent/wujie)。实现以独立 npm 包及 React 适配为入口。文中的验收条件是交付门槛，支持矩阵以实际结果为准。

[宿主 SDK 规范](host-sdk-spec.zh-CN.md) 描述尚未发布的 React 宿主组件和双向路由，当前发布包以本文和接入指南为准。

## 1. 接入与职责

- 宿主配置应用标识、实例标识、初始 URL、模式、可用能力和状态投影。实例标识在同一 Provider 内唯一。不同挂载实例即使 URL 相同，也拥有独立 iframe、连接、调用、订阅和 Portal 资源。
- `nativeRouting` 和 Portal 限于可信同源应用，由宿主显式开启。跨源应用使用原 URL 在可见 iframe 中运行。需要跨源协作时，通过 `connected` 模式发送消息，宿主按实例显式授权能力。Minister 以浏览器公开入口的 origin 判断同源。
- `plain` 模式允许无 SDK 的 URL 挂载。可观测状态为 `loading`、`loaded`、`disposed`，其中 `loaded` 只表示观察到浏览器的 iframe load。浏览器的跨源 load 无法证明 HTTP 状态、嵌入策略或业务启动成功。
- `connected` 模式提供 `loading`、`connecting`、`ready`、`failed`、`disposed`。缺省模式按兼容当前 SDK 保持 `connected`。宿主提供状态通知、加载及错误视图和重试入口，宿主导航继续工作。错误码至少区分启动超时与协议不兼容；重试创建新 iframe，清理旧连接并用当前声明的 URL 和路由。
- 子应用的浏览器端客户端可独立于 React 使用。React 层提供 `MinisterApp`、`MinisterOutlet`、`MinisterWrap` 与外部状态订阅。子应用可独立打开，使用本地导航和本地业务能力；嵌入连接功能由应用入口一次接入。
- 已挂载 iframe 在受控路径变化时保持文档。入口配置改变表示下次重试或重新挂载使用新入口；宿主显式改变实例 key 可立即重载。跟随路由渲染时，宿主可持续提供当前路由对应的启动 URL，SDK 不因此重建当前文档。

### 公共入口

| 入口 | 契约 |
| --- | --- |
| `<MinisterApp mode="plain" url={url} />` | 仅 iframe 挂载，`loaded` 只代表浏览器 load |
| `<MinisterApp url={baseUrl} nativeRouting={{ base, fallback }} />` | 同源 iframe 原生路由，宿主在首次加载时映射深链，在子应用导航后替换顶层 URL |
| `<MinisterApp mode="connected" url={url} path={path} onNavigate={commit} />` | `onStatus` 接收实例状态，`renderStatus(status, retry)` 可定制提示；ready 代表 SDK 可交互，业务就绪可另发事件 |
| `connectMinister(options)` | `navigate`、`emit`、`on`、`invoke`、`observeHeight` 及 `getSnapshot/subscribe`；尚未连接时的调用失败使用明确错误码 |
| `MinisterApp.events` 与宿主客户端回调 | 声明宿主接收事件。事件处理器可回发；宿主获得实例发送函数后可主动发送，关闭后的句柄停用 |
| `MinisterOutlet` / `MinisterWrap` | Outlet 声明宿主渲染和样式入口。Wrap 可提供 fallback，缺目标时返回该 fallback，缺省可通过稳定错误替代 |

## 2. 生命周期、协议和来源

握手信封为 `{ protocol, type, version, generation?, session?, … }`，消息家族标识跨主版本保持稳定，版本为整数。业务消息的身份是宿主 generation 与子 SDK session 的组合，路由和状态 revision 各自独立。双方用精确 HTTP(S) origin 和相应 WindowProxy 校验 window 消息；拒绝空、星号、非 HTTP(S) 配置。每类消息按字段、方向和当前连接代次校验。

| 消息 | 方向 | 语义 |
| --- | --- | --- |
| hello | 子到主 | 请求重发当前挑战。允许 SDK 晚启动；不得改变代次、赋权、推迟启动截止时间或撤销当前连接 |
| challenge | 主到子 | 宿主观察到 iframe load 后生成不可复用的随机值，同时撤销上一次连接；新挂载、重试和入口替换以新 iframe 隔离 |
| confirm | 子到主 | 子端回显当前挑战、SDK 会话和其支持的主版本。宿主只接受来源正确、挑战匹配的确认；已绑定代次只接受相同会话的重复确认 |
| welcome / rejected | 主到子 | 宿主接受后发送初始路由与状态投影，或以稳定的错误码拒绝不支持的版本。重复确认不产生新连接或重复副作用；重复欢迎分别合并严格更新的状态与路由 revision；可携带应用构建标识 |
| close | 子到主 | 只接受当前代次与会话。撤销旧连接并重新发起挑战；持久化 pagehide 不发送 close |
| navigate / route | 各有固定方向 | 子端发路由意图，宿主回放规范路径或拒绝。路由修订号由宿主权威生成 |
| event / invoke / result / cancel / state / height | 按功能约定 | 都在握手成功后发送，携带当前挑战、会话和协议版本；状态只由宿主下发，高度只由子端上报 |

首次就绪期限从挂载开始，覆盖迟迟未发出 load 的情况；首次 load、`hello` 和重复确认都不延长期限。ready 后收到新 load 或有效 close 才启动新的期限。失败为本次挂载的终态，只有显式重试能恢复。浏览器无法区分的 CSP、XFO 和 HTTP 错误通过握手超时报告。宿主只在自己发起 iframe 替换、看到新的 load 或收到有效的关闭通知时撤销旧连接；跨源页面自行开始导航的瞬间可能无法察觉。子端正常关闭发送 best-effort 通知，宿主卸载无需等待远端。BFCache 的持久化 pagehide 保留监听，pageshow 重新发送 hello；同一挑战重复欢迎保持幂等。同一文档只有一个客户端会话；显式关闭后重接绑定新挑战，StrictMode 清理与重接需保持同一规则。不同挑战使客户端清理旧状态与挂起调用，恢复后重新获取投影。

能力和事件按实例配置允许名单。源自同一 origin 的不同 iframe 仍通过 WindowProxy 与挑战隔离。同源 Portal 面向受信任应用，SDK 权限控制与浏览器同源权限分别适用。直接 HTTP(S) 配置限制、嵌入策略和业务 API 权限由部署、宿主注册与服务端授权共同落实。

## 3. 路由与高度

### 路由

`nativeRouting` 仅适用于浏览器可读写的同源 iframe。首次挂载按注册前缀映射深链。之后子应用用原有 router 和 History API 更新自己的文档，宿主观察 load、History API、popstate 与 hashchange，将当前位置镜像到顶层 URL。镜像采用替换，避免为同一个 iframe 导航再添加顶层历史项。跨菜单历史回放依赖保留同一个 iframe。启用时，父端不同时传入受控的 `path`、`routeEpoch` 和 `onNavigate`。子应用可另行使用 connected SDK 获得消息与状态能力。[配置和示例](integration.zh-CN.md#同源原生路由)

下文描述 SDK 受控路由。

宿主拥有顶层历史。无委托配置时子应用使用独立路由。启用委托时，宿主按路径段识别前缀，移除前缀后把路径、查询串和 hash 映射到 iframe 初始 URL。刷新和直接打开使用同一映射。宿主可选择拒绝不属于应用的路由；拒绝时发送当前权威路径及关联请求号。SDK 接受规范的应用根相对路径，拒绝协议相对、反斜杠、控制字符、点路径段及已编码的分隔符或点段；查询值里的编码和重复键保留。

同一顶层地址在同一时刻只由一个委托实例提交导航，宿主配置该归属；其他实例可独立导航。子端意图包含递增请求号、已见的宿主路由 epoch 和 `push`、`replace` 或非零整数 `go`。宿主以同步提交的历史变化更新权威路径。当前 epoch 的连续意图可以按序提交；外部导航、POP 或连接更新提升 epoch，此前的客户端意图拒绝并回放当前路径。宿主回放含单调 revision、epoch、动作及可选请求回执。客户端丢弃旧 revision，同 revision 的回执仍可读取。回放不会反向发送导航。SDK 路由变化通过 replace 投影到 iframe。委托的 `go(n)` 直接交给浏览器，结果由后续 POP 更新，未发生 POP 时保留当前地址；不挂起 RPC。委托的 `go(0)` 不触发刷新。顶层和子端只同步 URL，路由 state 不跨文档传输，key 在适配器内生成。

首个验收使用 React Router 7 Declarative API，以公开的 `Router`、`Link`、`useNavigate`、`Navigate` 实现一次入口适配。验证链接、程序式 push/replace、组件重定向、回放、深链、query/hash 和一个浏览器历史条目。允许配置宿主 permalink 供修饰键或新标签使用。普通外链和完整文档导航遵循浏览器行为并重新握手；Data Mode loader/form、Next.js Router 和任意 window.history 拦截分别验收后再声明支持。

### 高度

固定高度模式忽略测量值。自动模式由子 SDK 测量内在内容根，通过 ResizeObserver 按动画帧合并、去重；主端对有限值取整并钳制到配置范围。超过上限保留 iframe 的原生滚动。内容根不依靠 iframe 当前高度定义其所需高度，vh/百分比造成的循环布局是接入约束。卸载结束观测与待执行的帧。验证增减、异步变化、重复上报与浮层稳定性。

## 4. 通信与共享状态

- 事件是有范围的单向通知。宿主和子应用可主动发送，应用显式配置宿主接收处理器。订阅返回清理函数。
- 能力调用是子应用对宿主的 RPC。同一连接使用单调正整数 ID。子端有有限时长和可选 AbortSignal，超时/取消删除待处理记录并发 cancel。宿主独立限制执行时间，用 AbortController 通知处理器。销毁、新连接和超时停止等待，迟到结果无效。公开错误码包括 `NOT_READY`、`UNKNOWN_CAPABILITY`、`TIMEOUT`、`ABORTED`、`DISCONNECTED`、`CAPABILITY_FAILED`。宿主的实现异常不跨边界传递。无自动重放，是否发生了业务副作用由业务判断。
- 宿主为单个实例提供只读状态投影。只发送显式公开的共享键及 JSON 值；可用空对象撤回全部键。首个 welcome 含完整投影，每次更新发送完整投影和当前连接内单调 revision。接收方忽略旧 revision。缺键与 null 不同；重连先清旧投影。客户端提供稳定的 `getSnapshot/subscribe`，React Hook 以外部快照订阅。状态区分连接中、就绪、已断开，调用方可检查键有无；此前已交给业务的数据无法经授权撤回。
- 配置的能力、事件和共享状态是三条独立通道。能力用于请求写入宿主状态，业务事件用于通知其他功能。

## 5. 渲染、故障与部署

原生 iframe 是应用默认视图。跨源共享弹层由宿主能力渲染，取消信号清理宿主弹层；调用方负责在用户正常关闭后恢复触发按钮焦点。同源可信 Portal 必须由宿主显式启用并声明 Outlet。每个实例在同名 Outlet 中有独立容器，嵌套 Dialog/Select 使用该容器。Shadow Root 负责 CSS 选择器边界，宿主可显式注入主题样式。Outlet 缺失或晚注册时使用可选 fallback，目标可用后挂载；Outlet 移除时回收并恢复 fallback。Portal 容器拆除前尽力同步释放子 React 效果，宿主仍负责回收容器。现行 Radix 浮层按宿主策略仲裁，不能假定两套任意第三方模态可并存。验收需至少覆盖 A/B 普通 Portal 隔离、单个嵌套模态的焦点和滚动/指针恢复。

入口授权、嵌入策略、业务 API 权限、真实会话和部署回滚由宿主与子应用服务协作。首期本地验收分别使用同源可信和跨 origin 同站；跨站环境的登录、重定向和浏览器会话策略在目标部署验证后再声明。发布验收固定宿主构建，加载独立业务构建 A、B，再切回 A，以应用响应或界面内的独立构建标识核验。登记 B 时正在运行的 A 保持原实例，新挂载或重试使用 B；回滚后新挂载或重试运行 A。宿主可显式重建运行中的实例。稳定入口可通过服务端配置切版，哈希资源保留到回滚窗口结束；业务版本与协议版本分别记录。

## 6. 实施与验收

1. **运行核心**。保留当前两种渲染和路由的浏览器回归，新增 plain/connected、超时重试、迟到消息、协议拒绝、双实例、RPC 取消与超时和共享状态权限验收，补测 StrictMode 重跑与连接恢复。
2. **接入适配**。实现一次 React Router Declarative 接入，保留业务 Link 和导航 API，新增同源 Outlet 隔离和真实宿主样式验证。提供包导出、类型和已支持能力说明。以 npm pack 产物安装到独立于工作区的消费者，核验公开出口及类型、无 React 客户端导入与独立打开。
3. **发布与生产门槛**。以同宿主构建验证独立 A/B/A 和恢复，验证实际环境的会话与授权、真实失败 UI、CSP 配置与诊断。尚未验证的生产会话、实机浏览器和框架适配列入支持矩阵，无需阻塞 SDK 本地实现。

浏览器首批矩阵为 Chromium 和 Playwright WebKit 自动化，Safari 实机单独记录。真实部署、跨站 SSO、Data Mode 与更多框架、SSR、保活和构建期沙箱在独立工作中验收。所有对外支持声明以通过的测试为准。

## 7. 审查与验证记录

| 阶段 | 第一轮结论及修订 | 第二轮结论 |
| --- | --- | --- |
| 方案 | 三个独立视角要求补齐连接身份、宿主路由所有权、同源 Portal 约束、发布和会话的验收边界 | 运行时、开发者接入和发布三组复审均通过，可进入 spec |
| Spec | 增加连接 challenge 与客户端 session、失败终态、路由 epoch、共享状态修订号、出口类型及独立构建验证 | 三组复审均通过，进入实施 |

运行 `npm test` 复现协议、渲染、路由、共享状态、失败恢复和发布验收。运行 `npm run test:package` 复现打包后独立消费验证。当前通过条件详见 [需求验收进度](requirements.zh-CN.md#6-范围与验收进度)。真实部署会话与授权和生产浏览器实机需在目标环境验收。
