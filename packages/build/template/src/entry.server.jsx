import { renderESMAppRoutes } from '@norejs/esmapp/react-router/server'
import { mountHref } from '@norejs/esmapp-contract'
import { createRegistry, escapeJSON, prepareFragment } from '@norejs/esmapp/server'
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

export function render(context) {
  return renderESMAppRoutes(context, routes({ read }))
}

export function createStandalone({ base, manifest }) {
  const mount = new URL(base).pathname.slice(0, -1) || '/'
  return async ({ request, fragment }) => {
    const app = createRegistry().register({
      appId: manifest.appId, base: mount, appBase: base,
      authorize: () => Boolean(authorize(request)),
      context: () => ({ locale: 'en', theme: 'light' }),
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
    if (result.kind === 'not-found') return new Response('Record not found', { status: 404 })
    const { plan } = result
    const styles = plan.browser.styles.map(url => `<link rel="stylesheet" crossorigin="anonymous" href="${url}" data-esmapp-style="standalone">`).join('')
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Workspace</title>
    ${styles}<div id="workspace" data-esmapp-instance="standalone">${plan.fragment.html}</div><div id="overlays"></div>
    <p id="error" role="alert" hidden>Workspace could not start. <a href="">Reload</a></p>
    <script id="plan" type="application/json">${escapeJSON({ plan, base: mount })}</script>
    <script type="module">try { const config = JSON.parse(document.getElementById('plan').textContent);
    const app = await import(config.plan.browser.entry); app.preview(config); } catch(error) {
      document.getElementById('error').hidden = false; console.error(error);
    }</script></html>`
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } })
  }
}
