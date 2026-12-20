# ESMApp 快速开始

[English](ssr-extension-quickstart.md)

示例业务是商品目录。子应用使用 React Router 7，有列表、详情、库存表单和一个按需加载的弹层内容。同一个构建可以独立运行，也可以由 Node 或 Next.js 宿主消费。需要 Node.js 22.12 或更高版本。

## 1. 用 npm 创建应用

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.4 -- esmapp init catalog
cd catalog
npm install
npm run dev
```

打开 `http://127.0.0.1:4173/products/1`。模板默认使用演示身份与应用进程内存数据。`esmapp dev` 每次启动执行构建并预览，修改代码后重启即可。

## 2. 编写全栈应用

```ts
import { defineESMApp } from '@norejs/esmapp-build'

export default defineESMApp({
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

参考宿主的开发启动方式见 [贡献指南](../CONTRIBUTING.md#run-the-reference-hosts)。

## 4. 在 React 宿主中消费

在宿主项目安装运行时。

```sh
npm install @norejs/esmapp@0.1.0-beta.4
```

React 宿主使用高层 facade 消费 plan。

```tsx
import { ESMApp, ESMAppOverlayHost, ESMAppProvider } from '@norejs/esmapp/esmapp-react'

export function CatalogWorkspace({ plan, context }) {
  return <ESMAppProvider context={context}>
    <ESMAppOverlayHost />
    <ESMApp plan={plan} app="catalog" base="/catalog" />
  </ESMAppProvider>
}
```

服务端注册子应用。真实集成应使用应用自己的会话以及可在应用服务器端验证的服务间身份。

```ts
import { createRegistry, prepareFragment } from '@norejs/esmapp/server'

const registry = createRegistry()
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  appBase: 'https://apps.example.com/catalog/',
  authorize: request => canAccessCatalog(request),
  context: request => ({ locale: localeFor(request), theme: 'light' }),
  headers: request => catalogServiceCredentials(request),
})

const result = await prepareFragment({
  app: catalog,
  request,
  instanceId: 'catalog',
})
```

遇到 `plan` 时，React 宿主把同一个可序列化上下文传给 `ESMAppProvider`，用 `ESMAppOverlayHost` 创建统一弹层根，再交给 `ESMApp`。业务应用入口用 `WorkspaceAppProvider` 和 `WorkspacePortal` 一次接入，页面继续使用原来的路由和组件。Next.js 宿主可以使用 `@norejs/esmapp/next` 的 `prepareNextESMApp`，原生宿主也可以继续使用 `bootFragment` 或 `mountFragment`。宿主处理 not-found、redirect 和服务错误。产品环境要替换示例权限与内存数据，并针对实际身份、域名、CSP 和切版流程完成联验。 [Node 宿主源码](../examples/node-host/host.mjs) · [Next.js 宿主源码](../examples/next-host/app/catalog/[[...path]]/page.jsx) · [完整规范](ssr-extension-spec.zh-CN.md)
