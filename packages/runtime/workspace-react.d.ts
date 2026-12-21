import type { HTMLAttributes, ReactElement, ReactNode } from 'react'
import type { HostNavigationPort, MountPlan, NavigationPort, JSONValue } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
import type { WorkspaceStore } from './workspace.js'
import type { ESMAppRouteResolver } from './route.js'
export type WorkspacePhase = 'loading' | 'ready' | 'failed' | 'disposed'
export interface WorkspaceStatus { phase: WorkspacePhase; appId?: string; instanceId?: string; code?: string }
export interface WorkspaceDiagnostic extends WorkspaceStatus { stage: string; code?: string; recoverable: boolean; retry: 'same-plan' | 'refetch' | 'reload' | 'none'; requestId?: number; generation?: number; resource?: string; cause?: unknown }
export interface WorkspaceProviderProps { children?: ReactNode; context?: JSONValue | WorkspaceStore; navigation?: NavigationPort; hostNavigation?: HostNavigationPort; transport?: RequestTransport; onStatus?(status: WorkspaceStatus): void; onDiagnostic?(diagnostic: WorkspaceDiagnostic): void }
export function WorkspaceProvider(props: WorkspaceProviderProps): ReactElement
export function useWorkspaceRuntime(): { context: WorkspaceStore; navigation?: NavigationPort; hostNavigation?: HostNavigationPort; transport: RequestTransport; overlayHost: HTMLElement | null }
export function useHostContext<T extends JSONValue = JSONValue>(): T
export function useWorkspaceOverlay(): HTMLElement | null
export function WorkspaceOverlayHost(props: HTMLAttributes<HTMLDivElement>): ReactElement
export function WorkspaceOutlet(props: { initial: { kind: 'plan'; plan: MountPlan } | MountPlan; appId?: string; instanceId?: string; base?: string; navigation?: NavigationPort; hostNavigation?: HostNavigationPort; routeResolver?: ESMAppRouteResolver; transport?: RequestTransport; renderPending?(input: { location: import('@norejs/esmapp-contract').ChildAddress }): ReactNode; renderStatus?(status: WorkspaceStatus, retry: () => void): ReactNode; onStatus?(status: WorkspaceStatus): void; onDiagnostic?(diagnostic: WorkspaceDiagnostic): void }): ReactElement | null
