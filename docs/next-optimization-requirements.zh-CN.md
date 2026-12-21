# ESMApp 下一阶段优化需求

状态为提案。本文定义下一阶段的契约收敛和默认接入路径，暂不代表当前 beta.4 已经提供全部能力。

## 目标

ESMApp 需要让一个 React 全栈子应用通过一条默认路径完成创建、构建、SSR、浏览器激活、路由、请求、错误处理和独立部署。

业务开发者只需要关注页面、路由、loader、action 和业务 API。宿主开发者只需要提供应用地址、入口授权、宿主上下文和宿主路由适配。框架内部 API 继续保留，但不应出现在默认接入示例中。

## 范围

本阶段包含以下内容。

- 收敛子应用生命周期契约
- 增加显式 `hydrate` 和 `replace` 渲染模式
- 提供高层 JSON 请求 API
- 固定宿主路由和子应用路由的所有权
- 让构建阶段检查资源地址和 SSR 安全边界
- 提供完整的默认 React Router 子应用模板
- 让 `esmapp init` 生成可直接构建和运行的应用
- 提供一条适合 Agent 使用的快速开始路径
- 增加跨 Node Host 和 Next.js Host 的统一验收场景

本阶段不包含以下内容。

- 全局 Proxy 沙箱
- 任意第三方应用的零改造兼容
- 跨源同文档 Portal
- 完整 Commerce 业务模板
- 自动修复任意第三方 CSS 的全局副作用

## 默认接入模型

### 子应用开发者

子应用从模板开始。

```sh
npm exec --package=@norejs/esmapp-build@beta -- esmapp init catalog
cd catalog
npm install
npm run dev
```

生成的应用默认使用 React 19、React Router 7 Data Mode 和 ESMApp Fetch Handler。模板必须包含以下文件。

```text
catalog/
  esmapp.config.ts
  package.json
  src/
    entry.server.tsx
    entry.client.tsx
    routes.tsx
    app.css
  public/
```

业务开发者只修改 `routes.tsx`、页面组件、loader、action 和业务 API。

### 宿主开发者

宿主使用服务器适配器准备当前 Fragment，再使用一个 React 组件消费计划。

```tsx
<ESMAppProvider
  context={hostData}
  hostNavigation={hostNavigation}
  transport={transport}
>
  <ESMAppOverlayHost />
  <ESMApp app="catalog" plan={plan} base="/catalog" />
</ESMAppProvider>
```

Next.js 只需要使用 `prepareNextESMApp` 和 `NextESMApp`。React Router、Remix 和原生 History 适配器都需要提供相同的 `HostNavigationPort`。

### 框架开发者

框架开发者维护 Fragment、协议校验、激活、导航、请求、资源、生命周期和诊断实现。`FragmentMount`、`mountFragment` 和 `bootFragment` 属于高级扩展 API，默认文档不以它们作为入门路径。

## 契约优化

### 生命周期契约

`activate` 必须同步返回生命周期对象。

```ts
interface ActivationHandle {
  ready: Promise<void>
  dispose(): void
}

type Activate = (context: ActivationContext) => ActivationHandle
```

运行时必须验证以下条件。

- `activate` 返回值不能是 Promise
- 返回值必须是对象
- `ready` 必须是 Promise 或 thenable
- `dispose` 必须是函数
- `dispose` 必须可以在 `ready` 完成前调用
- `dispose` 必须幂等

非法返回值必须产生结构化错误。

```ts
{
  code: 'ESMAPP_ACTIVATION_INVALID',
  stage: 'activation',
  recoverable: false,
  retry: 'refetch'
}
```

### `ready` 的语义

`ready` 表示首屏已经可以交互。它必须覆盖以下工作。

- React Root 已创建
- 初始数据已经可用
- 初始路由已经建立
- 必要 Provider 已初始化
- 首屏错误已经进入应用错误边界

调用 `createRoot` 本身不能代表 ready。

### 显式渲染模式

Fragment 必须声明渲染模式。

```ts
type RenderMode = 'hydrate' | 'replace'
```

`hydrate` 模式的要求如下。

- SSR HTML 和客户端首轮 React 树语义一致
- 使用 `hydrateRoot`
- 保留 SSR 节点
- 报告 hydration 错误

`replace` 模式的要求如下。

- SSR HTML 只作为启动壳
- 激活前清理或替换 root 内容
- 使用 `createRoot`
- `ready` 只在完整首屏渲染后完成

模板默认使用 `hydrate`。应用显式声明 `replace` 后，CLI 生成对应的激活入口。

### 请求契约

保留原始 `context.request()` 作为底层 Fetch API，同时新增高层方法。

```ts
requestJSON<T>(path: string, options?: RequestInit): Promise<T>
```

`requestJSON` 必须完成以下工作。

- 校验资源路径
- 绑定应用和实例生命周期
- 检查 `response.ok`
- 解析 JSON
- 在解析失败时提供结构化错误
- 报告 URL、HTTP 状态、appId、appVersion、requestId
- 在卸载时中止请求

```ts
interface ESMAppRequestError extends Error {
  code: 'ESMAPP_REQUEST_FAILED' | 'ESMAPP_RESPONSE_INVALID'
  url: string
  status?: number
  appId: string
  appVersion: string
  requestId: number
}
```

默认模板必须使用 `requestJSON`。只有需要 Response、流或文件下载的页面才直接使用 `request`。

### Host Context 和运行时能力

必须明确区分以下对象。

| 对象 | 类型 | 用途 |
| --- | --- | --- |
| `hostData` | JSON | 宿主传给子应用的展示状态 |
| `context.navigation` | Runtime API | 子应用内部路由和 URL 提交 |
| `context.location` | Snapshot API | 读取子应用当前逻辑地址 |
| `hostNavigation` | HostNavigationPort | 宿主地址变化和 Fragment plan 匹配 |
| React Context | React API | 子应用内部组件状态传递 |

导航函数不能放入 JSON hostData。子应用内部路由必须使用 `context.navigate()` 或模板封装的 `useESMAppNavigation()`。

## 路由所有权

宿主负责顶层菜单和工作区入口。

```text
/catalog/products/1
```

子应用负责工作区内部路由。

```text
/products/1
```

子应用内部导航必须经过 ESMApp NavigationPort。

```ts
context.navigate(parseAddress('/products/1'), { replace: false })
```

内部导航必须满足以下条件。

- 更新浏览器历史
- 保留 query 和 hash
- 触发子应用 location 订阅
- 复用当前 React Root
- 不重新请求 Fragment
- 不重新执行 `activate`

宿主菜单导航必须满足以下条件。

- 由宿主 Router 提交地址
- 重新获取授权后的 Fragment plan
- 旧 plan 在新 plan 到达前进入 pending
- 新 plan 提交后替换工作区
- 宿主左侧栏和顶部栏保持可用

## 资源地址契约

构建产物中的所有资源必须归属于应用的 `assetBase`。

CLI 检查必须发现以下问题。

- SSR HTML 中的根路径资源，例如 `/logo.svg`
- 未经过构建处理的相对图片地址
- 内联 CSS 中无法归属到 assetBase 的 URL
- 未处理的字体和 favicon 地址
- 直接从浏览器代码拼接部署域名

推荐写法如下。

```tsx
import logoUrl from './logo.svg?url'

<img src={logoUrl} alt="Logo" />
```

SSR 入口使用构建工具提供的 asset URL 或 `assetBase`。浏览器入口使用 `context.asset()` 或构建时 import。

## CLI 需求

### `esmapp init`

```sh
esmapp init <directory>
```

要求如下。

- 目录不存在时创建目录
- 目录非空时拒绝覆盖，除非提供 `--force`
- 默认生成 React Router Data Mode 模板
- 支持 `--render-mode hydrate`
- 支持 `--render-mode replace`
- 支持 `--app-id <id>`
- 支持 `--package-manager npm|pnpm|yarn`
- 生成可执行的 `dev`、`build`、`check`、`start` scripts
- 生成锁定的 ESMApp 版本
- 生成 README 和接入说明

### `esmapp check`

`check` 是减少 Agent 误用的关键入口。它必须检查：

- `activate` 是否同步返回
- lifecycle 是否包含 `ready` 和 `dispose`
- renderMode 与入口实现是否匹配
- SSR 是否访问 `window`、`document` 或 `localStorage`
- SSR 资源是否包含未处理的根路径 URL
- 是否混用 Minister Frame SDK
- 是否使用未声明的宿主全局变量
- 是否遗漏业务请求的状态检查
- 是否存在未释放的路由订阅
- 应用 manifest 是否完整

### `esmapp dev`

开发服务器必须提供：

- 独立运行的子应用预览
- SSR HTML 查看
- 浏览器激活状态
- request 和 diagnostic 日志
- 当前 appVersion
- 当前 target address
- 资源加载失败提示

## 默认模板的验收要求

生成的空白应用必须通过以下验证。

- 无 JavaScript 时能看到 SSR 内容
- `hydrate` 模式无 hydration error
- `replace` 模式无残留启动壳
- 业务页面可以使用多个路由
- query 和 hash 可以保留
- 子应用内部导航不重新激活应用
- 宿主导航可以替换 Fragment
- 浏览器前进后退可以恢复页面
- `requestJSON` 可以处理成功和失败响应
- 资源路径不会请求宿主根目录
- Dialog 或 Portal 可以使用宿主 overlay 容器
- 应用卸载后请求、订阅、Root 和 overlay 都被清理
- JS 入口失败时宿主显示可重试错误
- Node Host 和 Next.js Host 使用同一个子应用产物

## 文档优化

默认文档只保留一条业务接入路径。

```text
Quickstart
  ↓
Create child app with CLI
  ↓
Implement routes and loaders
  ↓
Build and check
  ↓
Consume from Node or Next host
```

文档必须将 API 标记为以下三类。

- Required，默认业务必须使用
- Optional，特定场景使用
- Advanced，框架适配器和自定义宿主使用

`prepareFragment`、`mountFragment`、`FragmentMount` 和底层 wire contract 必须从默认快速开始文档移到 Advanced 区域。

## 完成定义

本阶段完成需要同时满足以下条件。

- 契约类型、运行时校验和 CLI 检查保持一致
- 默认模板不需要手写全局 bridge
- 默认模板不需要手动实现 `dispose`
- 默认模板不需要手动拼接 asset URL
- 默认模板不需要手动解析 Response
- 默认模板不需要手动区分宿主导航和子应用导航
- Node 和 Next Host 通过相同验收套件
- 文档中的默认示例可以直接复制运行
- 所有失败阶段都有结构化错误和重试策略

## 优先级

```text
P0 运行时强校验 activate 生命周期
P0 默认模板和 esmapp init
P0 esmapp check
P1 renderMode
P1 requestJSON 和请求诊断
P1 固定内部导航入口
P1 资源 URL 构建检查
P1 Next、Node 统一验收
P2 文档重构和迁移指南
P2 Commerce 业务接入
```
