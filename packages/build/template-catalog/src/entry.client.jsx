import React, { useEffect } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { bootFragment } from '@norejs/esmapp/client'
import { WorkspaceAppProvider } from '@norejs/esmapp/react'
import { routes } from './routes.jsx'
import './workspace.css'

export const renderMode = import.meta.env.ESMAPP_RENDER_MODE

const address = value => value.pathname + value.search + value.hash

export function activate(context) {
  const host = { href: context.href, navigate: context.navigate }
  const router = createMemoryRouter(routes({
    host, assetBase: new URL(/* @vite-ignore */ '.', import.meta.url).href,
    async read(id, signal) {
      const response = await context.request(id ? 'products/' + encodeURIComponent(id) : 'products', { signal })
      if (!response.ok) throw response
      return response.json()
    },
    async save(id, stock, signal) {
      const response = await context.request('products/' + encodeURIComponent(id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stock }), signal,
      })
      if ([403, 422].includes(response.status)) return response.json()
      if (!response.ok) throw response
      return response.json()
    },
  }), { initialEntries: [address(context.target.address)], hydrationData: context.snapshot })
  const ready = Promise.withResolvers()
  let unsubscribe
  let hydrationError
  let committed = address(context.target.address)
  function sync() {
    const next = address(context.location.getSnapshot())
    if (next === committed) return
    committed = next
    void router.navigate(next, { replace: true }).catch(context.reportError)
  }
  function Root() {
    useEffect(() => {
      if (context.signal.aborted || hydrationError) return
      unsubscribe = context.location.subscribe(sync)
      sync()
      ready.resolve()
    }, [])
    return <WorkspaceAppProvider context={context}><RouterProvider router={router}/></WorkspaceAppProvider>
  }
  if (context.renderMode === 'replace') context.root.replaceChildren()
  const render = context.renderMode === 'replace' ? createRoot : hydrateRoot
  const root = render(context.root, <Root/>, {
    identifierPrefix: context.identifierPrefix,
    onRecoverableError(error) {
      hydrationError = error
      ready.reject(error)
      context.reportError(error, { stage: 'hydration', recoverable: true, retry: 'same-plan' })
    },
    onUncaughtError(error) {
      ready.reject(error)
      context.reportError(error, { stage: 'hydration', recoverable: false, retry: 'refetch' })
    },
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

export function preview(config) {
  bootFragment({
    ...config, root: document.getElementById('workspace'), status: document.getElementById('error'),
    overlayRoot: document.getElementById('overlays'),
  })
}
