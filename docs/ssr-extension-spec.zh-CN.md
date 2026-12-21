# ESMApp v1 全栈嵌入契约

[English](ssr-extension-spec.md)

ESMApp 面向可信第一方子应用。子应用发布一个全栈应用，由同一个 Fetch handler 提供 SSR 片段、浏览器资源和业务 API。宿主保留页面外壳、入口授权和浏览器历史，在工作区内渲染片段并激活交互。React Router 7 Data Mode 是参考子应用模板，Node HTTP 和 Next.js App Router 是参考宿主。

本规范对应仓库中的 `0.1.0-beta.10` 实现。Minister Frame 是独立方案，使用独立仓库与包。ESMApp 的浏览器代码在宿主页权限下执行，服务端代码仅在部署其 handler 的进程运行。

## 1. 责任与分层

| 层 | 对外提供 | 直接依赖 | 判断这一层是否成立 |
| --- | --- | --- | --- |
| L0 平台 | HTTP、Fetch、URL、JSON、ESM、AbortSignal | Node 22.12+ 与现代浏览器 | HTTP 片段和 ESM 可被独立请求 |
| L1 契约 | 目标标识、请求编码、响应验证、激活和导航端口 | L0 | 同一响应得到确定的挂载计划，非法目标和资源无法生成计划 |
| L2 应用端 | 统一 Fetch handler、SSR renderer 接口、静态资源清单、授权与 API 分派 | L1 | 只启动应用即可访问片段、资源、API 或独立预览 |
| L2 消费端 | 注册、授权、片段获取、挂载、生命周期、pathname 导航 | L1 | 不依赖子应用路由器可以完成消费 |
| L3 适配 | React Router 实现、React 宿主组件、Node HTTP 监听和 Next.js 宿主示例 | 对应 L2 端口和框架公开 API | 同一个应用归档可以由两种宿主使用 |
| L4 作者工具 | Vite 构建、模板、CLI | L1、L2 应用端和 Vite | 由空目录初始化、构建、检查并启动合规应用 |

应用端与消费端分别实现同一契约，互不读取对方的内部构建配置。应用处理服务端 loader、action 或业务 API、业务权限和数据。宿主处理菜单、挂载位置、入口权限和跨应用导航。部署决定运行哪份构建，负责回滚、旧资源保留和 API 过渡。

```mermaid
flowchart TD
  Tools["模板、CLI、Vite 构建"] --> App["应用运行时"]
  Routes["React Router 业务代码"] --> App
  Next["Node / Next.js / 其他宿主"] --> Host["宿主运行时"]
  App --> Wire["ESMApp v1 契约"]
  Host --> Wire
  Wire --> Web["HTTP / Fetch / URL / ESM"]
```

## 2. 子应用的交付

`esmapp build` 在临时输出中完成浏览器和服务端构建，检查文件后将结果放入 `dist/app/`。

```text
dist/app/
  manifest.json                  应用内部索引
  server/index.mjs               导出 manifest 和 createHandler({ base })
  server/start.mjs               Node 运行入口
  server/render.mjs              业务 SSR 和 API 实现
  browser/entry-<hash>.mjs       导出 activate(context)
  browser/style-<hash>.css
  browser/chunks/<name>-<hash>.mjs
  browser/<media>-<hash>.<ext>
```

浏览器入口由 Vite 构建并保留 ESM 导出，CSS、分包和媒体保留产物之间的 URL 关系。默认关闭 `publicDir`，模板从模块导入静态资源。配置可以分别传入 `clientPlugins` 和 `serverPlugins`。两端共用的转换可以分别配置同一个 Vite 插件工厂。浏览器构建拒绝导入服务端入口和 `*.server.*` 模块。构建插件需要符合各自的 Vite 运行模式，检查及浏览器回归应覆盖其产物。

交付包包含产物及运行依赖。它支持两种拓扑。

| 拓扑 | 如何运行 | 浏览器从哪里取资源 |
| --- | --- | --- |
| 独立服务 | `node dist/app/server/start.mjs`，也可以使用 `esmapp start` | 注册的公开 `appBase` |
| 宿主进程挂载 | 导入 `createHandler`，用宿主服务器把公开前缀分发到 handler。片段可以进程内调用 | 同一 handler 负责公开前缀下的 ESM、CSS、媒体和 API |

`appBase` 是带末尾斜杠的绝对 HTTP(S) URL。路径前缀属于应用入口，转发时 handler 看到对应的 origin 和完整应用路径。独立服务没有强制的 CDN 或静态站依赖。浏览器产物可以由 CDN 缓存。应用的 `server/` 和内部清单没有 HTTP 静态映射。

## 3. HTTP 传输

所有应用端点相对于 `appBase`。

| 端点 | 响应和约束 |
| --- | --- |
| `GET _esmapp/fragment` | 入口鉴权后执行 renderer。返回 JSON，`Cache-Control: private, no-store` |
| `GET/HEAD _esmapp/assets/*` | 仅公开清单内的浏览器文件，提供对应 MIME、`nosniff`、公开 CORS 和 immutable 缓存 |
| `api/*` | 业务 handler 验证登录、权限和请求内容，响应私有且不缓存 |
| 业务页面路径 | 模板的独立 SSR 预览，可在接入宿主前验证完整应用 |

片段查询参数包括 `protocolMajor`、`appId`、`instanceId`、`generation`、`requestId`、`pathname`、`search`、`hash`、`mount`。`mount` 是宿主路径前缀，用于应用生成 SSR 时可点击的宿主业务链接。相同参数只能出现一次。计数为正安全整数。子路径以斜杠开头，拒绝空段、点段、反斜杠和编码路径分隔符。重复的业务查询键和顺序保留在单一 `search` 字段内。浏览器 hash 不经过文档 HTTP 请求，首屏服务端 hash 为空，客户端从当前地址恢复。

```ts
type ChildAddress = { pathname: string; search: string; hash: string }

type Target = {
  appId: string
  instanceId: string
  generation: number
  requestId: number
  address: ChildAddress
}

type FragmentV1 = {
  protocolMajor: 1
  target: Target
  appVersion: string
  html: string
  snapshot: JSONValue
  browser: {
    entry: string
    styles: string[]
    assetBase: string
    apiBase: string
  }
}
```

| HTTP 状态 | JSON 区分字段 | 宿主行为 |
| --- | --- | --- |
| 200 | `{ kind: 'fragment', fragment }` | 核对协议、完整目标和公开资源范围，生成挂载计划 |
| 200 | `{ kind: 'redirect', to, replace }` | `to` 是子地址，由宿主映射为自身路由。首屏参考宿主发出 HTTP 重定向 |
| 404 | `{ kind: 'not-found' }` | 保留外壳并显示找不到工作区页面 |
| 400、401、403 或其他状态 | 应用错误 | 分别按协议或上游故障、拒绝访问展示。宿主禁止跟随片段 HTTP 重定向 |

宿主将资源地址解析到注册应用基址，并要求 ESM/CSS 在 `_esmapp/assets/` 下、API 基址在 `api/` 下。浏览器计划包含解析后的绝对 URL。应用内部清单由同一构建生成，宿主只消费片段返回的引用。

`protocolMajor` 决定协议兼容性。`appVersion` 默认为子应用 `package.json` 的版本，可通过配置覆盖，用于日志和诊断。它可以在稳定入口的连续请求间变化。各部署应保存旧客户端还可能访问的指纹产物，并保持对应的业务 API 兼容。已运行的实例继续使用它接收的模块，宿主刷新或重试时从稳定入口获取新的片段。应用级滚动发布和回滚使用各自平台的发布流程。

## 4. 宿主消费与生命周期

1. 宿主匹配已注册的 `base`，先检查入口权限。最长的已注册路径前缀优先匹配，`/catalog` 不匹配 `/catalogue`。
2. 宿主将浏览器路径映射为子地址，选择挂载实例和请求目标。服务端通过显式接入的身份信封或凭据访问应用。片段请求有取消信号和独立超时。
3. 子应用再次鉴权并执行 loader，用实例级 `identifierPrefix` 生成 SSR HTML。返回浏览器可见的业务快照和资源引用。
4. 宿主校验返回目标并在工作区输出 HTML。宿主框架安全传递 plan，直接嵌入 JSON 时使用 `escapeJSON`。SSR 宿主可以输出对应的 CSS link 供浏览器提前加载。
5. 浏览器校验容器归属，等 ESM 和 CSS 可用后调用 `activate(context)`。同一个根节点同一时刻允许一个活动挂载。只有仍有效的挂载可以进入 ready。
6. 页面切换或工作区卸载时，调用方释放挂载和导航端口。框架取消挂载等待与 SDK 请求，调用子应用的 `dispose`。子应用释放 React、内部 router、监听和自己的弹层。宿主负责其提前插入的样式标签与外壳。

`ActivationContext` 包含 `root`、可选的 `overlayRoot`、`target`、`snapshot`、初始的 `hostContext`、`getHostContext`、`subscribeHostContext`、`identifierPrefix`、`signal`、`location.getSnapshot/subscribe`、`navigate/href`、`asset`、`request` 以及 `reportError`。激活入口返回 `{ ready: Promise<void>, dispose(): void }`。浏览器无法撤销已经开始的原生模块下载。取消后运行时停止调用该挂载的激活逻辑。应用应避免模块顶层全局副作用。

### 子应用如何使用运行时 SDK

子应用在 `activate(context)` 显式接入宿主提供的 SDK。框架适配器将能力传给路由、loader 和 action，业务代码可继续使用所选路由框架的接口。每次挂载获得自己的上下文与生命周期。子应用在激活时创建实例状态，并在卸载时通过 `dispose` 释放自己的副作用。

`request` 根据应用 API 基址解析地址，通过宿主提供的 `transport` 发送，并随实例卸载取消。宿主可在创建实例的传输函数中绑定应用与实例标识，记录由该函数发出的请求。`navigate` 和 `href` 将子地址交给宿主导航端口，`asset` 解析应用资源地址。业务 API 始终由服务端校验用户和业务权限。

构建流程生成 SSR、ESM 和资源清单。子应用的浏览器代码以宿主页面权限运行，原生 `fetch`、`history` 和 `localStorage` 保留浏览器行为。运行时仅管理通过 SDK 提交的操作。需要浏览器强制隔离的应用使用独立来源的 iframe。

当前版本的 `ActivationContext` 尚无持久化存储接口或通用事件总线。应用维护实例状态和副作用。宿主可以通过注册时的 `context` 回调发布白名单展示上下文，子应用服务器在 SSR 阶段读取同一个值，浏览器端由 `WorkspaceAppProvider` 和 `useSyncExternalStore` 继续提供。当前 `transport` 支持宿主接入请求日志，构建清单支持查询已交付的资源。统一观测事件与浏览器分包加载归因属于后续能力。

同一页面通过宿主定义的容器和导航端口扩展实例数量。默认 `createPathnameNavigation` 适用于同一时刻一个占用顶层 pathname 的工作区。多个同时活跃的工作区需要独立端口及实例 ID，宿主保存每个位置当前的代次。对同一个工作区发起并行 SSR 请求的宿主，只有在拿到与当前代次和请求号匹配的计划后才能提交它。参考 HTTP 宿主每个入站页面请求只提交一个 plan。

`prepareFragment` 返回 plan、not-found 或子路由 redirect，并通过结构化错误区分拒绝、超时、取消、协议和上游失败。参考宿主保留导航并提供从稳定入口重取的链接。浏览器激活失败时卸载挂载，React 宿主同时提供激活重试和重载文档。模块加载失败后应重新加载文档以重新获取入口。

### 路由、取数和写入

宿主持有顶层历史。子应用的业务链接由 `href` 生成，普通点击经 `navigate` 请求宿主提交。修饰键、新标签页和刷新沿真实链接进入 SSR。宿主提交后的地址驱动子应用内存路由，前进和后退由 `popstate` 回放。Next.js 参考宿主使用原生 History API 和公开 Proxy 配置保留原始查询串，宿主菜单可继续使用 Next 的导航。

React Router 模板在服务器用 `createStaticHandler` 和 `StaticRouterProvider hydrate={false}`。浏览器以服务器提供的 `loaderData` 和相同的 ID 前缀运行 `createMemoryRouter` 与 `hydrateRoot`，从而不重复执行首屏 loader。内部路由提交触发对应浏览器 loader。业务写入由 action 使用 `request` 调用子应用 API，保存结果渲染到工作区，之后的重验证属于一次独立的数据更新。模板中写操作需要客户端激活。

### 浏览器资源、样式和权限

- 文档链接用 `href`，构建导入的资源由 Vite 定位，动态资源使用 `asset`，业务请求使用 `request`。原生 DOM 地址仍按宿主文档解析。运行时不改写全局 URL、fetch 或 DOM。
- 应用 CSS 使用明确的实例或应用选择器，避免通配 reset 和全局变量冲突。模板 CSS 作用于 `.esmapp-catalog`，用原生 `dialog` 获得顶层弹层和焦点恢复。`overlayRoot` 可供需要配置 portal target 的组件库使用。Shadow DOM、任意组件库和全局 CSS 兼容需要各自验收。
- 浏览器静态资源允许跨源加载。模板的鉴权业务请求通过宿主同源的显式 API 路由，由该路由按当前用户签发服务间请求，业务服务仍检查权限。也可自行提供 `transport` 或配置应用自有凭据和 CORS。HTML、快照和远程 ESM 都来自可信第一方应用。生产必须验证实际会话、CSRF 策略、CSP 和服务间身份。
- React 运行时由子应用构建打包。跨 React 根传递 JSON 合约和 DOM 端口，业务组件留在各自的 React 树中。服务端业务模块和密钥留在应用服务端。

## 5. 从前提推导行为

| 规则 | 所需前提 | 推导结果 | 实测反例或证据 |
| --- | --- | --- | --- |
| R1 来源可请求 | 固定注册与入口授权 | 可发出片段请求 | 未授权时上游请求数为零 |
| R2 片段可接纳 | R1、协议兼容、完整目标匹配、资源在应用范围内 | 可构造 plan | 测试拒绝错误请求号、编码越界和 HTTP 重定向 |
| R3 可以激活 | R2、容器仍有效、ESM/CSS 已就绪 | 可调用 `activate` | 入口请求失败时不标记 ready |
| R4 可以提交 | R3、ready 完成、初始 React 树与 SSR 输入等价 | 容器内交互接管原节点 | Chromium 和 WebKit 比较首屏 DOM 节点身份及客户端请求数 |
| R5 路由可回放 | 宿主持有顶层历史，地址映射与子路由对应 | 深链、刷新、返回操作回到预期路由 | Node 和 Next.js 测试重复键、hash 和前进后退 |
| R6 版本独立 | 稳定入口、每次响应引用完整产物 | 可消费不同部署版本 | A → B → A 使用同一宿主注册 |
| R7 应用自给资源 | 应用 handler 同时服务片段、资产和 API | 可独立部署或进程内挂载 | 两种拓扑使用同一个归档完成验证 |

契约层的有限模型证明的是测试枚举范围内的规则。运行时还需要通过真实浏览器、网络和部署场景验证。协议检查和有限模型分别由 `npm run test:protocol`、`npm run test:contract` 执行。

## 6. 包与开发者入口

| 包或入口 | 可用能力 |
| --- | --- |
| `@norejs/esmapp-contract` | TypeScript 平台类型、目标与地址编码、片段和资源验证 |
| `@norejs/esmapp/app` | `createApp`、`checkManifest` |
| `@norejs/esmapp/server` | `createRegistry`、`prepareESMApp`、`prepareFragment`、`childAddress`、`escapeJSON` |
| `@norejs/esmapp/client` | `mountFragment`、`bootFragment`、`createPathnameNavigation` |
| `@norejs/esmapp/react` | `WorkspaceAppProvider`、`WorkspacePortal`、`FragmentMount` |
| `@norejs/esmapp/esmapp-react` | `ESMAppProvider`、`ESMApp`、`ESMAppOverlayHost` |
| `@norejs/esmapp/next` | `createNextESMAppRequest`、`prepareNextESMApp` |
| `@norejs/esmapp/node` | `listen`、`startApp` |
| `@norejs/esmapp-build` | `defineESMApp`、构建与检查函数、`esmapp init/dev/build/check/start` |

子应用开发者从模板编写页面、路由、loader/action 和服务端逻辑。框架开发者在契约与端口上维护互操作。宿主集成人员注册路径和公开入口，接入实际授权及 API 传输。React Router Data Mode 保留服务端静态处理、容器级激活和内存路由控制。TanStack Router 一项独立实验验证了显式工作区，保留为备选。TanStack Start、React Router Framework Mode 和其他子应用框架需要各自提供契约适配器。 [React Router Data Mode](https://reactrouter.com/start/modes) · [Vite SSR](https://vite.dev/guide/ssr) · [路由实验](../experiments/router-comparison/README.md)

## 7. 验收和部署边界

`npm test` 覆盖契约、协议、路由引擎、两个宿主。独立消费者由 npm tarball 安装，初始化商品应用并生产构建。Node 浏览器套件覆盖原位 SSR 激活、深链和重载、一次 loader、CSS 和图片、动态分包、原生弹层和焦点、viewer/editor、业务保存、加载失败恢复。Next.js 套件运行实际生产构建，验证首屏原位激活、原始 query、历史回放、一次 loader、工作区内零 RSC 请求及保存。

发布前将模板演示身份和内存数据换成实际业务实现，联验目标部署的登录、HTTPS 和 CSP、跨源资源策略、旧产物保留与 API 兼容。框架的本地 A → B → A 测试覆盖稳定注册下的入口资源和版本变化。集成工作区和发布平台的可用性由各自业务环境测试确认。 [快速开始](ssr-extension-quickstart.zh-CN.md) · [应用与 Node 验收](../tests/full-stack.mjs) · [Next.js 验收](../tests/next-host.mjs)

## React Router 适配

[React Router 适配器](react-router.zh-CN.md) 支持 JSX 路由和 Data Mode。浏览器前进、后退时回放逻辑路径、查询参数和 hash，避免再次写入历史。数字导航需要 `NavigationPort.go`。可选的 `getEntry` 用于提供历史记录标识、动作和临时状态。v1 片段格式保持不变。
