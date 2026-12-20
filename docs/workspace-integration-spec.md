# ESMApp Workspace Integration Specification

**Status: implemented in the current beta workspace adapter.** The low-level v1 exports remain compatible. The acceptance cases below cover the React host and React Router template in Chromium and WebKit. A production deployment still needs its real identity, gateway, CSP and persistence verification.

An embedded application should integrate at its entry point. Pages should use their router, components and business APIs in the usual way. Hosts should install one router integration and register each application once. The framework should own URL synchronization, activation, cleanup, retry and the delivery of shared context. Use the same interface in more than one application before adopting it as a public API.

## Why this is needed

A Mosaic Admin trial reported that a Commerce order detail could render on the server, activate in the browser and open a host overlay. The integration still needed code for Next.js navigation, fragment replacement, cleanup and failure recovery. A separate incident reached the fragment stage but the Gateway rejected browser assets. The workspace fallback lacked enough information to identify the failed stage.

The current reference host shows where the work lives. [`FragmentMount`](../packages/runtime/react.js) creates an overlay container and a default pathname navigation instance. It consumes a plan the host has already prepared. Low-level mounting accepts a `NavigationPort`, `overlayRoot` and `onError`. The high-level React entry accepts `plan`, `base`, `transport`, a stable host context store and lifecycle callbacks. `WorkspaceAppProvider` re-establishes the host projection inside the child's independent React root.

## Implemented setup

Names are illustrative. Keep the generic runtime framework-independent, with a Next.js adapter on the host side and a React Router Data Mode adapter on the child side. Reuse the existing v1 fragment and activation primitives where possible. Review wire compatibility separately if the initial context requires a new protocol field.

### Host configures one adapter and composes an outlet

```tsx
// Server registration. Authentication and service calls stay here.
const registry = createRegistry()
const catalog = registry.register({
  appId: 'catalog',
  base: '/catalog',
  appBase: configuredCatalogBase,
  authorize: canOpenCatalog,
  transport: catalogTransport,
})

// The delegated route prepares a serializable plan.
const initial = await prepareFragment({ app: catalog, request, instanceId: 'catalog' })
return <WorkspaceOutlet initial={initial.kind === 'plan' ? initial.plan : null} base="/catalog" />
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
// Browser entry. The adapter composes the child router once.
export function activate(context) {
  const root = hydrateRoot(context.root,
    <WorkspaceAppProvider context={context}>
      <AppUiProvider>
        <RouterProvider router={router} />
      </AppUiProvider>
    </WorkspaceAppProvider>,
  )
  return { ready: Promise.resolve(), dispose: () => root.unmount() }
}

function AppUiProvider({ children }) {
  const context = useAppHostContext()
  const overlayRoot = useAppOverlay()
  return <UiLibraryProvider locale={context.locale} theme={context.theme} overlayRoot={overlayRoot}>
    {children}
  </UiLibraryProvider>
}
```

`AppUiProvider` stands for the application's existing UI configuration or a one-time component library adapter. If the library requires a `container` prop on each Portal primitive, configure the application's shared Dialog, Select and Popover wrappers once with `useAppOverlay` or `WorkspacePortal`. Standard business pages use those components, router links, loaders, actions and domain APIs. The template demonstrates these defaults with a Dialog and a lazy panel. Child applications that already meet this contract should integrate through registration alone on a second host using the same adapters.

### Which React primitives belong in the adapter

| Concern | Use | Keep at the boundary |
| --- | --- | --- |
| Composition | Provider, outlet and ordinary `children` composition | The child adapter wraps the root once. A higher-order component can implement that wrapper internally. Route components need no ESMApp wrapper. |
| Context | `useContext` to find the stable instance service, `useSyncExternalStore` for host-owned values that update outside the child root | The host SDK subscribes once and supplies a serializable snapshot plus an instance-scoped subscription. During SSR and hydration, `getServerSnapshot` returns the same serialized value. `getSnapshot` stays referentially stable until the store changes. |
| Loaders and actions | The router's request context or adapter-supplied services | React Context is for components. Loaders and actions receive the same application services through the route adapter, including on the server. |
| Overlays | React Portal from the child tree into the instance target | The Portal retains child React context. The host supplies physical placement, and theme CSS variables follow DOM ancestry. A stable target avoids resetting open overlays. |
| Loading and errors | Host `Suspense` when the server route can suspend, workspace-level error UI, and `hydrateRoot` error callbacks in the child adapter | A workspace controller owns the async stages, cancellation, idempotent teardown and diagnostics. React boundaries do not observe asset loading and activation that run inside a mount effect. |

The current workspace content has a separate `hydrateRoot`. A host provider does not cross that root through DOM nesting. The SDK passes the projection and subscription across the mount boundary, then the generated child entry provides them again in the child's own React runtime. Use the same provider composition in the server renderer and browser entry. Keep browser-only capabilities and the overlay DOM target out of the server snapshot. Plain React state continues to work for state owned by either tree.

The host navigation lifecycle follows the same boundary. A host adapter supplies `HostNavigationPort` to `WorkspaceOutlet`. ESMApp compares its stable snapshot with the prepared plan, renders a pending state while a host transition is awaiting its new server plan, and accepts the new plan when it commits. The adapter can report an internal child history commit so a normal child route transition reuses the active React root. This contract is independent of Next.js.

An isolated Chromium and WebKit probe retained the SSR node while switching from the server snapshot to the current store value after hydration. It confirmed that a Portal retains the React context of the component that renders it, an independent root reads its own default even when nested in the host DOM, and unmount releases the store subscription. The probe establishes these primitives only. [React external stores](https://react.dev/reference/react/useSyncExternalStore) · [React portals](https://react.dev/reference/react-dom/createPortal) · [React hydration](https://react.dev/reference/react-dom/client/hydrateRoot)

## Routing and lifecycle

- One host router owns the top-level URL. The adapter maps its declared prefix to a child location. The pathname and query used for SSR seed hydration, and the adapter reconciles the browser-only hash after activation. Child links generate real host hrefs. Native Link behavior for modified clicks, new tabs and reload must work. Normal in-prefix navigation stays in the active instance and runs the appropriate client loader once. Internal navigation, redirects and host back/forward use the same navigation port. A replay leaves history unchanged.
- Full document loads and explicit workspace refresh fetch a new authorized fragment. A host navigation within a mounted application normally reuses its React root. A change that invalidates the SSR snapshot, such as an SSR locale change, requests a fresh plan for the same address. UI preferences such as theme can update through context without remounting. A session change that invalidates access stops the old workspace and rechecks authorization.
- The framework associates each plan and activation with its workspace and current request generation. Cancel work when superseded and discard late plans and readiness callbacks. Before replacing a committed instance, dispose its root, router, listeners, SDK requests and overlay subtree. A retry uses the current registration and target. Business pages call neither `mountFragment` nor `dispose`.

Use an explicit mount identity for replacement. Keep ordinary location, theme updates, observer callbacks and fresh prop references outside that identity. The current `FragmentMount` effect depends on `plan` and `transport`, so a wrapper that reconstructs either value can reset the application even if the selected build and instance did not change. The high-level outlet should stabilize these inputs and dispose only for a committed replacement, explicit retry or teardown.

First test the public React Router APIs. Use the same registered `basename` with the static and memory routers and test host URL synchronization in the adapter. A small probe verified that standard SSR `Link` generated `/catalog/products/42?tag=one&tag=two#stock` and one programmatic memory-router navigation committed the matching target after one loader. This establishes link generation and a route-commit observation point. It does not establish host history parity. Gate the claim that an existing application can keep its router imports on `Link`, `useNavigate`, replace, redirects, blocked navigation, Back/Forward and numeric navigation. Match committed host addresses and suppress replay echoes. If a public API cannot preserve a behavior, expose a narrow adapter for that behavior and document its use. [React Router memory router](https://reactrouter.com/api/data-routers/createMemoryRouter) · [Next.js native history integration](https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api)

## Shared context, events and overlays

- The host publishes a small read-only JSON projection. The host registration provides the same projection to the server fragment, and the browser provider starts from that value. Later updates notify subscribers through `useSyncExternalStore`. Keep business records in application APIs and keep service credentials out of this projection. Context is presentation data and carries no authorization authority.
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

## Normative requirements

The following requirements are normative for the high-level adapter.

### Host

- The host MUST register each child application once with an app ID, host prefix, absolute app base, entry authorization and service transport.
- Registration MUST NOT contain React elements, DOM nodes or user-specific mutable state.
- The host adapter MUST return a plan, not-found, redirect or structured error for each workspace request.
- The host provider MUST own one stable navigation adapter, one instance registry, one context store and one outer overlay target.
- Re-rendering the provider with new callback references MUST NOT dispose an active workspace.
- The workspace outlet MUST validate plans, create the instance overlay target, activate the child, publish status and dispose on replacement, retry or teardown.
- Business pages MUST NOT call low-level mount or dispose APIs.

### Child

- The child adapter MUST compose the server and browser entry once.
- Business routes MUST keep using the selected router APIs and MUST NOT install host history listeners.
- Host context MUST be JSON-safe, allowlisted and read-only.
- The SSR snapshot and first browser snapshot MUST be semantically identical.
- The context store MUST provide stable snapshots and an instance-scoped subscription.
- Component-library portals MUST be configured once at the application provider boundary.
- Business pages MUST NOT receive an overlay container as a per-feature prop.

### Routing and lifecycle

- The host MUST own the top-level URL and the adapter MUST preserve deep links, query order, repeated keys and hash behavior.
- Modified clicks, new tabs, reload, redirect, replace, Back/Forward and numeric navigation MUST retain their documented semantics or be reported as an adapter limitation.
- A normal child navigation MUST reuse the current React root.
- Plan and activation work MUST carry app ID, instance ID, generation and request ID.
- Superseded work MUST be cancelled or ignored. Disposal MUST be idempotent.
- A late plan or activation MUST NOT replace the current root or emit ready.
- A provider rerender or theme update MUST NOT restart a workspace.

### Context, overlays and events

- The host MUST publish presentation context separately from business authorization.
- A Portal MUST retain the React context of the child tree even when its DOM target is owned by the host.
- ESMApp MUST create one stable overlay target per workspace instance and remove it after child effects are released.
- Business events MUST be scoped to the instance and MUST NOT be treated as proof of a committed business write.
- Dialog, nested Select, focus return, Escape, scroll lock and teardown MUST be tested with the selected component library.

### Diagnostics and security

- Status MUST distinguish loading, ready, failed and disposed.
- Diagnostics MUST identify stage, code, app ID, instance ID and request identity when available.
- The implementation MUST distinguish fragment, stylesheet, module, activation and hydration failure when browser evidence allows.
- Diagnostics MUST redact credentials and sensitive query data.
- Entry authorization remains host-owned. Business authorization remains child-server-owned.
- Same-origin Portal is limited to trusted first-party applications.

## Acceptance gate

The adapter is not a stable public API until these cases pass in Chromium and Playwright WebKit.

1. Direct detail, repeated query keys, hash, reload and Back/Forward complete without duplicate first-loader work.
2. SSR locale matches hydration locale. Theme updates reach the workspace and an open overlay without remounting.
3. Dialog and nested Select pass focus, Escape, scroll-lock and disposal checks.
4. A stale plan finishing after a current plan cannot replace the current root or emit ready.
5. Independent fragment, CSS and ESM failures produce different stages and a usable retry policy.
6. React Strict Mode does not leak routers, observers, subscriptions, requests or overlay targets.
7. A second conforming application works through registration and the standard entry without feature-specific bridge code.
8. Commerce is integrated only after this generic fixture passes.
