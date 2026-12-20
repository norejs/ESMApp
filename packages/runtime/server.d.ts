import type { ChildAddress, MountPlan, RenderOutcome } from '@norejs/esmapp-contract'
export interface Registration {
  appId: string
  base: string
  appBase: string
  authorize(request: Request): boolean | Promise<boolean>
  context?(request: Request): import('@norejs/esmapp-contract').JSONValue | undefined | Promise<import('@norejs/esmapp-contract').JSONValue | undefined>
  headers?(request: Request): HeadersInit | Promise<HeadersInit>
  transport?(request: Request): Response | Promise<Response>
  timeoutMs?: number
  route?(input: { direction: 'host-to-child' | 'child-to-host'; location: ChildAddress | URL; mountPath: string }): ChildAddress
}
export class ESMAppError extends Error {
  code: 'not-found' | 'denied' | 'upstream' | 'protocol' | 'timeout' | 'aborted'
  constructor(code: ESMAppError['code'], cause?: unknown)
}
export function childAddress(url: string | URL, base: string): ChildAddress | null
export function createRegistry(): {
  register(registration: Registration): Readonly<Registration>
  match(url: string | URL): Readonly<Registration> | null
}
export function prepareFragment(options: {
  app: Readonly<Registration>; request: Request; instanceId?: string; generation?: number; requestId?: number; targetAddress?: ChildAddress
}): Promise<{ kind: 'plan'; plan: MountPlan } | Exclude<RenderOutcome, {kind: 'rendered'}>>
export function prepareESMApp(options: {
  app: Readonly<Registration>; request: Request; instanceId?: string; generation?: number; requestId?: number; route?: (input: { direction: 'host-to-child' | 'child-to-host'; location: ChildAddress | URL; mountPath: string }) => ChildAddress
}): ReturnType<typeof prepareFragment>
export function escapeJSON(value: unknown): string
