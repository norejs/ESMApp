import React from 'react'
import { Link, NavLink, redirect, Route, Routes, useBlocker, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

export function Orders() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const order = params.get('order')
  function select(id, replace = false) {
    const next = new URLSearchParams(params)
    if (id) next.set('order', id)
    else next.delete('order')
    setParams(next, { replace })
  }
  return <main>
    <h1>{order ? 'Order ' + order : 'Order list'}</h1>
    <output>{location.pathname + location.search + location.hash}</output>
    <button onClick={() => select('one')}>Open order</button>
    <button onClick={() => select('two', true)}>Replace order</button>
    <button onClick={() => select(null)}>All orders</button>
    <button onClick={() => navigate(-1)}>Back</button>
    <NavLink to="/order">Orders home</NavLink>
    <Link to="/invoice/42#receipt">Invoice</Link>
  </main>
}

function Invoice() {
  return <main><h1>Invoice {useParams().id}</h1><Link to="/order">Orders</Link></main>
}

export function OrderRoutes() {
  return <Routes>
    <Route path="/order" element={<Orders />} />
    <Route path="/invoice/:id" element={<Invoice />} />
  </Routes>
}

function DataOrders() {
  const blocker = useBlocker(({ nextLocation }) => nextLocation.pathname.endsWith('/blocked'))
  return <>
    <Orders />
    <Link to="/blocked">Blocked link</Link>
    {blocker.state === 'blocked' && <button onClick={blocker.reset}>Stay</button>}
    <Link to="/legacy">Legacy redirect</Link>
  </>
}

export const routes = [
  { path: '/legacy', loader: () => redirect('/invoice/42#receipt') },
  { path: '/blocked', Component: Invoice },
  { path: '/order', Component: DataOrders },
  { path: '/invoice/:id', Component: Invoice },
]
