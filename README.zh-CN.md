# ESMApp

[English](README.md)

ESMApp 是面向可信第一方应用的轻量全栈嵌入框架。子应用通过一个 Fetch handler 提供 SSR 片段、浏览器 ESM、静态资源和业务 API。宿主保留外壳、入口授权和浏览器路由，在工作区激活子应用。应用响应携带应用版本，发布和回滚由部署负责。

子应用通过 `activate(context)` 显式使用 SDK 的请求、导航和资源接口。React Router 参考模板在应用入口完成适配，页面开发者继续使用路由、loader 和 action。

![ESMApp 架构图](docs/architecture.svg)

- [图解架构与接入](docs/architecture.html)（下载后可离线打开）
- [快速开始](docs/ssr-extension-quickstart.zh-CN.md)
- [React Router、Next.js 接入与订单返回问题迁移指南](docs/react-router.zh-CN.md)
- [v1 技术规范](docs/ssr-extension-spec.zh-CN.md)
- [下一阶段优化需求](docs/next-optimization-requirements.zh-CN.md)
- [下一阶段优化 Spec](docs/next-optimization-spec.md)
- [路由引擎对比](experiments/router-comparison/README.md)
- [发布记录](CHANGELOG.md) · [贡献指南](CONTRIBUTING.md) · [安全报告](SECURITY.md)

## 安装与试用

使用 Node.js 22.12 或更新版本。从 npm 安装 CLI 并生成一个通用 ESMApp 子应用。

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init workspace
cd workspace
npm install
npm run dev
```

CLI 也提供商品目录模板用于本地验收。

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init catalog-demo --template catalog
```

三个 npm 包为 [运行时](https://www.npmjs.com/package/@norejs/esmapp)、[协议](https://www.npmjs.com/package/@norejs/esmapp-contract)和[构建 CLI](https://www.npmjs.com/package/@norejs/esmapp-build)。

宿主业务开发者优先使用高层 React API。

```tsx
import { ESMApp, ESMAppOverlayHost, ESMAppProvider } from '@norejs/esmapp/esmapp-react'

export function CatalogWorkspace({ plan, context }) {
  return <ESMAppProvider context={context}>
    <ESMAppOverlayHost />
    <ESMApp plan={plan} app="catalog" base="/catalog" />
  </ESMAppProvider>
}
```

Next.js 宿主使用 `@norejs/esmapp/next` 的 `prepareNextESMApp` 准备 SSR plan。`prepareFragment`、`WorkspaceOutlet` 和 `FragmentMount` 属于自定义宿主的底层入口。

## Monorepo

| 路径 | 内容 |
| --- | --- |
| [packages/contract](packages/contract) | `@norejs/esmapp-contract` · 传输和激活契约 |
| [packages/runtime](packages/runtime) | `@norejs/esmapp` · 应用、宿主、浏览器、React 与 Node 入口 |
| [packages/build](packages/build) | `@norejs/esmapp-build` · Vite 构建、React Router 模板和 `esmapp` CLI |
| [examples/node-host](examples/node-host) | Node HTTP SSR 宿主 |
| [examples/next-host](examples/next-host) | Next.js App Router 宿主 |

开发与验收见 [贡献指南](CONTRIBUTING.md)。 [MIT 许可证](LICENSE)

[Minister Frame](https://github.com/norejs/next-microapp) 提供独立的 iframe 接入路径，适合保留现有应用的独立文档与运行时。
