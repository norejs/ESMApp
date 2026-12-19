# ESMApp 全栈子应用契约与参考实现方案

状态为设计草案。本文定义全栈子应用如何向宿主提供 SSR 片段、浏览器应用和业务接口。历史原型与实验见[架构报告](ssr-esm-extension-report.html)。

## 1. 应用、宿主与部署的职责

- **子应用**可以独立启动。应用进程负责用户与业务授权、服务端取数、SSR、浏览器资源路由和业务 API。开发者可以写 loader、action、服务端模块，以及需要的 HTTP 路由。
- **宿主**注册可信应用的公开入口，负责菜单、访问入口、顶层路由与容器。它请求 SSR 片段，组合页面，并按响应中的地址加载 ESM。
- **部署平台**决定哪次应用部署承接请求，并负责流量切换、回滚和旧产物保留。ESMApp 在响应中提供 `appVersion`，供宿主展示与记录。

首版模板采用 **React 19 + Vite + React Router 7 Data Mode**。先将同一个商品应用独立跑通，再用 **Node HTTP SSR 宿主**和 **Next.js App Router 宿主**消费它。浏览器 ESM 在宿主页内运行，只注册可信第一方应用。也可以在可信宿主进程里挂载应用的 Fetch handler。两种部署拓扑都使用同一组应用路由，由应用自己的 handler 响应片段、资源和 API。

规范采用可推导的义务和反例。随附 Node 有限模型检查宿主能接纳和提交哪些片段。应用 HTTP 路由、React hydration、实际网络和发布过程属于集成验收范围。 [Lean 的命题与证明](https://lean-lang.org/theorem_proving_in_lean4/Propositions-and-Proofs/)

## 2. 分层架构与允许依赖

| 层 | 提供 | 直接依赖 | 成立依据 |
| --- | --- | --- | --- |
| L0 平台 | HTTP、Fetch、URL、JSON、ESM、AbortSignal | 浏览器和服务端平台 | 选定 Node 与浏览器运行环境 |
| L1 契约 | 片段信封、资源地址、路由、生命周期与错误 | L0 | 独立解析和校验传输数据 |
| L2 应用端 | 构建服务端和浏览器入口，提供 SSR、资源和业务 API | L1、构建器和视图渲染器 | 应用启动后可以独立响应三类请求 |
| L2 消费端 | 应用注册、授权、片段校验、挂载计划与浏览器激活 | L1、平台端口 | 给定同一应用响应，各宿主得到等效挂载计划 |
| L3 适配 | React Data Mode 应用模板、React 宿主组件、Node 与 Next.js 接入 | L2 与对应渲染器或宿主框架 | 使用公开 API 实现对应端口 |
| L4 使用 | CLI、Vite 插件、业务应用与宿主配置 | 对应的 L2/L3 接口 | 一个全栈应用可独立运行，也可被多个宿主消费 |

```mermaid
flowchart TD
  Tools["模板 / CLI / Vite 插件"] --> App["应用侧 · SSR、资源、业务 API"]
  Child["子应用业务模块"] --> App
  Next["Next.js / Node / 其他宿主"] --> Host["宿主适配器"]
  Host --> Consume["消费侧 · 片段校验、挂载计划、激活"]
  App --> Contract["契约 · Fragment / BrowserResources / Activation"]
  Consume --> Contract
  Contract --> Platform["Fetch / URL / JSON / ESM"]
```

构建生成的清单是应用进程加载自己产物的内部索引。宿主通过公开接口获取片段和浏览器资源地址，作者态构建器和子应用路由可独立演进。首版的参考实现范围为 React。

## 3. 全栈应用与宿主的消费契约

### 3.1 身份、协议与版本

| 字段 | 作用 |
| --- | --- |
| `appId` | 标识已注册的应用，与宿主挂载路径映射。 |
| `protocolMajor` | 判断请求与响应的结构和语义是否兼容。 |
| `appVersion` | 应用版本号。默认来自子应用 `package.json` 的 `version`，可由应用构建配置提供。消费端可展示或记录它。 |
| `instanceId + generation + requestId` | 匹配挂载位置、实例代次和请求，阻止过期响应提交。 |

应用版本号参与诊断。协议主版本、应用身份和完整请求目标负责决定片段是否可接纳。宿主新挂载或刷新时请求同一稳定入口，由实际响应给出当前应用版本和资源地址。

### 3.2 应用构建与公开路由

```text
dist/app/
  manifest.json
  server/index.mjs
  server/render.mjs
  browser/entry-<fingerprint>.mjs
  browser/workspace-<fingerprint>.css
  browser/chunks/...
  browser/media/...
```

`server/index.mjs` 提供统一的 Fetch handler。`ManifestV1` 记录这次构建的应用信息、渲染器、浏览器入口、样式与资源文件，由应用启动时读取。构建检查客户端分包与样式依赖是否齐全，以及服务端文件是否与资源路由隔离。

下面的路由相对注册的公开应用基址，例如 `https://apps.example.com/catalog/`。子应用在独立服务和进程内挂载时均通过自己的 handler 响应这些请求。

| 应用路由 | 负责 |
| --- | --- |
| `GET _esmapp/fragment` | 根据应用身份、子路由和当前用户加载业务数据并返回 SSR 片段。 |
| `GET _esmapp/assets/*` | 提供当前片段引用的 ESM、CSS、分包、字体与图片。 |
| `api/*` | 应用自己实现的业务读写接口，可供浏览器 loader/action 使用。 |
| 应用页面路由 | 模板可提供独立开发预览，在没有宿主的情况下验证页面、资源和读写。 |

构建器为浏览器产物使用内容指纹，并保留模块与样式内部的相对路径关系。应用从同一次构建的内部清单为片段生成 ESM 和 CSS 地址。资源由全栈应用的路由提供响应，代理、CDN 或部署平台可以转发和缓存这些响应。

### 3.3 请求、响应与激活

```ts
type ChildAddress = { pathname: string; search: string; hash: string }

interface Target {
  appId: string
  instanceId: string
  generation: number
  requestId: number
  address: ChildAddress
}

interface FragmentRequestV1 {
  protocolMajor: 1
  target: Target
}

interface BrowserResources {
  entry: string
  styles: string[]
  assetBase: string
  apiBase: string
}

interface FragmentV1 {
  protocolMajor: 1
  target: Target
  appVersion: string
  html: string
  snapshot: JSONValue
  browser: BrowserResources
}

interface AppHandler {
  fetch(request: Request): Response | Promise<Response>
}
```

- HTTP 片段请求把 `protocolMajor`、实例字段和 `pathname`、`search`、`hash` 作为查询参数发送。整个子查询串作为一个字段传输，原始重复键和顺序可往返。服务端直达时 hash 为空，激活后由浏览器同步。响应回显完整 `Target`。
- `browser` 中的地址是相对注册应用基址的路径。示例为 `_esmapp/assets/catalog.73f.mjs`、`_esmapp/assets/` 和 `api/`。宿主校验路径与注册范围，解析到应用公开 URL。应用的公开基址包含路径前缀并以斜杠结尾。应用路由的重定向也需要遵循注册范围。
- 服务端 renderer 使用受权的服务端上下文、目标路由、资源基址、实例 ID 前缀和请求取消信号。loader 可以直接访问业务模块。浏览器仅收到可序列化的业务快照，服务端主体、数据库连接与密钥留在应用服务端。
- `activate(context)` 在已渲染容器内接管交互。上下文提供快照、位置、`navigate`、`href`、`asset`、`request`、弹层容器与取消信号。React 配置使用同一首屏数据与 ID 前缀。客户端 loader/action 通过 `request` 请求应用 API，应用按请求校验登录和操作权限。 [React hydrateRoot 约束](https://react.dev/reference/react-dom/client/hydrateRoot)
- 应用报告渲染成功、未找到或规范子路由重定向。宿主区分未授权、协议不兼容、超时、资源失败和激活失败。读请求重试使用新的请求号，写入错误由业务界面处理。

### 3.4 运行拓扑与服务端能力

| 运行方式 | 应用端 | 宿主端 |
| --- | --- | --- |
| 独立全栈服务 | 使用 `esmapp start` 或支持 Fetch 的运行环境启动应用。控制自己的业务模块、路由和公开资源。 | 注册应用公开基址及服务间身份，请求稳定的片段接口。 |
| 进程内挂载 | 把构建生成的同一个 Fetch handler 挂到宿主服务的公开前缀。该 handler 同时响应片段、静态资源和业务 API。 | 配置公开基址和身份传递。片段请求可以在进程内调用，也可以经挂载的 HTTP 路由调用。 |

服务端业务模块可以负责查数据库、访问内部服务、权限校验、表单写入以及浏览器所需 API。模板实现显式的跨网络接口。服务端代码的职责与宿主框架解耦。跨源部署时需要配置应用的公开资源和 API 访问规则，同源入口可以统一转发到上述 handler。

## 4. 从应用响应推导可挂载实例

| 规则 | 已建立的前提 | 可以推出 | 验收反例 |
| --- | --- | --- | --- |
| R1 应用来源可信 | 来源已注册，入口授权通过，目标归属于该应用 | 可请求这个应用的稳定片段入口 | 未注册来源或其他应用的片段被接纳 |
| R2 片段可接纳 | R1，协议兼容，完整 `Target` 匹配，资源与 API 路径在应用基址内 | 得到 `MountPlan`，使用本次响应的资源引用 | 延迟响应接管错误实例，或资源路径越过应用前缀 |
| R3 激活可开始 | R2，工作区节点与计划一致，当前代次和请求仍有效，所需 ESM 与 CSS 可用 | 可调用 `activate` | 导航或卸载之后的慢请求仍接管容器 |
| R4 激活可提交 | R3，`ready` 成功且实例仍当前，首帧输入与 SSR 等价 | 进入 `ready`，失配和失败走错误与重试 | 业务首屏包含不确定值，React 重建节点 |
| R5 路由可回放 | 宿主路径与子路由双向映射，宿主持有历史提交权 | 深链、刷新、浏览器回放映射到同一子地址 | 两边都写入历史，用户需要按两次后退 |
| R6 版本信息独立 | 相同入口返回不同应用版本，片段与资源引用各自齐全 | 显示或记录返回版本，照常使用对应响应 | 宿主缓存旧版本号后拒绝新部署 |
| R7 应用自给资源 | 应用 handler 同时提供片段、资源和业务接口 | 启动应用即可端到端验证闭环 | 只有宿主补建静态目录后页面才可用 |

片段与资源的一致性来自应用在一次响应中使用同一套产物。部署平台如果要支持旧页面持续工作，应保留这些页面还可能请求的指纹资源，并保证业务 API 的兼容性。资源缺失时宿主提示重试，重新请求当前应用响应。部署切回之前的服务后，宿主沿原入口消费当前返回的版本和资源。

### 4.1 一次完整消费

1. 宿主根据 Admin 路由选中注册应用，并校验访问。它生成子路由和挂载请求代次，请求应用的 fragment endpoint。
2. 子应用验证身份和业务权限，执行服务端 loader，并返回 HTML、快照、应用版本和浏览器资源引用。
3. 宿主校验目标与地址范围，再把片段组合到 Admin HTML。浏览器向子应用资源路由加载 ESM 与样式，完成容器级 hydration。
4. 用户在工作区导航或保存。子应用通过宿主提交顶层 URL，由应用的 loader/action 和 API 处理数据交互。
5. 离开时取消未完成请求，卸载实例、弹层与订阅。宿主导航在应用失败时继续可用。

### 4.2 首版路由配置

首批以 `pathname` 为验收配置，适用于独占一个 Admin 工作区。顶层前缀和子路径按路径段映射，`push`、`replace`、前进后退各自只产生一次已提交地址。hash 变化可只更新位置快照。其他容器可实现 `NavigationPort` 的本地或 query 绑定，逐一通过同样的映射和回放测试后声明支持。

React Router Data Mode 配置使用共享路由与两个环境入口。服务端运行 `createStaticHandler` 和 `createStaticRouter`，浏览器用 `createMemoryRouter` 与首屏 loader 数据激活。首版通过公开导航桥接呈现 `ExtensionLink` 或 `navigate/href`，内存路由消费宿主已提交的位置。客户端 loader/action 通过应用 API 获取数据，服务端 loader 可以直接调用相同业务层。对常规导航验收每个路由所需 loader 只执行一次，显式刷新和 action 后的重新验证另计。任意 React Router 组件、action 重定向和现有宿主路由器的互操作以各自实测范围为准。历史 Data Mode 探针中子路由先完成，宿主随后镜像地址。本方案采用宿主提交后由内存路由回放，属于新的集成验收项。 [React Router 静态处理器](https://reactrouter.com/api/data-routers/createStaticHandler) · [React Router 7 内存路由](https://reactrouter.com/7.18.8/api/data-routers/createMemoryRouter)

对 Next.js，把「可嵌入」与「保持实例和单次取数」作为两项独立能力。工作区内部的持久导航优先验证 Next 公开支持的原生 History API 集成。切换宿主菜单仍由宿主路由处理。验收记录扩展 loader 请求、宿主 RSC 请求和工作区根节点身份。若一次内部导航触发宿主重新生成挂载计划，只使用该计划和它的首屏快照进行替换，避免再同时驱动旧实例取同一份数据。此时适配器可以声明基础挂载能力，待持久导航验证通过后再开放对应配置。 [Next.js 原生 History API](https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api)

## 5. 可替换的 React 子应用实现

按能否显式控制容器、服务端 URL、客户端位置、首屏状态和构建入口选型。包体积、首屏代价和维护成本以同一商品样例测量。

| 候选 | 能直接借用 | 需要自行实现或补验 | 决策 |
| --- | --- | --- | --- |
| **Vite + React Router 7 Data Mode** | 独立 SSR 与浏览器入口、静态请求处理、内存路由、loader/action 与初始数据 | 宿主路径桥接、跨环境数据边界和分包归档 | **首版默认模板**。历史商品与双容器激活验证提供依据 |
| React Router Framework Mode / Remix v2 迁移路径 | 路由模块、框架构建和完整 SSR 工作流 | 默认入口需要验证独立容器和宿主历史。已有项目可以显式抽取工作区 | 保留接入选项，适合已有路由模块。Remix v2 的 React 延续路径是 React Router 7。新版 Remix 3 单独评估 |
| **TanStack Router + Vite** | 类型化路径和 search、可注入 history、loader、路由 context、按需组合缓存与表单 | 显式工作区已跑通双实例与取数。补验嵌套路由、错误边界与重定向 | **经实测的备选**，保留 React Router 为首版默认 |
| **TanStack Start** | 在 Router 上增加完整文档 SSR、服务端函数、服务端路由和构建部署流程 | 自定义容器入口、独立的首屏载荷，以及使用 Server Functions 时的编译与请求入口 | 适合需要独立全栈应用的扩展。可在作者态提供这些能力，交付仍须通过片段契约 |
| **React + Vite**，可加 Wouter | 最小显式首屏与 activation，Wouter 支持 SSR 路径与可注入位置 | 数据加载、变更提交、重定向、重验证和错误策略交由业务或模板实现 | 最小契约样例可先使用此档，复杂业务用 Data Mode |

React Router Data Mode 提供数据能力并保留构建和服务端控制。Vite 原生支持拆分 SSR 与客户端产物。React Router 7 是这里选择的已有验证基线。其他主版本、框架或 Vite 插件能否复用按对应产物测试判定。 [React Router 模式](https://reactrouter.com/start/modes) · [Remix 与 React Router 的演进](https://remix.run/blog/merging-remix-and-react-router) · [Remix 3 发布说明](https://remix.run/blog/remix-3-beta-preview) · [TanStack Router History](https://tanstack.com/router/latest/docs/guide/history-types) · [TanStack Router SSR](https://tanstack.com/router/latest/docs/guide/ssr) · [Wouter](https://github.com/molefrog/wouter) · [Vite SSR](https://vite.dev/guide/ssr)

### 首版默认引擎的依据

默认指 CLI 初始化的子应用路由与数据实现。Manifest、片段信封、浏览器启动入口和宿主适配器只消费公共契约，切换子应用模板无需改动这些层。评估顺序是容器级首屏激活、实例数据隔离、请求与生命周期的可控性，随后比较类型能力与业务接入成本。

定向实验使用 React 19.3.1 和 React Router 7.18.8。两个工作区用同一份浏览器 ESM 和同一组路由定义，分别执行服务端 loader。使用 `StaticRouterProvider hydrate={false}` 返回片段，再把各自的 `hydrationData` 显式传给各自的 `createMemoryRouter`。Chromium 和 Playwright WebKit 均验证了关闭 JS 时两个首屏可见、激活沿用原节点、首屏零次客户端 loader、左侧导航仅调用左侧 loader 一次，以及卸载左侧后右侧保持可用。该实验覆盖路由引擎和容器边界。宿主导航对接、生产 API、实际发包和跨框架消费仍按完整契约验收。 [静态路由入口](https://reactrouter.com/7.18.8/api/data-routers/StaticRouterProvider) · [内存路由入口](https://reactrouter.com/7.18.8/api/data-routers/createMemoryRouter)

### TanStack 对照验证

TanStack Router 与 Start 位于不同层。Router 可单独运行，也能注入内存 history 和路由 context。Start 在此基础上提供完整文档的服务端渲染、服务端函数和两端构建。Start 的默认浏览器入口激活整个 document。ESMApp 的两端入口需要定位到扩展自己的容器，保留宿主的导航与页面所有权。 [TanStack Router History](https://tanstack.com/router/latest/docs/guide/history-types) · [TanStack Start 概览](https://tanstack.com/start/latest/docs/framework/react/overview) · [Start 客户端入口](https://tanstack.com/start/latest/docs/framework/react/guide/client-entry-point)

1. **实例级首屏**。查阅 `@tanstack/react-router@1.171.0` 的发布产物，默认 SSR `RouterClient` 使用模块级 hydration promise 和页面级 SSR 状态。ESMApp 适配验证的对象是通过公开接口独立恢复两个容器各自的首屏数据。可以评估实例级业务数据快照或独立 Query 缓存作为数据来源。浏览器首屏须消费对应服务端快照，同一归档挂载两次时仍须保持路径和数据独立。 [RouterClient 源码](https://raw.githubusercontent.com/TanStack/router/main/packages/react-router/src/ssr/RouterClient.tsx) · [TanStack Router SSR](https://tanstack.com/router/latest/docs/guide/ssr)
2. **宿主历史与原始 search**。使用可注入 history 验证深链、复制链接、前进后退和同一工作区的路由驻留。TanStack 的类型化 search 保持在子应用适配层，宿主仍以规范路径和原始 query/hash 为准。把重复键、顺序和编码样例纳入往返测试。 [Search 序列化](https://tanstack.com/router/latest/docs/guide/custom-search-param-serialization)
3. **取数与写入**。React Router 基线使用 loader/action 和表单提交状态，TanStack Router 使用 loader 与应用的写入层，保存后执行明确的失效或重新验证。对照测试首屏重复取数、普通导航、预加载与缓存失效。Start 的 Server Functions 依赖编译产物和服务端入口，适用于明确选择该作者态栈的扩展。 [TanStack 数据变更](https://tanstack.com/router/latest/docs/guide/data-mutations) · [TanStack 预加载](https://tanstack.com/router/latest/docs/guide/preloading) · [Start Server Functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions)

对照已在同一 Node HTTP 宿主、业务 API、Vite 构建模式和 React 版本下运行。Chromium 与 WebKit 均验证 React Router Data Mode 和 TanStack 显式工作区可以原位激活两个容器，且没有新增首屏 API GET。TanStack 直接使用 `RouterProvider` 的方案发生节点重建。把数据新鲜度对齐后，详情和前进后退的 API GET 数一致。最小实验中显式工作区的 gzip 入口小约 4.8%，此差值包含两种适配器的不同实现范围。首版默认 React Router，TanStack 保持可选的后续适配方向。 [双引擎实测和复现](../experiments/router-comparison/README.md)

## 6. 包边界与业务接入

从编写全栈子应用到宿主接入的步骤见[开发者接入流程](ssr-extension-quickstart.md)。

| 出口 | 负责范围 |
| --- | --- |
| `@norejs/esmapp-contract` | 应用处理器、片段请求与响应、激活和宿主导航类型。本仓库已有类型预览。 |
| `@norejs/esmapp/app` | 拟定应用端适配器，把渲染器、资源路由和业务路由组合成 Fetch handler。 |
| `@norejs/esmapp/server` | 拟定宿主端适配器，负责注册、授权、请求片段和生成挂载计划。 |
| `@norejs/esmapp/client`、`@norejs/esmapp/react` | 拟定浏览器激活运行时与 React 宿主适配器。 |
| `@norejs/esmapp-build` | 拟定构建器、Vite 插件、产物检查和 `esmapp` CLI。 |

`esmapp init` 生成全栈模板，`esmapp dev` 启动开发服务，`esmapp build` 编译应用，`esmapp check` 检查构建产物，`esmapp start` 运行构建得到的应用服务。配置文件为 `esmapp.config.ts`。CLI 和插件共享构建器。

### 6.1 子应用开发者

```ts
// esmapp.config.ts · 拟定接口
export default defineApp({
  appId: 'catalog',
  serverEntry: './src/entry.server.tsx',
  clientEntry: './src/entry.client.tsx',
  styles: ['./src/workspace.css'],
})
```

模板提供薄入口和 React 路由示例。开发者编写页面、loader、action、服务端数据模块与 API。应用启动后同时可请求 SSR 片段、浏览器资源和业务接口。服务端模块可以调用数据库或内部系统，应用向浏览器返回最小业务数据。

### 6.2 宿主集成者

```tsx
// 服务端 · 注册已运行的可信应用
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  appBase: 'https://apps.example.com/catalog/',
  authorize: authorizeCatalogAccess,
})

const plan = await fragments.prepare({ app: catalog, request })

<FragmentMount plan={plan} navigation={catalogNavigation} />
```

`base` 是宿主菜单与浏览器路径，`appBase` 是应用自己暴露的公开服务基址。Node 宿主可通过服务器模板与浏览器端口消费计划。Next.js 适配通过公开路由和服务端渲染接口绑定同一计划。跨服务端和客户端组件边界传递可序列化的计划与路由配置，客户端创建导航端口。 [Next.js App Router 导航接口](https://nextjs.org/docs/app/api-reference/functions/use-router)

## 7. 之前遇到的问题如何落回契约

| 问题 | 应用与宿主如何协作 | 必须验收 |
| --- | --- | --- |
| 整页弹层、内部滚动、高度 | 同文档工作区按宿主布局撑开，`overlayRoot` 由宿主选择 | Dialog/Select/Drawer、焦点回归、宿主滚动锁和卸载清理 |
| 图片、字体、懒加载、相对 API | 应用提供资源和 API 基址。DOM 仍按宿主文档解析，业务链接用 `href`，动态资源用 `asset`，API 用 `request` | 深链处的路径、资源分包、SSR 首屏图片、浏览器 API 读写 |
| CSS 与 JS 集成 | 应用生成 CSS 作用域，宿主创建独立容器。浏览器 ESM 共享宿主页权限 | 独立工作区与弹层的双向样式兼容、多个实例、卸载 |
| 版本与发布 | 应用响应携带 `appVersion` 和对应的资源引用。部署负责切版、回滚和保留策略 | 同一宿主入口先后消费各部署，观测版本及资源是否匹配 |
| 故障与性能 | 应用负责服务端超时与业务错误。宿主负责挂载状态、展示和重试 | 资源或片段失败时的组件恢复，TTFB 与可交互时间 |

## 8. 分步验收

1. **契约校验**。覆盖协议、应用身份、目标地址、资源范围和过期响应。不同 `appVersion` 的有效响应都能从同一稳定入口接纳。
2. **独立全栈闭环**。由模板生成应用并启动。只运行该应用即可请求 SSR 片段、拉取 ESM/CSS 及分包、读取和写入业务数据。
3. **双宿主消费**。让 Node 与 Next.js 消费同一个正在运行的应用。比较 SSR 首屏、持久路由、焦点、授权、单次取数和卸载清理。
4. **部署联验**。在部署侧切换两个应用构建，并保护之前仍在使用的资源和接口。宿主配置保持固定，读取响应中的版本并加载相应资源。不引入框架发布 API。
5. **复用验证**。用同一模板生成第二个全栈应用，检查编写服务端逻辑、启动服务、注册宿主和端到端验收能否复用。

## 9. 当前证据与复现

- 早期 `weftline` 子服务已经通过独立 HTTP 路由提供 SSR 片段、浏览器资源和商品保存接口。React Router 商品入口在 Chromium 与 WebKit 复跑了无 JS 深链、单次 loader、保存及前进后退。旧原型另有一套切版脚本，用于历史可行性验证。 [复跑记录](ssr-extension-quickstart.md#当前闭环到哪里)
- 当前仓库的契约模型验证可信注册、协议、资源范围、请求目标以及过期响应。它也检查同一入口返回不同版本时，宿主保留每次响应各自的资源引用。 [模型源文件](../packages/contract/ssr-extension-model.test.mjs)
- 新的应用 handler、构建 CLI 和宿主运行时仍处于规范阶段。独立应用和双宿主的端到端流程以实现后的验收为准。

```sh
npm run test:contract
```
