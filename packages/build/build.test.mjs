import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { defineApp, defineESMApp } from './index.js'
import { initApp } from './index.js'

test('defineESMApp preserves the full application build configuration', () => {
  const config = { appId: 'catalog', serverEntry: './server.jsx', clientEntry: './client.jsx' }
  assert.deepEqual(defineESMApp(config), config)
  assert.equal(defineApp(config), config)
})

test('initApp creates the general starter by default and keeps catalog as an explicit fixture', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'esmapp-build-test-'))
  try {
    const starter = resolve(root, 'starter')
    await initApp(starter)
    assert.match(await readFile(resolve(starter, 'src/routes.jsx'), 'utf8'), /Workspace application/)
    assert.doesNotMatch(await readFile(resolve(starter, 'src/routes.jsx'), 'utf8'), /Product catalog/)

    const catalog = resolve(root, 'catalog')
    await initApp(catalog, { template: 'catalog', appId: 'catalog-service' })
    assert.match(await readFile(resolve(catalog, 'esmapp.config.ts'), 'utf8'), /catalog-service/)
    assert.match(await readFile(resolve(catalog, 'src/routes.jsx'), 'utf8'), /Product catalog/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
