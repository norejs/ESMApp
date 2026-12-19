import { bootFragment } from '@norejs/esmapp/client'

const boot = document.getElementById('esmapp-plan')
if (boot) {
  const config = JSON.parse(boot.textContent)
  bootFragment({
    ...config,
    root: document.getElementById('workspace'),
    overlayRoot: document.getElementById('overlays'),
    status: document.getElementById('workspace-error'),
    transport(url, options) {
      const api = new URL(config.plan.browser.apiBase)
      const resource = new URL(url)
      return fetch('/catalog-data/' + resource.pathname.slice(api.pathname.length) + resource.search, options)
    },
    onError(error) { console.error(error) },
  })
}
