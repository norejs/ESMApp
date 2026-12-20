# @norejs/esmapp

ESMApp runs trusted first-party applications as server-rendered workspaces. The host owns its page shell, entry authorization and browser history. An application serves an SSR fragment, browser assets and business endpoints from one Fetch handler.

| Entry point | Purpose |
| --- | --- |
| `@norejs/esmapp/app` | Create the application Fetch handler |
| `@norejs/esmapp/server` | Register applications and prepare a fragment for a host response |
| `@norejs/esmapp/client` | Activate the workspace and connect host navigation |
| `@norejs/esmapp/react` | Mount in a React host with `FragmentMount`, or provide a child entry with `WorkspaceAppProvider` and `WorkspacePortal` |
| `@norejs/esmapp/workspace` | Create a stable host context store with `createWorkspaceStore` |
| `@norejs/esmapp/workspace-react` | Install one host `WorkspaceProvider`, `WorkspaceOutlet` and `WorkspaceOverlayHost` |
| `@norejs/esmapp/esmapp-react` | Consume an application with `ESMAppProvider`, `ESMApp` and `ESMAppOverlayHost` |
| `@norejs/esmapp/node` | Serve a Fetch handler over Node HTTP |

[Quickstart](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-quickstart.md) · [Protocol and deployment](https://github.com/norejs/ESMApp/blob/main/docs/ssr-extension-spec.md) · [Node example](https://github.com/norejs/ESMApp/tree/main/examples/node-host) · [Next.js example](https://github.com/norejs/ESMApp/tree/main/examples/next-host)

The high-level React host mounts one application entry point. The host passes a
serializable presentation context once, and the child entry reads it with
`useAppHostContext`. A `WorkspacePortal` moves dialogs and other overlays into
the instance target supplied by the host. Business routes do not install URL
listeners or call mount and dispose methods.

```tsx
import { WorkspaceOverlayHost, WorkspaceOutlet, WorkspaceProvider } from '@norejs/esmapp/workspace-react'

export function CatalogWorkspace({ plan }) {
  return <WorkspaceProvider context={{ locale: 'en', theme: 'light' }}>
    <WorkspaceOverlayHost />
    <WorkspaceOutlet initial={plan} base="/catalog" />
  </WorkspaceProvider>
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
