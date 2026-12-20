import { createRegistry } from '@norejs/esmapp/server'

export function role(request) {
  const match = /(?:^|;\s*)esmapp_demo=(viewer|editor)(?:;|$)/.exec(request.headers.get('cookie') ?? '')
  return match?.[1] ?? null
}

export function application() {
  const appBase = process.env.ESMAPP_CATALOG_BASE ?? 'http://127.0.0.1:4173/'
  const key = process.env.ESMAPP_DEMO_KEY
  if (!key) throw new Error('ESMAPP_DEMO_KEY is required for the Next.js demonstration')
  return createRegistry().register({
    appId: 'catalog', appBase, base: '/catalog',
    authorize: request => Boolean(role(request)),
    context: () => ({ locale: 'en', theme: 'light' }),
    headers: request => ({ 'x-demo-key': key, 'x-demo-role': role(request) }),
  })
}
