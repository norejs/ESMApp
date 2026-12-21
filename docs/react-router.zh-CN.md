# React Router 接入与订单返回问题迁移指南 · beta.10

[English](react-router.md) · [快速开始](ssr-extension-quickstart.zh-CN.md)

**一个工作区只接一个路由器，页面从 URL 读取选中项。** 宿主地址
`/embed/order-service/order?app=demo&order=one` 在子应用内是
`/order?app=demo&order=one`。服务的部署地址独立配置。

| 接入位置 | 需要做的事 |
| --- | --- |
| Next.js 宿主 | 保留完整请求地址，用 `NextESMApp` 渲染 |
| 已有 React 应用，使用 JSX 路由 | 入口调用 `activateESMAppRouter` 一次 |
| 新应用或已有 loader/action 的应用 | 使用 CLI 模板中的 `renderESMAppRoutes` 和 `activateESMAppRoutes` |
| 自行管理 React Root 的高级场景 | 用 `ESMAppRouter` 包裹路由树，自行处理 ready 和 dispose |

## Next.js App Router 宿主

安装 `npm install @norejs/esmapp@0.1.0-beta.10`。宿主无需为子应用安装 React Router。
保留入口授权、会话、菜单和 API 代理。

1. 在 Next.js 的 proxy 里覆盖地址请求头，保留真实 pathname、原始编码、重复参数和顺序。工具函数移除 Next.js 保留参数 `_rsc`。
2. 服务端用 `prepareNextESMApp({ app, headers, origin })` 准备计划。若已有 Request，直接传完整请求。保留实际 pathname，固定根路径会丢失 `/order`。处理授权、重定向、未找到和失败重试。
3. 客户端保留一个挂载点。移除自定义 history、手动分发的 popstate、按查询串设置的 React key 和重复传入的 navigation。现有 transport 只在 Provider 上配置一次。

```ts
// proxy.ts
import { NextResponse } from 'next/server'
import { getNextESMAppAddress } from '@norejs/esmapp/next'

export function proxy(request: Request) {
  const headers = new Headers(request.headers)
  headers.set('x-esmapp-address', getNextESMAppAddress(request))
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: '/embed/order-service/:path*' }
```

```tsx
'use client'
import { ESMAppProvider, ESMAppOverlayHost } from '@norejs/esmapp/esmapp-react'
import { NextESMApp } from '@norejs/esmapp/next-react'

export function Workspace({ plan, locale, theme }) {
  return <ESMAppProvider context={{ locale, theme }}>
    <ESMAppOverlayHost />
    <NextESMApp plan={plan} base="/embed/order-service" />
  </ESMAppProvider>
}
```

[完整 Next.js 宿主](../examples/next-host/) 包含授权和 transport 的例子。

## 已有 JSX 路由的子应用

React 19 项目安装 `npm install @norejs/esmapp@0.1.0-beta.10 react-router@7.18.8`。
直接依赖的 contract 和 build 包也对齐 beta.10。子应用和适配器应共用同一份 React Router。

已有启动壳保留 `renderMode: 'replace'`。浏览器入口同步返回激活句柄。框架负责
创建根、注入 Provider、订阅地址、首次 React 提交后报告就绪和卸载清理。
移除嵌入入口里的 BrowserRouter、全局路由桥和手动 popstate 监听。
若要原位激活，服务端用 `<ESMAppRouter context={input}>` 渲染相同的树，并传入相同的 identifierPrefix。

```jsx
import React from 'react'
import { Routes, Route, useSearchParams } from 'react-router'
import { activateESMAppRouter } from '@norejs/esmapp/react-router'

export function activate(context) {
  return activateESMAppRouter(context, <Routes>
    <Route path="/order" element={<Orders />} />
  </Routes>)
}

function Orders() {
  const [params, setParams] = useSearchParams()
  const order = params.get('order')
  function select(id) {
    const next = new URLSearchParams(params)
    if (id) next.set('order', id)
    else next.delete('order')
    setParams(next)
  }
  return order
    ? <button onClick={() => select(null)}>返回订单列表</button>
    : <button onClick={() => select('one')}>打开订单</button>
}
```

这里仅演示订单路由。真实入口保留商品、支付连接、应用设置等路由。
将 `order` 直接作为订单组件的 `orderNo`，去掉 `selection.order` 副本。
旧链接只有 `order` 时，业务根据已授权的应用列表确定 app 并校验访问范围。
若需要补齐地址，使用 replace，避免多生成一次后退。

## 新应用与 Data Mode

两个 CLI 模板都已使用标准 `Link`。服务端和浏览器传入相同路由 ID 与路径，
分别注入服务端读取函数和浏览器 API。参见[完整模板](../packages/build/template-catalog/src/)。

```js
// entry.server.jsx
import { renderESMAppRoutes } from '@norejs/esmapp/react-router/server'
export function render(context) {
  return renderESMAppRoutes(context, routes({ read }))
}
```

```js
// entry.client.jsx
import { activateESMAppRoutes } from '@norejs/esmapp/react-router'
export function activate(context) {
  return activateESMAppRoutes(context, routes({
    read: (id, signal) => context.requestJSON(id ? 'records/' + encodeURIComponent(id) : 'records', { signal }),
  }))
}
```

## 边界与验收

- 一个顶层路径只交给一个活动实例。Data Mode 使用前缀映射和可序列化的 loader 数据。loader 请求 URL 带宿主前缀，业务变量优先从 params 取。只使用应用内重定向。
- 自定义导航端口应返回子应用逻辑地址并通知订阅者。数字导航需要提供 `go(delta)`。直接打开详情时，`navigate(-1)` 可能离开应用，固定返回列表应删除详情参数。
- hash 只在浏览器可见。React Router 单独设置查询串会清空 hash，需保留时使用 `navigate({ search, hash: location.hash })`。刷新后必需的状态放进 URL。
- Data Mode 的应用内链接可以阻止跳转。浏览器后退、宿主菜单和整页离开的拦截需要宿主协调。
- 验收列表 → 详情 → 后退 → 前进 → 刷新 → 后退，补测只有 order 的旧链接和宿主菜单返回。每一步核对地址栏、页面标题和订单号。内部往返只激活一次，额外 Fragment 和 RSC 请求均为零。刷新和宿主切换允许重新授权和加载。见[浏览器测试](../tests/order-navigation.mjs)。
