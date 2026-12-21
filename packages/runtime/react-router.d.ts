import type { ReactElement, ReactNode } from 'react'
import type { RouteObject } from 'react-router'
import type { ActivationContext, BrowserEntryV1, RenderInput } from '@norejs/esmapp-contract'

type Handle = ReturnType<BrowserEntryV1['activate']>
export function ESMAppRouter(props: { context: ActivationContext | RenderInput; children?: ReactNode }): ReactElement
export function activateESMAppRouter(context: ActivationContext, children: ReactNode): Handle
export function activateESMAppRoutes(context: ActivationContext, routes: RouteObject[]): Handle
