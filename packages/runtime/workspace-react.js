'use client'

import {
  createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect,
  useMemo, useRef, useState, useSyncExternalStore,
} from 'react'
import { FragmentMount } from './react.js'
import { createWorkspaceStore } from './workspace.js'
import { createESMAppRoute } from './route.js'

const WorkspaceContext = createContext(null)
const EMPTY_HOST_NAVIGATION = Object.freeze({
  getSnapshot: () => null,
  getServerSnapshot: () => null,
  subscribe: noopSubscribe,
  isInternalNavigation: () => false,
})

function noopSubscribe() {
  return () => {}
}

export function WorkspaceProvider({ children, context, navigation, hostNavigation, transport, onStatus, onDiagnostic }) {
  const sourceIsStore = Boolean(context && typeof context.getSnapshot === 'function'
    && typeof context.subscribe === 'function')
  const storeRef = useRef(null)
  const sourceRef = useRef(context)
  const sourceKindRef = useRef(sourceIsStore)
  if (!storeRef.current) {
    storeRef.current = sourceIsStore ? context : createWorkspaceStore(context)
    sourceRef.current = context
    sourceKindRef.current = sourceIsStore
  } else if (sourceIsStore && storeRef.current !== context) {
    storeRef.current = context
    sourceRef.current = context
    sourceKindRef.current = true
  } else if (!sourceIsStore && sourceKindRef.current) {
    storeRef.current = createWorkspaceStore(context)
    sourceRef.current = context
    sourceKindRef.current = false
  }
  const store = storeRef.current
  useEffect(() => {
    if (sourceIsStore) return
    if (Object.is(sourceRef.current, context)) return
    sourceRef.current = context
    store.replace(context)
  }, [context, sourceIsStore, store])
  const transportRef = useRef(transport)
  transportRef.current = transport
  const stableTransport = useCallback((url, options) => {
    const current = transportRef.current
    return current ? current(url, options) : fetch(url, options)
  }, [])
  const statusRef = useRef(onStatus)
  statusRef.current = onStatus
  const diagnosticRef = useRef(onDiagnostic)
  diagnosticRef.current = onDiagnostic
  const reportStatus = useCallback(status => statusRef.current?.(status), [])
  const reportDiagnostic = useCallback(diagnostic => diagnosticRef.current?.(diagnostic), [])
  const [overlayHost, setOverlayHost] = useState(null)
  const registerOverlayHost = useCallback(node => {
    setOverlayHost(current => current === node ? current : node)
  }, [])
  const value = useMemo(() => ({
    context: store, navigation, hostNavigation, transport: stableTransport, overlayHost, registerOverlayHost,
    onStatus: reportStatus, onDiagnostic: reportDiagnostic,
  }), [store, navigation, hostNavigation, stableTransport, overlayHost, registerOverlayHost, reportStatus, reportDiagnostic])
  return createElement(WorkspaceContext.Provider, { value }, children)
}

export function useWorkspaceRuntime() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('Workspace components must be rendered inside WorkspaceProvider')
  return value
}

export function useHostContext() {
  const { context } = useWorkspaceRuntime()
  return useSyncExternalStore(context.subscribe, context.getSnapshot, context.getServerSnapshot)
}

export function useWorkspaceOverlay() {
  return useWorkspaceRuntime().overlayHost ?? null
}

export function WorkspaceOverlayHost({ children, ...props }) {
  const { registerOverlayHost } = useWorkspaceRuntime()
  return createElement('div', { ...props, ref: registerOverlayHost, 'data-esmapp-overlay-host': '' }, children)
}

export function WorkspaceOutlet({
  initial, appId, instanceId, base, navigation, transport, hostNavigation, routeResolver, copyHistoryState,
  renderPending, renderStatus, onStatus, onDiagnostic,
}) {
  const runtime = useWorkspaceRuntime()
  const mountId = instanceId ?? initial?.fragment?.target?.instanceId ?? appId
  const incomingPlan = initial?.kind === 'plan' ? initial.plan : initial
  const planRef = useRef(incomingPlan)
  if (incomingPlan && (!planRef.current || acceptsPlan(incomingPlan, planRef.current))) planRef.current = incomingPlan
  const plan = planRef.current
  const statusHandler = onStatus ?? runtime.onStatus
  const diagnosticHandler = onDiagnostic ?? runtime.onDiagnostic
  const statusHandlerRef = useRef(statusHandler)
  statusHandlerRef.current = statusHandler
  const diagnosticHandlerRef = useRef(diagnosticHandler)
  diagnosticHandlerRef.current = diagnosticHandler
  const forwardStatus = useCallback(status => {
    const target = planRef.current?.fragment?.target
    statusHandlerRef.current?.({ ...status, appId, instanceId: mountId,
      requestId: target?.requestId, generation: target?.generation })
  }, [appId, mountId])
  const forwardDiagnostic = useCallback(diagnostic => {
    const target = planRef.current?.fragment?.target
    diagnosticHandlerRef.current?.({ ...diagnostic, appId, instanceId: mountId,
      requestId: target?.requestId, generation: target?.generation })
  }, [appId, mountId])
  const overlayRef = useRef(null)
  if (!overlayRef.current && typeof document !== 'undefined') {
    overlayRef.current = document.createElement('div')
    overlayRef.current.dataset.esmappOverlayInstance = mountId ?? 'workspace'
  }
  const overlayRoot = overlayRef.current
  const hostPort = hostNavigation ?? runtime.hostNavigation ?? EMPTY_HOST_NAVIGATION
  const hostLocation = useSyncExternalStore(
    hostPort.subscribe,
    hostPort.getSnapshot,
    hostPort.getServerSnapshot ?? hostPort.getSnapshot,
  )
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  useLayoutEffect(() => {
    const node = overlayRef.current
    if (!node) return undefined
    const parent = runtime.overlayHost ?? node.ownerDocument.body
    parent.append(node)
    return () => {
      node.remove()
    }
  }, [mountId])
  useLayoutEffect(() => {
    const node = overlayRef.current
    if (node && runtime.overlayHost && node.parentNode !== runtime.overlayHost) runtime.overlayHost.append(node)
  }, [runtime.overlayHost])
  if (!plan || !plan.fragment) {
    return renderStatus ? renderStatus({ phase: 'failed', appId, instanceId: mountId, code: 'NO_PLAN' }, () => {}) : null
  }
  const resolver = routeResolver ?? createESMAppRoute(base ?? '/')
  let expected
  try {
    expected = hostLocation && resolver({
      direction: 'host-to-child', location: hostLocation, mountPath: base ?? '/',
    })
  } catch {
    expected = null
  }
  const target = plan.fragment.target.address
  const matches = !expected || sameAddress(target, expected)
  const internalNavigation = hostPort.isInternalNavigation?.() ?? false
  if (hydrated && expected && !matches && !internalNavigation) {
    return renderPending ? renderPending({ location: hostLocation })
      : createElement('div', { 'data-esmapp-pending': '', role: 'status', 'aria-live': 'polite' }, 'Loading workspace…')
  }
  return createElement(FragmentMount, {
    plan, base: base ?? '/', copyHistoryState, navigation: navigation ?? runtime.navigation,
    transport: transport ?? runtime.transport, hostContext: runtime.context, overlayRoot,
    onStatus: forwardStatus,
    onDiagnostic: forwardDiagnostic,
    renderStatus,
  })
}

function sameAddress(left, right) {
  return left?.pathname === right?.pathname && left?.search === right?.search
    && (!left.hash || left.hash === right?.hash)
}

function acceptsPlan(next, current) {
  const nextTarget = next?.fragment?.target
  const currentTarget = current?.fragment?.target
  if (!nextTarget || !currentTarget) return Boolean(nextTarget)
  if (nextTarget.appId !== currentTarget.appId || nextTarget.instanceId !== currentTarget.instanceId) return true
  return nextTarget.generation > currentTarget.generation
    || (nextTarget.generation === currentTarget.generation && nextTarget.requestId >= currentTarget.requestId)
}

export { WorkspaceContext }
