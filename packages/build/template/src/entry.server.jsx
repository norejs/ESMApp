import React from 'react'
import { renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router'
import { mountHref, parseAddress } from '@norejs/esmapp-contract'
import { createRegistry, escapeJSON, prepareFragment } from '@norejs/esmapp/server'
import { WorkspaceAppProvider } from '@norejs/esmapp/react'
import { routes } from './routes.jsx'

const products = new Map([
  ['1', { id: '1', name: 'Everyday travel bag', stock: 24 }],
  ['2', { id: '2', name: 'Field notebook', stock: 120 }],
])
const key = process.env.ESMAPP_DEMO_KEY

export function authorize(request) {
  if (!key) return { subjectId: 'local-demo', claims: { role: 'editor' } }
  if (request.headers.get('x-demo-key') !== key) return null
  const role = request.headers.get('x-demo-role')
  if (!['viewer', 'editor'].includes(role)) return null
  return { subjectId: 'host-demo', claims: { role } }
}

function read(id) {
  if (id === undefined) return [...products.values()]
  const product = products.get(id)
  if (!product) throw new Response(null, { status: 404 })
  return product
}

export async function api({ request, path, principal }) {
  const match = /^products(?:\/([0-9]+))?$/.exec(path)
  if (!match) return new Response(null, { status: 404 })
  const id = match[1]
  try {
    if (request.method === 'GET') return Response.json(read(id))
    if (request.method !== 'PUT' || !id) return new Response(null, { status: 405 })
    if (principal.claims.role !== 'editor') return Response.json({ message: 'Editing requires editor access.' }, { status: 403 })
    const body = await request.json().catch(() => null)
    const stock = body?.stock
    if (!Number.isInteger(stock) || stock < 0 || stock > 99999) {
      return Response.json({ message: 'Enter a whole number from 0 to 99,999.' }, { status: 422 })
    }
    products.set(id, { ...read(id), stock })
    return Response.json({ message: 'Stock saved.' })
  } catch (error) {
    if (error instanceof Response) return error
    throw error
  }
}

export async function render({ target, href, identifierPrefix, assetBase, hostContext, signal }) {
  const address = target.address.pathname + target.address.search
  const router = createStaticHandler(routes({ read, host: { href }, assetBase }))
  const context = await router.query(new Request('http://esmapp.internal' + address, { signal }))
  if (context instanceof Response) {
    if (context.status >= 300 && context.status < 400) {
      return { kind: 'redirect', to: parseAddress(context.headers.get('Location')), replace: true }
    }
    return { kind: 'not-found' }
  }
  if (context.statusCode === 404) return { kind: 'not-found' }
  if (context.statusCode !== 200) throw new Error('Catalog failed to render')
  return {
    kind: 'rendered',
    html: renderToString(<WorkspaceAppProvider hostContext={hostContext}>
      <StaticRouterProvider router={createStaticRouter(router.dataRoutes, context)} context={context} hydrate={false}/>
    </WorkspaceAppProvider>, { identifierPrefix }),
    snapshot: { loaderData: context.loaderData },
  }
}

export function createStandalone({ base, manifest }) {
  const mount = new URL(base).pathname.slice(0, -1) || '/'
  return async ({ request, fragment }) => {
    const app = createRegistry().register({
      appId: manifest.appId, base: mount, appBase: base,
      authorize: () => Boolean(authorize(request)),
      context: () => ({ locale: 'en', theme: 'light' }),
      headers: () => ({ 'x-demo-key': request.headers.get('x-demo-key') ?? '', 'x-demo-role': request.headers.get('x-demo-role') ?? '' }),
      transport: input => fragment(input, new URL(input.url)),
    })
    let result
    try {
      result = await prepareFragment({ app, request, instanceId: 'standalone' })
    } catch (error) {
      if (error.code === 'denied') return new Response('Sign-in required', { status: 401 })
      throw error
    }
    if (result.kind === 'redirect') return new Response(null, { status: 302, headers: { Location: mountHref(mount, result.to) } })
    if (result.kind === 'not-found') return new Response('Product not found', { status: 404 })
    const { plan } = result
    const styles = plan.browser.styles.map(url => `<link rel="stylesheet" crossorigin="anonymous" href="${url}" data-esmapp-style="standalone">`).join('')
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Catalog</title>
    ${styles}<div id="workspace" data-esmapp-instance="standalone">${plan.fragment.html}</div><div id="overlays"></div>
    <p id="error" role="alert" hidden>Catalog could not start. <a href="">Reload</a></p>
    <script id="plan" type="application/json">${escapeJSON({ plan, base: mount })}</script>
    <script type="module">try { const config = JSON.parse(document.getElementById('plan').textContent);
    const app = await import(config.plan.browser.entry); app.preview(config); } catch(error) {
      document.getElementById('error').hidden = false; console.error(error);
    }</script></html>`
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } })
  }
}
