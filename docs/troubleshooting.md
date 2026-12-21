# ESMApp troubleshooting

## The shell URL changed but the old workspace remains

The host is rendering a request-scoped plan from an older location. Provide a
stable `HostNavigationPort` or use the framework adapter. The runtime will show
the pending state until the new plan matches the current location. Do not call
the host router from child route components.

## `ESMAPP_ACTIVATION_INVALID`

The browser entry returned a promise or omitted `ready` or `dispose`. Return
the lifecycle object synchronously. `dispose` can be a no-op, but it must be a
function and `ready` must be thenable.

## `ESMAPP_RENDER_MODE_MISMATCH`

The browser entry declares a mode that differs from the fragment manifest.
Build the server and browser entries from the same `esmapp.config.ts`. The
generated CLI template exports the mode automatically.

## A stylesheet or module failed to load

Inspect the diagnostic stage. `stylesheet` identifies a CSS resource,
`module` identifies the browser entry or a lazy import, and `activation`
identifies application startup. Verify that the selected version keeps its
manifest assets available and that CSP allows the module and stylesheet.

## A relative image or API request points at the host

Use an imported asset or `context.asset()` for files. Use
`context.request()` or `context.requestJSON()` for application APIs. `esmapp check` rejects common root-relative and unbundled relative asset, fetch
and URL expressions before a deployment artifact is accepted. Runtime-created
URL strings still require review by the application author.

## Cross-origin applications

ESMApp runs browser ESM in the host document and is intended for trusted,
same-origin first-party applications. Use the separate Minister Frame package
for cross-origin or untrusted applications. It provides iframe isolation and a
different integration contract.
