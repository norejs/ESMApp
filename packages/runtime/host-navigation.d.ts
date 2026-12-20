import type { HostNavigationPort } from '@norejs/esmapp-contract'
export function createHostNavigationPort(options: {
  getSnapshot(): import('@norejs/esmapp-contract').ChildAddress | URL
  getServerSnapshot?(): import('@norejs/esmapp-contract').ChildAddress | URL
  subscribe(listener: () => void): () => void
  isInternalNavigation?(): boolean
}): HostNavigationPort
