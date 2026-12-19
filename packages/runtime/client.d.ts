import type { MountPlan, NavigationPort } from '@norejs/esmapp-contract'
export function createPathnameNavigation(base: string, browser?: Window): NavigationPort & { dispose(): void }
export type RequestTransport = (url: string, options: RequestInit) => Promise<Response>
export interface MountOptions {
  plan: MountPlan
  root: HTMLElement
  navigation: NavigationPort
  overlayRoot?: HTMLElement
  transport?: RequestTransport
  onError?(error: unknown): void
  timeoutMs?: number
}
export function mountFragment(options: MountOptions): { ready: Promise<void>; dispose(reason?: unknown): void }
export function bootFragment(options: Omit<MountOptions, 'navigation' | 'timeoutMs'> & { base: string; status: HTMLElement }): () => void
