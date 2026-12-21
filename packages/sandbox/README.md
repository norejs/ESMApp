# @norejs/esmapp-sandbox

Experimental, opt-in build-time global virtualization for trusted ESMApp applications.

```sh
npm install --save-dev @norejs/esmapp-sandbox@experimental
```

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

Hosts can customize behavior with composable hooks. Each hook receives the
application and instance context and can call `next()` to retain the default
browser behavior.

```js
const runtime = createSandboxRuntime({
  appId: 'catalog',
  instanceId: 'catalog-main',
  policy: {
    fetch: {
      handle({ input, init, next, context }) {
        return next(new URL(input, context.rawWindow.location.href), init)
      },
    },
    history: {
      push({ url, next }) {
        hostNavigate(url)
        return next()
      },
    },
    storage: {
      namespace({ appId }) {
        return `host:${appId}`
      },
    },
  },
})
```

The build plugin contains no business mappings. It only rewrites selected
references. The host policy supplies application-specific behavior at runtime.
The plugin skips Vite SSR transforms even if it is accidentally listed in a
server plugin array. Add it to `clientPlugins` for the supported setup.

This is capability virtualization. It is not a security sandbox. Untransformed
third-party modules, dynamic `eval` or `Function` calls, DOM brand checks and
module-level singleton state still require explicit validation. Use Minister
Frame for untrusted or cross-origin applications.

The current experimental installer uses one runtime slot on the target global.
It is intended for one active sandboxed application instance. A per-instance
module factory is required before concurrent instances can safely share one
page.
