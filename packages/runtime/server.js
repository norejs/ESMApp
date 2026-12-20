import {
  appBaseURL, fragmentPath, fragmentQuery, mountPath, parseAddress, validAddress, validId, validateFragment,
} from '@norejs/esmapp-contract'
import { createESMAppRoute } from './route.js'

export class ESMAppError extends Error {
  constructor(code, cause) {
    super(code, { cause })
    this.name = 'ESMAppError'
    this.code = code
  }
}

export function childAddress(url, base) {
  const mount = mountPath(base)
  const parsed = new URL(url)
  if (mount !== '/' && parsed.pathname !== mount && !parsed.pathname.startsWith(mount + '/')) return null
  return parseAddress((mount === '/' ? parsed.pathname : parsed.pathname.slice(mount.length) || '/') + parsed.search + parsed.hash)
}

export function createRegistry() {
  const apps = new Map()
  return {
    register({ appId, base, appBase, authorize, context, headers, transport, timeoutMs = 5000, route }) {
      base = mountPath(base)
      if (!validId(appId) || typeof authorize !== 'function' || apps.has(base)
        || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
        throw new TypeError('Invalid or duplicate ESMApp registration')
      }
      const app = Object.freeze({ appId, base, appBase: appBaseURL(appBase).href, authorize, context, headers, transport, timeoutMs,
        route: route ?? createESMAppRoute(base) })
      apps.set(base, app)
      return app
    },
    match(url) {
      return [...apps.values()].sort((a, b) => b.base.length - a.base.length)
        .find(app => childAddress(url, app.base)) ?? null
    },
  }
}

function withSignal(operation, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    Promise.resolve().then(operation).then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort))
  })
}

export async function prepareFragment({ app, request, instanceId = app.appId, generation = 1, requestId = 1, targetAddress }) {
  const route = app.route ?? createESMAppRoute(app.base)
  const address = targetAddress ?? route({
    direction: 'host-to-child',
    location: new URL(request.url),
    mountPath: app.base,
  })
  if (!address) throw new ESMAppError('not-found')
  const target = { appId: app.appId, instanceId, generation, requestId, address }
  const url = new URL(fragmentPath, app.appBase)
  url.search = fragmentQuery(target)
  url.searchParams.set('mount', app.base)
  const timeout = AbortSignal.timeout(app.timeoutMs)
  const signal = AbortSignal.any([request.signal, timeout])
  try {
    return await withSignal(async () => {
      if (!(await app.authorize(request))) throw new ESMAppError('denied')
      const hostContext = await app.context?.(request)
      const headers = new Headers(await app.headers?.(request))
      headers.set('Accept', 'application/json')
      if (hostContext !== undefined) {
        let encoded
        try {
          encoded = Buffer.from(JSON.stringify(hostContext)).toString('base64url')
        } catch (cause) {
          throw new ESMAppError('protocol', cause)
        }
        if (encoded.length > 32_768) throw new ESMAppError('protocol')
        headers.set('X-ESMApp-Host-Context', encoded)
      }
      signal.throwIfAborted()
      const response = await (app.transport ?? fetch)(new Request(url, { headers, signal, redirect: 'manual' }))
      if (response.status === 401 || response.status === 403) throw new ESMAppError('denied')
      if (![200, 404].includes(response.status) || !response.headers.get('Content-Type')?.startsWith('application/json')) {
        throw new ESMAppError('upstream')
      }
      let result
      try {
        result = await response.json()
      } catch (cause) {
        throw new ESMAppError('protocol', cause)
      }
      if (response.status === 404 && result?.kind === 'not-found') return { kind: 'not-found' }
      if (response.status === 200 && result?.kind === 'redirect' && validAddress(result.to)
        && typeof result.replace === 'boolean') return result
      if (response.status !== 200 || result?.kind !== 'fragment') throw new ESMAppError('protocol')
      try {
        return { kind: 'plan', plan: validateFragment(result.fragment, target, app.appBase) }
      } catch (cause) {
        throw new ESMAppError('protocol', cause)
      }
    }, signal)
  } catch (error) {
    if (request.signal.aborted) throw new ESMAppError('aborted', error)
    if (timeout.aborted) throw new ESMAppError('timeout', error)
    if (error instanceof ESMAppError) throw error
    throw new ESMAppError('upstream', error)
  }
}

export function prepareESMApp({ app, request, instanceId = app.appId, generation = 1, requestId = 1, route }) {
  const resolver = route ?? app.route ?? createESMAppRoute(app.base)
  const targetAddress = resolver({ direction: 'host-to-child', location: new URL(request.url), mountPath: app.base })
  return prepareFragment({ app, request, instanceId, generation, requestId, targetAddress })
}

export function escapeJSON(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}
