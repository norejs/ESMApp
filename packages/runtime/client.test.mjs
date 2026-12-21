import assert from 'node:assert/strict'
import test from 'node:test'
import { mountFragment, validateActivationHandle } from './client.js'
import { createESMAppActivation } from './react.js'

test('activation handles must be synchronous and expose ready and dispose', () => {
  const handle = { ready: Promise.resolve(), dispose() {} }
  assert.equal(validateActivationHandle(handle), handle)
  for (const value of [null, undefined, Promise.resolve(handle), {}, { ready: Promise.resolve() }, { dispose() {} }]) {
    assert.throws(() => validateActivationHandle(value), error => {
      assert.equal(error.code, 'ESMAPP_ACTIVATION_INVALID')
      assert.equal(error.esmappStage, 'activation')
      return true
    })
  }
})

test('createESMAppActivation applies replace mode and disposes a React-like root once', async () => {
  const calls = []
  const root = { replaceChildren() { calls.push('replace') } }
  const reactRoot = { unmount() { calls.push('unmount') } }
  const context = { root, renderMode: 'replace' }
  const activation = createESMAppActivation(context, {
    render(input) { calls.push(input.hydrate); return reactRoot },
    ready: Promise.resolve(),
    dispose(value) { assert.equal(value, reactRoot); calls.push('dispose') },
  })
  await activation.ready
  activation.dispose()
  activation.dispose()
  assert.deepEqual(calls, ['replace', false, 'dispose', 'unmount'])
})

test('requestJSON parses successful JSON and reports HTTP failures with app identity', async () => {
  const source = `export function activate(context) {
    return { ready: context.requestJSON('records').then(value => {
      if (value.items[0] !== 'one') throw new Error('unexpected response')
    }), dispose() {} }
  }`
  const entry = 'data:text/javascript,' + encodeURIComponent(source)
  const root = { dataset: { esmappInstance: 'main' }, isConnected: true, ownerDocument: {} }
  const plan = {
    fragment: {
      target: { appId: 'catalog', instanceId: 'main', generation: 1, requestId: 4,
        address: { pathname: '/', search: '', hash: '' } },
      appVersion: '1.0.0', html: '', snapshot: null,
    },
    browser: { entry, styles: [], assetBase: 'https://example.test/assets/', apiBase: 'https://example.test/api/' },
  }
  const navigation = {
    getSnapshot: () => ({ pathname: '/', search: '', hash: '' }),
    subscribe: () => () => {},
    commit() {},
    href: address => address.pathname,
  }
  const calls = []
  const handle = mountFragment({
    plan, root, navigation,
    transport: async url => {
      calls.push(url)
      return Response.json({ items: ['one'] })
    },
  })
  await handle.ready
  assert.deepEqual(calls, ['https://example.test/api/records'])
  handle.dispose()
})

test('activation rejects an entry whose declared render mode differs from the manifest', async () => {
  const source = `export const renderMode = 'replace'; export function activate() { return { ready: Promise.resolve(), dispose() {} } }`
  const root = { dataset: { esmappInstance: 'main' }, isConnected: true, ownerDocument: {} }
  const plan = {
    fragment: {
      target: { appId: 'catalog', instanceId: 'main', generation: 1, requestId: 5,
        address: { pathname: '/', search: '', hash: '' } },
      appVersion: '1.0.0', html: '', snapshot: null, renderMode: 'hydrate',
    },
    browser: { entry: 'data:text/javascript,' + encodeURIComponent(source), styles: [],
      assetBase: 'https://example.test/assets/', apiBase: 'https://example.test/api/' },
  }
  const navigation = { getSnapshot: () => ({ pathname: '/', search: '', hash: '' }), subscribe: () => () => {}, commit() {}, href: () => '/' }
  const handle = mountFragment({ plan, root, navigation })
  await assert.rejects(handle.ready, error => error.code === 'ESMAPP_RENDER_MODE_MISMATCH')
})

test('removal before React cleanup cancels pending activation without a false failure', async () => {
  const source = `export function activate({ root, signal }) {
    root.signal = signal
    root.started()
    return { ready: root.pending, dispose() { root.disposals++ } }
  }`
  const plan = {
    fragment: { target: { instanceId: 'orders' } },
    browser: { entry: 'data:text/javascript,' + encodeURIComponent(source), styles: [] },
  }
  for (const when of ['module', 'resolve', 'reject']) {
    const started = Promise.withResolvers()
    const pending = Promise.withResolvers()
    const root = {
      dataset: { esmappInstance: 'orders' }, isConnected: true, disposals: 0,
      started: started.resolve, pending: pending.promise,
    }
    const phases = []
    const diagnostics = []
    const handle = mountFragment({
      root, plan, navigation: {},
      onStatus: status => phases.push(status.phase),
      onDiagnostic: event => diagnostics.push(event),
    })
    if (when !== 'module') await started.promise
    root.isConnected = false
    if (when === 'reject') pending.reject(new Error('late rejection'))
    else pending.resolve()
    await assert.rejects(handle.ready, { name: 'AbortError' })
    handle.dispose()
    assert.deepEqual(phases, ['loading', 'disposed'])
    assert.deepEqual(diagnostics, [])
    assert.equal(root.disposals, when === 'module' ? 0 : 1)
    if (root.signal) assert.equal(root.signal.aborted, true)
  }
})

test('a rejected activation in a connected workspace still reports the original failure', async () => {
  const source = `export function activate() {
    return { ready: Promise.reject(new Error('active failure')), dispose() {} }
  }`
  const phases = []
  const diagnostics = []
  const handle = mountFragment({
    root: { dataset: { esmappInstance: 'orders' }, isConnected: true },
    navigation: {},
    plan: {
      fragment: { target: { instanceId: 'orders' } },
      browser: { entry: 'data:text/javascript,' + encodeURIComponent(source), styles: [] },
    },
    onStatus: status => phases.push(status.phase),
    onDiagnostic: event => diagnostics.push(event.code),
  })
  await assert.rejects(handle.ready, /active failure/)
  assert.deepEqual(phases, ['loading', 'failed'])
  assert.deepEqual(diagnostics, ['ESMAPP_ACTIVATION_FAILED'])
})
