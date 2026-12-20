import type { ReactElement, ReactNode } from 'react'
import type { MountPlan } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
import type { JSONValue } from '@norejs/esmapp-contract'
export function WorkspaceAppProvider(props: { context?: { hostContext?: JSONValue; getHostContext?(): JSONValue; overlayRoot?: HTMLElement; subscribeHostContext?(listener: () => void): () => void }; hostContext?: JSONValue; overlayRoot?: HTMLElement; children?: ReactNode }): ReactElement
export function useAppHostContext<T extends JSONValue = JSONValue>(): T | null
export function useAppOverlay(): HTMLElement | null
export function WorkspacePortal(props: { children?: ReactNode }): ReactElement
export function FragmentMount(props: { plan: MountPlan; base: string; navigation?: import('@norejs/esmapp-contract').NavigationPort; transport?: RequestTransport; hostContext?: { getSnapshot(): unknown; subscribe(listener: () => void): () => void }; overlayRoot?: HTMLElement; activationReady?: boolean; onStatus?(status: { phase: string; code?: string }): void; onDiagnostic?(diagnostic: unknown): void; renderStatus?(status: unknown, retry: () => void): ReactNode }): ReactElement
