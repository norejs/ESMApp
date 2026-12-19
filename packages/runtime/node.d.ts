import type { Server } from 'node:http'
import type { AppHandler } from '@norejs/esmapp-contract'
export function listen(handler: AppHandler, options: { port: number; origin?: string; hostname?: string; onError?(error: unknown): void }): Promise<Server>
export function appServerOptions(args?: string[]): { port: number; hostname: string; base: URL }
export function startApp(createHandler: (options: { base: string }) => AppHandler, args?: string[]): Promise<Server>
