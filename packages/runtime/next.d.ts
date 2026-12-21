import type { ChildAddress, MountPlan, RenderOutcome } from '@norejs/esmapp-contract'
import type { Registration } from './server.js'
export function getNextESMAppAddress(request: Pick<Request, 'url'>): string
export function createNextESMAppRequest(options: {
  headers: Headers | (() => Headers | Promise<Headers>)
  origin: string
  addressHeader?: string
}): Promise<Request>
export function prepareNextESMApp(options: {
  app: Readonly<Registration>
  request?: Request
  headers?: Headers | (() => Headers | Promise<Headers>)
  origin?: string
  addressHeader?: string
  instanceId?: string
  generation?: number
  requestId?: number
  route?: (input: { direction: 'host-to-child' | 'child-to-host'; location: ChildAddress | URL; mountPath: string }) => ChildAddress
}): Promise<{ kind: 'plan'; plan: MountPlan } | Exclude<RenderOutcome, { kind: 'rendered' }>>
