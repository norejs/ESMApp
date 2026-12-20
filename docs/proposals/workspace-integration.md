# Proposal: configure the workspace once

**Status: design notes superseded by [Workspace Integration Specification](../workspace-integration-spec.md).** The examples describe a proposed interface. The published runtime still exposes [`FragmentMount`](../../packages/runtime/react.d.ts), [`mountFragment`](../../packages/runtime/client.d.ts) and the [v1 activation contract](../ssr-extension-spec.md).

An embedded application should integrate at its entry point. Pages should use their router, components and business APIs in the usual way. Hosts should install one router integration and register each application once. The framework should own URL synchronization, activation, cleanup, retry and the delivery of shared context. Use the same interface in more than one application before adopting it as a public API.

## Why this is needed

A Mosaic Admin trial reported that a Commerce order detail could render on the server, activate in the browser and open a host overlay. The integration still needed code for Next.js navigation, fragment replacement, cleanup and failure recovery. A separate incident reached the fragment stage but the Gateway rejected browser assets. The workspace fallback lacked enough information to identify the failed stage.

The current reference host shows where the work lives. [`FragmentMount`](../../packages/runtime/react.js) creates an overlay container and a default pathname navigation instance. It consumes a plan the host has already prepared. Low-level mounting accepts a `NavigationPort`, `overlayRoot` and `onError`. The high-level React entry currently accepts `plan`, `base` and `transport`. There is no standard delivery channel for host locale or theme in `ActivationContext`.

## Proposed setup

Names are illustrative. Keep the generic runtime framework-independent, with a Next.js adapter on the host side and a React Router Data Mode adapter on the child side. Reuse the existing v1 fragment and activation primitives where possible. Review wire compatibility separately if the initial context requires a new protocol field.

### Host configures one adapter and composes an outlet

```tsx
// Proposed server registration. Authentication and service calls stay here.
const catalog = registerWorkspace({
  appId: 'catalog',
  base: '/catalog',
  appBase: configuredCatalogBase,
  authorize: canOpenCatalog,
  transport: catalogTransport,
})

// The delegated route prepares a serializable plan through the Next adapter.
const initial = await prepareWorkspace(catalog, request)
return <WorkspaceOutlet initial={initial} />
```

```tsx
// Proposed shared client layout. Mount this provider once for the host shell.
<WorkspaceProvider navigation={nextNavigation} onStatus={reportWorkspaceStatus}>
  {children}
  <WorkspaceOverlayHost />
</WorkspaceProvider>
```

The host implements its session, entry permissions, service credentials and API forwarding policies. The host provider owns stable browser adapters and an optional common overlay target. The Next server adapter prepares the initial plan and the route resolves redirects and access errors. Keep workspace data separate from the shell so a failed fragment or entry has a local retry path. Any refresh endpoint is an explicit, authorized host entry. The reference must show the server/client split, route layout and how the browser reaches registered assets. Functions, credentials and DOM nodes stay on their respective sides of the server/browser boundary. Each additional application contributes a registration and the application-specific permission or forwarding policy.

### Child declares its routes once

```tsx
// Proposed shared child definition. The adapter composes both entry points.
export default defineReactRouterWorkspace({
  routes,
  Providers: AppProviders,
})

function AppProviders({ children }) {
  const { locale, theme } = useHostContext()
  const overlayRoot = useWorkspaceOverlay()
  return <AppUiProvider locale={locale} theme={theme} overlayRoot={overlayRoot}>
    {children}
  </AppUiProvider>
}
```

`AppUiProvider` stands for the application's existing UI configuration or a one-time component library adapter. If the library requires a `container` prop on each Portal primitive, configure the application's shared Dialog, Select and Popover wrappers once. Standard business pages use those components, router links, loaders, actions and domain APIs. The template should demonstrate these defaults with a Dialog and a nested Select. Child applications that already meet this contract should integrate through registration alone on a second host using the same adapters.

### Which React primitives belong in the adapter

| Concern | Use | Keep at the boundary |
| --- | --- | --- |
| Composition | Provider, outlet and ordinary `children` composition | The child adapter wraps the root once. A higher-order component can implement that wrapper internally. Route components need no ESMApp wrapper. |
| Context | `useContext` to find the stable instance service, `useSyncExternalStore` for host-owned values that update outside the child root | The host SDK subscribes once and supplies a serializable snapshot plus an instance-scoped subscription. During SSR and hydration, `getServerSnapshot` returns the same serialized value. `getSnapshot` stays referentially stable until the store changes. |
| Loaders and actions | The router's request context or adapter-supplied services | React Context is for components. Loaders and actions receive the same application services through the route adapter, including on the server. |
| Overlays | React Portal from the child tree into the instance target | The Portal retains child React context. The host supplies physical placement, and theme CSS variables follow DOM ancestry. A stable target avoids resetting open overlays. |
| Loading and errors | Host `Suspense` when the server route can suspend, workspace-level error UI, and `hydrateRoot` error callbacks in the child adapter | A workspace controller owns the async stages, cancellation, idempotent teardown and diagnostics. React boundaries do not observe asset loading and activation that run inside a mount effect. |

The current workspace content has a separate `hydrateRoot`. A host provider does not cross that root through DOM nesting. The SDK passes the projection and subscription across the mount boundary, then the generated child entry provides them again in the child's own React runtime. Use the same provider composition in the server renderer and browser entry. Keep browser-only capabilities and the overlay DOM target out of the server snapshot. Plain React state continues to work for state owned by either tree.

An isolated Chromium and WebKit probe retained the SSR node while switching from the server snapshot to the current store value after hydration. It confirmed that a Portal retains the React context of the component that renders it, an independent root reads its own default even when nested in the host DOM, and unmount releases the store subscription. The probe establishes these primitives only. [React external stores](https://react.dev/reference/react/useSyncExternalStore) · [React portals](https://react.dev/reference/react-dom/createPortal) · [React hydration](https://react.dev/reference/react-dom/client/hydrateRoot)

## Routing and lifecycle

- One host router owns the top-level URL. The adapter maps its declared prefix to a child location. The pathname and query used for SSR seed hydration, and the adapter reconciles the browser-only hash after activation. Child links generate real host hrefs. Native Link behavior for modified clicks, new tabs and reload must work. Normal in-prefix navigation stays in the active instance and runs the appropriate client loader once. Internal navigation, redirects and host back/forward use the same navigation port. A replay leaves history unchanged.
- Full document loads and explicit workspace refresh fetch a new authorized fragment. A host navigation within a mounted application normally reuses its React root. A change that invalidates the SSR snapshot, such as an SSR locale change, requests a fresh plan for the same address. UI preferences such as theme can update through context without remounting. A session change that invalidates access stops the old workspace and rechecks authorization.
- The framework associates each plan and activation with its workspace and current request generation. Cancel work when superseded and discard late plans and readiness callbacks. Before replacing a committed instance, dispose its root, router, listeners, SDK requests and overlay subtree. A retry uses the current registration and target. Business pages call neither `mountFragment` nor `dispose`.

Use an explicit mount identity for replacement. Keep ordinary location, theme updates, observer callbacks and fresh prop references outside that identity. The current `FragmentMount` effect depends on `plan` and `transport`, so a wrapper that reconstructs either value can reset the application even if the selected build and instance did not change. The high-level outlet should stabilize these inputs and dispose only for a committed replacement, explicit retry or teardown.

First test the public React Router APIs. Use the same registered `basename` with the static and memory routers and test host URL synchronization in the adapter. A small probe verified that standard SSR `Link` generated `/catalog/products/42?tag=one&tag=two#stock` and one programmatic memory-router navigation committed the matching target after one loader. This establishes link generation and a route-commit observation point. It does not establish host history parity. Gate the claim that an existing application can keep its router imports on `Link`, `useNavigate`, replace, redirects, blocked navigation, Back/Forward and numeric navigation. Match committed host addresses and suppress replay echoes. If a public API cannot preserve a behavior, expose a narrow adapter for that behavior and document its use. [React Router memory router](https://reactrouter.com/api/data-routers/createMemoryRouter) · [Next.js native history integration](https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api)

## Shared context, events and overlays

- The host publishes a small read-only JSON projection. The first browser read must match the context used for SSR, including locale. The React provider reads from an instance-scoped store. Later updates notify subscribers. Keep business records in application APIs and keep service credentials out of this projection. Context is presentation data and carries no authorization authority.
- ESMApp delivers context and status through one generic mechanism. A business notification, such as `record.saved`, may be declared in the application contract and routed through an optional instance-scoped event handler. Business event names and payloads belong to the application. Framework readiness and errors use lifecycle status. A save notification does not establish whether an operation committed. The business API remains authoritative.
- Give each instance an overlay child under the host's selected target, with an internal target as the default. The host owns the outer target and layering policy. ESMApp owns the instance child and removes it on disposal. Dialog, nested Select and other supported portals share the instance target. Preserve host theme tokens, application overlay styles, keyboard navigation, Escape and return focus. The initial SSR tree and first client render must match while the browser-only target becomes available. Verify the library integration instead of assuming arbitrary globals or CSS are scoped.

## Diagnostics

The high-level host entry should expose typed loading, ready, failure and disposal events. Proposed diagnostic fields are `stage`, `code`, `appId`, `instanceId`, `requestId`, a redacted asset or entry URL when known, and a recovery hint. Separate fragment authorization or transport failure, stylesheet loading, ESM import, activation and hydration reports. Recoverable hydration issues should be reportable independently from fatal activation failure. Only advertise details the browser exposes. An ESM import rejection may omit the failed transitive file, HTTP status or CSP reason.

Exercise at least one case where the fragment succeeds but a Gateway-style rule denies JS or CSS. A retry should either re-fetch the plan for the current target or offer a document reload if the failed module cannot be retried in the current page. The host navigation should stay usable.

## Acceptance before Commerce

Use a Next.js production host, a list and detail child app, and a modal with a nested Select. Add a second small conforming app through the same registration interface. Accept the design only when the sample shows all of the following.

1. A new tab opens the detail directly, reload preserves the address, and back/forward works without stale roots, duplicate history or duplicate loader requests. Check pathname, repeated query keys and hash.
2. A same-address locale change replaces the SSR snapshot and hydrates with matching locale. A theme change reaches both the workspace and the open overlay. Keyboard selection, Escape, focus return and teardown work.
3. An older fragment or activation finishes after a newer request without replacing it. Leaving the workspace aborts managed work and removes only that instance's overlays.
4. A fragment denial and a browser asset denial produce different diagnostics. A valid retry reaches ready and a recoverable hydration report follows the documented lifecycle policy.
5. The second application needs its own registration and a compliant entry. No page or feature adds route listeners, mount cleanup, status translators or a new context transport. Re-rendering the host provider with a theme update or fresh callback identities preserves the mounted root. A Strict Mode remount does not leak a router, subscription or overlay.

After this fixture passes, validate the same Commerce workspace under Mosaic Admin. Include the legacy order-only deep link, product editing with a metadata save, fulfillment from order detail, payment connections, settings and an independent release rollback. Keep the current Commerce menu on the restored iframe until the full workspace is ready to replace it.
