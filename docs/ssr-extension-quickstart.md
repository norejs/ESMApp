# ESMApp 快速开始

示例业务是商品目录。子应用使用 React Router 7，有列表、详情、库存表单和一个按需加载的弹层内容。同一个构建可以独立运行，也可以由 Node 或 Next.js 宿主消费。需要 Node.js 22.12 或更高版本。

## 1. 用 npm 创建应用

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.0 -- esmapp init catalog
cd catalog
npm install
npm run dev
```

打开 `http://127.0.0.1:4173/products/1`。模板默认使用演示身份与应用进程内存数据。`esmapp dev` 每次启动执行构建并预览，修改代码后重启即可。

### 使用 tarball

从 [GitHub Releases](https://github.com/norejs/ESMApp/releases) 下载三个同版 npm 安装包，或在 ESMApp 仓库中自行生成。打包命令将三个 tarball 安装到仓库之外，再用实际安装到消费者项目的 CLI 和运行时跑浏览器测试。

```sh
npm ci
npx playwright install chromium webkit
npm run pack:verified
```

从项目工作区创建自己的子应用。把第一行替换为三个 tarball 所在目录的绝对路径。

```sh
ESMAPP_TGZ=/absolute/path/to/esmapp/dist/packages
mkdir esmapp-bootstrap
cd esmapp-bootstrap
npm install "$ESMAPP_TGZ"/norejs-esmapp-*.tgz
npx --no-install esmapp init catalog
cd catalog
npm install \
  "$ESMAPP_TGZ/norejs-esmapp-0.1.0-beta.0.tgz" \
  "$ESMAPP_TGZ/norejs-esmapp-contract-0.1.0-beta.0.tgz" \
  "$ESMAPP_TGZ/norejs-esmapp-build-0.1.0-beta.0.tgz"
npm run dev
```

## 2. 编写全栈应用

```ts
import { defineApp } from '@norejs/esmapp-build'

export default defineApp({
  appId: 'catalog',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
```

| 文件 | 开发时关注 |
| --- | --- |
| `src/routes.jsx` | 页面、路由、loader/action 和 React UI。应用内链接复用模板的 `AppLink`，以宿主地址渲染真实链接 |
| `src/entry.server.jsx` | 应用身份、SSR、访问业务数据与 API。数据库连接和密钥在这里或 `*.server.*` 中使用 |
| `src/entry.client.jsx` | 激活容器、使用 SSR 的 `loaderData`、订阅宿主 URL、通过 `context.request` 访问业务 API |
| `src/workspace.css` | 为应用样式使用独立前缀。弹层需要 portal 时使用宿主提供的 `overlayRoot` |

在应用代码中通过 `href` 生成链接，通过构建导入或 `asset` 使用静态资源，通过 `request` 调用 API。这样宿主深链、子应用资源和业务请求各自沿正确的基址执行。业务可以扩展普通服务端 HTTP 逻辑，通过应用端工厂的 `api` 或自己的 Fetch handler 暴露接口。

SDK 由宿主在 `activate(context)` 中传入。React Router 模板在这里将 `context.request()` 接入 loader 和 action，业务页面继续使用路由组件和表单。自定义适配器可以在同一个入口把 `context.navigate()`、`context.href()`、`context.asset()` 传给对应的业务模块。将可变的实例状态建在 `activate()` 内，并在 `dispose()` 中释放监听、定时器和弹层。原生浏览器全局对象保留默认行为，当前 SDK 尚未提供持久存储接口。 [React Router 模板的浏览器入口](../packages/build/template/src/entry.client.jsx)

## 3. 构建和运行

```sh
npm run build
npm run check
npm start -- --port 4173
```

部署 `dist/app/` 加上应用运行依赖。运行入口是 `node dist/app/server/start.mjs`，支持 `PORT`、`ESMAPP_PUBLIC_BASE` 与 `ESMAPP_LISTEN_HOST`。同一归档也可通过 `dist/app/server/index.mjs` 的 `createHandler({ base })` 由宿主服务挂到公开前缀。

`esmapp check` 检查清单、服务端入口与静态资源列表。应用版本默认来自 `package.json`，宿主沿稳定入口获取当前返回的版本和浏览器资源。部署负责切版、回滚和保留旧指纹文件。

## 4. 用参考宿主体验

先停止独立预览，然后在生成的 `catalog` 中用服务间演示身份启动生产构建。

```sh
ESMAPP_DEMO_KEY=local-catalog-demo npm start
```

在另一个终端，进入 ESMApp 仓库启动 Node 宿主。

```sh
ESMAPP_DEMO_KEY=local-catalog-demo node examples/node-host/host.mjs
```

访问 [Node 宿主](http://127.0.0.1:4180/)，以 editor 或 viewer 打开商品目录。

用 Next.js 宿主消费同一个商品服务。

```sh
NEXT_TELEMETRY_DISABLED=1 npm run build --workspace @norejs/esmapp-next-example
ESMAPP_DEMO_KEY=local-catalog-demo npm run start --workspace @norejs/esmapp-next-example -- --hostname 127.0.0.1 --port 4181
```

访问 [Next.js 宿主](http://127.0.0.1:4181/)。两个宿主都可以切换列表与详情、打开弹层并读取懒加载内容。viewer 可以阅读，editor 可以保存库存。商品存储在子应用进程内，服务重启恢复样例数据。

## 5. 接进自己的宿主

服务端注册子应用。真实集成应使用应用自己的会话以及可在应用服务器端验证的服务间身份。

```ts
import { createRegistry, prepareFragment } from '@norejs/esmapp/server'

const registry = createRegistry()
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  appBase: 'https://apps.example.com/catalog/',
  authorize: request => canAccessCatalog(request),
  headers: request => catalogServiceCredentials(request),
})

const result = await prepareFragment({
  app: catalog,
  request,
  instanceId: 'catalog',
})
```

遇到 `plan` 时，React 宿主交给 `FragmentMount`，并通过浏览器端模块提供业务请求 transport。原生宿主在工作区输出 `plan.fragment.html`，为根设置 `data-esmapp-instance`，再用 `bootFragment` 或 `mountFragment` 激活。宿主处理 not-found、redirect 和服务错误。产品环境要替换示例权限与内存数据，并针对实际身份、域名、CSP 和切版流程完成联验。 [Node 宿主源码](../examples/node-host/host.mjs) · [Next.js 宿主源码](../examples/next-host/app/catalog/[[...path]]/page.jsx) · [完整规范](ssr-extension-spec.md)
