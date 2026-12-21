import { mountPath, parseAddress } from '@norejs/esmapp-contract'
import { createESMAppRoute } from './route.js'

// Data routers use a real basename so Link and Form render usable SSR URLs.
export function dataPaths(context) {
  const root = context.href(parseAddress('/'))
  const basename = mountPath(root.endsWith('/') ? root.slice(0, -1) || '/' : root)
  const resolve = createESMAppRoute(basename)
  const child = location => resolve({ direction: 'host-to-child', location })
  const href = address => {
    const url = context.href(address)
    const expected = (basename === '/' ? '' : basename) + address.pathname + address.search + address.hash
    if (url !== expected) throw new TypeError('ESMApp Data Mode requires a pathname prefix')
    return url
  }
  return { basename, href, child }
}
