import React from 'react'
import { activateESMAppRouter, activateESMAppRoutes } from '@norejs/esmapp/react-router'
import { OrderRoutes, routes } from './orders.jsx'

export const renderMode = import.meta.env.ESMAPP_RENDER_MODE
export function activate(context) {
  console.info('order-router:activate')
  return renderMode === 'replace'
    ? activateESMAppRouter(context, <OrderRoutes />)
    : activateESMAppRoutes(context, routes)
}
