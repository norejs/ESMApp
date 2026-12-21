export interface SandboxPolicy {
  window?: 'proxy'
  document?: 'proxy'
  globalThis?: 'proxy'
  fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  history?: History
  storagePrefix?: string
  sessionStoragePrefix?: string
  setTimeout?: typeof setTimeout
  clearTimeout?: typeof clearTimeout
}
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
export function esmappSandboxPlugin(options?: { include?: Array<string | RegExp | ((id: string) => boolean)>; exclude?: Array<string | RegExp | ((id: string) => boolean)>; globals?: readonly string[] }): { name: string; enforce: 'post'; transform(code: string, id: string): { code: string; map: unknown } | null }
export function createSandboxRuntime(options?: { rawGlobalThis?: typeof globalThis; rawWindow?: Window; rawDocument?: Document; policy?: SandboxPolicy; instanceId?: string }): SandboxRuntime
export function installSandboxRuntime(runtime: SandboxRuntime, target?: typeof globalThis): () => void
