import { prepareESMApp } from './server.js'

function readHeaders(value) {
  if (typeof value === 'function') return Promise.resolve(value())
  return Promise.resolve(value)
}

export async function createNextESMAppRequest({ headers, origin, addressHeader = 'x-esmapp-address' }) {
  if (typeof origin !== 'string' || !origin) throw new TypeError('Expected a Next.js host origin')
  const incoming = await readHeaders(headers)
  const address = incoming?.get?.(addressHeader)
  if (typeof address !== 'string' || !/^\//.test(address) || address.includes('\\')) {
    throw new TypeError('Next.js request does not contain a valid ESMApp address')
  }
  const url = new URL(address, origin)
  if (url.origin !== new URL(origin).origin) throw new TypeError('ESMApp address changed origin')
  const forwarded = new Headers()
  const cookie = incoming.get?.('cookie')
  if (cookie) forwarded.set('cookie', cookie)
  return new Request(url, { headers: forwarded })
}

export async function prepareNextESMApp({ app, request, headers, origin, addressHeader, instanceId,
  generation, requestId, route }) {
  const current = request ?? await createNextESMAppRequest({ headers, origin, addressHeader })
  return prepareESMApp({ app, request: current, instanceId, generation, requestId, route })
}
