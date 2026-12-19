export async function GET(request, { params }) {
  const { role } = await params
  if (!['viewer', 'editor'].includes(role)) return new Response(null, { status: 404 })
  return new Response(null, { status: 303, headers: {
    Location: '/catalog/products', 'Set-Cookie': `esmapp_demo=${role}; Path=/; HttpOnly; SameSite=Lax`,
    'Cache-Control': 'no-store',
  } })
}
