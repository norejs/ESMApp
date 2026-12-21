import { createElement, useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { createMemoryRouter, createPath, Router, RouterProvider } from 'react-router'
import { parseAddress } from '@norejs/esmapp-contract'
import { createESMAppActivation, WorkspaceAppProvider } from './react.js'
import { dataPaths } from './router-path.js'

function go(context, delta) {
  if (!context.go) throw new TypeError('Numeric navigation requires NavigationPort.go')
  context.go(delta)
}

function toAddress(to) {
  return parseAddress(typeof to === 'string' ? to : createPath(to))
}

function createNavigator(context) {
  return {
    createHref: to => context.href(toAddress(to)),
    push: (to, state) => context.navigate(toAddress(to), { state }),
    replace: (to, state) => context.navigate(toAddress(to), { state, replace: true }),
    go: delta => go(context, delta),
  }
}

// Cache by address and entry to support custom ports returning fresh objects.
function createLocationStore(context) {
  const initial = { ...context.target.address, key: 'default', state: null, action: 'POP' }
  const port = context.location
  let snapshot = initial
  return {
    subscribe: listener => port ? port.subscribe(listener) : () => {},
    server: () => initial,
    read() {
      if (!port) return initial
      const address = port.getSnapshot()
      const entry = port.getEntry?.()
      const key = entry?.key ?? 'default'
      const action = entry?.action ?? 'POP'
      if (createPath(snapshot) !== createPath(address) || key !== snapshot.key || action !== snapshot.action) {
        snapshot = { ...address, key, action, state: entry?.state ?? null }
      }
      return snapshot
    },
  }
}

export function ESMAppRouter({ context, children }) {
  const store = useMemo(() => createLocationStore(context), [context])
  const navigator = useMemo(() => createNavigator(context), [context])
  const location = useSyncExternalStore(store.subscribe, store.read, store.server)
  return createElement(WorkspaceAppProvider, { context: context.location ? context : undefined, hostContext: context.hostContext },
    createElement(Router, { location, navigator, navigationType: location.action, static: !context.location }, children))
}

function mountReact(context, view, connect, dispose) {
  const ready = Promise.withResolvers()
  let committed = false
  function Mounted() {
    useLayoutEffect(() => {
      if (context.signal.aborted) return
      try {
        const disconnect = connect?.()
        committed = true
        ready.resolve()
        return disconnect
      } catch (error) {
        ready.reject(error)
      }
    }, [])
    return view
  }
  return createESMAppActivation(context, {
    ready: ready.promise,
    render({ root, hydrate }) {
      const options = {
        identifierPrefix: context.identifierPrefix,
        onRecoverableError: error => context.reportError(error, { stage: hydrate ? 'hydration' : 'activation', recoverable: true }),
        onUncaughtError(error) {
          if (!committed) ready.reject(error)
          else context.reportError(error, { retry: 'refetch' })
        },
      }
      const element = createElement(Mounted)
      if (hydrate) return hydrateRoot(root, element, options)
      const client = createRoot(root, options)
      client.render(element)
      return client
    },
    dispose,
  })
}

export function activateESMAppRouter(context, children) {
  return mountReact(context, createElement(ESMAppRouter, { context }, children))
}

export function activateESMAppRoutes(context, routes) {
  const { basename, child, href } = dataPaths(context)
  const router = createMemoryRouter(routes, {
    basename, initialEntries: [href(context.target.address)], hydrationData: context.snapshot,
  })
  // Only the host has the complete history stack, including entries before a reload.
  const adapter = Object.create(router, {
    navigate: { value: (to, options) => typeof to === 'number'
      ? Promise.resolve(go(context, to)) : router.navigate(to, options) },
  })
  const view = createElement(WorkspaceAppProvider, { context },
    createElement(RouterProvider, { router: adapter }))
  function connect() {
    let previous = router.state.location
    const sync = () => {
      if (context.signal.aborted) return
      const target = context.location.getSnapshot()
      if (createPath(target) === createPath(child(router.state.location)) && router.state.navigation.state === 'idle') return
      void router.navigate(createPath(target), { replace: true, state: context.location.getEntry?.()?.state })
        .catch(error => context.reportError(error))
    }
    const unsubscribe = router.subscribe(({ location, historyAction, navigation }) => {
      if (context.signal.aborted || navigation.state !== 'idle' || location === previous) return
      previous = location
      const address = child(location)
      // Replays have already changed the URL. Only commit completed child
      // transitions, never an intermediate loader or blocked destination.
      if (createPath(address) === createPath(context.location.getSnapshot())) return
      context.navigate(address, { replace: historyAction === 'REPLACE', state: location.state })
    })
    const stop = context.location.subscribe(sync)
    sync()
    return () => { stop(); unsubscribe() }
  }
  return mountReact(context, view, connect, () => router.dispose())
}
