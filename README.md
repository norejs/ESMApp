# ESMApp

ESMApp 是支持 SSR 的轻量嵌入式子应用开发框架，面向可信第一方应用。子应用作为全栈服务独立提供 SSR 片段、浏览器 ESM、静态资源与业务 API。宿主注册应用入口、组合首屏 HTML，并在浏览器中激活子应用。应用在响应中展示版本号，部署平台负责切版与回滚。

- [技术规范](docs/ssr-extension-spec.md)
- [开发者接入流程](docs/ssr-extension-quickstart.md)
- [可离线打开的架构报告](docs/ssr-esm-extension-report.html)
- [React Router 与 TanStack Router 对照实验](experiments/router-comparison/README.md)

本 monorepo 包含 `@norejs/esmapp-contract` 的预览类型、有限状态验证，以及独立的浏览器实验 workspace。首版子应用模板采用 React Router 7 Data Mode。构建 CLI、宿主运行时和 Next.js 适配器仍按技术规范交付。

## 项目命名与发布入口

| 用途 | 名称 |
| --- | --- |
| 项目与仓库 | **ESMApp** · `norejs/esmapp` |
| 应用与宿主运行时 | `@norejs/esmapp`，拟提供 `/app`、`/server`、`/client`、`/react` 入口 |
| 契约包 | `@norejs/esmapp-contract`，已有本地预览 |
| 构建与 CLI | `@norejs/esmapp-build`，拟提供 `esmapp init`、`dev`、`build`、`check`、`start` |
| 子应用配置 | `esmapp.config.ts` |

## 本地验证

```sh
npm ci
npx playwright install chromium webkit
npm test
```

使用 `npm run test:contract` 单独运行契约验证，使用 `npm run test:browser` 单独运行浏览器对照。
