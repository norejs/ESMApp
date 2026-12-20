import type { JSONValue } from '@norejs/esmapp-contract'
export interface WorkspaceStore<T extends JSONValue = JSONValue> {
  getSnapshot(): T
  getServerSnapshot(): T
  subscribe(listener: () => void): () => void
  replace(value: T): void
  dispose(): void
}
export function createWorkspaceStore<T extends JSONValue = Record<string, JSONValue>>(initial?: T): WorkspaceStore<T>
export function asWorkspaceStore<T extends JSONValue = Record<string, JSONValue>>(value?: T | WorkspaceStore<T>): WorkspaceStore<T>
