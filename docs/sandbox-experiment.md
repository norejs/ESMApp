# ESMApp Sandbox experiment

`@norejs/esmapp-sandbox` is an optional experimental package. It does not
change the default ESMApp runtime. The package rewrites selected unresolved
browser globals in first-party browser modules and resolves them through a
runtime object.

Install the experimental package explicitly:

```sh
npm install --save-dev @norejs/esmapp-sandbox@experimental
```

```ts
import { esmappSandboxPlugin } from '@norejs/esmapp-sandbox'

export default {
  plugins: [esmappSandboxPlugin({
    include: ['/src/'],
    exclude: [/node_modules/],
  })],
}
```

For an ESMApp child build, the same plugin is explicitly added to
`clientPlugins`:

```ts
import { defineESMApp } from '@norejs/esmapp-build'
import { esmappSandboxPlugin } from '@norejs/esmapp-sandbox'

export default defineESMApp({
  appId: 'catalog',
  serverEntry: './src/entry.server.jsx',
  clientEntry: './src/entry.client.jsx',
  clientPlugins: [esmappSandboxPlugin({ include: ['/src/'] })],
})
```

Leaving `clientPlugins` unchanged keeps the default ESMApp build completely
unsandboxed.

Sandbox rewriting is browser-only. The plugin skips SSR transforms, and the
supported ESMApp setup places it in `clientPlugins`. Server entries continue to
run in the normal Node process without a sandbox runtime.

The generated source uses calls such as:

```ts
__esmappSandboxRuntime.getWindow(__esmappSandboxRuntime.rawWindow)
__esmappSandboxRuntime.getDocument(__esmappSandboxRuntime.rawDocument)
__esmappSandboxRuntime.getFetch(__esmappSandboxRuntime.rawWindow)
```

The browser entry installs a runtime before transformed code runs.

```ts
const runtime = createSandboxRuntime({
  instanceId: 'catalog',
  policy: { window: 'proxy', storagePrefix: 'esmapp' },
})

const remove = installSandboxRuntime(runtime)
```

The host can provide composable hooks rather than hard-coded framework
behavior.

```ts
const runtime = createSandboxRuntime({
  appId: 'catalog',
  instanceId: 'catalog-main',
  policy: {
    fetch: {
      handle({ input, init, next, context }) {
        return next(rewriteURL(input, context), init)
      },
    },
    history: {
      push({ url }) {
        hostNavigate(url)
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

Hooks can observe, transform or take over an operation. Calling `next()` keeps
the default behavior available. The child application does not need to know
which host policy is active.

The default runtime forwards to the original browser objects. A policy can
provide a proxy, scoped storage, request handling or history handling.

## Scope

The first experiment covers AST scope analysis, first-party source rewriting,
window/document resolution, scoped storage, fetch and history adapters. It
skips `node_modules` by default. Third-party packages require explicit include
configuration and separate compatibility tests.

A browser fixture has also been exercised with React 19, React DOM and Radix
Dialog/Select in Chromium and WebKit. React state updates, native document
setters, Dialog Portal mounting and Select interaction completed without page
errors after native method and setter receivers were preserved by the proxy.

The package is capability virtualization. It does not provide a security Realm
or a complete JavaScript sandbox. Dynamic `eval` and `Function` calls,
untransformed modules, DOM brand checks and module-level singleton state remain
outside this experiment. Minister Frame remains the isolation solution for
untrusted or cross-origin applications.

The current installer keeps one runtime slot on the target global. It is
intended for one active sandboxed instance. Concurrent instances require a
generated per-instance module factory and are not part of this experiment.
