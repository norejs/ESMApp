export type JSONValue =
  | null
  | boolean
  | number
  | string
  | JSONValue[]
  | { [key: string]: JSONValue }

export interface ChildAddress {
  pathname: string
  search: string
  hash: string
}

export interface ManifestV1 {
  protocolMajor: 1
  appId: string
  appVersion: string
  serverEntry: string
  clientEntry: string
  styles: string[]
  assets: string[]
  renderMode?: RenderMode
}

export type RenderMode = 'hydrate' | 'replace'

export interface Target {
  appId: string
  instanceId: string
  generation: number
  requestId: number
  address: ChildAddress
}

export interface FragmentRequestV1 {
  protocolMajor: 1
  target: Target
}

export interface BrowserResources {
  entry: string
  styles: string[]
  assetBase: string
  apiBase: string
}

export interface FragmentV1 {
  protocolMajor: 1
  target: Target
  appVersion: string
  html: string
  snapshot: JSONValue
  hostContext?: JSONValue
  browser: BrowserResources
  renderMode?: RenderMode
}

export interface RenderInput {
  target: Target
  principal: Readonly<{ subjectId: string; claims: Record<string, JSONValue> }>
  identifierPrefix: string
  assetBase: string
  href(address: ChildAddress): string
  signal: AbortSignal
  hostContext?: JSONValue
}

export type RenderOutcome =
  | { kind: 'rendered'; html: string; snapshot: JSONValue }
  | { kind: 'not-found' }
  | { kind: 'redirect'; to: ChildAddress; replace: boolean }

export interface RendererV1 {
  render(input: RenderInput): Promise<RenderOutcome>
}

export interface ActivationContext {
  target: Target
  root: HTMLElement
  overlayRoot?: HTMLElement
  snapshot: JSONValue
  hostContext: JSONValue
  getHostContext(): JSONValue
  subscribeHostContext(listener: () => void): () => void
  identifierPrefix: string
  signal: AbortSignal
  location: Pick<NavigationPort, 'getSnapshot' | 'subscribe' | 'getEntry'>
  go?(delta: number): void
  navigate(to: ChildAddress, options?: { replace?: boolean; state?: unknown }): void
  href(to: ChildAddress): string
  asset(path: string): string
  request(path: string, options?: RequestInit): Promise<Response>
  requestJSON<T = JSONValue>(path: string, options?: RequestInit): Promise<T>
  renderMode: RenderMode
  reportError(error: unknown, options?: { stage?: 'hydration' | 'activation'; recoverable?: boolean; retry?: 'same-plan' | 'refetch' | 'reload' | 'none' }): void
}

export interface BrowserEntryV1 {
  activate(context: ActivationContext): {
    ready: Promise<void>
    dispose(): void
  }
}

export type RenderResult =
  | { kind: 'fragment'; fragment: FragmentV1 }
  | Extract<RenderOutcome, { kind: 'not-found' | 'redirect' }>

export interface AppHandler {
  fetch(request: Request): Response | Promise<Response>
}

export interface NavigationPort {
  getSnapshot(): ChildAddress
  subscribe(listener: () => void): () => void
  getEntry?(): { action: 'POP' | 'PUSH' | 'REPLACE'; key: string; state: unknown }
  go?(delta: number): void
  commit(target: ChildAddress, options: { replace: boolean; state?: unknown }): void
  href(target: ChildAddress): string
}

/** A host router location stream used to reject a stale SSR plan. */
export interface HostNavigationPort {
  getSnapshot(): ChildAddress
  getServerSnapshot?(): ChildAddress
  subscribe(listener: () => void): () => void
  isInternalNavigation?(): boolean
}

export interface MountPlan {
  fragment: FragmentV1
  identifierPrefix: string
  browser: BrowserResources
}

export const protocolMajor: 1
export const assetPrefix: '_esmapp/assets/'
export const fragmentPath: '_esmapp/fragment'
export function validId(value: unknown): value is string
export function validPath(path: unknown, absolute?: boolean): path is string
export function validAddress(value: unknown): value is ChildAddress
export function parseAddress(value: string): ChildAddress
export function validTarget(target: unknown): target is Target
export function sameTarget(left: unknown, right: unknown): boolean
export function readFragmentRequest(query: URLSearchParams): Target
export function fragmentQuery(target: Target): URLSearchParams
export function mountPath(value: unknown): string
export function mountHref(base: string, address: ChildAddress): string
export function appBaseURL(value: string | URL): URL
export function resolveAppPath(base: string | URL, prefix: string, path: string): string
export function validateFragment(fragment: unknown, expected: Target, base: string | URL): MountPlan
