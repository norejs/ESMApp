import { activateESMAppRoutes } from '@norejs/esmapp/react-router'
import { bootFragment } from '@norejs/esmapp/client'
import { routes } from './routes.jsx'
import './app.css'

export const renderMode = import.meta.env.ESMAPP_RENDER_MODE

export function activate(context) {
  return activateESMAppRoutes(context, routes({
    read: (id, signal) => context.requestJSON(id ? 'records/' + encodeURIComponent(id) : 'records', { signal }),
  }))
}

export function preview(config) {
  bootFragment({
    ...config, root: document.getElementById('workspace'), status: document.getElementById('error'),
    overlayRoot: document.getElementById('overlays'),
  })
}
