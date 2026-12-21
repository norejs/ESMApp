export interface SandboxPolicy {
  window?: 'proxy' | WindowHookPolicy
  document?: 'proxy' | DocumentHookPolicy
  globalThis?: 'proxy'
  fetch?: ((input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) | FetchHookPolicy
  history?: History | HistoryHookPolicy
  storage?: StorageHookPolicy
  storagePrefix?: string
  sessionStoragePrefix?: string
  setTimeout?: typeof setTimeout
  clearTimeout?: typeof clearTimeout
}
export interface SandboxHookContext { appId: string; instanceId: string; root?: HTMLElement; overlayRoot?: HTMLElement; rawGlobalThis: typeof globalThis; rawWindow: Window; rawDocument: Document }
export interface SandboxGetHook { get(input: { key: PropertyKey; value: unknown; next(): unknown; context: SandboxHookContext }): unknown }
export interface SandboxSetHook { set(input: { key: PropertyKey; value: unknown; previous: unknown; next(): boolean; context: SandboxHookContext }): boolean }
export type WindowHookPolicy = SandboxGetHook & Partial<SandboxSetHook>
export type DocumentHookPolicy = SandboxGetHook & Partial<SandboxSetHook>
export interface HistoryHookPolicy { push?(input: { state: unknown; title: string; url?: string | URL | null; next(): void; context: SandboxHookContext }): void; replace?(input: { state: unknown; title: string; url?: string | URL | null; next(): void; context: SandboxHookContext }): void }
export interface FetchHookPolicy { handle(input: { input: RequestInfo | URL; init?: RequestInit; next(input?: RequestInfo | URL, init?: RequestInit): Promise<Response>; context: SandboxHookContext }): Promise<Response> }
export interface StorageHookPolicy { namespace?(input: { kind: 'local' | 'session'; context: SandboxHookContext }): string | undefined }
export interface SandboxRuntime {
  readonly instanceId: string
  readonly rawGlobalThis: typeof globalThis
  readonly rawWindow: Window
  readonly rawDocument: Document
  getWindow(rawWindow?: Window): Window
  getDocument(rawDocument?: Document): Document
  getGlobalThis(rawGlobalThis?: typeof globalThis): typeof globalThis
  getFetch(rawWindow?: Window): typeof fetch
  getStorage(rawWindow?: Window): Storage
  getSessionStorage(rawWindow?: Window): Storage
  getHistory(rawWindow?: Window): History
  getSetTimeout(rawWindow?: Window): typeof setTimeout
  getClearTimeout(rawWindow?: Window): typeof clearTimeout
}
export function rewriteSandboxGlobals(source: string, options?: { id?: string; globals?: readonly string[] }): { code: string; map: unknown; changed: boolean }
export function esmappSandboxPlugin(options?: { include?: Array<string | RegExp | ((id: string) => boolean)>; exclude?: Array<string | RegExp | ((id: string) => boolean)>; globals?: readonly string[] }): { name: string; enforce: 'post'; transform(code: string, id: string, options?: { ssr?: boolean }): { code: string; map: unknown } | null }
export function createSandboxRuntime(options?: { rawGlobalThis?: typeof globalThis; rawWindow?: Window; rawDocument?: Document; policy?: SandboxPolicy; appId?: string; instanceId?: string; root?: HTMLElement; overlayRoot?: HTMLElement }): SandboxRuntime
export function installSandboxRuntime(runtime: SandboxRuntime, target?: typeof globalThis): () => void
