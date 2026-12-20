import type { HTMLAttributes, ReactElement, ReactNode } from 'react'
import type { MountPlan, NavigationPort } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
import type { WorkspaceDiagnostic, WorkspaceProviderProps, WorkspaceStatus } from './workspace-react.js'
export function ESMAppProvider(props: WorkspaceProviderProps): ReactElement
export function ESMApp(props: {
  initial?: { kind: 'plan'; plan: MountPlan } | MountPlan
  plan?: MountPlan
  app?: string
  appId?: string
  instanceId?: string
  base?: string
  navigation?: NavigationPort
  transport?: RequestTransport
  renderStatus?(status: WorkspaceStatus, retry: () => void): ReactNode
  onStatus?(status: WorkspaceStatus): void
  onDiagnostic?(diagnostic: WorkspaceDiagnostic): void
}): ReactElement
export function ESMAppOverlayHost(props: HTMLAttributes<HTMLDivElement>): ReactElement
