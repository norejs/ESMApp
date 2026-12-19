import assert from 'node:assert/strict'
import test from 'node:test'

// Finite model of the design rules. These fixtures assume JSON parsing and
// address normalization succeeded. This file is not an SDK implementation.
const major = 1
const list = Object.freeze({ pathname: '/', search: '?tag=a&tag=b', hash: '' })
const detail = Object.freeze({ pathname: '/items/42', search: '?tag=x%2Fy', hash: '#stock' })

function manifestFor(buildId) {
  const clientEntry = `browser/entry-${buildId}.mjs`
  const stylesheet = `browser/main-${buildId}.css`
  return Object.freeze({
    protocolMajor: major,
    build: Object.freeze({ appId: 'catalog', buildId }),
    serverEntry: 'server/render.mjs',
    clientEntry,
    styles: Object.freeze([stylesheet]),
    assets: Object.freeze([clientEntry, stylesheet]),
  })
}

const buildA = manifestFor('a')
const buildB = manifestFor('b')

function pin(manifest, registration) {
  if (!registration?.trusted || manifest.build.appId !== registration.appId) return
  if (manifest.protocolMajor !== major || !manifest.serverEntry.startsWith('server/')) return
  const browserFiles = [manifest.clientEntry, ...manifest.styles]
  const assets = new Set(manifest.assets)
  if (browserFiles.some(file => !file.startsWith('browser/') || !assets.has(file))) return
  return manifest
}

function targetFor(manifest, address, { generation = 1, requestId = 1 } = {}) {
  return { ...manifest.build, instanceId: 'work', generation, requestId, address }
}

function sameTarget(a, b) {
  return a.appId === b.appId
    && a.buildId === b.buildId
    && a.instanceId === b.instanceId
    && a.generation === b.generation
    && a.requestId === b.requestId
    && a.address.pathname === b.address.pathname
    && a.address.search === b.address.search
    && a.address.hash === b.address.hash
}

function fragmentFor(target) {
  return { protocolMajor: major, target, html: '<p>Catalog</p>', snapshot: { ok: true } }
}

function prepare(pinned, requested, response, authorized) {
  if (!pinned || !authorized || response.protocolMajor !== major) return
  if (pinned.build.appId !== requested.appId || pinned.build.buildId !== requested.buildId) return
  if (!sameTarget(requested, response.target)) return
  return { target: requested, entry: pinned.clientEntry, styles: pinned.styles }
}

function publishReady(current, plan, outcome) {
  if (!plan || !current.target || current.status !== 'loading') return current
  if (!sameTarget(current.target, plan.target)) return current
  return { target: current.target, status: outcome === 'ready' ? 'ready' : 'error' }
}

const registration = { appId: 'catalog', trusted: true }

test('R1 and R2 admit exactly the full conjunction in 4096 fixture combinations', () => {
  const goodTarget = targetFor(buildA, detail)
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
      ...fragmentFor(goodTarget),
      protocolMajor: set(3) ? major : major + 1,
      target: {
        appId: set(4) ? 'catalog' : 'orders',
        buildId: set(5) ? 'a' : 'b',
        instanceId: set(6) ? 'work' : 'other',
        generation: set(7) ? 1 : 2,
        requestId: set(8) ? 1 : 2,
        address: responseAddress,
      },
    }
    const candidate = { ...buildA, assets: set(1) ? buildA.assets : buildA.styles }
    const pinned = pin(candidate, set(0) ? registration : undefined)
    const plan = prepare(pinned, goodTarget, response, set(2))
    assert.equal(Boolean(plan), mask === 2 ** conditions - 1, `mask: ${mask}`)
    if (plan) {
      assert.equal(plan.entry, buildA.clientEntry)
      assert.deepEqual(plan.styles, buildA.styles)
      accepted += 1
    }
  }
  assert.equal(accepted, 1)
})

test('R1 and R2 reject unsupported manifests, unknown registrations and mixed releases', () => {
  assert.equal(pin({ ...buildA, protocolMajor: major + 1 }, registration), undefined)
  assert.equal(pin(buildA, { appId: 'orders', trusted: true }), undefined)
  assert.equal(pin(buildA, { appId: 'catalog', trusted: false }), undefined)
  assert.equal(pin({ ...buildA, serverEntry: buildA.clientEntry }, registration), undefined)
  const targetB = targetFor(buildB, list)
  assert.equal(prepare(buildA, targetB, fragmentFor(targetB), true), undefined)
})

test('R3 and R4 allow only the pending target to commit across arrival orders', () => {
  const work = [
    targetFor(buildA, list, { generation: 1, requestId: 1 }),
    targetFor(buildA, detail, { generation: 1, requestId: 2 }),
    targetFor(buildB, list, { generation: 2, requestId: 1 }),
  ]
  const arrivals = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]
  const plans = work.map((target, index) => {
    const plan = prepare(index === 2 ? buildB : buildA, target, fragmentFor(target), true)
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

test('R6 pins every existing generation while new generations follow A → B → A', () => {
  let active = buildA
  const first = pin(active, registration)
  active = buildB
  const second = pin(active, registration)
  active = buildA
  const third = pin(active, registration)

  assert.deepEqual([first.build.buildId, second.build.buildId, third.build.buildId], ['a', 'b', 'a'])
  for (const [generation, manifest] of [first, second, third].entries()) {
    const requested = targetFor(manifest, detail, { generation: generation + 1, requestId: 3 })
    const plan = prepare(manifest, requested, fragmentFor(requested), true)
    assert.ok(plan)
    assert.equal(plan.entry, manifest.clientEntry)
    const mixed = { ...requested, buildId: requested.buildId === 'a' ? 'b' : 'a' }
    assert.equal(prepare(manifest, requested, fragmentFor(mixed), true), undefined)
  }
})
