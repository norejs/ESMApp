# ESMApp quickstart

[简体中文](ssr-extension-quickstart.zh-CN.md)

Use Node.js 22.12 or later. This guide uses the published npm packages and the general React Router 7 Data Mode starter.

## 1. Create an application

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init workspace
cd workspace
npm install
npm run dev
```

Open [the starter workspace](http://127.0.0.1:4173/). The template uses local in-memory data. `esmapp dev` builds and starts a preview. Restart it after code changes.

## 2. Develop the workspace

```ts
import { defineESMApp } from '@norejs/esmapp-build'

export default defineESMApp({
  appId: 'workspace',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
```

| File | Responsibility |
| --- | --- |
| `src/routes.jsx` | Pages, routes, loaders and actions. Use `Link` and `useSearchParams` from `react-router`. |
| `src/entry.server.jsx` | Authorization, SSR, business data and API handlers. Keep database access and secrets here or in `*.server.*` modules. |
| `src/entry.client.jsx` | Hydrate the workspace with server loader data, subscribe to host navigation and call the API with `context.requestJSON()`. |
| `src/app.css` | Scope styles to the application. Use the host's `overlayRoot` for component libraries that take a portal target. |

The starter pairs `renderESMAppRoutes` with `activateESMAppRoutes`. Use logical routes like `/records/one` in pages and derive the selected record from route or query parameters. The adapter owns history replay and React cleanup. Use build imports or `asset` for static resources and `requestJSON` for JSON APIs. [React Router integration](react-router.md) · [Template browser entry](../packages/build/template/src/entry.client.jsx)

## 3. Build and deploy

```sh
npm run build
npm run check
npm start -- --port 4173
```

Deploy `dist/app/` with the application's runtime dependencies. Run `node dist/app/server/start.mjs`, or import `createHandler({ base })` from `dist/app/server/index.mjs` to mount it in a host process. One handler serves the fragment, browser resources and business API. Configure `PORT`, `ESMAPP_PUBLIC_BASE` and `ESMAPP_LISTEN_HOST` for the deployment.

The host uses a stable application URL. Each response identifies its `appVersion` and points to the assets of that build. The deployment manages traffic switches, rollback, API compatibility and asset retention.

## 4. Consume the application in a React host

In the host project, install the runtime from npm. A React host uses its existing React 19 installation.

```sh
npm install @norejs/esmapp@0.1.0-beta.10
```

The server adapter prepares the current request. The React facade consumes the resulting plan.

```tsx
import { ESMApp, ESMAppOverlayHost, ESMAppProvider } from '@norejs/esmapp/esmapp-react'

export function Workspace({ plan, context }) {
  return <ESMAppProvider context={context}>
    <ESMAppOverlayHost />
    <ESMApp plan={plan} app="workspace" base="/workspace" />
  </ESMAppProvider>
}
```

The lower-level server preparation API remains available for a custom host. Register the application on the server and connect authorization and credential callbacks to your own session and service identity.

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

When `result.kind === 'plan'`, pass the plan to `ESMApp`. Pass a browser-side `transport` through `ESMAppProvider` if business requests need to go through the host's authenticated API. The provider context should be the same serializable value returned by the registration callback. Custom hosts can use `WorkspaceOutlet`, `FragmentMount`, `bootFragment`, or `mountFragment` directly. Handle redirects, missing routes and errors in the host shell.

## 5. Next.js host adapter

Use `getNextESMAppAddress(request)` in the [host proxy](../examples/next-host/proxy.js) to set `x-esmapp-address` on each request. Pass the result of server preparation to `NextESMApp` from `@norejs/esmapp/next-react` inside the provider. [Complete Next.js example](react-router.md#host)

```tsx
import { headers } from 'next/headers'
import { prepareNextESMApp } from '@norejs/esmapp/next'

const result = await prepareNextESMApp({
  app: workspace,
  headers,
  origin: process.env.ESMAPP_HOST_ORIGIN,
})
```

The adapter forwards the host cookie, keeps repeated query keys and calls the same `prepareESMApp` contract used by a Node host.

The host checks entry access. The application checks business permissions and verifies the service identity. Validate both with the actual deployment's HTTPS, CSP, session and rollback policies. [Node host](../examples/node-host/host.mjs) · [Next.js host](../examples/next-host/) · [Protocol specification](ssr-extension-spec.md)
