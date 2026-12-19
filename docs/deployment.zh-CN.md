# 部署和版本切换

[English](deployment.md)

## 应用入口

- 子应用发布自己的 HTML 和资源，宿主通过受控登记配置获取入口 URL。子应用的深链由部署服务处理。保留回滚窗口内对应的资源。
- 单纯嵌入选择 plain，iframe load 只代表浏览器加载事件。开启连接时，宿主以 SDK 握手判定连接就绪，并提供重试。业务数据另行提供加载和权限状态。
- 宿主切换入口配置后，新挂载和重试使用当前入口。正在运行的实例保留当前发布，计划立即切换时更换实例 key。
- 使用 `appVersion` 标识子应用构建，协议兼容性由 SDK 管理。获取入口配置时使用适合发布策略的缓存设置，带内容指纹的静态文件可长缓存。

## 嵌入与访问权限

宿主和子应用服务应采用实际部署所需的 HTTPS、嵌入响应头和权限校验。宿主 CSP 的 `frame-src` 允许已注册的子应用来源，子应用 CSP 的 `frame-ancestors` 允许受信任的宿主。SDK 校验消息来源、窗口和连接。宿主的入口登记、可读状态及可调用能力应根据当前会话配置，业务 API 继续独立鉴权。参见 [frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) 与 [iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe)。

`MinisterApp` 接受 `allow`、`sandbox` 和 `referrerPolicy`。使用 sandbox 时应先核对子应用需要的浏览器权限；连接模式要求消息能携带已注册的 origin，因此使用不透明 origin 的沙箱配置时需要调整接入策略。仅对受信任的同源应用开启 Portal。存在样式 CSP 时，通过 `MinisterOutlet` 的 `nonce` 给 SDK 创建的样式节点配置服务端响应对应的 nonce，组件库动态注入的样式也要按其文档配置。

## 部署验收

1. 未登录访问宿主时，受保护入口不会挂载，直接访问业务 API 同样被拒绝。
2. 登录后在 iframe 内验证读取与写入权限。验证会话失效、宿主能力拒绝、退出后的卸载与重新登录。
3. 验证深链、刷新和失败重试，在固定宿主版本下走完 A → B → A。
4. 将目标浏览器、应用来源、是否同站及会话方案记录到部署支持矩阵。真实跨站身份提供商、生产 Cookie 策略与移动端需要在对应环境验收。

仓库的本地浏览器验收用同站双端口、真实 HTTP 请求、HttpOnly 测试会话、viewer/editor 权限和独立构建，覆盖登录、失效、重新登录、权限拒绝、CSP 允许嵌入和回滚。测试登录入口只存在于本地验收服务。
