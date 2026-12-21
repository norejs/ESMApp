import React from 'react'
import { renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router'
import { parseAddress } from '@norejs/esmapp-contract'
import { routes } from './routes.jsx'

const records = [
  { id: 'one', title: 'First record', description: 'A server-rendered starter route.' },
  { id: 'two', title: 'Second record', description: 'A second route proves internal navigation.' },
]

export function authorize() {
  return { subjectId: 'local-starter', claims: {} }
}

function read(id) {
  if (id === undefined) return records
  const record = records.find(item => item.id === id)
  if (!record) throw new Response(null, { status: 404 })
  return record
}

export async function api({ request, path }) {
  const match = /^records(?:\/([a-z]+))?$/.exec(path)
  if (!match || request.method !== 'GET') return new Response(null, { status: 404 })
  return Response.json(read(match[1]))
}

export async function render({ target, href, identifierPrefix, hostContext, signal }) {
  const address = target.address.pathname + target.address.search
  const handler = createStaticHandler(routes({ read, host: { href } }))
  const context = await handler.query(new Request('http://esmapp.internal' + address, { signal }))
  if (context instanceof Response) {
    if (context.status >= 300 && context.status < 400) {
      return { kind: 'redirect', to: parseAddress(context.headers.get('Location')), replace: true }
    }
    return { kind: 'not-found' }
  }
  if (context.statusCode === 404) return { kind: 'not-found' }
  return {
    kind: 'rendered',
    html: renderToString(<StaticRouterProvider router={createStaticRouter(handler.dataRoutes, context)} context={context} hydrate={false}/>, { identifierPrefix }),
    snapshot: { loaderData: context.loaderData, hostData: hostContext },
  }
}
