import type { ReactElement, ReactNode } from 'react'
import type { MountPlan } from '@norejs/esmapp-contract'
import type { RequestTransport } from './client.js'
import type { JSONValue } from '@norejs/esmapp-contract'
export function WorkspaceAppProvider(props: { context?: { hostContext?: JSONValue; getHostContext?(): JSONValue; overlayRoot?: HTMLElement; subscribeHostContext?(listener: () => void): () => void }; hostContext?: JSONValue; overlayRoot?: HTMLElement; children?: ReactNode }): ReactElement
export function useAppHostContext<T extends JSONValue = JSONValue>(): T | null
export const useESMAppHostData: typeof useAppHostContext
export function useAppOverlay(): HTMLElement | null
export const useESMAppOverlay: typeof useAppOverlay
export function useAppNavigation(): { navigate(to: import('@norejs/esmapp-contract').ChildAddress, options?: { replace?: boolean; state?: unknown }): void; href(to: import('@norejs/esmapp-contract').ChildAddress): string; location: Pick<import('@norejs/esmapp-contract').NavigationPort, 'getSnapshot' | 'subscribe' | 'getEntry'> } | null
export const useESMAppNavigation: typeof useAppNavigation
export function WorkspacePortal(props: { children?: ReactNode }): ReactElement
export function createESMAppActivation(context: import('@norejs/esmapp-contract').ActivationContext, options: {
  render(input: { context: import('@norejs/esmapp-contract').ActivationContext; root: HTMLElement; hydrate: boolean }): { unmount?(): void } | void
  ready?: void | PromiseLike<void>
  dispose?(root: { unmount?(): void } | void, error?: unknown): void
}): { ready: Promise<void>; dispose(): void }
export function FragmentMount(props: { plan: MountPlan; base: string; navigation?: import('@norejs/esmapp-contract').NavigationPort; transport?: RequestTransport; hostContext?: { getSnapshot(): unknown; subscribe(listener: () => void): () => void }; overlayRoot?: HTMLElement; activationReady?: boolean; onStatus?(status: { phase: string; code?: string }): void; onDiagnostic?(diagnostic: unknown): void; renderStatus?(status: unknown, retry: () => void): ReactNode }): ReactElement
