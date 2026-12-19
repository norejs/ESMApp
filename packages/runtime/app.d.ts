import type { AppHandler, ManifestV1, RenderInput, RenderOutcome } from '@norejs/esmapp-contract'
export interface AppOptions {
  manifest: ManifestV1
  base: string | URL
  readAsset(path: string): Promise<BodyInit | null>
  render(input: RenderInput): RenderOutcome | Promise<RenderOutcome>
  authorize(request: Request, operation: 'fragment' | 'api'): RenderInput['principal'] | null | Response | Promise<RenderInput['principal'] | null | Response>
  api?(input: { request: Request; path: string; principal: RenderInput['principal'] }): Response | Promise<Response>
  standalone?(input: { request: Request; base: URL; fragment(request: Request, url: URL): Promise<Response> }): Response | Promise<Response>
}
export function checkManifest(manifest: unknown): Set<string>
export function createApp(options: AppOptions): AppHandler
