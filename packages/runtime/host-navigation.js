import { parseAddress } from '@norejs/esmapp-contract'

function toAddress(value) {
  if (value instanceof URL) return parseAddress(value.pathname + value.search + value.hash)
  if (value && typeof value.pathname === 'string') {
    return parseAddress(value.pathname + (value.search ?? '') + (value.hash ?? ''))
  }
  throw new TypeError('Expected a host location')
}

function key(address) {
  return address.pathname + address.search + address.hash
}

/**
 * Adapts a host router's read-only location stream to the snapshot contract
 * consumed by WorkspaceOutlet. The host keeps ownership of navigation. A
 * stable cached snapshot prevents useSyncExternalStore from re-rendering in a
 * loop when a router returns a fresh location object for the same URL.
 */
export function createHostNavigationPort({ getSnapshot, getServerSnapshot, subscribe, isInternalNavigation }) {
  if (typeof getSnapshot !== 'function' || typeof subscribe !== 'function') {
    throw new TypeError('A host navigation port needs getSnapshot and subscribe')
  }
  let snapshot = toAddress(getSnapshot())
  let snapshotKey = key(snapshot)
  let serverSnapshot = getServerSnapshot ? toAddress(getServerSnapshot()) : snapshot
  let serverKey = key(serverSnapshot)
  const read = () => {
    const next = toAddress(getSnapshot())
    const nextKey = key(next)
    if (nextKey !== snapshotKey) {
      snapshot = next
      snapshotKey = nextKey
    }
    return snapshot
  }
  const readServer = () => {
    const next = getServerSnapshot ? toAddress(getServerSnapshot()) : read()
    const nextKey = key(next)
    if (nextKey !== serverKey) {
      serverSnapshot = next
      serverKey = nextKey
    }
    return serverSnapshot
  }
  return Object.freeze({
    getSnapshot: read,
    getServerSnapshot: readServer,
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('Expected a host navigation listener')
      let last = read()
      return subscribe(() => {
        const next = read()
        if (last === next) return
        last = next
        listener()
      })
    },
    isInternalNavigation: typeof isInternalNavigation === 'function' ? isInternalNavigation : () => false,
  })
}
