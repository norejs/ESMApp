# ESMApp Integration Specification

**Status: beta implementation.** This document defines the high-level API for the ESMApp React adapter. The lower-level v1 fragment contract remains available for framework adapters and custom hosts.

## Goal

An application developer consumes a workspace with one component.

```tsx
<ESMAppProvider context={context}>
  <ESMApp plan={plan} appId="commerce" base="/app" />
</ESMAppProvider>
```

The page author does not call `mountFragment` or `dispose`. A server adapter prepares the current request with `prepareESMApp`, then passes the resulting plan to `ESMApp`. ESMApp maps the child location to the host location, renders it in the host document, activates the browser entry, and owns cleanup.

## Application boundary

An ESMApp is a standard React application with a server entry and a browser entry. The build tool generates a full-stack artifact.

```ts
export default defineESMApp({
  appId: 'commerce',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
})
```

The child owns logical routes such as `/products` and `/products/:id`. It does not own the host prefix, deployment URL, service credentials, or shell navigation. The generated template supplies the server and browser entry composition around these routes.

The artifact contains a Fetch handler for the SSR fragment, browser ESM, CSS, assets, and business APIs. The same artifact can run as a separate service or be mounted in the host process.

## Host and child locations

The host owns the browser URL.

```text
/app/products/1?tab=stock#details
```

The child receives a normalized logical location.

```text
/products/1?tab=stock#details
```

The default route resolver removes the host mount boundary and preserves query and hash components. It also performs the reverse mapping when a child calls `navigate` or `href`.

```ts
createESMAppRoute('/app')
```

The host framework supplies the mount boundary. React Router can provide it through a `Route` match, Next.js can provide it through its route adapter, and a custom host can provide a resolver. A `Route` component is not an ESMApp requirement.

### Host navigation port

The workspace lifecycle is independent of the host router implementation. The host supplies a `HostNavigationPort` with a stable address snapshot and a subscription. `WorkspaceOutlet` uses the port to compare the current host address with the server plan. The old workspace becomes pending during a host transition, while child-owned history entries can be marked internal and keep the current React root. Next.js is one adapter of this contract. React Router, Remix and a native history host can use the same runtime path.

```ts
import { createHostNavigationPort } from '@norejs/esmapp/host-navigation'

const hostNavigation = createHostNavigationPort({
  getSnapshot: () => routerLocation,
  subscribe: listener => router.subscribe(listener),
})
```

The port is read-only from ESMApp's perspective. The host remains responsible for committing top-level history. The child receives the existing `NavigationPort` through activation and maps logical child addresses to the host mount.

The Next.js adapter reads the address preserved by the App Router boundary and creates the server request used by `prepareNextESMApp`.

```tsx
import { headers } from 'next/headers'
import { prepareNextESMApp } from '@norejs/esmapp/next'

const result = await prepareNextESMApp({
  app: commerce,
  headers,
  origin: process.env.ESMAPP_HOST_ORIGIN,
})
```

The adapter keeps repeated query keys and their order. It forwards the host cookie to the server-side application transport. The client side of the workspace continues to use the normal `ESMApp` facade.

Custom mapping is a function with two directions.

```ts
({ direction, location, mountPath }) => ChildAddress
```

`host-to-child` is used for SSR and host history. `child-to-host` is used for links and programmatic navigation.

## Server preparation

The high-level component creates an ephemeral application instance for the current request. A global registry is optional. It remains useful for central configuration and multiple applications.

The server sequence is:

```text
current Request
  -> resolve application source
  -> resolve host-to-child location
  -> authorize the host entry
  -> request _esmapp/fragment
  -> validate target, protocol and resource scope
  -> compose fragment HTML into the shell
```

The application server runs its own React Router SSR with the logical location. The browser receives the same loader snapshot used by SSR.

## Browser activation

The browser sequence is:

```text
load CSS and ESM
  -> create the child memory router
  -> hydrate the SSR nodes in place
  -> subscribe to host location changes
  -> map child navigation back to host history
  -> abort requests and dispose the root on teardown
```

The generated child entry installs `WorkspaceAppProvider` once. Business pages continue to use standard React and router APIs.

## Host context and overlays

The host publishes a small read-only JSON projection for presentation state.

```tsx
<ESMAppProvider context={{ locale: 'en', theme: 'dark' }}>
  <ESMApp app="commerce" />
</ESMAppProvider>
```

The child reads it with `useAppHostContext`. The initial SSR value and the first browser snapshot must match. Later updates use `useSyncExternalStore` semantics.

The host creates one overlay target for each instance. The child uses `WorkspacePortal` or configures its component-library provider with `useAppOverlay`. ESMApp removes the instance target after child effects and the React root are disposed.

Portal mode is limited to trusted same-origin first-party applications. Cross-origin applications use the separate iframe integration.

## Public layers

| Layer | Public responsibility |
| --- | --- |
| `@norejs/esmapp-contract` | Protocol types, target identity, addresses, validation |
| `@norejs/esmapp` | Fetch handler, server preparation, browser activation and React primitives |
| `@norejs/esmapp-build` | CLI, Vite build and generated React Router entry |
| Host adapter | Current request, route boundary, app source and authorization |
| `ESMAppProvider` and `ESMApp` | Business-facing React consumption |
| Child routes | Business pages, loaders, actions and APIs |

The current beta exposes `WorkspaceProvider`, `WorkspaceOutlet`, `FragmentMount`, and `prepareFragment` as the lower-level foundation. `esmapp-react` adds the high-level `ESMAppProvider`, `ESMApp`, and `ESMAppOverlayHost` facade. A framework-specific server adapter composes the current request with `prepareESMApp` before rendering the facade.

The optional `@norejs/esmapp-sandbox` package is disabled by default. A child
or host must explicitly add its build plugin to `clientPlugins` to enable
build-time global virtualization. The default starter and ESMApp runtime do
not install or activate this package.

## Invariants

- The child receives a logical location and never needs to know the host prefix.
- Entry authorization belongs to the host. Business authorization belongs to the child service.
- The SSR snapshot and first browser snapshot are semantically identical.
- A normal child navigation reuses the existing React root.
- A stale plan cannot replace a newer committed plan.
- A provider callback update does not restart an active workspace.
- The host can retry a failed fragment or browser asset while keeping shell navigation usable.
- The child releases subscriptions, requests, routers and overlays during disposal.

## React Router adapter

The [React Router adapter](react-router.md) implements the navigation port for
JSX routes and Data Mode. Pages use standard React Router components. Browser
Back and Forward replay the logical pathname, search and hash without pushing
another entry. Numeric traversal requires `NavigationPort.go`. The optional
`getEntry` supplies a history key, action and transient state. These additions
leave the v1 fragment format unchanged.
