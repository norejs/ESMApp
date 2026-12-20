# Changelog

## 0.1.0-beta.1

- Define a v1 contract for SSR fragments, stable entry URLs, browser ESM and resource manifests.
- Provide one Fetch handler for SSR, static assets and application APIs. Run it independently or mount it in a host process.
- Add `esmapp init`, `dev`, `build`, `check` and `start` with a React Router 7 Data Mode template.
- Provide Node and Next.js reference hosts, original-node hydration, host-owned history, scoped requests and unload cleanup.
- Add the React workspace adapter with stable host context stores, an instance overlay host, `WorkspaceOutlet`, and child-side `WorkspaceAppProvider` / `WorkspacePortal` helpers.
- Deliver host presentation context to SSR and browser activation with `useSyncExternalStore` semantics and staged hydration diagnostics.
- Verify installable tarballs, permissions, retries and A → B → A rollback using Chromium and Playwright WebKit.
