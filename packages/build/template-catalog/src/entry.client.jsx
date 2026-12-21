import { activateESMAppRoutes } from '@norejs/esmapp/react-router'
import { bootFragment } from '@norejs/esmapp/client'
import { routes } from './routes.jsx'
import './workspace.css'

export const renderMode = import.meta.env.ESMAPP_RENDER_MODE

export function activate(context) {
  return activateESMAppRoutes(context, routes({
    assetBase: new URL(/* @vite-ignore */ '.', import.meta.url).href,
    async read(id, signal) {
      const response = await context.request(id ? 'products/' + encodeURIComponent(id) : 'products', { signal })
      if (!response.ok) throw response
      return response.json()
    },
    async save(id, stock, signal) {
      const response = await context.request('products/' + encodeURIComponent(id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stock }), signal,
      })
      if ([403, 422].includes(response.status)) return response.json()
      if (!response.ok) throw response
      return response.json()
    },
  }))
}

export function preview(config) {
  bootFragment({
    ...config, root: document.getElementById('workspace'), status: document.getElementById('error'),
    overlayRoot: document.getElementById('overlays'),
  })
}
