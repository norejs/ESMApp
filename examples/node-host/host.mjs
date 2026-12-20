import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { mountHref } from '@norejs/esmapp-contract'
import { listen } from '@norejs/esmapp/node'
import { createRegistry, escapeJSON, prepareFragment } from '@norejs/esmapp/server'

const html = (body, status = 200) => new Response(body, {
  status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
})

function shell(content, head = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ESMApp · Operations</title>${head}
  <style>
  *{box-sizing:border-box}body{margin:0;background:#f8faf9;color:#173033;font:16px/1.5 system-ui}
  header{padding:1.1rem 1.5rem;background:#143b3a;color:white;font-weight:650}
  .shell{display:grid;grid-template-columns:minmax(8rem,13rem) 1fr;min-height:calc(100vh - 3.7rem)}
  nav{background:white;padding:1rem;border-right:1px solid #d4e3de}
  nav a{padding:.55rem .75rem;display:block;color:#176b59;border-radius:.45rem}
  nav a:hover{background:#e3f1ee}.content{min-width:0}.overview,#workspace-error{padding:1.5rem}
  </style></head><body><header>Operations Console</header><div class="shell">
  <nav aria-label="Operations"><a href="/">Overview</a><a href="/catalog/products">Catalog</a></nav>
  <div class="content">${content}</div></div></body></html>`
}

function role(request) {
  const match = /(?:^|;\s*)esmapp_demo=(viewer|editor)(?:;|$)/.exec(request.headers.get('Cookie') ?? '')
  return match?.[1] ?? null
}

export async function createReferenceHost({ origin, appBase, transport = fetch, key }) {
  const registry = createRegistry()
  const app = registry.register({
    appId: 'catalog', base: '/catalog', appBase,
    authorize: request => Boolean(role(request)),
    context: () => ({ locale: 'en', theme: 'light' }),
    headers: request => ({ 'x-demo-key': key, 'x-demo-role': role(request) }),
    transport,
  })
  const bundled = await build({
    configFile: false, logLevel: 'warn', publicDir: false,
    build: {
      write: false, rollupOptions: {
        input: fileURLToPath(new URL('./client.js', import.meta.url)),
        output: { inlineDynamicImports: true },
      },
    },
  })
  const client = bundled.output.find(output => output.type === 'chunk').code
  return {
    async fetch(request) {
      const url = new URL(request.url)
      if (url.pathname === '/host.mjs') return new Response(client, { headers: { 'Content-Type': 'text/javascript' } })
      if (url.pathname === '/catalog-data/products' || /^\/catalog-data\/products\/[0-9]+$/.test(url.pathname)) {
        const current = role(request)
        if (!current) return Response.json({ message: 'Sign-in required.' }, { status: 401 })
        if (!['GET', 'PUT'].includes(request.method)) return new Response(null, { status: 405 })
        if (request.method === 'PUT' && request.headers.get('Origin') !== origin) return new Response(null, { status: 403 })
        const upstream = new URL('api/' + url.pathname.slice('/catalog-data/'.length) + url.search, app.appBase)
        const headers = new Headers({ 'x-demo-key': key, 'x-demo-role': current })
        const type = request.headers.get('Content-Type')
        if (type) headers.set('Content-Type', type)
        try {
          const response = await transport(new Request(upstream, {
            method: request.method, headers, body: request.body, duplex: request.body ? 'half' : undefined,
            redirect: 'error', signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
          }))
          return new Response(response.body, {
            status: response.status, headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' },
          })
        } catch {
          return Response.json({ message: 'Catalog service unavailable.' }, { status: 502 })
        }
      }
      const signIn = /^\/demo\/sign-in\/(viewer|editor)$/.exec(url.pathname)
      if (signIn && request.method === 'GET') return new Response(null, { status: 303, headers: {
        Location: '/catalog/products', 'Set-Cookie': `esmapp_demo=${signIn[1]}; Path=/; HttpOnly; SameSite=Lax`, 'Cache-Control': 'no-store',
      } })
      if (url.pathname === '/') return html(shell('<main class="overview"><h1>Overview</h1><p>Open the catalog workspace as an <a href="/demo/sign-in/editor">editor</a> or <a href="/demo/sign-in/viewer">viewer</a>.</p></main>'))
      if (request.method !== 'GET') return html(shell('<p>Method unavailable</p>'), 405)
      const registration = registry.match(url)
      if (!registration) return html(shell('<p>Page not found</p>'), 404)
      let result
      try {
        result = await prepareFragment({ app: registration, request, instanceId: 'catalog' })
      } catch (error) {
        if (error.code === 'denied') return html(shell('<main class="overview"><h1>Sign-in required</h1><a href="/demo/sign-in/editor">Sign in as demo editor</a></main>'), 403)
        return html(shell('<main class="overview"><h1>Catalog unavailable</h1><a href="">Retry workspace</a></main>'), 502)
      }
      if (result.kind === 'redirect') return new Response(null, { status: 302, headers: { Location: mountHref(app.base, result.to) } })
      if (result.kind === 'not-found') return html(shell('<p>Product not found</p>'), 404)
      const { plan } = result
      const styles = plan.browser.styles.map(url => `<link rel="stylesheet" crossorigin="anonymous" href="${url}" data-esmapp-style="catalog">`).join('')
      return html(shell(`<section aria-label="Catalog workspace"><div id="workspace" data-esmapp-instance="catalog">${plan.fragment.html}</div>
        <div id="overlays"></div><p id="workspace-error" role="alert" hidden>Catalog could not start. <a href="">Retry workspace</a></p></section>
        <script id="esmapp-plan" type="application/json">${escapeJSON({ plan, base: app.base })}</script>
        <script type="module" src="/host.mjs"></script>`, styles))
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4180)
  const origin = `http://127.0.0.1:${port}`
  const key = process.env.ESMAPP_DEMO_KEY
  if (!key) throw new Error('ESMAPP_DEMO_KEY is required for the host demonstration')
  const host = await createReferenceHost({ origin, appBase: process.env.ESMAPP_CATALOG_BASE ?? 'http://127.0.0.1:4173/', key })
  await listen(host, { origin, port })
  console.log(`ESMApp host listening at ${origin}`)
}
