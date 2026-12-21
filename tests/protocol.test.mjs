import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fragmentQuery, parseAddress, readFragmentRequest, validPath, validateFragment,
} from '@norejs/esmapp-contract'
import { createApp } from '@norejs/esmapp/app'
import { createRegistry, prepareFragment } from '@norejs/esmapp/server'
import { createESMAppRoute } from '@norejs/esmapp/route'

const appBase = 'https://apps.example.test/service/catalog/'
const hostURL = 'https://console.example.test/catalog/products/1?tag=one&sort=price&tag=two'
const target = {
  appId: 'catalog', instanceId: 'main', generation: 1, requestId: 1,
  address: parseAddress('/products/1?tag=one&sort=price&tag=two#stock'),
}

test('wire codec preserves route components and rejects malformed paths and counters', () => {
  assert.deepEqual(readFragmentRequest(fragmentQuery(target)), target)
  const duplicate = fragmentQuery(target)
  duplicate.append('requestId', '1')
  assert.throws(() => readFragmentRequest(duplicate), TypeError)
  duplicate.delete('requestId')
  duplicate.set('requestId', '9007199254740992')
  assert.throws(() => readFragmentRequest(duplicate), TypeError)
  for (const path of ['//', '/products//', '/%2e%2e/admin', '/a%2Fb', '/a%5cb', '/a\\b', '/a b', '/a%zz']) {
    assert.equal(validPath(path, true), false, path)
  }
})

test('ESMApp route resolver maps the host mount and child address in both directions', () => {
  const route = createESMAppRoute('/app')
  assert.deepEqual(route({ direction: 'host-to-child', location: new URL('https://host.test/app/id/1?tab=stock#details'), mountPath: '/app' }),
    parseAddress('/id/1?tab=stock#details'))
  assert.deepEqual(route({ direction: 'child-to-host', location: parseAddress('/id/2?tab=stock#details'), mountPath: '/app' }),
    parseAddress('/app/id/2?tab=stock#details'))
})

const manifest = {
  protocolMajor: 1, appId: 'catalog', appVersion: '1.0.0',
  serverEntry: 'server/index.mjs', clientEntry: 'entry-ABCDEFGH.mjs',
  styles: ['style-ABCDEFGH.css'], assets: ['entry-ABCDEFGH.mjs', 'style-ABCDEFGH.css'],
}

test('app supplies its own fragment and public assets, and authorizes business traffic', async () => {
  const service = createApp({
    base: appBase, manifest,
    readAsset: async () => 'export function activate() {}',
    authorize: request => request.headers.get('x-example') ? { subjectId: 'member', claims: {} } : null,
    render({ target, href, identifierPrefix, hostContext }) {
      assert.equal(target.address.search, '?tag=one&sort=price&tag=two')
      assert.equal(href(target.address), '/catalog/products/1?tag=one&sort=price&tag=two')
      assert.equal(identifierPrefix, 'esmapp-main-')
      assert.deepEqual(hostContext, { locale: 'en', theme: 'light' })
      return { kind: 'rendered', html: '<p>Catalog</p>', snapshot: { stock: 10 } }
    },
    api: ({ path }) => Response.json({ path }),
  })
  const registry = createRegistry()
  const app = registry.register({
    base: '/catalog', appId: 'catalog', appBase, authorize: () => true,
    context: () => ({ locale: 'en', theme: 'light' }),
    headers: () => ({ 'x-example': 'identity' }), transport: service.fetch,
  })
  assert.equal(registry.match('https://console.example.test/catalogue'), null)
  const result = await prepareFragment({ app, request: new Request(hostURL), instanceId: 'main' })
  assert.equal(result.kind, 'plan')
  assert.equal(result.plan.browser.entry, appBase + '_esmapp/assets/' + manifest.clientEntry)
  assert.deepEqual(result.plan.fragment.hostContext, { locale: 'en', theme: 'light' })
  const publicAsset = await service.fetch(new Request(result.plan.browser.entry, { method: 'HEAD' }))
  assert.equal(publicAsset.status, 200)
  assert.equal(publicAsset.headers.get('Access-Control-Allow-Origin'), '*')
  assert.equal(await publicAsset.text(), '')
  const outside = await service.fetch(new Request(appBase + '_esmapp/assets/server/index.mjs'))
  assert.equal(outside.status, 404)
  const rejected = await service.fetch(new Request(appBase + 'api/products'))
  assert.equal(rejected.status, 401)
  const api = await service.fetch(new Request(appBase + 'api/products', { headers: { 'x-example': 'identity' } }))
  assert.equal(api.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await api.json(), { path: 'products' })
})

test('host rejects stale or out-of-scope fragments before exposing a mount plan', () => {
  const fragment = {
    protocolMajor: 1, target, appVersion: '2.0.0', html: '', snapshot: null,
    browser: {
      entry: '_esmapp/assets/application.mjs', styles: ['_esmapp/assets/style.css'],
      assetBase: '_esmapp/assets/', apiBase: 'api/',
    },
  }
  assert.equal(validateFragment(fragment, target, appBase).fragment.appVersion, '2.0.0')
  assert.throws(() => validateFragment(fragment, { ...target, requestId: 2 }, appBase))
  for (const entry of ['../entry.mjs', '_esmapp/assets/', '_esmapp/assets/%2e%2e/entry.mjs', 'https://other.example.test/entry.mjs']) {
    assert.throws(() => validateFragment({ ...fragment, browser: { ...fragment.browser, entry } }, target, appBase))
  }
  assert.equal(validateFragment({ ...fragment, renderMode: 'replace' }, target, appBase).fragment.renderMode, 'replace')
  assert.throws(() => validateFragment({ ...fragment, renderMode: 'stream' }, target, appBase))
})

test('entry authorization and timeouts cover the entire server request', async () => {
  const registry = createRegistry()
  let requests = 0
  const failing = registry.register({
    appId: 'catalog', appBase, base: '/catalog', authorize: () => false,
    transport() { requests++; return new Response(null) },
  })
  await assert.rejects(prepareFragment({ app: failing, request: new Request(hostURL), instanceId: 'main' }), { code: 'denied' })
  assert.equal(requests, 0)
  const timer = setTimeout(() => {}, 100)
  try {
    const hanging = { ...failing, authorize: () => true, timeoutMs: 5, transport: () => new Promise(() => {}) }
    await assert.rejects(prepareFragment({ app: hanging, request: new Request(hostURL), instanceId: 'main' }), { code: 'timeout' })
    const unauthorizedRedirect = { ...failing, authorize: () => true, transport: () => new Response(null, {
      status: 302, headers: { Location: 'https://unregistered.example.test/' },
    }) }
    await assert.rejects(prepareFragment({ app: unauthorizedRedirect, request: new Request(hostURL), instanceId: 'main' }), { code: 'upstream' })
  } finally {
    clearTimeout(timer)
  }
})
