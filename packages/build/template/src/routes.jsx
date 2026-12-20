import React, { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Form, useActionData, useLoaderData, useNavigation, useRouteError } from 'react-router'
import { useAppHostContext, WorkspacePortal } from '@norejs/esmapp/react'
import { parseAddress } from '@norejs/esmapp-contract'
import box from './box.svg?url'

const Notes = lazy(() => import('./notes.jsx'))

function AppLink({ path, children, host }) {
  const address = parseAddress(path)
  return <a href={host.href(address)} onClick={event => {
    if (!host.navigate || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    host.navigate(address)
  }}>{children}</a>
}

function RouteError() {
  const error = useRouteError()
  return <main className="esmapp-catalog"><h1>Catalog unavailable</h1><p>{error?.status === 404 ? 'Product not found.' : 'Please try again.'}</p></main>
}

export function routes({ read, save, host, assetBase }) {
  function List() {
    const products = useLoaderData()
    return <main className="esmapp-catalog"><h1>Product catalog</h1><p>Manage stock and open individual product records.</p>
      <article><ul>{products.map(item => <li key={item.id}>
        <AppLink host={host} path={'/products/' + item.id + '?tag=stock&tag=active#inventory'}>{item.name}</AppLink>
      </li>)}</ul></article>
    </main>
  }

  function Detail() {
    const item = useLoaderData()
    const hostContext = useAppHostContext() ?? {}
    const action = useActionData()
    const navigation = useNavigation()
    const quantity = useId()
    const dialog = useRef(null)
    const trigger = useRef(null)
    const [notes, setNotes] = useState(false)
    const [interactive, setInteractive] = useState(false)
    useEffect(() => setInteractive(true), [])
    return <main className="esmapp-catalog">
      <p><AppLink host={host} path="/products">All products</AppLink></p>
      <h1>{item.name}</h1>
      <p data-testid="host-context">Locale: {hostContext.locale ?? 'default'} · Theme: {hostContext.theme ?? 'default'}</p>
      <article id="inventory">
        <img src={new URL(box.replace(/^\//, ''), assetBase).href} width="80" height="80" alt="Illustration of a shipping box"/>
        <Form method="post" onSubmit={event => {
          if (!host.navigate) event.preventDefault()
        }}>
          <label htmlFor={quantity}>Stock quantity</label>
          <input id={quantity} key={item.id + ':' + item.stock} name="stock" type="number" min="0" max="99999" required defaultValue={item.stock}/>
          <button disabled={!interactive || navigation.state !== 'idle'}>Save stock</button>
        </Form>
        {action && <p role="status">{action.message}</p>}
        <button ref={trigger} type="button" onClick={() => dialog.current.showModal()}>Inventory details</button>
        <WorkspacePortal><div className="esmapp-catalog esmapp-overlay">
          <dialog ref={dialog} aria-label="Inventory details" onClose={() => trigger.current?.focus()}>
            <h2>Inventory details</h2><p>Current stock <strong>{item.stock}</strong></p>
            <button type="button" onClick={() => setNotes(true)}>Load notes</button>
            {notes && <Suspense fallback={<p>Loading notes…</p>}><Notes/></Suspense>}
            <form method="dialog"><button>Close</button></form>
          </dialog>
        </div></WorkspacePortal>
      </article>
    </main>
  }

  return [
    { id: 'home', path: '/', loader: ({ request }) => read(undefined, request.signal), Component: List, ErrorBoundary: RouteError },
    { id: 'list', path: '/products', loader: ({ request }) => read(undefined, request.signal), Component: List, ErrorBoundary: RouteError },
    {
      id: 'detail', path: '/products/:id', loader: ({ params, request }) => read(params.id, request.signal),
      action: async ({ params, request }) => save(params.id, Number((await request.formData()).get('stock')), request.signal),
      Component: Detail, ErrorBoundary: RouteError,
    },
  ]
}
