import { NextResponse } from 'next/server'

export function proxy(request) {
  const headers = new Headers(request.headers)
  // Keep the raw query order and repeated keys across the App Router boundary.
  const url = new URL(request.url)
  headers.set('x-esmapp-address', url.pathname + url.search)
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: '/catalog/:path*' }
