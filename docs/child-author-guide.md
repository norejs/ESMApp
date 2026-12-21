# ESMApp child author guide

This guide is for the team that owns an embedded application. The generated
project is the supported starting point. It keeps the host prefix, deployment
URL, credentials and shell navigation outside business routes.

## Create and run

```sh
npm exec --package=@norejs/esmapp-build@0.1.0-beta.10 -- esmapp init catalog
cd catalog
npm install
npm run dev
```

The generated project contains a React Router 7 Data Mode server entry and
browser entry. Add routes, loaders, actions and API handlers in the project.
Use `npm run check` before every deployment and `npm run build` to produce the
single `dist/app` artifact.

## Rules for application code

- Use `Link`, `useNavigate`, `useParams` and `useSearchParams` from `react-router`.
  Derive selected IDs from the URL on every render. Both templates pair
  `renderESMAppRoutes` and `activateESMAppRoutes`. Existing JSX routes can use
  `activateESMAppRouter`. See the [migration guide](react-router.md).
- Use build imports for images, fonts, CSS and lazy chunks. Use
  `context.asset()` for a runtime asset name and `context.requestJSON()` for a
  JSON API request.
- Keep the browser entry export synchronous. `activate(context)` must return
  `{ready, dispose}` immediately. The `ready` promise resolves only after the
  first view is usable. `dispose` must be idempotent.
- The router helpers provide `WorkspaceAppProvider` automatically. Use
  `WorkspacePortal` or `useAppOverlay()` for dialogs and popovers that must be
  placed in the host overlay container.
- Read host presentation state with `useAppHostContext()` or
  `useESMAppHostData()`. Treat it as read-only JSON.

For a custom React entry, `createESMAppActivation(context, options)` applies
the declared `hydrate` or `replace` mode and makes disposal idempotent. The
generated template already follows this lifecycle contract.

## What the child does not configure

The child does not concatenate the host prefix, call the host router, or fetch
service credentials. The host adapter supplies the logical route and scoped
runtime methods. A child can run independently for development, but its
embedded artifact is consumed through the ESMApp Fetch contract.

## Deployment boundary

Deploy `dist/app` with the runtime dependencies used by the server entry. Keep
the browser assets referenced by the manifest available for the whole cache
window of a deployed version. Rollback changes the selected artifact and keeps
the previous asset directory available while old pages finish loading.
