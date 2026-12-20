import assert from 'node:assert/strict'
import test from 'node:test'
import { defineApp, defineESMApp } from './index.js'

test('defineESMApp preserves the full application build configuration', () => {
  const config = { appId: 'catalog', serverEntry: './server.jsx', clientEntry: './client.jsx' }
  assert.deepEqual(defineESMApp(config), config)
  assert.equal(defineApp(config), config)
})
