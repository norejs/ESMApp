import { renderESMAppRoutes } from '@norejs/esmapp/react-router/server'
import { routes } from './orders.jsx'

export function authorize() {
  return { subjectId: 'test', claims: {} }
}

export function render(context) {
  return renderESMAppRoutes(context, routes)
}
