import { NextResponse } from 'next/server'

export async function GET(request, { params }) {
  const { role } = await params
  if (!['viewer', 'editor'].includes(role)) return new Response('Unknown demo role', { status: 404 })
  const response = NextResponse.redirect(new URL('/catalog/products', request.url))
  response.cookies.set({
    name: 'esmapp_demo',
    value: role,
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
  })
  return response
}
