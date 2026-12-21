import { getNextESMAppAddress } from '@norejs/esmapp/next'
import { NextResponse } from 'next/server'

export function proxy(request) {
  const headers = new Headers(request.headers)
  headers.set('x-esmapp-address', getNextESMAppAddress(request))
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: '/catalog/:path*' }
