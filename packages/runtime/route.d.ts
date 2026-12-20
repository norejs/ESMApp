import type { ChildAddress } from '@norejs/esmapp-contract'
export type ESMAppRouteDirection = 'host-to-child' | 'child-to-host'
export interface ESMAppRouteInput { direction: ESMAppRouteDirection; location: ChildAddress | URL; mountPath: string }
export type ESMAppRouteResolver = (input: ESMAppRouteInput) => ChildAddress
export function createESMAppRoute(mountPath: string): ESMAppRouteResolver
export const defaultESMAppRoute: ESMAppRouteResolver
