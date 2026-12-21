# Changelog

## 0.1.0-beta.10

- Treat late activation after host removal as cancellation. Dispose the retired workspace once and preserve error reporting for active workspaces.
- Upgrade both host and child from beta.9 to pick up the lifecycle fix in the host and the matching CLI template.

## 0.1.0-beta.9

- Add React Router 7 adapters for JSX routes and Data Mode with SSR loader data.
- Replay query-only changes, Back, Forward and numeric navigation in the active workspace. Preserve the host prefix and existing history metadata.
- Synchronize the Next.js menu and router hooks with child navigation. Preserve raw query fields and remove the transport parameter `_rsc`.
- Generate standard React Router links in both templates. Support standalone starter preview and fix rendering in replace mode.
- Keep the v1 wire format. See the [migration guide](docs/react-router.md) for existing child applications.

## Sandbox · separate opt-in package

- Add the experimental `@norejs/esmapp-sandbox` package with selective
  first-party global rewriting and runtime capability resolvers. It is not a
  security sandbox and is not part of the default ESMApp path.
- Keep Sandbox disabled in generated applications. It must be explicitly added
  to `clientPlugins` after compatibility validation.

## 0.1.0-beta.8

- Add `createESMAppActivation` for custom React entries, centralizing `hydrate`/
  `replace` root setup and idempotent disposal.
- Validate an optional browser-entry `renderMode` declaration against the
  server manifest before activation.
- Extend build checks to catch common root-relative `fetch`, `URL`, WebSocket
  and EventSource resource expressions, plus unbundled relative media URLs.
- Add role-based child author, host integration and troubleshooting guides.

- Validate that `activate()` synchronously returns a `ready` promise and an idempotent `dispose` function.
- Add a general starter template for `esmapp init` and keep the catalog fixture behind `--template catalog`.
- Extend the CLI with `--template`, `--app-id`, `--package-manager` and `--force` options.
- Add `renderMode` to the manifest and activation context, with starter support for `hydrate` and `replace`.
- Add `requestJSON`, structured request diagnostics and React navigation, host-data and overlay helpers.
- Reject root-relative asset references during source and browser build checks.

## 0.1.0-beta.4

- Add the framework-neutral `HostNavigationPort` and `createHostNavigationPort` for stale-plan reconciliation across host routers.
- Add `NextESMApp` as a Next.js client adapter. It preserves raw query ordering, treats browser-only hashes correctly and keeps child history updates inside the active workspace.
- Publish the complete ESMApp package set with the beta.4 installation examples.

## 0.1.0-beta.3

- Add the framework-neutral Next.js request adapter with `createNextESMAppRequest` and `prepareNextESMApp`.
- Add the canonical `defineESMApp` build authoring API while retaining `defineApp` compatibility.
- Add the high-level `ESMAppProvider`, `ESMApp`, and `ESMAppOverlayHost` React facade.
- Add `createESMAppRoute`, bidirectional host/child URL mapping, and `prepareESMApp` for server adapters.
- Keep the lower-level fragment and workspace APIs available for custom hosts.
- Define a v1 contract for SSR fragments, stable entry URLs, browser ESM and resource manifests.
- Provide one Fetch handler for SSR, static assets and application APIs. Run it independently or mount it in a host process.
- Add `esmapp init`, `dev`, `build`, `check` and `start` with a React Router 7 Data Mode template.
- Provide Node and Next.js reference hosts, original-node hydration, host-owned history, scoped requests and unload cleanup.
- Add the React workspace adapter with stable host context stores, an instance overlay host, `WorkspaceOutlet`, and child-side `WorkspaceAppProvider` / `WorkspacePortal` helpers.
- Add the framework-neutral `HostNavigationPort` and `createHostNavigationPort` for stale-plan reconciliation across host routers.
- Add `NextESMApp` as a Next.js client adapter. It preserves raw query ordering, treats browser-only hashes correctly and keeps child history updates inside the active workspace.
- Deliver host presentation context to SSR and browser activation with `useSyncExternalStore` semantics and staged hydration diagnostics.
- Verify installable tarballs, permissions, retries and A → B → A rollback using Chromium and Playwright WebKit.
