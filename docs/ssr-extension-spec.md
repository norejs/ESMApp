# ESMApp v1 protocol

[简体中文](ssr-extension-spec.zh-CN.md)

This specification describes `0.1.0-beta.10`. ESMApp embeds trusted first-party applications. A single application Fetch handler serves SSR fragments, browser assets and business APIs. Hosts own the page shell, entry authorization and browser history. The browser hydrates each workspace in the host document, with the host document's permissions. Application server code runs in the process where its handler is deployed.

## 1. Layers and responsibilities

| Layer | Provides | Depends on | Verification |
| --- | --- | --- | --- |
| Platform | HTTP, Fetch, URL, JSON, ESM and AbortSignal | Node.js 22.12+ and modern browsers | Request a fragment and its ESM independently |
| Contract | Target identity, request encoding, response validation, activation and navigation ports | Platform | Identical valid inputs produce the same plan. Invalid targets and URLs are rejected. |
| Application runtime | Fetch handler, renderer, manifest, authorization and API dispatch | Contract | A standalone service exposes fragments, assets and APIs |
| Host runtime | Registry, entry authorization, fetch, mount, lifecycle and pathname navigation | Contract | Consume a workspace independently of the child router |
| Adapters | React Router application, React host, Node HTTP and Next.js reference host | Runtime ports and framework APIs | Mount the same application build under both hosts |
| Authoring | Vite build, template and CLI | Contract, application runtime and Vite | Initialize, build, check and start a compliant application |

Applications own their business data, loaders, actions, API and business authorization. Hosts own menus, mount points, entry authorization and navigation across applications. Deployments own traffic switching, rollback, asset retention and API transitions.

```mermaid
flowchart TD
  Tools["Template, CLI, Vite"] --> App["Application runtime"]
  Routes["React Router business application"] --> App
  Next["Node / Next.js / custom host"] --> Host["Host runtime"]
  App --> Wire["ESMApp v1 contract"]
  Host --> Wire
  Wire --> Web["HTTP / Fetch / URL / ESM"]
```

## 2. Application artifact

`esmapp build` builds the browser and server in a staging directory, verifies the output and places the resulting application in `dist/app/`.

```text
dist/app/
  manifest.json                 Internal build index
  server/index.mjs              Exports manifest and createHandler({ base })
  server/start.mjs              Node production entry
  server/render.mjs             Application SSR and API code
  browser/entry-<hash>.mjs      Exports activate(context)
  browser/style-<hash>.css
  browser/chunks/<name>-<hash>.mjs
  browser/<media>-<hash>.<ext>
```

Vite preserves the ESM export and the relative relationships between CSS, chunks and media. `publicDir` is disabled by default. The template imports static files as modules. Use `clientPlugins` and `serverPlugins` for Vite transforms. A shared plugin factory can be configured separately in each build. The browser build rejects imports of the configured server entry and `*.server.*` modules.

Deploy the build and its runtime dependencies. Start a standalone service with `node dist/app/server/start.mjs` or `esmapp start`. To mount in-process, import `createHandler` and route requests under the public application prefix to its Fetch handler. The same handler serves fragments, assets and APIs in both topologies.

`appBase` is an absolute HTTP(S) directory URL with a trailing slash. The handler sees its configured origin and complete application path. A CDN can cache browser assets. HTTP exposes only the browser files listed in the manifest.

## 3. HTTP transport

All routes are relative to `appBase`.

| Endpoint | Response |
| --- | --- |
| `GET _esmapp/fragment` | Authorized renderer response as JSON with `Cache-Control: private, no-store` |
| `GET` or `HEAD _esmapp/assets/*` | Allowlisted browser files with their MIME type, `nosniff`, public CORS and immutable caching |
| `api/*` | Independently authorized business handlers with private, uncached responses |
| Application routes | Standalone SSR preview when the application supplies one |

A fragment request carries `protocolMajor`, `appId`, `instanceId`, `generation`, `requestId`, `pathname`, `search`, `hash` and `mount`. Each occurs once. Counters are positive safe integers. `mount` is the host path prefix used to render real host links. The child pathname starts with a slash. Empty segments, dot segments, backslashes and encoded path separators are rejected. `search` preserves repeated business keys and their order. The initial document HTTP request omits the URL fragment. The browser reads the hash from its current address at activation.

```ts
type ChildAddress = { pathname: string; search: string; hash: string }

type Target = {
  appId: string
  instanceId: string
  generation: number
  requestId: number
  address: ChildAddress
}

type FragmentV1 = {
  protocolMajor: 1
  target: Target
  appVersion: string
  html: string
  snapshot: JSONValue
  browser: {
    entry: string
    styles: string[]
    assetBase: string
    apiBase: string
  }
}
```

| Status | Response kind | Host behavior |
| --- | --- | --- |
| 200 | `{ kind: 'fragment', fragment }` | Validate the protocol, complete target and application resource scope, then create the mount plan |
| 200 | `{ kind: 'redirect', to, replace }` | Map the child address into the host prefix. The initial reference host responds with an HTTP redirect. |
| 404 | `{ kind: 'not-found' }` | Keep the host shell and show the missing workspace route |
| 400, 401, 403 and other errors | Application error | Report protocol errors, access denial or upstream failures as appropriate |

The host rejects upstream HTTP redirects for fragment requests. It resolves resource URLs under the registered base, checks browser resources against `_esmapp/assets/` and checks the API base against `api/`. The mount plan uses absolute URLs. The build manifest stays inside the application.

`protocolMajor` governs compatibility. `appVersion` is diagnostic metadata and defaults to the application's `package.json` version. A stable endpoint may return a different deployment version on refresh or retry. Keep old content-addressed assets and compatible APIs for already activated clients during a rollout or rollback.

## 4. Host and application lifecycle

1. Match the longest registered host path prefix on segment boundaries and check entry authorization.
2. Map the URL to a child address, create the target, and request the fragment with the registered transport and server-side identity. Apply a request timeout and an abort signal.
3. The application authorizes the fragment, runs its loader and renders HTML with an instance-specific `identifierPrefix`. It returns the HTML, a browser-safe snapshot and resource references.
4. Validate the response target and place HTML in the workspace. When embedding JSON directly, encode it with `escapeJSON`. Hosts may preload the referenced styles.
5. Validate the workspace root, load the ESM and CSS and call `activate(context)`. Only an active mount may enter the ready state. A root supports one active mount at a time.
6. On workspace removal, dispose the mount and navigation port. The runtime aborts SDK requests, stops waiting for activation and calls the application's `dispose`. The application releases its React root, router, subscriptions and overlays. The host manages styles it emitted before activation.

`ActivationContext` includes `root`, optional `overlayRoot`, `target`, `snapshot`, the initial `hostContext`, `getHostContext`, `subscribeHostContext`, `identifierPrefix`, `signal`, `location.getSnapshot/subscribe`, `navigate/href`, `asset`, `request` and `reportError`. Activation returns `{ ready: Promise<void>, dispose(): void }`. Native module loading may already be underway when a mount is cancelled. The runtime prevents cancelled mounts from activating. Keep module-level code free of global side effects.

Use `request` for URLs under the application API base. Managed requests use the host transport and end with the mount's lifetime. The host can attribute them by binding the registered application and instance to that transport. Use `navigate` and `href` through the host navigation port, and use `asset` with the asset base. Browser globals retain their native behavior. Use an independent-origin iframe when the application requires browser-enforced isolation.

ESMApp v1 provides no storage port or generic event bus. Applications own instance state and the effects they create. A host can obtain initial SSR state from `snapshot`, publish an allowlisted presentation context through the registration `context` callback, and observe request activity through its transport. The context is delivered to the child server over a bounded internal header and is available to browser React through `WorkspaceAppProvider`.

Multiple active workspaces require distinct instance IDs and navigation ports. `createPathnameNavigation` covers one top-level pathname owner at a time. Hosts issuing concurrent requests for one workspace must commit only the plan matching the current generation and request ID.

`prepareFragment` yields a plan, not-found or a child redirect. Structured errors distinguish access denial, timeout, cancellation, protocol and upstream failures. The reference hosts keep navigation visible on failure. Reload the document to fetch a replacement entry after a browser module load fails.

### Routing and data

The host owns top-level history. Render real host links via `href`. A normal internal click uses `navigate`, while refresh and new tabs follow the rendered URL to SSR. The host's committed location drives the application's memory router. Back and forward replay through `popstate`. The Next.js reference uses the native History API and Proxy configuration to preserve the original query string.

The template renders with `createStaticHandler` and `StaticRouterProvider hydrate={false}`. The browser initializes `createMemoryRouter` with the server's `loaderData` and hydrates using the same identifier prefix, avoiding a duplicate first loader. Internal navigation runs the appropriate browser loader. Mutations use the application API via `request` and can trigger subsequent router revalidation.

### Assets, styles and trust

- Use `href` for host links, Vite imports or `asset` for browser assets, and `request` for APIs. Ordinary DOM URLs resolve against the host document.
- Scope styles to the application or instance. The catalog uses `.esmapp-catalog` and a native `dialog`. Component libraries can use `overlayRoot` as a portal target and need integration testing for focus, styling and cleanup.
- Static asset loading can be cross-origin. The reference host sends business requests through an explicit same-origin API route with service credentials. Verify production CORS, CSP, CSRF and session handling against the actual deployment.
- The child bundles its React runtime. Exchange data and mount nodes across roots. Keep server credentials and modules on the application server.

## 5. Invariants and verification

| Rule | Preconditions | Result and evidence |
| --- | --- | --- |
| R1 Request | Fixed registration and successful authorization | Denied entries issue no upstream request |
| R2 Accept | R1, compatible protocol, complete target match, scoped resources | Construct a plan. Reject stale requests, path escapes and HTTP redirects. |
| R3 Activate | R2, current mount, ready ESM and CSS | Call `activate`. A failed entry cannot become ready. |
| R4 Hydrate | R3, activation readiness and matching server/client input | Preserve initial DOM identity and avoid duplicate loading in Chromium and WebKit |
| R5 Replay | Host history and a stable address mapping | Deep links, query ordering, hashes, refresh and back/forward work in Node and Next.js |
| R6 Switch | Stable endpoint and a coherent response from each build | A → B → A using one host registration |
| R7 Serve | Application handler serves fragments, assets and APIs | The same build runs standalone and in-process |

The finite contract model covers the combinations enumerated by its tests. Browser suites cover real activation, history, saves and failure recovery. [Protocol tests](../tests/protocol.test.mjs) · [Application and Node tests](../tests/full-stack.mjs) · [Next.js tests](../tests/next-host.mjs)

## 6. Public entry points

| Entry point | Exports |
| --- | --- |
| `@norejs/esmapp-contract` | Platform types, address and target encoding, fragment validation |
| `@norejs/esmapp/app` | `createApp`, `checkManifest` |
| `@norejs/esmapp/server` | `createRegistry`, `prepareESMApp`, `prepareFragment`, `childAddress`, `escapeJSON` |
| `@norejs/esmapp/client` | `mountFragment`, `bootFragment`, `createPathnameNavigation` |
| `@norejs/esmapp/react` | `WorkspaceAppProvider`, `WorkspacePortal`, `FragmentMount` |
| `@norejs/esmapp/esmapp-react` | `ESMAppProvider`, `ESMApp`, `ESMAppOverlayHost` |
| `@norejs/esmapp/next` | `createNextESMAppRequest`, `prepareNextESMApp` |
| `@norejs/esmapp/node` | `listen`, `startApp` |
| `@norejs/esmapp-build` | `defineESMApp`, build and check functions, `esmapp init/dev/build/check/start` |

React Router Data Mode is the reference application framework. TanStack Router remains an experimental alternative. Other routers or frameworks can supply adapters against these ports. Replace demo identities and in-memory data before deployment and validate real permissions, HTTPS, CSP and rollback. [Install from npm and integrate](ssr-extension-quickstart.md) · [Router experiment](../experiments/router-comparison/README.md)

## React Router adapter

The [React Router adapter](react-router.md) implements the navigation port for
JSX routes and Data Mode. Pages use standard React Router components. Browser
Back and Forward replay the logical pathname, search and hash without pushing
another entry. Numeric traversal requires `NavigationPort.go`. The optional
`getEntry` supplies a history key, action and transient state. These additions
leave the v1 fragment format unchanged.
