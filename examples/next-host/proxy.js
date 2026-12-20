import { NextResponse } from 'next/server'

export function proxy(request) {
  const headers = new Headers(request.headers)
  // Keep the raw query order and repeated keys across the App Router boundary.
  const url = new URL(request.url)
  // Next.js adds _rsc to client transition requests. It is an internal
  // transport key and must never become part of the child application's URL.
  const search = new URLSearchParams(url.search)
  search.delete('_rsc')
  const query = search.toString()
  headers.set('x-esmapp-address', url.pathname + (query ? '?' + query : ''))
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: '/catalog/:path*' }
