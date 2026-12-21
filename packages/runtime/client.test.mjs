import assert from 'node:assert/strict'
import test from 'node:test'
import { validateActivationHandle } from './client.js'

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
