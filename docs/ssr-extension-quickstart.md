# ESMApp 开发者接入流程

ESMApp 子应用交付包含 SSR 渲染器和浏览器 ESM 的归档。宿主通过扩展契约注册、渲染和激活它。首版模板采用 **React Router 7 Data Mode + Vite**。

本文包含当前证据及拟定的开发体验。`esmapp` CLI 由 `@norejs/esmapp-build` 提供，宿主接入 `@norejs/esmapp`，契约类型来自 `@norejs/esmapp-contract`。目前契约包已有本地预览，构建工具和宿主运行时仍处于[技术规范](ssr-extension-spec.md)阶段。下面的「目标用法」展示正式交付后的命令。

## 当前闭环到哪里

| 环节 | 当前可以验证什么 | 独立消费者还缺什么 |
| --- | --- | --- |
| 业务源码到归档 | 早期原型能从同一工作区构建 SSR 渲染器、ESM、CSS 与发布清单 | 当前规范的构建器、模板、CLI 与可独立安装的归档 |
| SSR 到浏览器激活 | Node HTTP 定向实验通过关闭 JS 直达、双容器原位激活、业务路由、保存与卸载。早期 Next 样例通过 HTTP 片段来源串联这些环节 | 按当前 Manifest 与 Fragment 契约生成和校验挂载计划 |
| 宿主消费 | 早期案例有 Next.js 宿主适配器，当前 Node 实验使用自己的测试宿主 | 同一个归档在独立 Node 和 Next.js 宿主中通过同一批验收，支持进程内归档来源 |
| 业务请求与发布 | 早期样例有受控 API、固定资源地址与 A/B/A 脚本 | 归档依赖安装、客户会话与业务 API 绑定、发行包收口、实际回滚与故障恢复 |

SSR 扩展的技术链路已由原型贯通。扩展方案的产品闭环要求独立仓库的开发者用正式出口完成 `init → build → check → 注册 → 使用 → 切版/回滚`。扩展的发布状态和验收结果以本方案记录为准。

本轮在隔离目录重新安装了早期原型的依赖，并重新构建两个 Next.js 应用。React Router 商品入口 `/router-catalog` 在 Chromium 和 WebKit 通过关闭 JS 直达首屏、详情进入库存的单次 loader、保存后刷新回读及前进后退。同一宿主里的 Catalog 片段入口 `/apps/catalog` 在 Chromium 通过固定宿主构建的 A → B → A 切版。测试会话使用本地商家账号，未登录的片段读取返回 403。

## 子应用开发者的目标用法

### 1. 创建商品扩展

```sh
npm exec --package=@norejs/esmapp-build -- esmapp init catalog
cd catalog
npm install
```

模板生成 React Router Data Mode 示例和两端入口。业务开发者通常只编辑路由模块、视图、数据函数和样式。

```text
catalog/
  esmapp.config.ts
  src/
    routes.tsx
    data.server.ts
    workspace.css
    entry.server.tsx
    entry.client.tsx
```

`esmapp.config.ts` 声明应用 ID 与入口。模板的 `entry.server.tsx` 读取当前子地址、加载业务数据、输出 HTML 与快照。`entry.client.tsx` 使用相同路由及快照创建内存路由，在宿主提供的容器里激活组件。

### 2. 编写路由、取数和保存

商品扩展定义 `/` 商品列表、`/items/:id` 商品详情和 `/items/:id/inventory` 库存编辑。React Router 提供 loader、action、表单与导航状态。模板把 SSR 取数接到服务端业务函数，把浏览器后续取数和 action 接到受控业务 API：

- 列表和详情加载用 loader。初次进入时，服务端 loader 结果进入 JSON 快照。浏览器激活直接使用该快照。
- 表单保存用 action。业务接口校验当前用户、目标商品和写入权限。更新完成后重验证必要的页面数据。
- 站内链接用模板提供的 `ExtensionLink` 或 `navigate/href`。宿主将 `/items/42` 映射为 `/catalog/items/42` 并管理顶层历史。
- 业务动态返回的媒体路径用 `asset()` 解析。构建期引用进入资源清单。Dialog 和 Select 使用宿主提供的 `overlayRoot`。

### 3. 生成并检查交付归档

```sh
npm exec -- esmapp build
npm exec -- esmapp check dist/extension
```

构建输出 Manifest、服务端 renderer、浏览器入口、CSS、分包与媒体资源。构建检查确认入口和清单有效、浏览器产物只使用公开文件，运行测试另验首屏和交互。已使用 Vite 的团队也可以通过调用同一构建器的插件生成归档。

归档交给宿主安装。需要独立进程时，把同一归档随片段服务部署。两种方式使用相同的构建引用和浏览器激活契约。

## 主应用开发者的目标用法

宿主负责菜单、会话、入口授权和导航。一次注册关联应用 ID、路径前缀、归档来源与访问规则。下面是规范中的接口示意。

```tsx
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  source: localArchive({ directory: installedCatalogDirectory }),
  authorize: authorizeCatalogAccess,
})

const plan = await fragments.prepare({ app: catalog, request })

<FragmentMount plan={plan} navigation={catalogNavigation} />
```

Node HTTP 宿主可以通过服务端模板和浏览器启动器消费挂载计划。Next.js 宿主在服务端渲染同一计划的数据部分，客户端适配器将浏览器导航绑定到工作区。进入深链时，两种宿主都在服务器准备首屏，浏览器随后从清单加载对应 ESM。这项跨宿主能力必须用同一个归档验收。

发布时，先把新归档和静态资源安装齐全，再切换活动构建。新挂载和刷新使用当前构建，正在运行的实例继续使用所固定的构建。回滚切回旧构建，保留相应的资源及兼容的业务入口。

## 实现前要钉住的两条边

1. **安装后怎样执行服务端 renderer。** 明确归档自带依赖和需要安装的运行时依赖，统一版本和查找边界。验收时把归档安装到仓库外，验证缺依赖或版本不兼容时如何诊断。
2. **浏览器请求怎样落到业务。** 把 `request()` 连到明确的受控业务入口。进程内和 HTTP 来源都需要给出按构建绑定的路由与授权方式，确保激活后的 loader、action 和已有实例走兼容的读写接口。

首个交付验收从空白子应用开始，在两个宿主里打开同一份商品归档，走通深链、无 JS 首屏、激活、保存、卸载、故障重试和 A → B → A，最后再用该模板生成第二个扩展检验复用性。

## 今天可以运行什么

在当前仓库执行[React Router 浏览器对照实验](../experiments/router-comparison/README.md)，可以看到 SSR、激活、导航和保存的核心行为。早期 `weftline` 工作区提供两个 Next.js 进程的 HTTP 片段样例。在该工作区安装依赖并构建。

```sh
npm ci
npm run build:example
```

在第一个终端启动 Catalog 子服务。

```sh
npm run example:catalog
```

在另一个终端启动宿主。

```sh
npm run example:host
```

进入 `http://127.0.0.1:4300`，选择测试商家角色，然后打开 `/router-catalog`。这条链路使用早期原型的接口，服务端渲染在 Catalog 服务中完成。测试账号用于本地验证。当前方案中的本地归档来源和 npm 接口另行交付。 [原型与证据](ssr-esm-extension-report.html#evidence)
