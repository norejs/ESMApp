import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { mountHref } from '@norejs/esmapp-contract'
import { prepareFragment } from '@norejs/esmapp/server'
import { application } from '../../../catalog.js'
import Workspace from './workspace.jsx'

export const dynamic = 'force-dynamic'

export default async function CatalogPage() {
  const incoming = await headers()
  const address = incoming.get('x-esmapp-address')
  if (!address || !/^\/catalog(?:\/|\?|$)/.test(address)) notFound()
  const origin = process.env.ESMAPP_HOST_ORIGIN ?? 'http://127.0.0.1:4181'
  const request = new Request(origin + address, { headers: { cookie: incoming.get('cookie') ?? '' } })
  const app = application()
  let result
  try {
    result = await prepareFragment({ app, request, instanceId: 'catalog' })
  } catch (error) {
    if (error.code === 'denied') return <main className="overview"><h1>Sign-in required</h1><a href="/demo/sign-in/editor">Sign in as demo editor</a></main>
    return <main className="overview"><h1>Catalog unavailable</h1><a href="">Retry workspace</a></main>
  }
  if (result.kind === 'redirect') redirect(mountHref(app.base, result.to))
  if (result.kind === 'not-found') notFound()
  const { plan } = result
  return <>
    {plan.browser.styles.map(url => <link key={url} rel="stylesheet" href={url} crossOrigin="anonymous" data-esmapp-style="catalog"/>)}
    <Workspace plan={plan} base={app.base}/>
  </>
}
