# ESMApp 开发者接入流程

ESMApp 子应用是一套可独立启动的全栈应用。它提供 SSR 片段、浏览器 ESM 与样式，以及自己的业务 API。宿主注册应用入口，通过扩展契约组合首屏、激活应用并同步路由。首版模板采用 **React Router 7 Data Mode + Vite**。

`esmapp` CLI 由 `@norejs/esmapp-build` 提供。子应用服务与宿主适配器属于 `@norejs/esmapp`，契约类型来自 `@norejs/esmapp-contract`。当前契约包已有本地预览，下面的命令展示运行时和 CLI 交付后的目标用法。 [技术规范](ssr-extension-spec.md)

## 1. 创建并独立运行子应用

```sh
npm exec --package=@norejs/esmapp-build -- esmapp init catalog
cd catalog
npm install
npm exec -- esmapp dev
```

模板生成 React 路由、SSR 与浏览器入口及应用配置。业务开发者可以在同一个项目里维护页面和服务端逻辑。

```text
catalog/
  esmapp.config.ts
  src/
    routes.tsx
    entry.client.tsx
    entry.server.tsx
    server/
      products.ts
      api.ts
    workspace.css
```

商品详情 loader 可以在 SSR 时直接调用 `server/products.ts` 读取数据。库存保存由应用的 API 处理，服务端校验用户身份、商品归属和写入权限。进入浏览器后，后续 loader/action 通过 `request()` 调用同一个应用的业务接口。数据库连接、服务端密钥和敏感上下文留在子应用服务端。

应用服务提供三类地址。以应用基址 `http://localhost:4301/` 为例：

| 地址 | 作用 |
| --- | --- |
| `/_esmapp/fragment` | 接收宿主传入的子路由，返回 SSR HTML、首屏快照和浏览器入口。 |
| `/_esmapp/assets/*` | 提供浏览器 ESM、CSS、分包、字体与图片。 |
| `/api/*` | 提供商品查询、库存保存等应用自己定义的业务路由。 |

模板的开发预览可通过同一应用服务验证页面、资源请求和读写。

## 2. 构建并启动应用

```sh
npm exec -- esmapp build
npm exec -- esmapp check dist/app
npm exec -- esmapp start
```

构建输出应用 handler、渲染器、浏览器 ESM、CSS、分包与内部清单。检查验证文件齐全、服务端文件和公开资源分开。应用启动后由自己的路由提供这些资源。开发者可以将同一个 Fetch handler 接入支持 Fetch 的服务环境，在独立应用服务或宿主进程内运行。

## 3. 主应用注册公开入口

```tsx
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  appBase: 'https://apps.example.com/catalog/',
  authorize: authorizeCatalogAccess,
})

const plan = await fragments.prepare({ app: catalog, request })

<FragmentMount plan={plan} navigation={catalogNavigation} />
```

`base` 是主应用菜单与路由前缀。用户访问 `/catalog/items/42` 时，宿主向应用请求子路由 `/items/42` 的片段。应用返回浏览器 ESM、CSS 和 API 的相对地址，宿主按 `appBase` 解析。Node 或 Next.js 宿主使用同一份应用响应。

- 工作区站内链接通过 `navigate/href` 交给宿主更新顶层地址。
- 应用媒体通过 `asset()` 拿到自己的资源地址。
- 浏览器 loader/action 通过 `request()` 调用自己的 API，宿主仅负责约定的传输与身份接入。

## 4. 版本号与部署

应用从 `package.json` 的 `version` 或构建配置读取版本号，在片段中返回 `appVersion`。主应用可显示和记录这个值。协议兼容性由 `protocolMajor` 判断。

部署平台选择承接请求的应用版本，执行发布、流量切换与回滚。宿主配置中的 `appBase` 保持稳定，按当前片段里的资源地址消费。部署需要维持旧页面时，由应用和部署共同保留旧页面可能请求的资源，并维持 API 兼容。开发阶段和生产阶段均通过应用路由访问资源与业务接口。

## 当前验证进展

- 仓库中的[路由与浏览器对照实验](../experiments/router-comparison/README.md)通过了 React Router 的关闭 JS 首屏、双容器激活、路由、保存和卸载验证。
- 早期 `weftline` 的独立 Catalog 服务已同时提供 SSR 片段、资源和业务 API。隔离重建两个 Next.js 应用后，`/router-catalog` 在 Chromium 与 WebKit 通过无 JS 深链、单次 loader、保存刷新和前进后退。旧原型的 `/apps/catalog` 在 Chromium 通过 A → B → A 切版。这是历史原型的测试记录。
- 下一轮的最小验收只启动一个 ESMApp 商品应用，通过同一基址读片段、加载 ESM/CSS 和分包、调用读写 API。随后接入 Node 与 Next.js 两种宿主，确认两者都消费同一个服务入口。

早期原型可在 `weftline` 工作区执行 `npm ci`、`npm run build:example`。随后在两个终端分别运行 `npm run example:catalog` 与 `npm run example:host`，打开 `http://127.0.0.1:4300/router-catalog`。测试账号用于本地验证，当前契约仍按[技术规范](ssr-extension-spec.md)实现。
