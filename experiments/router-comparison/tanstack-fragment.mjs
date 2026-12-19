import { createElement as h } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { useRouterState } from '@tanstack/react-router'
import { seededSetup } from './tanstack-router.mjs'
import { CatalogView } from './view.mjs'

export function FragmentView({ router, host }) {
  const product = useRouterState({
    router,
    select: state => state.matches.find(match => match.loaderData)?.loaderData,
  })
  return product ? h(CatalogView, { product, host }) : null
}

export async function activate(root, snapshot, api) {
  const { router, history } = seededSetup(snapshot, api)
  await router.load()
  const reactRoot = hydrateRoot(root, h(FragmentView, { router, host: api.host }), api.options)
  return {
    apply(address) { history.replace(address); return router.load() },
    reload() { return router.invalidate({ sync: true }) },
    dispose() {
      reactRoot.unmount()
      router.clearCache()
      history.destroy()
    },
  }
}
