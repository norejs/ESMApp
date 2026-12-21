import assert from 'node:assert/strict'
import test from 'node:test'
import { createHostNavigationPort } from './host-navigation.js'

test('host navigation caches equivalent locations and notifies only on address changes', () => {
  let location = { pathname: '/catalog/products', search: '?tag=one', hash: '#stock' }
  const listeners = new Set()
  const port = createHostNavigationPort({
    getSnapshot: () => ({ ...location }),
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  })
  const first = port.getSnapshot()
  let events = 0
  port.subscribe(() => { events++ })
  for (const listener of listeners) listener()
  assert.equal(events, 0)
  assert.equal(port.getSnapshot(), first)
  location = { pathname: '/catalog/products/2', search: '?tag=one', hash: '' }
  for (const listener of listeners) listener()
  assert.equal(events, 1)
  assert.notEqual(port.getSnapshot(), first)
})

test('host navigation preserves server snapshots and exposes internal navigation state', () => {
  const server = { pathname: '/catalog/products', search: '', hash: '' }
  let internal = false
  const port = createHostNavigationPort({
    getSnapshot: () => server,
    getServerSnapshot: () => server,
    subscribe() { return () => {} },
    isInternalNavigation: () => internal,
  })
  const serverSnapshot = port.getServerSnapshot()
  assert.deepEqual(serverSnapshot, server)
  assert.equal(port.getServerSnapshot(), serverSnapshot)
  assert.equal(port.isInternalNavigation(), false)
  internal = true
  assert.equal(port.isInternalNavigation(), true)
})

test('each host subscriber observes a change even after another consumer read it', () => {
  const listeners = new Set()
  let location = new URL('https://host.test/embed/service/order?app=demo&order=one')
  const port = createHostNavigationPort({
    getSnapshot: () => location,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  })
  const calls = []
  const stop = port.subscribe(() => calls.push('first'))
  port.subscribe(() => calls.push('second'))
  location = new URL('https://host.test/embed/service/order?app=demo')
  port.getSnapshot()
  for (const notify of listeners) notify()
  for (const notify of listeners) notify()
  stop()
  location.hash = 'list'
  for (const notify of listeners) notify()
  assert.deepEqual(calls, ['first', 'second', 'second'])
})
