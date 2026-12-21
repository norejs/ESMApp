import React from 'react'
import { Link, useLoaderData, useRouteError } from 'react-router'

function ErrorBoundary() {
  const error = useRouteError()
  return <main className="esmapp-starter"><h1>Workspace unavailable</h1><p>{error?.status === 404 ? 'The record was not found.' : 'Try the route again.'}</p></main>
}

export function routes({ read }) {
  function Home() {
    const records = useLoaderData()
    return <main className="esmapp-starter">
      <p className="eyebrow">ESMApp starter</p>
      <h1>Workspace application</h1>
      <p>SSR, browser activation and child-owned routes are ready to extend.</p>
      <section><h2>Records</h2><ul>{records.map(record => <li key={record.id}><Link to={'/records/' + record.id}>{record.title}</Link></li>)}</ul></section>
      <Link to="/about">About this starter</Link>
    </main>
  }
  function Detail() {
    const record = useLoaderData()
    return <main className="esmapp-starter"><p><Link to="/">All records</Link></p><h1>{record.title}</h1><p>{record.description}</p><Link to="/about">About this starter</Link></main>
  }
  function About() {
    return <main className="esmapp-starter"><p><Link to="/">Home</Link></p><h1>About</h1><p>This page is part of the generated ESMApp application.</p></main>
  }
  return [
    { id: 'home', path: '/', loader: ({ request }) => read(undefined, request.signal), Component: Home, ErrorBoundary },
    { id: 'detail', path: '/records/:id', loader: ({ params, request }) => read(params.id, request.signal), Component: Detail, ErrorBoundary },
    { id: 'about', path: '/about', Component: About, ErrorBoundary },
  ]
}
