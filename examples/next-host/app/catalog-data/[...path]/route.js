import { application, role } from '../../../catalog.js'

async function forward(request, { params }) {
  if (!role(request)) return Response.json({ message: 'Sign-in required.' }, { status: 401 })
  const { path } = await params
  const endpoint = path.join('/')
  if (!/^products(?:\/[0-9]+)?$/.test(endpoint)) return new Response(null, { status: 404 })
  const origin = process.env.ESMAPP_HOST_ORIGIN ?? 'http://127.0.0.1:4181'
  if (request.method === 'PUT' && request.headers.get('origin') !== origin) return new Response(null, { status: 403 })
  const app = application()
  const headers = new Headers(await app.headers(request))
  const type = request.headers.get('content-type')
  if (type) headers.set('content-type', type)
  try {
    const response = await fetch(new URL('api/' + endpoint + new URL(request.url).search, app.appBase), {
      method: request.method, headers, body: request.body, duplex: request.body ? 'half' : undefined,
      cache: 'no-store', redirect: 'error', signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]),
    })
    return new Response(response.body, { status: response.status, headers: {
      'Content-Type': response.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store',
    } })
  } catch {
    return Response.json({ message: 'Catalog service unavailable.' }, { status: 502 })
  }
}

export const GET = forward
export const PUT = forward
