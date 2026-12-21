import React, { useEffect } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { WorkspaceAppProvider } from '@norejs/esmapp/react'
import { routes } from './routes.jsx'
import './app.css'

export const renderMode = import.meta.env.ESMAPP_RENDER_MODE

const address = value => value.pathname + value.search + value.hash

export function activate(context) {
  const router = createMemoryRouter(routes({
    host: { href: context.href, navigate: context.navigate },
    read: (id, signal) => context.requestJSON(id ? 'records/' + encodeURIComponent(id) : 'records', { signal }),
  }), {
    initialEntries: [address(context.target.address)],
    hydrationData: context.snapshot,
  })
  const ready = Promise.withResolvers()
  let unsubscribe
  let committed = address(context.target.address)
  let root
  function sync() {
    const next = address(context.location.getSnapshot())
    if (next === committed) return
    committed = next
    void router.navigate(next, { replace: true }).catch(error => context.reportError(error, {
      stage: 'activation', recoverable: true, retry: 'same-plan',
    }))
  }
  function Application() {
    useEffect(() => {
      try {
        if (context.signal.aborted) return
        unsubscribe = context.location.subscribe(sync)
        sync()
        ready.resolve()
      } catch (error) {
        ready.reject(error)
        context.reportError(error, { stage: 'activation', recoverable: true, retry: 'same-plan' })
      }
      return () => unsubscribe?.()
    }, [])
    return <WorkspaceAppProvider context={context}><RouterProvider router={router}/></WorkspaceAppProvider>
  }
  if (context.renderMode === 'replace') context.root.replaceChildren()
  const render = context.renderMode === 'replace' ? createRoot : hydrateRoot
  root = render(context.root, <Application/>, {
    identifierPrefix: context.identifierPrefix,
    onRecoverableError: error => context.reportError(error, { stage: 'hydration', recoverable: true, retry: 'same-plan' }),
    onUncaughtError: error => context.reportError(error, { stage: 'hydration', recoverable: false, retry: 'refetch' }),
  })
  return {
    ready: ready.promise,
    dispose() {
      unsubscribe?.()
      router.dispose()
      root.unmount()
    },
  }
}
