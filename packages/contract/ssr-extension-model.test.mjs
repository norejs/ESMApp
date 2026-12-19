import assert from 'node:assert/strict'
import test from 'node:test'

// Finite model of the design rules. These fixtures assume JSON parsing and
// address normalization succeeded. This file is not an SDK implementation.
const major = 1
const list = Object.freeze({ pathname: '/', search: '?tag=a&tag=b', hash: '' })
const detail = Object.freeze({ pathname: '/items/42', search: '?tag=x%2Fy', hash: '#stock' })

const registration = {
  appId: 'catalog',
  appBase: 'https://apps.example.test/catalog/',
  trusted: true,
}

function targetFor(address, { generation = 1, requestId = 1 } = {}) {
  return { appId: 'catalog', instanceId: 'work', generation, requestId, address }
}

function sameTarget(a, b) {
  return a.appId === b.appId
    && a.instanceId === b.instanceId
    && a.generation === b.generation
    && a.requestId === b.requestId
    && a.address.pathname === b.address.pathname
    && a.address.search === b.address.search
    && a.address.hash === b.address.hash
}

function fragmentFor(target, { appVersion = '1.0.0', fingerprint = 'alpha' } = {}) {
  return {
    protocolMajor: major,
    target,
    appVersion,
    html: '<p>Catalog</p>',
    snapshot: { ok: true },
    browser: {
      entry: `_esmapp/assets/entry-${fingerprint}.mjs`,
      styles: [`_esmapp/assets/main-${fingerprint}.css`],
      assetBase: '_esmapp/assets/',
      apiBase: 'api/',
    },
  }
}

function resolvePath(appBase, prefix, path) {
  if (!path.startsWith(prefix)) return
  const boundary = new URL(prefix, appBase)
  const resolved = new URL(path, appBase)
  if (resolved.origin === boundary.origin && resolved.pathname.startsWith(boundary.pathname)) return resolved.href
}

function prepare(registered, requested, response, authorized) {
  if (!registered?.trusted || !authorized || registered.appId !== requested.appId) return
  if (response.protocolMajor !== major || !response.appVersion.trim()) return
  if (!sameTarget(requested, response.target)) return
  const { appBase } = registered
  const { browser } = response
  const asset = path => resolvePath(appBase, '_esmapp/assets/', path)
  const entry = asset(browser.entry)
  const styles = browser.styles.map(asset)
  const assetBase = asset(browser.assetBase)
  const apiBase = resolvePath(appBase, 'api/', browser.apiBase)
  if (!entry || styles.some(style => !style) || !assetBase || !apiBase) return
  return { target: requested, appVersion: response.appVersion, entry, styles, assetBase, apiBase }
}

function publishReady(current, plan, outcome) {
  if (!plan || !current.target || current.status !== 'loading') return current
  if (!sameTarget(current.target, plan.target)) return current
  return { target: current.target, status: outcome === 'ready' ? 'ready' : 'error' }
}

test('R1 and R2 admit exactly the full conjunction in 4096 fixture combinations', () => {
  const goodTarget = targetFor(detail)
  const goodResponse = fragmentFor(goodTarget)
  const conditions = 12
  let accepted = 0

  for (let mask = 0; mask < 2 ** conditions; mask += 1) {
    const set = index => Boolean(mask & (1 << index))
    const responseAddress = {
      pathname: set(9) ? detail.pathname : list.pathname,
      search: set(10) ? detail.search : list.search,
      hash: set(11) ? detail.hash : list.hash,
    }
    const response = {
      ...goodResponse,
      protocolMajor: set(3) ? major : major + 1,
      appVersion: set(5) ? goodResponse.appVersion : '',
      browser: { ...goodResponse.browser, entry: set(1) ? goodResponse.browser.entry : 'server/render.mjs' },
      target: {
        appId: set(4) ? 'catalog' : 'orders',
        instanceId: set(6) ? 'work' : 'other',
        generation: set(7) ? 1 : 2,
        requestId: set(8) ? 1 : 2,
        address: responseAddress,
      },
    }
    const plan = prepare(set(0) ? registration : undefined, goodTarget, response, set(2))
    assert.equal(Boolean(plan), mask === 2 ** conditions - 1, `mask: ${mask}`)
    if (plan) {
      assert.equal(plan.entry, 'https://apps.example.test/catalog/_esmapp/assets/entry-alpha.mjs')
      assert.deepEqual(plan.styles, ['https://apps.example.test/catalog/_esmapp/assets/main-alpha.css'])
      assert.equal(plan.apiBase, 'https://apps.example.test/catalog/api/')
      accepted += 1
    }
  }
  assert.equal(accepted, 1)
})

test('R1 and R2 reject unknown registrations and resources outside the app', () => {
  const target = targetFor(list)
  const response = fragmentFor(target)
  assert.equal(prepare({ ...registration, appId: 'orders' }, target, response, true), undefined)
  assert.equal(prepare({ ...registration, trusted: false }, target, response, true), undefined)
  for (const browser of [
    { ...response.browser, entry: 'https://other.example.test/entry.mjs' },
    { ...response.browser, entry: '_esmapp/assets/../../private/entry.mjs' },
    { ...response.browser, styles: ['/_esmapp/assets/main.css'] },
    { ...response.browser, apiBase: 'api/../../other/' },
  ]) {
    assert.equal(prepare(registration, target, { ...response, browser }, true), undefined)
  }
})

test('R3 and R4 allow only the pending target to commit across arrival orders', () => {
  const work = [
    targetFor(list, { generation: 1, requestId: 1 }),
    targetFor(detail, { generation: 1, requestId: 2 }),
    targetFor(list, { generation: 2, requestId: 1 }),
  ]
  const arrivals = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
  const plans = work.map(target => {
    const plan = prepare(registration, target, fragmentFor(target), true)
    assert.ok(plan)
    return plan
  })

  for (const newest of [0, 1, 2]) {
    for (const order of arrivals) {
      const statuses = ['ready', 'error']
      for (const result of statuses) {
        let state = { target: work[newest], status: 'loading' }
        let transitions = 0
        for (const index of order) {
          const updated = publishReady(state, plans[index], index === newest ? result : 'error')
          if (state !== updated) transitions += 1
          state = updated
        }
        assert.equal(transitions, 1)
        assert.deepEqual(state, { target: work[newest], status: result })
        assert.equal(publishReady(state, plans[newest], 'ready'), state)
      }
    }
  }
  const disposed = { target: undefined, status: 'disposed' }
  assert.equal(publishReady(disposed, plans[2], 'ready'), disposed)
})

function toHost(base, address) {
  return { ...address, pathname: address.pathname === '/' ? base : base + address.pathname }
}

function toChild(base, address) {
  if (address.pathname === base) return { ...address, pathname: '/' }
  if (address.pathname.startsWith(base + '/')) return { ...address, pathname: address.pathname.slice(base.length) }
}

test('R5 preserves canonical deep links and excludes adjacent menu prefixes', () => {
  const base = '/apps/catalog'
  const addresses = [list, detail, { ...detail, pathname: '/items/%E8%B4%A7%E5%93%81' }]
  for (const address of addresses) {
    const hostAddress = toHost(base, address)
    assert.deepEqual(toChild(base, hostAddress), address)
    assert.deepEqual(toHost(base, toChild(base, hostAddress)), hostAddress)
  }
  for (const pathname of ['/apps/catalogue/detail', '/apps/catalog-archive', '/settings']) {
    assert.equal(toChild(base, { ...list, pathname }), undefined)
  }
})

test('R6 consumes the same app endpoint across version changes and keeps each response resource URL', () => {
  const releases = [
    { appVersion: '1.0.0', fingerprint: 'alpha' },
    { appVersion: '1.1.0', fingerprint: 'beta' },
    { appVersion: '1.0.0', fingerprint: 'alpha' },
  ]
  const plans = releases.map((release, index) => {
    const target = targetFor(detail, { generation: index + 1 })
    const plan = prepare(registration, target, fragmentFor(target, release), true)
    assert.ok(plan)
    return plan
  })
  assert.deepEqual(plans.map(plan => plan.appVersion), ['1.0.0', '1.1.0', '1.0.0'])
  assert.equal(plans[0].entry, plans[2].entry)
  assert.notEqual(plans[0].entry, plans[1].entry)
  assert.equal(plans[0].apiBase, plans[1].apiBase)
})
