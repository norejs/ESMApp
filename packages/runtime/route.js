import { mountHref, parseAddress } from '@norejs/esmapp-contract'

function locationAddress(location) {
  if (!location || typeof location.pathname !== 'string') throw new TypeError('Expected an ESMApp location')
  return parseAddress(location.pathname + (location.search ?? '') + (location.hash ?? ''))
}

export function createESMAppRoute(mountPath) {
  return ({ direction, location }) => {
    const address = locationAddress(location)
    if (direction === 'host-to-child') {
      if (mountPath === '/') return address
      if (address.pathname === mountPath) return parseAddress('/' + address.search + address.hash)
      if (!address.pathname.startsWith(mountPath + '/')) throw new TypeError('Location is outside the ESMApp mount path')
      return parseAddress(address.pathname.slice(mountPath.length) + address.search + address.hash)
    }
    if (direction === 'child-to-host') return parseAddress(mountHref(mountPath, address))
    throw new TypeError('Unknown ESMApp route direction')
  }
}

export const defaultESMAppRoute = createESMAppRoute('/')
