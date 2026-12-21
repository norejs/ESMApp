'use client'

import { createElement, useEffect, useMemo, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { createESMAppRoute } from './route.js'
import { createHostNavigationPort } from './host-navigation.js'
import { WorkspaceOutlet } from './workspace-react.js'

// Next treats writes bearing its own flags as internal updates and skips
// notifying usePathname/useSearchParams. Let its patched History API add them.
function copyHistoryState(state) {
  const { __NA, _N, __PRIVATE_NEXTJS_INTERNALS_TREE, ...custom } = state ?? {}
  return custom
}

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
    isInternalNavigation() {
      if (typeof window === 'undefined') return false
      const state = window.history.state
      const marker = state?.__esmappEntry
      if (typeof marker?.href !== 'string') return state?.__esmappNavigation === true
      const path = window.location.pathname
      const href = (path === base && base !== '/' ? path + '/' : path) + window.location.search
      return marker.base === (base ?? '/') && marker.href.split('#')[0] === href
    },
  }), [base, current.pathname, current.search, current.hash])
  return createElement(WorkspaceOutlet, {
    initial: plan, appId: appId ?? app, instanceId, base, navigation, transport, copyHistoryState,
    hostNavigation, routeResolver: resolver, renderPending,
    renderStatus, onStatus, onDiagnostic,
  })
}
