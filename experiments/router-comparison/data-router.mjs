import { createElement as h } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider, useLoaderData } from 'react-router'
import { CatalogView } from './view.mjs'

export function routes({ read, host }) {
  function Product() {
    return h(CatalogView, { product: useLoaderData(), host })
  }
  return [{
    id: 'product',
    path: '/items/:id',
    loader: ({ params, request }) => read(params.id, request.signal),
    Component: Product,
  }]
}

export async function activate(root, snapshot, api) {
  const router = createMemoryRouter(routes(api), {
    initialEntries: [snapshot.address],
    hydrationData: { loaderData: { product: snapshot.product } },
  })
  const reactRoot = hydrateRoot(root, h(RouterProvider, { router }), api.options)
  return {
    apply(address) { return router.navigate(address, { replace: true }) },
    reload() { return router.revalidate() },
    dispose() { reactRoot.unmount(); router.dispose() },
  }
}
