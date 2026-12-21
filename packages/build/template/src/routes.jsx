import React from 'react'
import { useLoaderData, useRouteError } from 'react-router'
import { parseAddress } from '@norejs/esmapp-contract'

function AppLink({ host, to, children }) {
  const address = parseAddress(to)
  return <a href={host.href(address)} onClick={event => {
    if (!host.navigate || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    host.navigate(address)
  }}>{children}</a>
}

function ErrorBoundary() {
  const error = useRouteError()
  return <main className="esmapp-starter"><h1>Workspace unavailable</h1><p>{error?.status === 404 ? 'The record was not found.' : 'Try the route again.'}</p></main>
}

export function routes({ read, host }) {
  function Home() {
    const records = useLoaderData()
    return <main className="esmapp-starter">
      <p className="eyebrow">ESMApp starter</p>
      <h1>Workspace application</h1>
      <p>SSR, browser activation and child-owned routes are ready to extend.</p>
      <section><h2>Records</h2><ul>{records.map(record => <li key={record.id}><AppLink host={host} to={'/records/' + record.id}>{record.title}</AppLink></li>)}</ul></section>
      <AppLink host={host} to="/about">About this starter</AppLink>
    </main>
  }
  function Detail() {
    const record = useLoaderData()
    return <main className="esmapp-starter"><p><AppLink host={host} to="/">All records</AppLink></p><h1>{record.title}</h1><p>{record.description}</p><AppLink host={host} to="/about">About this starter</AppLink></main>
  }
  function About() {
    return <main className="esmapp-starter"><p><AppLink host={host} to="/">Home</AppLink></p><h1>About</h1><p>This page is part of the generated ESMApp application.</p></main>
  }
  return [
    { id: 'home', path: '/', loader: () => read(), Component: Home, ErrorBoundary },
    { id: 'detail', path: '/records/:id', loader: ({ params }) => read(params.id), Component: Detail, ErrorBoundary },
    { id: 'about', path: '/about', Component: About, ErrorBoundary },
  ]
}
