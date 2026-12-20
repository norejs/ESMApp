import assert from 'node:assert/strict'
import test from 'node:test'
import { asWorkspaceStore, createWorkspaceStore } from './workspace.js'

test('workspace store keeps snapshots stable and notifies subscribers once per replacement', () => {
  const initial = Object.freeze({ locale: 'en', theme: 'light' })
  const next = Object.freeze({ locale: 'en', theme: 'dark' })
  const store = createWorkspaceStore(initial)
  const events = []
  const unsubscribe = store.subscribe(() => events.push(store.getSnapshot()))

  assert.equal(store.getSnapshot(), initial)
  assert.equal(store.getServerSnapshot(), initial)
  store.replace(initial)
  assert.deepEqual(events, [])
  store.replace(next)
  assert.deepEqual(events, [next])
  assert.equal(store.getSnapshot(), next)
  unsubscribe()
  store.replace(initial)
  assert.deepEqual(events, [next])
  store.dispose()
})

test('asWorkspaceStore preserves an existing external store', () => {
  const original = createWorkspaceStore({ value: 1 })
  assert.equal(asWorkspaceStore(original), original)
  assert.deepEqual(asWorkspaceStore({ value: 2 }).getSnapshot(), { value: 2 })
})
