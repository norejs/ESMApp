import assert from 'node:assert/strict'
import test from 'node:test'
import { createSandboxRuntime, esmappSandboxPlugin, installSandboxRuntime, rewriteSandboxGlobals } from './index.js'

test('rewriteSandboxGlobals respects local bindings and property names', () => {
  const source = `const window = 'local'; export function read() { const object = { window: 'property' }; return [window, globalThis.window, document.title, object.window, fetch('/items')] }`
  const result = rewriteSandboxGlobals(source, { id: '/src/app.tsx' })
  assert.equal(result.changed, true)
  assert.match(result.code, /const window = 'local'/)
  assert.match(result.code, /__esmappSandboxRuntime\.getGlobalThis/)
  assert.match(result.code, /__esmappSandboxRuntime\.getDocument/)
  assert.match(result.code, /__esmappSandboxRuntime\.getFetch/)
  assert.match(result.code, /object\.window/)
})

test('sandbox runtime defaults to raw objects and can opt into a window proxy', () => {
  const storage = new Map()
  const rawWindow = {
    document: { title: 'raw' },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
      key: () => null,
      length: 0,
    },
    fetch: async () => Response.json({ ok: true }),
    history: { pushState() {} },
  }
  const rawGlobalThis = { window: rawWindow }
  const passthrough = createSandboxRuntime({ rawGlobalThis, rawWindow, rawDocument: rawWindow.document })
  assert.equal(passthrough.getWindow(), rawWindow)
  assert.equal(passthrough.getDocument(), rawWindow.document)

  const proxy = createSandboxRuntime({
    rawGlobalThis, rawWindow, rawDocument: rawWindow.document,
    instanceId: 'catalog', policy: { window: 'proxy', storagePrefix: 'esmapp' },
  })
  assert.notEqual(proxy.getWindow(), rawWindow)
  assert.equal(proxy.getWindow(), proxy.getWindow())
  proxy.getStorage().setItem('theme', 'dark')
  assert.equal(storage.get('esmapp:catalog:theme'), 'dark')
})

test('document proxy preserves native setter receivers', () => {
  let title = 'raw'
  const rawDocument = { get title() { return title }, set title(value) { title = value } }
  const runtime = createSandboxRuntime({
    rawGlobalThis: { window: { document: rawDocument } },
    rawWindow: { document: rawDocument }, rawDocument,
    policy: { document: 'proxy' },
  })
  runtime.getDocument().title = 'updated'
  assert.equal(title, 'updated')
})

test('window and globalThis proxies preserve linked browser identities and properties', () => {
  const rawDocument = { title: 'raw' }
  const rawWindow = { document: rawDocument }
  const rawGlobalThis = { window: rawWindow }
  Object.defineProperty(rawGlobalThis, 'hiddenBrowserValue', { value: 42, enumerable: false })
  const runtime = createSandboxRuntime({
    rawGlobalThis, rawWindow, rawDocument,
    policy: { window: 'proxy', document: 'proxy', globalThis: 'proxy' },
  })
  assert.equal(runtime.getWindow().document, runtime.getDocument())
  assert.equal(runtime.getWindow().window, runtime.getWindow())
  assert.equal(runtime.getGlobalThis().window, runtime.getWindow())
  assert.equal(runtime.getGlobalThis().document, runtime.getDocument())
  assert.equal(runtime.getGlobalThis().hiddenBrowserValue, 42)
})

test('host policy hooks can observe and customize window, fetch, storage and history', async () => {
  const events = []
  const rawWindow = {
    document: {},
    localStorage: { getItem() { return null }, setItem() {}, removeItem() {}, key() { return null }, length: 0 },
    fetch: async () => Response.json({ source: 'raw' }),
    history: { pushState() {} },
  }
  const runtime = createSandboxRuntime({
    appId: 'catalog', instanceId: 'main', rawGlobalThis: { window: rawWindow }, rawWindow, rawDocument: rawWindow.document,
    policy: {
      window: { get({ key, next }) { events.push(['window.get', String(key)]); return next() } },
      fetch: { handle({ input, next }) { events.push(['fetch', input]); return next('/rewritten') } },
      storage: { namespace({ kind, context }) { events.push(['namespace', kind, context.appId]); return 'host' } },
      history: { push({ url }) { events.push(['history.push', url]) } },
    },
  })
  assert.equal(await (await runtime.getFetch()('/products')).json().then(value => value.source), 'raw')
  runtime.getStorage().setItem('theme', 'dark')
  runtime.getHistory().pushState({}, '', '/products')
  runtime.getWindow().name
  assert.deepEqual(events, [['fetch', '/products'], ['namespace', 'local', 'catalog'], ['history.push', '/products'], ['window.get', 'name']])
})

test('sandbox runtime installation is reversible', () => {
  const target = {}
  const runtime = createSandboxRuntime({ rawGlobalThis: target, rawWindow: {} })
  const remove = installSandboxRuntime(runtime, target)
  assert.equal(target.__esmappSandboxRuntime, runtime)
  remove()
  assert.equal(Object.hasOwn(target, '__esmappSandboxRuntime'), false)
})

test('plugin transforms selected source modules and skips node_modules by default', () => {
  const plugin = esmappSandboxPlugin({ include: ['/src/'] })
  assert.ok(plugin.transform(`export const value = window.location`, '/project/src/app.jsx'))
  assert.equal(plugin.transform(`export const value = window.location`, '/project/node_modules/pkg/index.js'), null)
  assert.equal(plugin.transform(`export const value = window.location`, '/project/src/app.jsx', { ssr: true }), null)
})
