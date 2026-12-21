# @norejs/esmapp

ESMApp runs trusted first-party applications as server-rendered workspaces. The host owns its page shell, entry authorization and browser history. An application serves an SSR fragment, browser assets and business endpoints from one Fetch handler.

| Entry point | Purpose |
| --- | --- |
| `@norejs/esmapp/app` | Create the application Fetch handler |
| `@norejs/esmapp/server` | Register applications and prepare a fragment for a host response |
| `@norejs/esmapp/client` | Activate the workspace and connect host navigation |
| `@norejs/esmapp/react` | Provide a child entry with `WorkspaceAppProvider`, `WorkspacePortal`, or use low-level `FragmentMount` |
| `@norejs/esmapp/workspace` | Create a stable host context store with `createWorkspaceStore` |
| `@norejs/esmapp/workspace-react` | Install one host `WorkspaceProvider`, `WorkspaceOutlet` and `WorkspaceOverlayHost` |
| `@norejs/esmapp/host-navigation` | Normalize a host router location stream for stale-plan reconciliation |
| `@norejs/esmapp/esmapp-react` | Consume an application with `ESMAppProvider`, `ESMApp` and `ESMAppOverlayHost` |
| `@norejs/esmapp/next` | Build a server `Request` and prepare a fragment in Next.js App Router |
| `@norejs/esmapp/next-react` | Reconcile a Next.js App Router location with the current ESMApp plan |
| `@norejs/esmapp/node` | Serve a Fetch handler over Node HTTP |

[Quickstart](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-quickstart.md) · [Child author guide](https://github.com/norejs/ESMApp/blob/main/docs/child-author-guide.md) · [Host integration guide](https://github.com/norejs/ESMApp/blob/main/docs/host-integration-guide.md) · [Troubleshooting](https://github.com/norejs/ESMApp/blob/main/docs/troubleshooting.md) · [Protocol and deployment](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-spec.md) · [Node example](https://github.com/norejs/ESMApp/tree/main/examples/node-host) · [Next.js example](https://github.com/norejs/ESMApp/tree/main/examples/next-host)

The high-level React host mounts one application entry point. A server adapter prepares a plan, then the host passes a serializable presentation context to `ESMAppProvider`.

```tsx
import { ESMApp, ESMAppOverlayHost, ESMAppProvider } from '@norejs/esmapp/esmapp-react'

export function CatalogWorkspace({ plan }) {
  return <ESMAppProvider context={{ locale: 'en', theme: 'light' }}>
    <ESMAppOverlayHost />
    <ESMApp plan={plan} app="catalog" base="/catalog" />
  </ESMAppProvider>
}
```

The child entry wraps its router once. Generated and custom React entries can read the navigation bridge with `useAppNavigation` or `useESMAppNavigation`.

```tsx
import { WorkspaceAppProvider, WorkspacePortal, useAppHostContext } from '@norejs/esmapp/react'

export function activate(context) {
  // hydrateRoot(context.root, <WorkspaceAppProvider context={context}>...</WorkspaceAppProvider>)
  // Use <WorkspacePortal> for the application's shared Dialog or Popover adapter.
}
```

Custom entries can use `createESMAppActivation` from `@norejs/esmapp/react` to
apply the manifest render mode and make React root disposal idempotent. The
generated starter already follows this lifecycle directly.

The host framework exposes one location snapshot and one subscription. The runtime uses that port while the host router is fetching a new plan.

```tsx
import { createHostNavigationPort } from '@norejs/esmapp/host-navigation'

const hostNavigation = createHostNavigationPort({
  getSnapshot: () => ({ pathname, search, hash }),
  subscribe: listener => router.subscribe(listener),
})

<ESMApp plan={plan} base="/catalog" hostNavigation={hostNavigation} />
```

Next.js, React Router, Remix and native history adapters can supply the same port. The core compares the host location with the plan target, keeps an old plan pending during a host transition, and preserves the active React root for child-owned history updates. Mark an already-committed child history update with `isInternalNavigation()`.
