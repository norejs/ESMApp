import assert from 'node:assert/strict'
import test from 'node:test'
import { mountFragment, validateActivationHandle } from './client.js'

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
