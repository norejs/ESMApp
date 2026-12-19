import { createElement as h } from 'react'
import { hydrateRoot } from 'react-dom/client'
import {
  createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider,
} from '@tanstack/react-router'
import { CatalogView } from './view.mjs'

export function setup(address, { read, host, staleTime = 30_000 }) {
  const rootRoute = createRootRoute()
  const productRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/items/$id',
    loader: ({ params, abortController }) => read(params.id, abortController.signal),
    component: () => h(CatalogView, { product: productRoute.useLoaderData(), host }),
  })
  const history = createMemoryHistory({ initialEntries: [address] })
  const router = createRouter({
    routeTree: rootRoute.addChildren([productRoute]),
    history,
    defaultPreload: false,
    defaultStaleTime: staleTime,
  })
  return { router, history }
}

export function seededSetup(snapshot, api) {
  // Give each router its own initial read. Subsequent reads use the API.
  let initial = snapshot.product
  return setup(snapshot.address, {
    ...api,
    staleTime: snapshot.staleTime,
    read(id, signal) {
      if (initial?.id !== id) return api.read(id, signal)
      const product = initial
      initial = undefined
      api.countInitialLoader()
      return product
    },
  })
}

export async function activate(root, snapshot, api) {
  const { router, history } = seededSetup(snapshot, api)
  await router.load()
  const reactRoot = hydrateRoot(root, h(RouterProvider, { router }), api.options)
  return {
    apply(address) { history.replace(address) },
    reload() { return router.invalidate({ sync: true }) },
    dispose() {
      reactRoot.unmount()
      router.clearCache()
      history.destroy()
    },
  }
}
