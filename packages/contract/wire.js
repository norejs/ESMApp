export const protocolMajor = 1
export const assetPrefix = '_esmapp/assets/'
export const fragmentPath = '_esmapp/fragment'

export function validId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value)
}

export function validPath(path, absolute = false) {
  if (typeof path !== 'string' || path.startsWith('/') !== absolute || path.includes('//') || /[?#\\\s\u0000-\u001f\u007f]/.test(path)) return false
  const trimmed = absolute ? path.slice(1) : path
  const segments = trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed
  if (!segments) return path === '/'
  try {
    return segments.split('/').every(segment => {
      const decoded = decodeURIComponent(segment)
      return decoded && decoded !== '.' && decoded !== '..' && !/[\/\\\u0000-\u001f\u007f]/.test(decoded)
    })
  } catch {
    return false
  }
}

export function validAddress(value) {
  return value && validPath(value.pathname, true)
    && typeof value.search === 'string' && /^(?:\?[^#\u0000-\u001f\u007f]*)?$/.test(value.search)
    && typeof value.hash === 'string' && /^(?:#[^\u0000-\u001f\u007f]*)?$/.test(value.hash)
}

export function parseAddress(value) {
  if (typeof value !== 'string') throw new TypeError('Expected a child path')
  const parsed = /^(\/[^?#]*)(\?[^#]*)?(#.*)?$/.exec(value)
  const address = parsed && { pathname: parsed[1], search: parsed[2] ?? '', hash: parsed[3] ?? '' }
  if (!validAddress(address)) throw new TypeError('Invalid child address')
  return address
}

export function validTarget(target) {
  return target && validId(target.appId) && validId(target.instanceId)
    && Number.isSafeInteger(target.generation) && target.generation > 0
    && Number.isSafeInteger(target.requestId) && target.requestId > 0
    && validAddress(target.address)
}

export function sameTarget(left, right) {
  return validTarget(left) && validTarget(right)
    && left.appId === right.appId && left.instanceId === right.instanceId
    && left.generation === right.generation && left.requestId === right.requestId
    && left.address.pathname === right.address.pathname
    && left.address.search === right.address.search && left.address.hash === right.address.hash
}

export function readFragmentRequest(query) {
  const keys = ['protocolMajor', 'appId', 'instanceId', 'generation', 'requestId', 'pathname', 'search', 'hash']
  if (keys.some(key => query.getAll(key).length !== 1)) throw new TypeError('Invalid fragment query')
  if (query.get('protocolMajor') !== String(protocolMajor)) throw new TypeError('Unsupported protocol')
  const counter = key => /^[1-9][0-9]*$/.test(query.get(key)) ? Number(query.get(key)) : NaN
  const target = {
    appId: query.get('appId'),
    instanceId: query.get('instanceId'),
    generation: counter('generation'),
    requestId: counter('requestId'),
    address: { pathname: query.get('pathname'), search: query.get('search'), hash: query.get('hash') },
  }
  if (!validTarget(target)) throw new TypeError('Invalid request target')
  return target
}

export function fragmentQuery(target) {
  if (!validTarget(target)) throw new TypeError('Invalid request target')
  const { appId, instanceId, generation, requestId, address } = target
  return new URLSearchParams({
    protocolMajor: String(protocolMajor), appId, instanceId,
    generation: String(generation), requestId: String(requestId),
    pathname: address.pathname, search: address.search, hash: address.hash,
  })
}

export function mountPath(value) {
  if (!validPath(value, true) || (value !== '/' && value.endsWith('/'))) throw new TypeError('Invalid mount path')
  return value
}

export function mountHref(base, address) {
  if (!validAddress(address)) throw new TypeError('Invalid child address')
  const prefix = mountPath(base)
  return (prefix === '/' ? '' : prefix) + address.pathname + address.search + address.hash
}

export function appBaseURL(value) {
  const base = new URL(value)
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash
    || !base.pathname.endsWith('/') || !validPath(base.pathname, true)) throw new TypeError('Invalid app base URL')
  return base
}

export function resolveAppPath(base, prefix, path) {
  if (!validPath(path) || !path.startsWith(prefix)) throw new TypeError('Resource outside application scope')
  const boundary = new URL(prefix, base)
  const url = new URL(path, base)
  if (url.origin !== boundary.origin || !url.pathname.startsWith(boundary.pathname)) {
    throw new TypeError('Resource outside application scope')
  }
  return url.href
}

export function validateFragment(fragment, expected, base) {
  if (fragment?.protocolMajor !== protocolMajor || !sameTarget(fragment.target, expected)
    || typeof fragment.appVersion !== 'string' || !fragment.appVersion.trim()
    || typeof fragment.html !== 'string' || !Object.hasOwn(fragment, 'snapshot')
    || !Array.isArray(fragment.browser?.styles)
    || !fragment.browser.assetBase?.endsWith?.('/') || !fragment.browser.apiBase?.endsWith?.('/')
    || fragment.browser.styles.some(path => typeof path !== 'string' || path.endsWith('/'))
    || typeof fragment.browser.entry !== 'string' || fragment.browser.entry.endsWith('/')
    || (fragment.renderMode !== undefined && !['hydrate', 'replace'].includes(fragment.renderMode))) {
    throw new TypeError('Invalid fragment response')
  }
  const asset = path => resolveAppPath(base, assetPrefix, path)
  return {
    fragment,
    identifierPrefix: `esmapp-${expected.instanceId}-`,
    browser: {
      entry: asset(fragment.browser.entry),
      styles: fragment.browser.styles.map(asset),
      assetBase: asset(fragment.browser.assetBase),
      apiBase: resolveAppPath(base, 'api/', fragment.browser.apiBase),
    },
  }
}
