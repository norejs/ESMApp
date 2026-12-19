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
}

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
  browser: BrowserResources
}

export interface RenderInput {
  target: Target
  principal: Readonly<{ subjectId: string; claims: Record<string, JSONValue> }>
  identifierPrefix: string
  assetBase: string
  signal: AbortSignal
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
  identifierPrefix: string
  signal: AbortSignal
  location: Pick<NavigationPort, 'getSnapshot' | 'subscribe'>
  navigate(to: ChildAddress, options?: { replace?: boolean }): void
  href(to: ChildAddress): string
  asset(path: string): string
  request(path: string, options?: RequestInit): Promise<Response>
  reportError(error: unknown): void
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
  commit(target: ChildAddress, options: { replace: boolean }): void
  href(target: ChildAddress): string
}
