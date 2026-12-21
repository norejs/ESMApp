import type { RouteObject } from 'react-router'
import type { RenderInput, RenderOutcome } from '@norejs/esmapp-contract'

export function renderESMAppRoutes(context: RenderInput, routes: RouteObject[]): Promise<RenderOutcome>
