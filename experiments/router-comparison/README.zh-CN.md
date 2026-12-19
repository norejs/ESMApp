# ESMApp 路由引擎对照

[English](README.md)

同一个 Node HTTP 宿主挂载两个独立的商品详情。两套引擎复用同一个 React 界面、API、SSR 数据模型和宿主历史桥接。测试固定 React 19.3.1、React Router 7.18.8、TanStack Router 1.171.0，使用仓库的 Vite 与 Playwright。它们只作为实验依赖安装。

## 复现

在仓库根目录运行：

```sh
npm ci
npx playwright install chromium webkit
npm run test:browser
```

测试启动本机临时 HTTP 服务，以生产模式构建浏览器模块，在 Chromium 与 WebKit 跑同一组用例。两个工作区分别渲染不同商品，关闭 JS 也能看到内容。开启 JS 后验证原节点是否保留、首屏 API 请求、宿主深链与历史回放、保存并刷新回读、卸载一个工作区后另一个仍可用。

## 实测结果

| 实现 | 原位激活两个 SSR 容器 | 首屏浏览器 loader 执行次数 / 额外 GET | 详情 → 后退 → 前进的 GET 数 | 同一生产入口 gzip |
| --- | --- | ---: | ---: | ---: |
| React Router Data Mode + `hydrationData` | 通过 | 0 / 0 | 3 | 100,757 B |
| TanStack Router 直接使用 `RouterProvider` + 快照 | 两个容器各发生一次 hydration 不匹配，React 重建节点 | 2 / 0 | 1，缓存 30 秒 | 97,828 B |
| TanStack Router + 显式工作区视图 | 通过 | 2 / 0 | 1，缓存 30 秒 | 95,952 B |
| TanStack 显式工作区，数据立即过期 | 通过 | 2 / 0 | 3 | 同上 |

TanStack loader 在激活时各自消费一份服务端快照，因此没有重复访问 API。选择立即过期后，TanStack 和 React Router 在这条导航链路的 GET 数一致。所有用例的首次打开目标详情都只新增一次 GET。保存只发一次 PUT，之后刷新当前 loader，并通过页面刷新回读保存值。表中 gzip 以同样的 Vite 生产模式测量，包含 React、React DOM 和共享界面。显式工作区比 React Router 入口少 4,805 B，差距约为 4.8%。显式工作区采用的能力范围也更窄，完整应用大小需要另测。

直接 `RouterProvider` 用例保留为反例，测试要求能观测到 hydration 错误与节点重建。它验证的是在 ESMApp 的容器里直接使用服务端与浏览器 `RouterProvider` 的做法。TanStack 自带的整文档 SSR 启动路径属于另一种工作方式。

## 优缺点与选择

- **React Router 保持默认。** 公共 `hydrationData` 就能把首屏按实例交给路由器，直接保留路由器自己的 React 渲染树，并具备业务模板需要的 loader、action 与表单工作流。 [React Router 内存路由](https://reactrouter.com/7.18.8/api/data-routers/createMemoryRouter)
- **TanStack Router 是经验证的备选。** 内存路由、状态订阅和独立的数据快照可以组成工作区。这个对照中它的生产入口更小，路由与缓存也更易按业务组合。显式工作区要维护首屏快照注入、状态到视图的映射、重载与清理，有嵌套路由、错误边界、重定向或离开前阻止导航时，需要分别补验。 [TanStack Router 状态订阅](https://tanstack.com/router/latest/docs/framework/react/api/router/useRouterStateHook) · [TanStack 数据加载](https://tanstack.com/router/latest/docs/guide/data-loading)

实验在 Node HTTP 宿主、单层商品详情路由和内存 API 上运行。宿主保留原始的重复查询参数和 hash，扩展链接使用同一个宿主桥接。Next.js 宿主、TanStack Start、两套引擎的完整嵌套路由、真实认证、耗时和正式构建切版均需单独验收。
