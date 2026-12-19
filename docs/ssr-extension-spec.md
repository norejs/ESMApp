# ESMApp 第一方扩展契约与参考实现方案

状态为设计草案。本文定义 SSR + ESM 第一方扩展的接口与验收条件。历史原型和实验见[架构报告](ssr-esm-extension-report.html)。

ESMApp 是独立的轻量嵌入式子应用开发框架。宿主接收遵循构建契约的第一方应用归档或片段服务，组合 HTML，并在宿主文档中执行 ESM。本仓库维护自己的契约、构建工具、运行时、发布包和验收。

## 1. 从最小事实推导产品能力

ESMApp 定义一份扩展契约，并提供它的参考实现。扩展团队可以用模板编写工作区，用 CLI 构建归档，或通过插件接入已有任务。宿主安装归档，或访问实现同一契约的服务。Next.js、Node 自有 SSR 服务与其他宿主通过各自适配器消费相同的挂载数据。

首版子应用模板默认采用 **React 19 + Vite + React Router 7 Data Mode**。首批验收用一个商品扩展归档，同时接入 **Node HTTP SSR 宿主**和 **Next.js App Router 宿主**。先验证进程内交付，再为同一个归档增加 HTTP 片段来源。这两种来源属于同一个扩展方案。进程内来源的 SSR ESM 模块共享宿主进程权限，浏览器 ESM 共享宿主页面权限，只注册可信第一方扩展。

本方案借鉴 Lean 的做法，先定义对象与可构造条件，再写出每个上层结论依赖的下层证据。文中的规则区分代数、状态模型、运行时不变量与浏览器验收。随附 Node 有限模型枚举代表性状态，逐项检查规则。生产代码与模型的一致性、React hydration、性能和授权仍需要各自的测试。 [Lean 的命题与证明](https://lean-lang.org/theorem_proving_in_lean4/Propositions-and-Proofs/)

## 2. 分层架构与允许依赖

下表按底层到上层排列。箭头表示直接依赖。并列层之间通过契约交互。

| 层 | 提供 | 直接依赖 | 成立依据 |
| --- | --- | --- | --- |
| L0 平台 | HTTP、URL、JSON、ESM、AbortSignal、可挂载容器 | 浏览器和服务端平台 | 选定 Node 与浏览器运行环境 |
| L1 契约 | 产物清单、片段信封、路由、生命周期、错误与校验规则 | L0 | 可以独立解析和校验数据，只有通过校验的值进入下一层 |
| L2 生产 | Workspace 源码到归档的编译与验证 | L1、构建器和视图渲染器 | 产物目录、入口和资源均可被独立消费者读取 |
| L2 消费 | 发布解析、来源抽象、挂载计划、浏览器激活与实例状态 | L1、平台端口 | 相同归档可经本地或 HTTP 来源提供，同一状态机接收其结果 |
| L3 适配 | React 组件、React Router 作者态桥接、Node 与 Next.js 宿主胶水 | L2，按需依赖 React、React Router 或具体宿主框架 | 用公开 API 实现端口，复用同一批契约测试 |
| L4 使用 | CLI、Vite 插件、模板、业务扩展与宿主注册 | 对应的 L2/L3 接口 | 同一份源码可由 CLI 或插件产生同类归档，同一归档可以被不同宿主消费 |

```mermaid
flowchart TD
  Tools["模板 / CLI / Vite 插件"] --> Build["生产侧 · 构建与归档验证"]
  Child["扩展业务代码"] --> Author["React Router 作者态适配"]
  Author --> Build
  Next["Next.js / Node / 其他宿主"] --> Host["宿主适配器"]
  Host --> Consume["消费侧 · 来源、挂载计划、实例运行时"]
  Build --> Contract["协议与校验 · Manifest / Fragment / Activation"]
  Consume --> Contract
  Contract --> Platform["URL / JSON / ESM / HTTP / 浏览器"]
```

构建产物是生产与消费两侧共享的值。消费端只读取归档与协议，build 工具、宿主框架和子应用路由均可独立替换。框架无关的契约可以描述 React 或其他渲染器生成的片段。首版仅对 React 配置提供可运行参考和兼容性承诺。

## 3. 契约定义

### 3.1 三种标识各有职责

| 标识 | 含义 | 何时变化 |
| --- | --- | --- |
| `protocolMajor` | 结构与语义的兼容级别 | 不兼容协议升级 |
| `appId + buildId` | 一组不可变的服务端、浏览器和静态产物 | 子应用发布新的构建。可以是内容 ID 或部署生成的不可变 ID |
| `instanceId + generation + requestId` | 挂载位置、挂载代次和该代次内的请求 | 实例重建时换代，导航或重试时递增请求号 |

Admin 注册与菜单前缀保持稳定。内部 `buildId` 由发布源解析。它对业务唯一的要求是标识不可变产物与兼容的数据入口，显示给用户的版本号可单独定义。

### 3.2 归档与 Manifest

```text
dist/extension/
  manifest.json
  server/render.mjs
  browser/entry-<id>.mjs
  browser/workspace-<id>.css
  browser/chunks/...
  browser/media/...
```

```ts
type BuildRef = { appId: string; buildId: string }
type ChildAddress = { pathname: string; search: string; hash: string }

interface ManifestV1 {
  protocolMajor: 1
  build: BuildRef
  serverEntry: string
  clientEntry: string
  styles: string[]
  assets: string[]
}
```

`serverEntry` 指向服务端目录。浏览器入口、样式、动态分包与媒体存在于资源清单中，路径属于 `browser/`。文件名、实际依赖和公开资源路径由同一次构建产出。发布工具验证文件存在、路径规范且浏览器入口无法引用服务端产物，并在全部产物可用后切活动指针。已公开的相同 `appId + buildId + path` 持续指向同一资源内容，旧构建保留到活跃实例和回滚窗口结束。

### 3.3 服务端片段与浏览器激活

```ts
type JSONValue = null | boolean | number | string | JSONValue[] | { [key: string]: JSONValue }

type Target = BuildRef & {
  instanceId: string
  generation: number
  requestId: number
  address: ChildAddress
}

interface FragmentV1 {
  protocolMajor: 1
  target: Target
  html: string
  snapshot: JSONValue
}

interface RenderInput {
  target: Target
  principal: Readonly<{ subjectId: string; claims: Record<string, JSONValue> }>
  identifierPrefix: string
  assetBase: string
  signal: AbortSignal
}

type RenderOutcome =
  | { kind: 'rendered'; html: string; snapshot: JSONValue }
  | { kind: 'not-found' }
  | { kind: 'redirect'; to: ChildAddress; replace: boolean }

interface RendererV1 {
  render(input: RenderInput): Promise<RenderOutcome>
}

interface ActivationContext {
  target: Target
  root: HTMLElement
  overlayRoot?: HTMLElement
  snapshot: JSONValue
  identifierPrefix: string
  signal: AbortSignal
  location: Pick<NavigationPort, 'getSnapshot' | 'subscribe'>
  navigate(to: ChildAddress, options?: { replace?: boolean }): void
  href(to: ChildAddress): string
  asset(path: string): string
  request(path: string, options?: RequestInit): Promise<Response>
  reportError(error: unknown): void
}

interface BrowserEntryV1 {
  activate(context: ActivationContext): {
    ready: Promise<void>
    dispose(): void
  }
}
```

- `RenderInput` 包含固定后的 `Target`、经服务端授权的请求上下文、实例 ID 前缀、公开资源基址及取消信号。React 配置以同一个 ID 前缀和相同首屏输入生成服务端树与浏览器首次渲染。服务端主体、密钥与请求对象留在服务端。片段信封由来源适配器封装或由远端返回，消费端按预期目标复核。 [React hydrateRoot 约束](https://react.dev/reference/react-dom/client/hydrateRoot)
- `ActivationContext` 提供工作区节点、可选 `overlayRoot`、已验证的快照和目标、`signal`、`location.getSnapshot/subscribe`、`navigate`、`href`、`asset`、受控 `request` 和错误通知。初始化时同步返回清理句柄，稍后兑现 `ready`。激活失败、卸载或实例替换会先撤销提交权再执行幂等清理。
- `ChildAddress` 是所属路由前缀内的规范路径。拒绝越界、外部地址、控制字符与编码分隔符等非法路径。保留查询重复键和次序。首次 HTTP 请求中的外层 hash 为空，激活后由浏览器同步。宿主在 `href` 中还原挂载前缀以支持复制和新标签页。
- JSON 只公开浏览器业务数据。宿主通过安全的传输或序列化方式输出快照，避免把任意 JSON 拼进脚本文本。片段 HTML 权限来自可信扩展入册，业务文本仍须按输出上下文转义。片段中的浏览器启动由宿主管理，浏览器仅从已注册构建的清单加载 ESM 与样式。
- 错误最小区分配置或协议错误、未授权、未找到、超时、资源失败和激活失败。重试读请求使用新的请求号。写操作失败与超时不会由运行时自动重放。

### 3.4 来源端口与宿主端口

```ts
type RenderResult =
  | { kind: 'fragment'; fragment: FragmentV1 }
  | Extract<RenderOutcome, { kind: 'not-found' | 'redirect' }>

interface FragmentSource {
  resolve(appId: string, signal: AbortSignal): Promise<ManifestV1>
  render(pinned: ManifestV1, input: RenderInput): Promise<RenderResult>
}

interface NavigationPort {
  getSnapshot(): ChildAddress
  subscribe(listener: () => void): () => void
  commit(target: ChildAddress, options: { replace: boolean }): void
  href(target: ChildAddress): string
}
```

`RenderResult` 包含 `{ kind: 'fragment'; fragment: FragmentV1 }` 或 `RenderOutcome` 中的未找到和重定向。发布解析与运行时校验相互独立。宿主确认来源受信、授权通过后解析活动发布并固定构建。**同一代实例的 SSR、浏览器激活与业务请求使用同一构建引用**。业务 API 若统一部署，必须在旧实例保留期内兼容它们使用的接口。显式重建、刷新或新挂载才重新解析活动发布。读失败重试按失败阶段复用固定构建或显式开始新一代，UI 和日志能区分。

挂载计划由校验后的片段、实例 ID 前缀和清单解析出的浏览器资源 URL 组成。建议让资源 URL 带上应用与构建标识，例如 `/_esmapp/catalog/a17/browser/entry-73f.mjs`。同一构建的相对模块路径在映射后保持原目录关系。计划中只暴露浏览器需要的值，来源配置、授权上下文及服务器入口留在服务端。

| 来源实现 | 运行方式 | 宿主要完成的工作 |
| --- | --- | --- |
| 进程内归档 | 从可信安装目录或部署登记的归档加载服务端 ESM，在宿主进程生成片段 | 指定目录、活动发布与浏览器资源映射。入口授权和应用业务授权按请求执行 |
| HTTP 片段服务 | 通过固定上游解析发布并请求指定构建的片段，远端子服务运行 SSR | 配置受信注册、超时和服务间身份。远端只能返回请求指定构建，消费端复核结果 |

两种来源共享片段契约。它们对宿主等价的条件是给定同一构建、地址、身份和输入数据时，产生等效的授权结果、片段与数据。超时、进程隔离、资源成本由部署决定，不能从接口等价推出。进程内 ESM 的卸载或回滚也不等于从 Node 模块缓存回收代码。频繁热切版采用进程轮换或独立执行单元，按压测结果决定。

## 4. 从底层条件推导可挂载实例

规则从左向右给出构造条件与结论。每条都附带至少一个反例作为验收。

| 规则 | 已建立的前提 | 可以推出 | 删除前提后的反例 |
| --- | --- | --- | --- |
| R1 发布可用 | 来源已注册，清单版本兼容，构建存在，所有入口与资源在允许范围内 | 宿主可以构造固定发布 `PinnedBuild` | 活动指针切换早于资源入库，浏览器加载分包 404 |
| R2 片段可接纳 | R1，入口授权与业务授权通过，片段版本及完整 `Target` 匹配，载荷有效 | 宿主可以构造 `MountPlan`，资源地址由固定清单推导 | B 的渲染结果与 A 的浏览器入口组合，或旧请求进入新实例 |
| R3 激活可开始 | R2，工作区节点由该计划生成，当前代次与请求号匹配，ESM 和必需样式已就绪 | 才调用 `activate`，将该实例进入激活中 | 慢请求在卸载或切路由后接管 DOM |
| R4 激活可提交 | R3，`ready` 成功且实例仍当前，首帧输入与 SSR 等价 | 进入 `ready`。失败转到实例错误及重试 | 同版本仍可能因为随机数、时区或不同首屏数据导致 hydration 失败 |
| R5 路由可回放 | 前缀映射在规范路径集合内双向一致，宿主拥有顶层历史，每次已接受地址更新只执行一次 | 深链、刷新、浏览器回放可映射到同一子地址 | 子路由与宿主各写一次历史，用户需要按两次后退 |
| R6 发布可回滚 | R1 与版本不可变，活动指针可切回，保留 A/B 资源与业务接口兼容 | 新代次运行新指针，已有代次继续消费固定构建 | 旧资源被回收或数据库变更破坏旧接口，指针已回滚而应用仍失败 |
| R7 宿主可替换 | R1–R5，适配器实现相同来源授权约束、URL 映射和容器所有权 | 相同归档可在多个已验收宿主消费 | 宿主重渲染覆盖子应用根，或使用私有路由 API 才能同步 |

`PinnedBuild` 和 `MountPlan` 是经过检查的内部值，构造入口由运行时集中管理。类型品牌可以防止业务误传，运行时校验仍负责来自响应、磁盘和浏览器的实际数据。R4 的首帧等价是浏览器验收义务。结构模型只验证 R1、R2、代次提交、路由映射样例和发布固定的有限不变量。

### 4.1 一次完整消费

1. 宿主解析 URL 和菜单归属，校验入口权限，使用唯一实例标识和新代次创建挂载请求。
2. 来源解析活动 Manifest，宿主校验并固定构建。SSR 入口读取业务数据，以该构建生成 HTML 和快照。
3. 宿主按 R2 构造挂载计划，返回 Admin 外壳、片段、快照和可信资源引用。宿主保证子根的节点所有权交给扩展。
4. 浏览器按 R3 加载样式和 ESM，用已有 DOM 激活。按 R4 提交实例就绪。任一失败只替换工作区，保留 Admin 导航。
5. 业务发出导航意图。宿主校验后通过自身路由提交一次历史。扩展按宿主最新地址驱动内存路由。旧 loader 与激活结果可取消且无法覆盖当前状态。
6. 业务写入经受控 API。离开时先失效当前代次，再清理根、请求、路由订阅、弹层以及扩展自己登记的副作用。晚到的就绪回调无需接管新节点。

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

从业务源码到归档安装的操作顺序与当前交付状态见[开发者接入流程](ssr-extension-quickstart.md)。

契约类型已经放在独立的 `@norejs/esmapp-contract` workspace。下表中的运行时和构建工具是拟定发行出口。

| 拟定出口 | 负责范围 | 依赖约束 |
| --- | --- | --- |
| `@norejs/esmapp-contract` | Manifest、片段、构建引用、渲染与激活类型 | 可单独安装，无 React、Next 或 Vite 依赖。运行时校验后续实现 |
| `@norejs/esmapp/server` | 注册表、授权端口、发布固定、本地和 HTTP 来源、挂载计划、资产入口 | 依赖契约。使用独立入口划分 Node 归档加载与通用 Fetch 逻辑 |
| `@norejs/esmapp/client` | ESM/CSS 装载、状态机、取消、重试、卸载和浏览器端口 | 依赖契约，不导入服务端或 Next |
| `@norejs/esmapp/react` | 宿主组件、状态订阅、稳定根与容器所有权 | 依赖消费端和 React。React Router 属于子应用模板的作者态适配 |
| `@norejs/esmapp-build` | 构建器、Vite 插件、归档校验与 `esmapp` 命令 | 可单独安装为开发依赖，不进入宿主浏览器包 |
| 仓库模板与适配示例 | React Router 工作区模板，Node 与 Next.js 的接入示例 | 引用公开出口，先以可运行消费者形态发布 |

`@norejs/esmapp-build` 将通过 npm 的 `bin` 入口提供 `esmapp` 命令。子应用配置文件为 `esmapp.config.ts`。`esmapp init` 生成模板，`esmapp build` 构建归档，`esmapp check` 检查归档。CLI 与 Vite 插件共享 `buildExtension(config)`，单次任务输出一份归档。插件只复用已明确传入并通过归档测试的配置。应用原本用于完整页面、字体和框架文档的插件可能需要适配，兼容性通过产物检查确定。

### 6.1 子应用开发者

```ts
// esmapp.config.ts · 拟定接口
export default defineExtension({
  appId: 'catalog',
  serverEntry: './src/entry.server.tsx',
  clientEntry: './src/entry.client.tsx',
  styles: ['./src/workspace.css'],
})
```

模板生成两个薄入口，把同一工作区连接到服务端渲染和浏览器激活。业务方维护 React 路由、视图、loader、action 和样式，继续实现数据读取、用户验证和写入权限。构建出符合契约的归档后交宿主注册，也可以把同一归档随子服务部署。是否继续作为独立完整网站运行由应用自行选择。

### 6.2 宿主集成者

```tsx
// 服务端 · 安装受信归档后注册一次
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  source: localArchive({ directory: installedCatalogDirectory }),
  authorize: authorizeCatalogAccess,
})

// 每次进入菜单或访问深链时生成挂载计划
const plan = await fragments.prepare({ app: catalog, request })

// React 宿主组件由适配器提供，使用自己的导航实现
<FragmentMount plan={plan} navigation={catalogNavigation} />
```

Node 参考宿主用 Fetch 请求、服务器模板和浏览器端口运行此流程。Next.js 适配示例通过公开路由与服务端渲染接口绑定同一计划。跨服务端组件与客户端组件边界时只传可序列化的计划和路由配置，导航端口在客户端创建。宿主在渲染扩展根的 HTML 后，把子节点生命周期交给该实例。Next 专属的路由提交只在适配层发生。宿主现有菜单、主题和用户会话继续由业务管理。 [Next.js App Router 导航接口](https://nextjs.org/docs/app/api-reference/functions/use-router)

## 7. 之前遇到的问题如何落回契约

| 问题 | 契约如何处理 | 必须验收 |
| --- | --- | --- |
| 整页弹层、内部滚动、高度 | 同文档工作区按宿主布局撑开，`overlayRoot` 由宿主选择。透明主题变量和样式作用域随实例设置 | Dialog/Select/Drawer、焦点回归、宿主滚动锁、删除实例后的清理 |
| 原生标签、CSS、懒加载、相对 API | 模块及外部 CSS 的相对依赖随归档路径保留。原生 DOM 按宿主文档解析，业务链接使用 `href`，动态资产使用 `asset`，接口走 `request` | 深链处的 URL、图片、字体、lazy chunk、登录后读写、跳出应用的外链 |
| CSS 与 JS 隔离 | CSS 作用域和 React 实例负责整合与清理。React 适配器可使用 `@scope` 配置。共享浏览器与服务器权限是可信扩展的前提 | 宿主和子应用双向样式兼容、多个实例、动态样式，以及谁可以注册扩展 |
| 稳定 URL、身份、独立发布 | 稳定菜单与注册入口，显式授权，构建固定，保留旧静态资源与兼容业务接口 | A/B/A、活动实例继续运行、未授权直接请求、失败后重试、独立宿主持续可用 |
| 运行期兼容性与性能 | 标准容器接口和副作用清理。命令式沙箱实验独立维护。通过本地错误与超时区分故障 | SSR TTFB、首屏可见时间、可交互时间、进程资源、循环挂载和旧构建保留容量 |

主要失败反例是首屏构建正确但页面首帧含不确定值，或长任务在共享 SSR 进程内阻塞宿主。前者通过确定性渲染、同一构建与快照加 Chromium/WebKit 验收处理。后者需要实际压测，必要时使用独立执行单元。隔离、容器集成和首屏预算是 SSR 扩展的准入条件。已注册扩展的加载故障由本方案的实例错误界面与重试处理。

## 8. 按视角做反证，并分阶段建立证据

| 视角 | 需要能完成的任务 | 足以推翻当前结论的反例 | 所需证据 |
| --- | --- | --- | --- |
| 框架维护者 | 只从契约推导可挂载计划，替换来源、渲染器和宿主适配 | 用同一归档换第二个宿主时必须修改归档或协议 | 契约校验、依赖图检查、有限模型、独立消费者打包测试 |
| 子应用开发者 | 从模板写列表、详情、保存和弹窗，构建出唯一合格归档 | 业务代码需要处理宿主 history、选择框架私有 API，或在 DOM 中靠全局补丁解析路径 | 模板样例、构建/归档检查、数据与样式测试 |
| 主应用集成者 | 用注册与公开端口挂载，保留侧栏、会话与导航 | 深链只能在 Next.js 中工作，或切菜单时子应用覆盖宿主历史 | 同一归档在 Node 与 Next 跑同一组深链、刷新、历史、授权、重试和回滚 |
| Agent | 读取契约和模板，产出业务代码、归档、注册及测试证据 | 测试仅检查文件存在，缺少哪个宿主能消费、写入是否成功、哪个版本已运行的证据 | 第二个扩展由同一模板独立生成，自动运行契约检查和宿主验收 |
| 运维与发布 | 固定宿主构建替换 A/B/A，诊断故障并保持老实例可用 | B 发布导致运行中的 A 加载不到分包，或 API 写入在超时后被重放 | 固定宿主测试、首屏与资源故障注入、权限、旧资源和接口保留 |

按下列顺序解锁实现，前置条件通过后再扩展支持矩阵。

1. **契约层**。用确定性样例覆盖 ID、路由、构建、片段信封、生命周期与反例。先通过随附的有限模型，再把这些约束落到运行时校验。
2. **最小垂直闭环**。无路由库的 React 扩展归档 → Node 宿主 → 关闭 JS 可见 SSR → ESM 激活 → 卸载。这个闭环验证契约独立于 Next 和 React Router。
3. **可用的业务模板**。引入 React Router Data Mode，商品列表、详情、库存写入和弹层。确认单一顶层历史、单次 loader、深链、query/hash 和资源路径。
4. **替换而不重构**。把原归档交给 Next 宿主，再把同一归档放入 HTTP 片段服务。跑共同用例，确认差异落在规定端口。
5. **交付门槛**。真实浏览器、真实业务授权、故障注入、A/B/A 与运行期资源验证，最后用第二个扩展复测 Agent 指引和 CLI。

## 9. 当前证据与复现

- 早期 `weftline` 原型已经实现 SSR、ESM 激活、样式作用域和独立片段服务。干净重建后，React Router 商品入口在 Chromium 和 WebKit 复跑了无 JS 深链、单次 loader、保存及前进后退。另一个 Catalog 入口在同一宿主完成 A → B → A。当前新契约与旧接口存在差异，原型结果只作为可行性证据。 [复跑记录](ssr-extension-quickstart.md#当前闭环到哪里)
- 当前新增的可执行模型验证注册、授权、版本、实例与请求标识、地址、资源清单以及过期结果的有限状态条件。可用它复现拒绝错误挂载的反例。 [模型源文件](../packages/contract/ssr-extension-model.test.mjs)
- Node 与 Next 独立宿主消费同一归档、进程内来源、包出口和模板是本方案的计划内容。验收通过后再更新支持范围。

```sh
npm run test:contract
```
