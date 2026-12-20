import type { HTMLAttributes, ReactElement, ReactNode } from 'react'
import type { HostNavigationPort, MountPlan, NavigationPort } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
import type { WorkspaceDiagnostic, WorkspaceProviderProps, WorkspaceStatus } from './workspace-react.js'
import type { ESMAppRouteResolver } from './route.js'
export function ESMAppProvider(props: WorkspaceProviderProps): ReactElement
export function ESMApp(props: {
  initial?: { kind: 'plan'; plan: MountPlan } | MountPlan
  plan?: MountPlan
  app?: string
  appId?: string
  instanceId?: string
  base?: string
  navigation?: NavigationPort
  hostNavigation?: HostNavigationPort
  routeResolver?: ESMAppRouteResolver
  transport?: RequestTransport
  renderPending?(input: { location: import('@norejs/esmapp-contract').ChildAddress }): ReactNode
  renderStatus?(status: WorkspaceStatus, retry: () => void): ReactNode
  onStatus?(status: WorkspaceStatus): void
  onDiagnostic?(diagnostic: WorkspaceDiagnostic): void
}): ReactElement
export function ESMAppOverlayHost(props: HTMLAttributes<HTMLDivElement>): ReactElement
