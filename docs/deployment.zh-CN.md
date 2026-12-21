# MFrame 部署与排障

[English](deployment.md)

## 应用入口

- 子应用发布自己的 HTML 和资源，宿主通过受控登记配置获取入口 URL。子应用的深链由部署服务处理。保留回滚窗口内对应的资源。
- 单纯嵌入选择 plain，iframe load 只代表浏览器加载事件。开启连接时，宿主以 SDK 握手判定连接就绪，并提供重试。业务数据另行提供加载和权限状态。
- 主入口使用 `src` 时，修改 `src` 会重新挂载 iframe。希望已有工作区留在原版本时，宿主需保留该实例选中的入口，直到用户关闭或宿主主动切版。进阶的 `url` 写法在首次挂载和重试时读取入口，可以通过更换 React key 立即替换活动实例。
- 使用 `appVersion` 标识子应用构建，协议兼容性由 SDK 管理。获取入口配置时使用适合发布策略的缓存设置，带内容指纹的静态文件可长缓存。

## 嵌入与访问权限

宿主 CSP 的 `frame-src` 允许已注册的子应用来源，子应用 CSP 的 `frame-ancestors` 允许受信任的宿主，同时核对子应用响应中的 `X-Frame-Options`。采用 HTTPS，并根据当前会话配置入口权限、共享状态和可调用能力。业务 API 继续独立校验每次操作。 [frame-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-src) · [frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) · [X-Frame-Options](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Frame-Options)

`MFrame` 接受 `allow`、`sandbox` 和 `referrerPolicy`。使用 sandbox 时应先核对子应用需要的浏览器权限；连接模式要求消息能携带已注册的 origin，因此使用不透明 origin 的沙箱配置时需要调整接入策略。仅对受信任的同源应用开启 Portal。存在样式 CSP 时，通过 `MFrameOutlet` 的 `nonce` 给 SDK 创建的样式节点配置服务端响应对应的 nonce，组件库动态注入的样式也要按其文档配置。

## 常见排障

| 现象 | 如何检查 |
| --- | --- |
| iframe 空白，或者已 `loaded` 但界面不可用 | 直接打开子应用 URL。用浏览器工具检查文档响应、最终重定向地址和嵌入响应头。`loaded` 记录浏览器加载事件。 |
| `START_TIMEOUT` | 检查子应用是否启动了 `MFrameChildProvider` 或 `connectMFrame`，确认子应用公开 origin、子端配置的 `hostOrigin` 以及登录跳转的最终地址。 |
| 已 `ready` 但功能仍在加载 | 检查子应用数据和权限。`ready` 对应 SDK 握手，业务就绪可以另发事件。 |
| 宿主地址变了，子应用还停留在旧页 | 核对 `routing.base` 与 `src`。浏览器端口使用 `useMFrameNavigate`，React Router Declarative 使用 `MFrameRouterProvider`，其他宿主提供导航端口。默认端口监听浏览器历史回放和 hash 变化，宿主直接调用 `history.pushState` 或 `replaceState` 时需通过端口发布。 |
| 跨源时原生路由同步失败 | 让子应用在 iframe 内独立导航。需要共用宿主地址时，选择 `mode: 'controlled'` 并接入子端 SDK。 |
| iframe 持续变高或出现内层滚动条 | 测量随内容变化的根节点，避免根节点使用依赖视口的最小高度。内容超过 `maxHeight` 时在 iframe 内滚动。 |
| 弹窗只出现在 iframe 内 | 可信同源 React 接入检查 `portal`、`MFrameOutlet` 和 `MFrameWrap`。跨源时可通过能力调用请求宿主渲染弹窗。 |

## 部署验收

1. 未登录访问宿主时，受保护入口不会挂载，直接访问业务 API 同样被拒绝。
2. 登录后在 iframe 内验证读取与写入权限。验证会话失效、宿主能力拒绝、退出后的卸载与重新登录。
3. 验证深链、刷新和失败重试，在固定宿主版本下走完 A → B → A。
4. 将目标浏览器、应用来源、是否同站及会话方案记录到部署支持矩阵。真实跨站身份提供商、生产 Cookie 策略与移动端需要在对应环境验收。

仓库的本地浏览器验收用同站双端口、真实 HTTP 请求、HttpOnly 测试会话、viewer/editor 权限和独立构建，覆盖登录、失效、重新登录、权限拒绝、CSP 允许嵌入和回滚。测试登录入口只存在于本地验收服务。
