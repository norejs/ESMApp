# ESMApp

ESMApp 是面向可信第一方应用的轻量全栈嵌入框架。子应用通过一个 Fetch handler 提供 SSR 片段、浏览器 ESM、静态资源和业务 API。宿主保留外壳、入口授权和浏览器路由，在工作区激活子应用。应用响应携带应用版本，发布和回滚由部署负责。

子应用通过 `activate(context)` 显式使用 SDK 的请求、导航和资源接口。React Router 参考模板在应用入口完成适配，页面开发者继续使用路由、loader 和 action。

- [快速开始](docs/ssr-extension-quickstart.md)
- [v1 技术规范](docs/ssr-extension-spec.md)
- [架构报告](docs/ssr-esm-extension-report.html)
- [路由引擎对比](experiments/router-comparison/README.md)

## Monorepo

| 路径 | 内容 |
| --- | --- |
| [packages/contract](packages/contract) | `@norejs/esmapp-contract` · 传输和激活契约 |
| [packages/runtime](packages/runtime) | `@norejs/esmapp` · 应用、宿主、浏览器、React 与 Node 入口 |
| [packages/build](packages/build) | `@norejs/esmapp-build` · Vite 构建、React Router 模板和 `esmapp` CLI |
| [examples/node-host](examples/node-host) | Node HTTP SSR 宿主 |
| [examples/next-host](examples/next-host) | Next.js App Router 宿主 |

## 验收

```sh
npm ci
npx playwright install chromium webkit
npm test
npm run pack:verified
```

`npm test` 运行类型检查、有限模型、HTTP 协议测试和 Chromium/WebKit 浏览器验证。两种宿主都消费由实际 tarball 安装和构建的子应用。`npm run pack:verified` 把通过独立安装和完整 Node 接入测试的三个 tarball 输出到 `dist/packages/`。

GitHub Actions 在 `main` 和拉取请求上运行同一套验收，将通过验证的 tarball 保存为 `esmapp-npm-packages` 构建产物。

本地安装版本为 `0.1.0-beta.0`。示例身份、服务密钥和商品存储面向本地验证。 [MIT 许可证](LICENSE)
