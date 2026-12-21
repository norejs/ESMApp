import type { PluginOption } from 'vite'
import type { AppHandler, ManifestV1, RenderMode } from '@norejs/esmapp-contract'
export interface AppConfig {
  appId: string
  appVersion?: string
  serverEntry: string
  clientEntry: string
  renderMode?: RenderMode
  clientPlugins?: PluginOption[]
  serverPlugins?: PluginOption[]
}
export function defineApp(config: AppConfig): AppConfig
export function defineESMApp(config: AppConfig): AppConfig
export function initApp(destination: string, options?: { template?: 'starter' | 'catalog'; appId?: string; renderMode?: 'hydrate' | 'replace'; force?: boolean }): Promise<string>
export function buildApp(directory?: string): Promise<ManifestV1>
export function checkApp(directory?: string): Promise<ManifestV1>
export function loadApp(directory?: string): Promise<{ manifest: ManifestV1; createHandler(options: { base: string }): AppHandler }>
