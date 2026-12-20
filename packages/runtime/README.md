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
| `@norejs/esmapp/esmapp-react` | Consume an application with `ESMAppProvider`, `ESMApp` and `ESMAppOverlayHost` |
| `@norejs/esmapp/next` | Build a server `Request` and prepare a fragment in Next.js App Router |
| `@norejs/esmapp/node` | Serve a Fetch handler over Node HTTP |

[Quickstart](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-quickstart.md) · [Protocol and deployment](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-spec.md) · [Node example](https://github.com/norejs/ESMApp/tree/main/examples/node-host) · [Next.js example](https://github.com/norejs/ESMApp/tree/main/examples/next-host)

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

The child entry wraps its router once.

```tsx
import { WorkspaceAppProvider, WorkspacePortal, useAppHostContext } from '@norejs/esmapp/react'

export function activate(context) {
  // hydrateRoot(context.root, <WorkspaceAppProvider context={context}>...</WorkspaceAppProvider>)
  // Use <WorkspacePortal> for the application's shared Dialog or Popover adapter.
}
```
