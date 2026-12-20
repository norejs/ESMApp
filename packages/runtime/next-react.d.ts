import type { ReactElement, ReactNode } from 'react'
import type { MountPlan, NavigationPort } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
import type { ESMAppRouteResolver } from './route.js'
import type { WorkspaceDiagnostic, WorkspaceStatus } from './workspace-react.js'
export function NextESMApp(props: {
  plan?: MountPlan
  app?: string
  appId?: string
  instanceId?: string
  base: string
  navigation?: NavigationPort
  transport?: RequestTransport
  routeResolver?: ESMAppRouteResolver
  renderPending?(input: { location: { pathname: string; search: string; hash: string } }): ReactNode
  renderStatus?(status: WorkspaceStatus, retry: () => void): ReactNode
  onStatus?(status: WorkspaceStatus): void
  onDiagnostic?(diagnostic: WorkspaceDiagnostic): void
}): ReactElement
