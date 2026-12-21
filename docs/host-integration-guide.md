# ESMApp host integration guide

This guide is for the application that owns the page shell. The host performs
one integration per embedded application. Business pages do not receive
fragment URLs or lifecycle callbacks.

## The high-level path

The server prepares a plan for the current request. The React shell renders the
plan through `ESMApp`. The host supplies a location stream so the runtime can
hold an old workspace pending while a new host route is being prepared.

```tsx
<ESMAppProvider context={{ locale, theme }}>
  <ESMAppOverlayHost />
  <ESMApp plan={plan} app="catalog" base="/catalog" />
</ESMAppProvider>
```

`plan` is request-scoped. Do not cache a plan across users or host locations.
The host still owns entry authorization. The child application authorizes its
own business API calls.

## Next.js App Router

Use `getNextESMAppAddress` in the host proxy and `prepareNextESMApp` on the server.
Render `NextESMApp` inside the provider. Keep the original pathname and query.
Avoid a query-based React key, a second browser router or synthetic popstate
events. [Next.js setup and child routing](react-router.md)

## Navigation adapter

The runtime consumes this framework-neutral interface.

```ts
interface HostNavigationPort {
  getSnapshot(): { pathname: string; search: string; hash: string }
  getServerSnapshot?(): { pathname: string; search: string; hash: string }
  subscribe(listener: () => void): () => void
  isInternalNavigation?(): boolean
}
```

React Router adapters read `useLocation` and subscribe to the router. Native
hosts listen to `popstate` and `hashchange`. Next.js uses the published
`next-react` adapter. The adapter is the only framework-specific part. The
runtime compares the snapshot with the plan, marks a stale plan pending, and
reuses the active child root for child-owned navigation.

## Overlay and status handling

`ESMAppOverlayHost` creates the shared host container. The runtime creates one
instance child under it and removes that child after disposal. Pass
`onStatus` and `onDiagnostic` to record loading, ready, failure and disposal
events. A failed activation can be retried with the `retry` callback supplied
to `renderStatus`. Keep shell navigation outside the workspace status view.

## Low-level escape hatch

Custom hosts can use `prepareFragment`, `FragmentMount` and `mountFragment`.
These APIs require explicit request identity, navigation, overlay cleanup and
abort handling. They are intended for framework adapter authors. New host
integrations should start with `ESMAppProvider` and `ESMApp`.
