const EMPTY = Object.freeze({})

export function createWorkspaceStore(initial = EMPTY) {
  let snapshot = initial && typeof initial === 'object' ? initial : EMPTY
  const listeners = new Set()
  return {
    getSnapshot() { return snapshot },
    getServerSnapshot() { return snapshot },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    replace(next) {
      const value = next && typeof next === 'object' ? next : EMPTY
      if (Object.is(value, snapshot)) return
      snapshot = value
      for (const listener of [...listeners]) listener()
    },
    dispose() { listeners.clear() },
  }
}

export function asWorkspaceStore(value) {
  if (value && typeof value.getSnapshot === 'function'
    && typeof value.subscribe === 'function') return value
  return createWorkspaceStore(value)
}
