# ESMApp Next Optimization Specification

Status: design record. See the [quickstart](ssr-extension-quickstart.md) and [router migration guide](react-router.md) for the published APIs.

This specification defines the next public contract for ESMApp. It narrows the default integration path, makes lifecycle errors observable, and gives the CLI enough information to generate and validate a complete React application.

The v1 fragment format remains compatible. Proposed features in this document may have a different release schedule.

## 1. Design goals

ESMApp provides one supported path for a trusted first-party React application.

```text
esmapp init
  → application routes and loaders
  → one Fetch handler
  → SSR fragment and browser ESM
  → host ESMApp component
  → browser activation and managed lifecycle
```

The default path must cover SSR, browser activation, routing, requests, assets, overlay placement, errors and independent deployment. A business developer should write pages, routes, loaders, actions and APIs. A host developer should provide the application source, entry authorization, host context and host location adapter.

Low-level fragment and wire APIs remain available to framework adapters. They are advanced APIs and do not appear in the default quickstart.

## 2. Non-goals

This change does not add a global Proxy sandbox, browser-level isolation for cross-origin applications, or zero-change compatibility with arbitrary third-party applications. Cross-origin and untrusted applications continue to use Minister Frame. Universal CSS isolation remains outside this contract.

## 3. Public packages and layers

| Layer | Package | Default consumer |
| --- | --- | --- |
| Contract | `@norejs/esmapp-contract` | Runtime and adapter authors |
| Runtime | `@norejs/esmapp` | Host and generated child entry |
| Build | `@norejs/esmapp-build` | Child application developers |
| Host adapter | `@norejs/esmapp/next`, `next-react` or a custom adapter | Host application developers |

The default child application imports the generated entry and application helpers. It does not import `mountFragment`, `bootFragment`, or `FragmentMount`.

## 4. Default child application

### 4.1 CLI command

The supported creation command is:

```sh
npm exec --package=@norejs/esmapp-build@beta -- esmapp init catalog
```

`esmapp init` MUST:

- create a React Router 7 Data Mode application
- create a server entry and browser entry
- create an `esmapp.config.ts`
- create `dev`, `build`, `check` and `start` scripts
- pin the generated ESMApp package version
- refuse to overwrite a non-empty directory unless `--force` is passed
- accept `--app-id`, `--render-mode`, and `--package-manager`
- generate a README containing the host and child integration examples

The generated project has this minimum structure.

```text
catalog/
  esmapp.config.ts
  package.json
  src/
    entry.server.tsx
    entry.client.tsx
    routes.tsx
    app.css
  public/
```

### 4.2 Build configuration

The default configuration is:

```ts
import { defineESMApp } from '@norejs/esmapp-build'

export default defineESMApp({
  appId: 'catalog',
  renderMode: 'hydrate',
  serverEntry: './src/entry.server.tsx',
  clientEntry: './src/entry.client.tsx',
})
```

`appId` MUST be a valid ESMApp identifier. `renderMode` MUST be either `hydrate` or `replace`. The build output MUST contain one server handler, one browser entry, CSS resources, static resources and a manifest that references the same application version.

## 5. Rendering contract

### 5.1 Hydrate mode

`hydrate` is the default mode.

The server renders the initial React tree and a JSON-safe loader snapshot. The browser entry MUST use `hydrateRoot` with the same tree shape and identifier prefix. The runtime MUST retain the SSR nodes and report recoverable hydration errors through diagnostics.

### 5.2 Replace mode

`replace` is intended for an application that returns a startup shell from SSR and renders its complete React tree after activation.

The generated entry MUST:

1. clear the activation root before calling `createRoot`
2. create the React root synchronously
3. render the application with the initial snapshot
4. resolve `ready` after the initial render is usable
5. unmount the root in `dispose`

The runtime MUST expose the declared mode in the validated plan and MUST report a protocol error when the browser entry declares a mode that the plan does not allow.

## 6. Activation lifecycle

### 6.1 Required return value

The browser entry has this contract.

```ts
interface ActivationHandle {
  ready: Promise<void>
  dispose(): void
}

type Activate = (context: ActivationContext) => ActivationHandle
```

Generated entries also export their declared mode.

```ts
export const renderMode: 'hydrate' | 'replace' = 'hydrate'
```

The runtime rejects a declared mode that differs from the fragment manifest
with `ESMAPP_RENDER_MODE_MISMATCH`. Custom entries may omit this optional
export while they migrate, but generated entries always include it.

`activate` MUST return the handle synchronously. The runtime MUST reject these cases with `ESMAPP_ACTIVATION_INVALID`.

- the return value is a Promise
- the return value is missing
- `ready` is not thenable
- `dispose` is not a function

`dispose` MUST be safe before `ready` resolves and MUST be idempotent. The runtime MUST abort the mount signal before calling application disposal and MUST ignore late readiness callbacks from a disposed mount.

### 6.2 State model

The runtime state machine is:

```text
created → loading → activating → ready
                         ↓
                      failed
ready → disposing → disposed
```

Every terminal failure MUST leave the host with a structured status. The host MUST be able to render a retry action while keeping shell navigation available.

`ready` means the initial application view is interactive. Calling `createRoot` alone does not satisfy this condition.

## 7. Request contract

The runtime retains the raw web-standard method:

```ts
request(path: string, options?: RequestInit): Promise<Response>
```

The default entry additionally receives:

```ts
requestJSON<T>(path: string, options?: RequestInit): Promise<T>
```

`requestJSON` MUST:

- resolve only paths inside the application API base
- bind the request to the mount lifetime
- reject non-OK HTTP responses
- parse JSON
- reject invalid JSON
- attach app identity, app version, request ID and URL to the error
- preserve caller cancellation

The error shape is:

```ts
interface ESMAppRequestError extends Error {
  code: 'ESMAPP_REQUEST_FAILED' | 'ESMAPP_RESPONSE_INVALID'
  url: string
  status?: number
  appId: string
  appVersion: string
  requestId: number
}
```

The default template MUST use `requestJSON` for JSON loaders and actions. Direct `request` remains available for streams, files and custom response handling.

## 8. Initial data and host context

The fragment snapshot contains the data needed to render the initial route. The application MAY refresh this data after activation.

```ts
interface InitialSnapshot {
  loaderData: unknown
  hostData?: JSONValue
}
```

The host context is JSON data. It cannot contain navigation functions, DOM nodes, Requests, Responses or class instances.

The runtime distinguishes these values.

| Value | Responsibility |
| --- | --- |
| `hostData` | Serializable host presentation state |
| `context.navigation` | Child navigation commands |
| `context.location` | Child logical location snapshot and subscription |
| `HostNavigationPort` | Host location snapshot used to reconcile plans |
| React Context | State inside the child React tree |

The generated child entry exposes `useESMAppHostData`, `useESMAppNavigation` and `useESMAppOverlay` helpers. The application does not construct these bridges manually.

## 9. Routing ownership

The host owns its top-level path.

```text
/catalog/products/1
```

The child owns its logical path.

```text
/products/1
```

Child links and redirects MUST use the ESMApp navigation adapter. A child route transition MUST:

- preserve query and hash
- update the host browser URL
- notify the child location subscription
- reuse the current React root
- avoid a new Fragment request
- avoid a second `activate` call

Host menu navigation MUST request a new authorized plan. The old plan enters pending while the new server plan is being committed.

Direct use of the host framework router from a child is unsupported. The generated template MUST make the supported navigation helper the obvious default.

## 10. Resource addressing

All resources emitted by a child belong to the application `assetBase` or `apiBase`.

The build MUST rewrite imported images, fonts, CSS URLs and dynamic chunks. The child MUST use build imports or `context.asset()` for runtime-generated resources.

`esmapp check` MUST report:

- root-relative SSR URLs such as `/logo.svg`
- unresolved relative URLs in SSR output
- inline CSS URLs that cannot be assigned to the asset base
- favicon and font paths outside the application resource scope
- direct deployment-domain concatenation in browser source
- common root-relative `fetch`, `new URL`, `WebSocket` and `EventSource` calls

The runtime continues to validate manifest resources. Build-time checking provides the earlier and more actionable failure.

## 11. Diagnostics

The host receives status and diagnostics with the following common fields.

```ts
interface WorkspaceDiagnostic {
  stage: 'fragment' | 'module' | 'stylesheet' | 'hydration' | 'activation' | 'request' | 'dispose'
  code: string
  recoverable: boolean
  retry: 'same-plan' | 'refetch' | 'reload' | 'none'
  appId: string
  appVersion?: string
  instanceId: string
  requestId?: number
  generation?: number
  url?: string
  status?: number
  cause?: unknown
}
```

The runtime MUST emit a terminal failure for module, stylesheet, activation and timeout failures. The application MAY report a hydration or business request failure through `context.reportError`. The default host UI MUST distinguish retrying the same plan from refetching a Fragment and reloading the document.

## 12. CLI checks

`esmapp check` MUST validate the generated application before build completion.

### Lifecycle checks

- reject an async `activate` declaration
- reject a missing `ready`
- reject a missing `dispose`
- reject a `createRoot` entry without `renderMode: replace`

### SSR checks

- report use of `window`, `document`, and `localStorage` in server modules
- report browser-only imports from the server entry
- validate serializability of snapshot and host data

### Resource checks

- inspect SSR output for root-relative and unresolved resource URLs
- verify all manifest resources are inside the application scope
- validate dynamic chunk references

### Integration checks

- report imports from Minister Frame SDK in an ESMApp entry
- report direct host router imports from generated child code
- report use of undeclared global bridge names
- verify the protocol version and package versions are compatible

## 13. Default host API

The default host example MUST use this shape.

```tsx
import {
  ESMApp,
  ESMAppOverlayHost,
  ESMAppProvider,
} from '@norejs/esmapp/esmapp-react'

export function CatalogWorkspace({ plan, hostData, hostNavigation }) {
  return (
    <ESMAppProvider
      context={hostData}
      hostNavigation={hostNavigation}
    >
      <ESMAppOverlayHost />
      <ESMApp app="catalog" plan={plan} base="/catalog" />
    </ESMAppProvider>
  )
}
```

The Next.js example MAY add `NextESMApp` because it adapts the App Router location. It MUST continue to use the same runtime lifecycle and status model.

## 14. Compatibility

The next implementation MUST preserve the current low-level APIs during the beta transition.

- `context.request` remains available
- `NavigationPort` remains available
- `HostNavigationPort` remains available
- `prepareFragment` remains available for custom hosts
- `FragmentMount` remains available for advanced integrations

The generated template and public docs use the high-level APIs. Deprecated paths receive development warnings with a migration link.

## 15. Verification requirements

The implementation is complete only when the generated template passes all of these scenarios in Chromium and WebKit.

- no-JavaScript SSR renders the initial route
- `hydrate` mode retains SSR nodes without hydration errors
- `replace` mode removes the startup shell before rendering
- `activate` runs once for an internal route transition
- `dispose` runs once during workspace removal
- internal query and hash navigation preserves the current root
- host menu navigation replaces the plan and keeps shell navigation usable
- browser Back and Forward restore the correct child route
- `requestJSON` handles success, HTTP failure and invalid JSON
- a missing module produces a retryable diagnostic
- a missing stylesheet produces a retryable diagnostic
- a root-relative asset is rejected by `esmapp check`
- the overlay target is created and removed per instance
- the same built application works in Node Host and Next.js Host
- a fresh installation of the generated project builds without workspace links

## 16. Documentation requirements

The documentation must present one default path before any advanced API.

Required documents are:

1. Quickstart for creating a child with CLI
2. Child application guide
3. Host integration guide
4. API reference for lifecycle, navigation, requests and overlays
5. Migration guide from Minister Frame
6. Troubleshooting guide with diagnostic decision tree
7. Advanced custom-host guide

Every public API must be marked as `Required`, `Optional` or `Advanced`. The quickstart must not require the reader to choose between `hydrateRoot`, `createRoot`, `mountFragment`, `bootFragment`, `FragmentMount`, or a custom transport.

## 17. Implementation order

```text
P0  Runtime activation validation
P0  Default generated template and esmapp init
P0  esmapp check foundation
P1  renderMode contract and replace activation
P1  requestJSON and request diagnostics
P1  generated navigation helper
P1  resource URL build checks
P1  Node and Next unified browser acceptance
P2  Documentation restructure and migration guide
P2  Commerce integration after the contract gate passes
```

The contract, runtime validation, template and checks must land together. A template that relies on undocumented behavior does not satisfy this specification.
