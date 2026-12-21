# @norejs/esmapp-sandbox

Experimental, opt-in build-time global virtualization for trusted ESMApp applications.

This package rewrites selected unresolved browser globals in first-party browser
modules and resolves them through `getWindow(rawWindow)`, `getDocument(rawDocument)`
and related runtime functions. The default runtime forwards to the real browser
objects. Policies can provide a proxy, scoped storage, request handling or
history handling.

```js
import { esmappSandboxPlugin } from '@norejs/esmapp-sandbox'

export default {
  plugins: [esmappSandboxPlugin({
    include: ['/src/'],
    exclude: [/node_modules/],
  })],
}
```

The browser entry must install a runtime before transformed code executes.

```js
import { createSandboxRuntime, installSandboxRuntime } from '@norejs/esmapp-sandbox'

const runtime = createSandboxRuntime({ instanceId: 'catalog', policy: { window: 'proxy' } })
const remove = installSandboxRuntime(runtime)
```

This is capability virtualization. It is not a security sandbox. Untransformed
third-party modules, dynamic `eval` or `Function` calls, DOM brand checks and
module-level singleton state still require explicit validation. Use Minister
Frame for untrusted or cross-origin applications.

The current experimental installer uses one runtime slot on the target global.
It is intended for one active sandboxed application instance. A per-instance
module factory is required before concurrent instances can safely share one
page.
