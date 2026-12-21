import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router'
import { WorkspaceAppProvider } from './react.js'
import { dataPaths } from './router-path.js'

export async function renderESMAppRoutes(context, routes) {
  const { basename, href, child } = dataPaths(context)
  const handler = createStaticHandler(routes, { basename })
  const url = new URL(href(context.target.address), 'http://esmapp.internal')
  const result = await handler.query(new Request(url, { signal: context.signal }))
  if (result instanceof Response) {
    if (result.status >= 300 && result.status < 400 && result.headers.has('Location')) {
      const target = new URL(result.headers.get('Location'), url)
      if (target.origin !== url.origin) throw new TypeError('Expected an internal ESMApp redirect')
      return { kind: 'redirect', to: child(target), replace: true }
    }
    if (result.status === 404) return { kind: 'not-found' }
    throw new Error('Unexpected router response ' + result.status)
  }
  if (result.statusCode === 404) return { kind: 'not-found' }
  if (result.errors || result.statusCode >= 400) throw new Error('ESMApp route failed to render')
  const router = createStaticRouter(handler.dataRoutes, result)
  const view = createElement(WorkspaceAppProvider, { hostContext: context.hostContext },
    createElement(StaticRouterProvider, { router, context: result, hydrate: false }))
  return {
    kind: 'rendered',
    html: renderToString(view, { identifierPrefix: context.identifierPrefix }),
    snapshot: { loaderData: result.loaderData },
  }
}
