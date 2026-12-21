'use client'

import { createContext, createElement, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { bootFragment, createPathnameNavigation } from './client.js'

/** Centralizes render-mode handling for custom React browser entries. */
export function createESMAppActivation(context, { render, ready, dispose } = {}) {
  if (!context || typeof render !== 'function') throw new TypeError('createESMAppActivation requires a render function')
  let root
  let disposed = false
  try {
    if (context.renderMode === 'replace') context.root.replaceChildren()
    root = render({ context, root: context.root, hydrate: context.renderMode !== 'replace' })
  } catch (error) {
    try { dispose?.(undefined, error) } catch { /* preserve the original activation error */ }
    throw error
  }
  return {
    ready: Promise.resolve(ready),
    dispose() {
      if (disposed) return
      disposed = true
      try { dispose?.(root) } finally { root?.unmount?.() }
    },
  }
}

const AppHostContext = createContext(null)
const AppOverlayContext = createContext(null)
const AppNavigationContext = createContext(null)
const noopSubscribe = () => () => {}

/**
 * Re-establishes the host projection inside the child application's React tree.
 * The host and child use separate roots, so DOM nesting alone cannot carry Context.
 */
export function WorkspaceAppProvider({ context, hostContext, overlayRoot, children }) {
  const initial = hostContext ?? context?.hostContext ?? null
  const subscribe = context?.subscribeHostContext ?? noopSubscribe
  const getSnapshot = context?.getHostContext ?? (() => initial)
  const value = useSyncExternalStore(subscribe, getSnapshot, () => initial)
  const navigation = context ? {
    navigate: context.navigate,
    href: context.href,
    location: context.location,
  } : null
  return createElement(AppHostContext.Provider, { value },
    createElement(AppNavigationContext.Provider, { value: navigation },
      createElement(AppOverlayContext.Provider, { value: overlayRoot ?? context?.overlayRoot ?? null }, children)))
}

export function useAppHostContext() {
  return useContext(AppHostContext)
}

export const useESMAppHostData = useAppHostContext

export function useAppOverlay() {
  return useContext(AppOverlayContext)
}

export const useESMAppOverlay = useAppOverlay

export function useAppNavigation() {
  return useContext(AppNavigationContext)
}

export const useESMAppNavigation = useAppNavigation

/**
 * Portals are enabled after the first child render. This keeps the server HTML
 * and the first hydration render identical before moving the subtree to the
 * host-owned overlay target.
 */
export function WorkspacePortal({ children }) {
  const target = useAppOverlay()
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  return target && ready ? createPortal(children, target) : children
}

// The opaque HTML belongs to the child after activation. Keep this as a
// separate component from loading status so React does not rewrite child DOM.
function Workspace({ plan, workspaceRef }) {
  const initial = useRef({ __html: plan.fragment.html })
  return createElement('div', {
    ref: workspaceRef, 'data-esmapp-instance': plan.fragment.target.instanceId,
    dangerouslySetInnerHTML: initial.current,
    suppressHydrationWarning: true,
  })
}

function Instance({ plan, planKey, base, transport, navigation, copyHistoryState, hostContext, overlayRoot: externalOverlay,
  activationReady = true, onStatus, onDiagnostic, renderStatus }) {
  const root = useRef(null)
  const overlays = useRef(null)
  const localNavigation = useRef(null)
  const statusNode = useRef(null)
  const planRef = useRef(plan)
  planRef.current = plan
  const [attempt, retry] = useState(0)
  const [statusState, setStatusState] = useState({ phase: 'loading' })
  useEffect(() => {
    if (!activationReady) return undefined
    const workspace = root.current
    const currentPlan = planRef.current
    const html = currentPlan.fragment.html
    if (statusNode.current) statusNode.current.hidden = true
    const owned = navigation ? null : createPathnameNavigation(base, workspace.ownerDocument.defaultView, copyHistoryState)
    localNavigation.current = owned
    const dispose = bootFragment({
      plan: currentPlan, base, root: workspace, status: statusNode.current,
      overlayRoot: externalOverlay ?? overlays.current, navigation: navigation ?? owned, hostContext, transport,
      onStatus(next) { setStatusState(next); onStatus?.(next) }, onDiagnostic,
    })
    return () => {
      localNavigation.current = null
      owned?.dispose()
      dispose()
      // React Strict Mode may immediately run setup again using this node.
      workspace.innerHTML = html
    }
  }, [planKey, base, transport, navigation, copyHistoryState, hostContext, externalOverlay, activationReady, attempt])
  // A host menu can commit the original SSR URL without changing the plan
  // key or firing popstate. Re-read after commit without remounting the child.
  useEffect(() => { localNavigation.current?.sync() })
  const statusView = renderStatus?.(statusState, () => retry(value => value + 1))
  return createElement('section', null,
    createElement(Workspace, { workspaceRef: root, plan: planRef.current }),
    createElement('div', { ref: overlays, 'data-esmapp-local-overlay': '' }),
    statusView,
    createElement('p', { ref: statusNode, hidden: statusState.phase !== 'failed', role: 'alert' },
      'The workspace could not start. ',
      createElement('button', { type: 'button', onClick: () => retry(value => value + 1) }, 'Retry activation'),
      ' ', createElement('a', { href: '' }, 'Reload workspace')),
  )
}

export function FragmentMount(props) {
  const { target, appVersion } = props.plan.fragment
  const planKey = JSON.stringify([target, appVersion, props.plan.browser.entry])
  return createElement(Instance, { ...props, planKey, key: planKey })
}
