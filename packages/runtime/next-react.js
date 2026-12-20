'use client'

import { createElement, useEffect, useMemo, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { createESMAppRoute } from './route.js'
import { createHostNavigationPort } from './host-navigation.js'
import { ESMApp } from './esmapp-react.js'

function useHash() {
  const [hash, setHash] = useState(() => typeof window === 'undefined' ? '' : window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    update()
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return hash
}

export function NextESMApp({ plan, app, appId, instanceId, base, navigation, transport,
  routeResolver, renderPending, renderStatus, onStatus, onDiagnostic }) {
  const pathname = usePathname() ?? '/'
  const searchParams = useSearchParams()
  const hash = useHash()
  // useSearchParams is the invalidation signal. Reading the browser URL keeps
  // repeated query keys in their original order for target identity.
  const search = typeof window !== 'undefined'
    ? window.location.search
    : (searchParams?.toString() ? '?' + searchParams.toString() : '')
  const current = { pathname, search, hash }
  const resolver = useMemo(() => routeResolver ?? createESMAppRoute(base ?? '/'), [routeResolver, base])
  const hostNavigation = useMemo(() => createHostNavigationPort({
    getSnapshot: () => current,
    getServerSnapshot: () => current,
    subscribe: () => () => {},
    isInternalNavigation: () => typeof window !== 'undefined'
      && window.history.state?.__esmappNavigation === true,
  }), [current.pathname, current.search, current.hash])
  return createElement(ESMApp, {
    plan, app, appId, instanceId, base, navigation, transport,
    hostNavigation, routeResolver: resolver, renderPending,
    renderStatus, onStatus, onDiagnostic,
  })
}
