# ESMApp troubleshooting

## The shell URL changed but the old workspace remains

1. Compare the address bar with the child’s `useLocation()`. A host URL of
   `/catalog/order?order=one` should yield `/order?order=one` under `/catalog`.
   If they differ, check the original server request, mount prefix and browser
   adapter. Use `NextESMApp` for Next.js and one router per child root.
2. If both locations agree but the detail remains after Back, check for an ID
   copied into local state. Derive it from `useSearchParams()` on every render.
   Cancel stale reads when the selected ID changes.
3. If the workspace stays pending, compare the plan address with the current
   route, including query encoding and repeated keys. Exclude Next's `_rsc`
   with `getNextESMAppAddress`. Check the fragment response and diagnostics.

See [the migration guide and browser acceptance cases](react-router.md).

## A removed workspace reports an activation error

In beta.9 a menu transition could detach the host element just before the child
reported readiness. Upgrade the host runtime to beta.10 or newer. A detached
instance now emits `disposed` and rejects pending readiness with `AbortError`.
An activation failure on a connected instance still needs investigation.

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
