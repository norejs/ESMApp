# ESMApp 快速开始

[English](ssr-extension-quickstart.md)

快速开始使用通用 starter。子应用使用 React Router 7，包含 SSR、浏览器激活和多个内部路由。同一个构建可以独立运行，也可以由 Node 或 Next.js 宿主消费。需要 Node.js 22.12 或更高版本。

## 1. 用 npm 创建应用

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init workspace
cd workspace
npm install
npm run dev
```

打开 `http://127.0.0.1:4173/`。模板使用应用进程内存数据。`esmapp dev` 每次启动执行构建并预览，修改代码后重启即可。

## 2. 编写全栈应用

```ts
import { defineESMApp } from '@norejs/esmapp-build'

export default defineESMApp({
  appId: 'workspace',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
```

| 文件 | 开发时关注 |
| --- | --- |
| `src/routes.jsx` | 页面、路由、loader/action 和 React UI。直接使用 `react-router` 的 `Link` 和 `useSearchParams` |
| `src/entry.server.jsx` | 应用身份、SSR、访问业务数据与 API。数据库连接和密钥在这里或 `*.server.*` 中使用 |
| `src/entry.client.jsx` | 激活容器、使用 SSR 的 `loaderData`、订阅宿主 URL、通过 `context.requestJSON` 访问业务 API |
| `src/app.css` | 为应用样式使用独立前缀。弹层需要 portal 时使用宿主提供的 `overlayRoot` |

模板通过 `renderESMAppRoutes` 与 `activateESMAppRoutes` 接入 React Router。页面写 `/records/one` 这样的逻辑路径，从路由或查询参数读取当前记录。适配器负责历史回放、React 挂载和卸载。静态资源使用构建导入或 `context.asset()`，JSON 请求使用 `context.requestJSON()`。[React Router 迁移指南](react-router.zh-CN.md) · [模板浏览器入口](../packages/build/template/src/entry.client.jsx)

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
npm install @norejs/esmapp@0.1.0-beta.10
```

React 宿主使用高层 facade 消费 plan。

```tsx
import { ESMApp, ESMAppOverlayHost, ESMAppProvider } from '@norejs/esmapp/esmapp-react'

export function Workspace({ plan, context }) {
  return <ESMAppProvider context={context}>
    <ESMAppOverlayHost />
    <ESMApp plan={plan} app="workspace" base="/workspace" />
  </ESMAppProvider>
}
```

服务端注册子应用。真实集成应使用应用自己的会话以及可在应用服务器端验证的服务间身份。

```ts
import { createRegistry, prepareFragment } from '@norejs/esmapp/server'

const registry = createRegistry()
const workspace = registry.register({
  appId: 'workspace',
  base: '/workspace',
  appBase: 'https://apps.example.com/workspace/',
  authorize: request => canAccessWorkspace(request),
  context: request => ({ locale: localeFor(request), theme: 'light' }),
  headers: request => workspaceServiceCredentials(request),
})

const result = await prepareFragment({
  app: workspace,
  request,
  instanceId: 'workspace',
})
```

遇到 `plan` 时，React 宿主把同一个可序列化上下文传给 `ESMAppProvider`，用 `ESMAppOverlayHost` 创建统一弹层根，再交给 `ESMApp`。模板自动注入 `WorkspaceAppProvider`，共享弹层可以使用 `WorkspacePortal`。Next.js 宿主用 `getNextESMAppAddress` 保留请求地址，服务端用 `prepareNextESMApp` 准备片段，客户端用 `NextESMApp` 接管导航同步。[查看完整接入方式](react-router.zh-CN.md)。原生宿主也可以继续使用 `bootFragment` 或 `mountFragment`。宿主处理 not-found、redirect 和服务错误。生产环境要替换示例权限与内存数据，并针对实际身份、域名、CSP 和切版流程完成联验。 [Node 宿主源码](../examples/node-host/host.mjs) · [Next.js 宿主源码](../examples/next-host/app/catalog/[[...path]]/page.jsx) · [完整规范](ssr-extension-spec.zh-CN.md)
