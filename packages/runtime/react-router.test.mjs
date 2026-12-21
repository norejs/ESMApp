import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { Link, redirect, useLocation, useSearchParams } from 'react-router'
import { mountHref, parseAddress } from '@norejs/esmapp-contract'
import { ESMAppRouter } from './react-router.js'
import { renderESMAppRoutes } from './react-router-server.js'
import { createPathnameNavigation } from './client.js'

const base = '/embed/order-service'
const input = {
  target: { address: parseAddress('/order?app=demo&tag=a&order=one&tag=b') },
  href: address => mountHref(base, address),
  signal: new AbortController().signal,
}
function Order() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  return h(Link, { to: '/order?app=demo#list' }, pathname + ' ' + params.get('order') + ' ' + params.getAll('tag'))
}
test('both adapters render logical URLs and real deep links on the server', async () => {
  const html = renderToString(h(ESMAppRouter, { context: input }, h(Order)))
  const data = await renderESMAppRoutes(input, [{ path: '/order', Component: Order }])
  assert.equal(data.kind, 'rendered')
  for (const markup of [html, data.html]) {
    assert.ok(markup.includes('href="/embed/order-service/order?app=demo#list"'))
    assert.ok(markup.includes('/order one a,b'))
    assert.ok(!markup.includes('<script'))
  }
})
test('Data Mode maps redirects back to the child and preserves not-found outcomes', async () => {
  const render = loader => renderESMAppRoutes(input, [{ path: '/order', loader }])
  assert.deepEqual(await render(() => redirect('/items?tag=x#top')), {
    kind: 'redirect', to: parseAddress('/items?tag=x#top'), replace: true,
  })
  assert.deepEqual(await renderESMAppRoutes(input, [{ path: '/other' }]), { kind: 'not-found' })
  await assert.rejects(render(() => redirect('https://external.test/path')), /internal ESMApp redirect/)
})
test('pathname history preserves host metadata, child state, POP and listener cleanup', () => {
  const browser = new EventTarget()
  browser.location = new URL('https://host.test' + base + '/order?app=demo')
  browser.history = {
    state: { host: 42 },
    replaceState(state, _, url) {
      this.state = state
      if (url) browser.location = new URL(url, browser.location)
    },
    pushState(state, _, url) { this.replaceState(state, _, url) },
  }
  const port = createPathnameNavigation(base, browser)
  const actions = []
  port.subscribe(() => actions.push(port.getEntry().action))
  port.commit(input.target.address, { replace: false, state: { source: 'list' } })
  assert.deepEqual(port.getEntry().state, { source: 'list' })
  assert.equal(browser.history.state.host, 42)
  port.commit(parseAddress('/order?order=two'), { replace: true })
  browser.location.search = '?app=demo'
  browser.dispatchEvent(new Event('popstate'))
  browser.dispatchEvent(new Event('hashchange'))
  assert.deepEqual(port.getSnapshot(), parseAddress('/order?app=demo'))
  port.dispose()
  browser.location.hash = 'after'
  browser.dispatchEvent(new Event('hashchange'))
  assert.deepEqual(actions, ['PUSH', 'REPLACE', 'POP'])
})

test('Next request helper preserves the actual pathname, encoding and order of query fields', async () => {
  const { getNextESMAppAddress, createNextESMAppRequest } = await import('./next.js')
  const path = base + '/order?q=a%20b&tag=a&flag&tag=b'
  const origin = 'https://admin.test'
  const request = new Request(origin + path + '&_rsc=abc')
  const address = getNextESMAppAddress(request)
  assert.equal(address, path)
  const headers = new Headers({ 'x-esmapp-address': address })
  assert.equal((await createNextESMAppRequest({ headers, origin })).url, origin + path)
})
