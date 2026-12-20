'use client'

import { createElement } from 'react'
import { WorkspaceOverlayHost, WorkspaceOutlet, WorkspaceProvider } from './workspace-react.js'

export function ESMAppProvider(props) {
  return createElement(WorkspaceProvider, props)
}

export function ESMApp({ initial, plan, app, appId, instanceId, base, navigation, hostNavigation,
  routeResolver, transport, renderPending, renderStatus, onStatus, onDiagnostic }) {
  return createElement(WorkspaceOutlet, {
    initial: initial ?? plan,
    appId: appId ?? app, instanceId, base, navigation, hostNavigation, routeResolver, transport,
    renderPending,
    renderStatus, onStatus, onDiagnostic,
  })
}

export { WorkspaceOverlayHost as ESMAppOverlayHost }
