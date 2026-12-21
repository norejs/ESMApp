# React Router integration · beta.10

[简体中文](react-router.zh-CN.md) · [Quickstart](ssr-extension-quickstart.md)

Use one router per child root. The host owns browser history. A route such as
`/embed/order-service/order?app=demo&order=one` appears inside the child as
`/order?app=demo&order=one`. The service URL can be completely different.

| Where | Required integration |
| --- | --- |
| Next.js App Router host | Prepare the actual request and render `NextESMApp` |
| Existing React application using JSX routes | Call `activateESMAppRouter` once |
| CLI starter or application with loaders and actions | Pair `renderESMAppRoutes` and `activateESMAppRoutes` |
| Custom React root | Use `ESMAppRouter` directly and own readiness and teardown |

## Host

Install `npm install @norejs/esmapp@0.1.0-beta.10` in the host. React Router is an
optional peer used by child entries. Keep the existing authorization and API
transport. In Next.js, preserve the requested pathname and raw query in the
proxy, including repeated keys. Overwrite any incoming address header.
`getNextESMAppAddress` drops the reserved Next.js transport key `_rsc`.

```ts
import { NextResponse } from 'next/server'
import { getNextESMAppAddress } from '@norejs/esmapp/next'

export function proxy(request: Request) {
  const headers = new Headers(request.headers)
  headers.set('x-esmapp-address', getNextESMAppAddress(request))
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: '/embed/order-service/:path*' }
```

In the catch-all Server Component, pass the authorized app registration,
`headers` from `next/headers` and the configured public origin to
`prepareNextESMApp({ app, headers, origin })`. Handle access errors, redirects
and missing routes before passing the plan to the client. A host that already
has a Request can pass it directly. Keep the actual child suffix on that Request.
[Server example](../examples/next-host/app/catalog/[[...path]]/page.jsx)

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

Keep the host prefix on the host. Let the adapter own its navigation port.
Remove query-derived React keys, manual history writes and synthetic popstate
events. If needed, supply the API transport once on the provider.

## Existing JSX routes

Install the child dependencies with
`npm install @norejs/esmapp@0.1.0-beta.10 react-router@7.18.8` in a React 19 project.
Align any direct contract/build dependencies to beta.10. Use one copy of React
Router across the child and its adapter.

```jsx
import React from 'react'
import { Route, Routes, useSearchParams } from 'react-router'
import { activateESMAppRouter } from '@norejs/esmapp/react-router'

function Orders() {
  const [params, setParams] = useSearchParams()
  const order = params.get('order')
  const select = id => {
    const next = new URLSearchParams(params)
    if (id) next.set('order', id)
    else next.delete('order')
    setParams(next)
  }
  return order
    ? <button onClick={() => select(null)}>Back to orders</button>
    : <button onClick={() => select('one')}>Open order</button>
}

export function activate(context) {
  return activateESMAppRouter(context, <Routes>
    <Route path="/order" element={<Orders />} />
  </Routes>)
}
```

Use `renderMode: 'replace'` for a server shell. For hydration, render the same
tree on the server inside `<ESMAppRouter context={input}>` with the supplied
`identifierPrefix`. The browser helper installs the router and child provider,
resolves ready on React commit and releases subscriptions and the root on
disposal. Keep `activate` synchronous. Remove embedded BrowserRouter wrappers,
global bridges and duplicate selection state. Load authorized app choices from
the snapshot and handle a missing app on legacy links in the application.

## Data Mode

Both CLI templates already contain these calls. Supply the same route IDs and
paths on the server and client. Inject server reads on the server and scoped
API calls in the browser.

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

The adapter derives a pathname basename from the host, uses SSR loader data,
and mirrors committed route changes to the host. Back and Forward replay
through the router without pushing another entry. Use `Link`, `NavLink`,
`useLocation`, `useNavigate`, `useParams` and `useSearchParams` from
`react-router` in pages. Use loader params for route variables. The loader
request URL includes the basename. [Full template](../packages/build/template-catalog/src/)

## Limits and acceptance

- Use one pathname owner. Data Mode requires a prefix mapping and JSON-safe
  loader data. Keep redirects internal. Custom navigation ports must emit
  logical snapshots on change and supply `go(delta)` for numeric navigation.
- URL state survives refresh. Treat ephemeral history state as optional.
  Hash is browser-only. A search-only navigation clears the hash under React
  Router semantics. To keep it, pass `{ search, hash: location.hash }` to
  `navigate`. A list button should delete the detail key. Numeric Back can
  leave the app on direct entry.
- A child blocker can stop a pending Data Mode link. Browser traversal has
  already changed history when replay starts. Do not rely on a child blocker
  to veto browser Back, host menus or document unload.
- Test list → detail → Back → Forward → reload → Back, a link with only
  `order`, and the host menu. Check the URL, heading and active record.
  Expect one activation and no additional fragment or RSC within an internal
  sequence. Reload and host transitions can request a new authorized plan.
  [Browser assertions](../tests/order-navigation.mjs)
