import {
  assetPrefix, fragmentPath, mountHref, mountPath, protocolMajor,
  readFragmentRequest, validAddress, validId, validPath,
} from '@norejs/esmapp-contract'

const mime = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.otf': 'font/otf', '.wasm': 'application/wasm',
}
const privateHeaders = { 'Cache-Control': 'private, no-store' }
const problem = (status, error) => Response.json({ error }, { status, headers: privateHeaders })

function readHostContext(request) {
  const encoded = request.headers.get('x-esmapp-host-context')
  if (!encoded) return null
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

function privateResponse(response) {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', privateHeaders['Cache-Control'])
  return new Response(response.body, { status: response.status, headers })
}

export function checkManifest(manifest) {
  if (manifest?.protocolMajor !== protocolMajor || !validId(manifest.appId)
    || typeof manifest.appVersion !== 'string' || !manifest.appVersion.trim()
    || !validPath(manifest.serverEntry) || manifest.serverEntry.endsWith('/')
    || !Array.isArray(manifest.assets) || !Array.isArray(manifest.styles)
    || (manifest.renderMode !== undefined && !['hydrate', 'replace'].includes(manifest.renderMode))) {
    throw new TypeError('Invalid ESMApp manifest')
  }
  const assets = new Set(manifest.assets)
  if (assets.size !== manifest.assets.length || manifest.assets.some(path => {
    return !validPath(path) || path.endsWith('/') || !Object.hasOwn(mime, path.slice(path.lastIndexOf('.')))
  }) || !assets.has(manifest.clientEntry) || !/\.m?js$/.test(manifest.clientEntry)
    || manifest.styles.some(path => !assets.has(path) || !path.endsWith('.css'))) {
    throw new TypeError('Invalid ESMApp asset inventory')
  }
  return assets
}

export function createApp({ manifest, base, readAsset, render, authorize, api, standalone }) {
  const publicBase = new URL(base)
  mountPath(publicBase.pathname.slice(0, -1) || '/')
  if (!['http:', 'https:'].includes(publicBase.protocol) || publicBase.username || publicBase.password
    || publicBase.search || publicBase.hash || !publicBase.pathname.endsWith('/')) {
    throw new TypeError('Expected an HTTP(S) app base ending in /')
  }
  const assets = checkManifest(manifest)
  const browser = {
    entry: assetPrefix + manifest.clientEntry,
    styles: manifest.styles.map(path => assetPrefix + path),
    assetBase: assetPrefix,
    apiBase: 'api/',
  }
  const renderMode = manifest.renderMode ?? 'hydrate'

  async function fragment(request, url) {
    let target, base
    try {
      target = readFragmentRequest(url.searchParams)
      const mounts = url.searchParams.getAll('mount')
      if (mounts.length !== 1 || target.appId !== manifest.appId) throw new TypeError()
      base = mountPath(mounts[0])
    } catch {
      return problem(400, 'invalid-fragment-request')
    }
    const principal = await authorize(request, 'fragment')
    if (principal instanceof Response) return privateResponse(principal)
    if (!principal) return problem(401, 'unauthorized')
    const result = await render({
      target, principal, identifierPrefix: `esmapp-${target.instanceId}-`,
      assetBase: new URL(assetPrefix, publicBase).href, hostContext: readHostContext(request),
      href: address => mountHref(base, address), signal: request.signal,
    })
    if (result.kind === 'not-found') return Response.json({ kind: 'not-found' }, { status: 404, headers: privateHeaders })
    if (result.kind === 'redirect' && validAddress(result.to) && typeof result.replace === 'boolean') {
      return Response.json(result, { headers: privateHeaders })
    }
    if (result.kind !== 'rendered' || typeof result.html !== 'string' || result.snapshot === undefined) {
      throw new TypeError('Invalid render outcome')
    }
    return Response.json({
      kind: 'fragment', fragment: {
        protocolMajor, target, appVersion: manifest.appVersion, html: result.html,
        snapshot: result.snapshot, hostContext: readHostContext(request), browser,
        renderMode,
      },
    }, { headers: privateHeaders })
  }

  return {
    async fetch(request) {
      const url = new URL(request.url)
      if (url.origin !== publicBase.origin || !url.pathname.startsWith(publicBase.pathname)) {
        return problem(404, 'not-found')
      }
      const path = url.pathname.slice(publicBase.pathname.length)
      if (path && !validPath(path)) return problem(404, 'not-found')
      if (path.startsWith(assetPrefix)) {
        if (!['GET', 'HEAD'].includes(request.method)) return problem(405, 'method-not-allowed')
        const file = path.slice(assetPrefix.length)
        if (!assets.has(file)) return problem(404, 'asset-not-found')
        const body = await readAsset(file)
        if (body == null) return problem(404, 'asset-not-found')
        return new Response(request.method === 'HEAD' ? null : body, { headers: {
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'Content-Type': mime[file.slice(file.lastIndexOf('.'))],
          'X-Content-Type-Options': 'nosniff',
        } })
      }
      if (path === fragmentPath) {
        return request.method === 'GET' ? fragment(request, url) : problem(405, 'method-not-allowed')
      }
      if (path.startsWith('api/') && api) {
        const principal = await authorize(request, 'api')
        if (principal instanceof Response) return privateResponse(principal)
        if (!principal) return problem(401, 'unauthorized')
        return privateResponse(await api({ request, path: path.slice(4), principal }))
      }
      if (standalone && request.method === 'GET' && !path.startsWith('_esmapp/') && path !== 'api') {
        return standalone({ request, base: publicBase, fragment })
      }
      return problem(404, 'not-found')
    },
  }
}
