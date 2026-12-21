import type { MountPlan, NavigationPort } from '@norejs/esmapp-contract'
export function createPathnameNavigation(base: string, browser?: Window, copyState?: (state: unknown) => object | null): NavigationPort & { sync(): void; dispose(): void }
export function validateActivationHandle(value: unknown): { ready: Promise<void>; dispose(): void }
export class ESMAppRequestError extends Error {
  code: 'ESMAPP_REQUEST_FAILED' | 'ESMAPP_RESPONSE_INVALID'
  url: string
  status?: number
  appId: string
  appVersion: string
  requestId: number
}
export type RequestTransport = (url: string, options: RequestInit) => Promise<Response>
export interface MountOptions {
  plan: MountPlan
  root: HTMLElement
  navigation: NavigationPort
  overlayRoot?: HTMLElement
  transport?: RequestTransport
  hostContext?: { getSnapshot(): unknown; subscribe(listener: () => void): () => void }
  onError?(error: unknown): void
  onStatus?(status: { phase: string; code?: string }): void
  onDiagnostic?(diagnostic: unknown): void
  timeoutMs?: number
}
export function mountFragment(options: MountOptions): { ready: Promise<void>; dispose(reason?: unknown): void }
export function bootFragment(options: Omit<MountOptions, 'navigation' | 'timeoutMs'> & { base: string; status: HTMLElement; navigation?: NavigationPort }): () => void
