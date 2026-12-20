'use client'
import { useMemo, useState } from 'react'
import { WorkspaceOverlayHost, WorkspaceProvider } from '@norejs/esmapp/workspace-react'
import { WorkspaceOutlet } from '@norejs/esmapp/workspace-react'

export default function Workspace({ plan, base }) {
  const [theme, setTheme] = useState('light')
  const context = useMemo(() => ({ locale: 'en', theme }), [theme])
  return <WorkspaceProvider
    context={context}
    transport={transport}
    onStatus={status => console.info('[ESMApp workspace]', status)}
    onDiagnostic={diagnostic => console.error('[ESMApp workspace diagnostic]', diagnostic)}
  >
    <div className={'workspace-theme workspace-theme-' + theme}>
      <div className="workspace-toolbar">
        <span>Catalog workspace</span>
        <button type="button" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}>Toggle theme</button>
      </div>
      <WorkspaceOverlayHost />
      <WorkspaceOutlet initial={plan} base={base} />
    </div>
  </WorkspaceProvider>
}

function transport(url, options) {
  const { pathname, search } = new URL(url)
  const endpoint = pathname.match(/\/api\/(products(?:\/[0-9]+)?)$/)?.[1]
  if (!endpoint) throw new TypeError('Unsupported catalog API path')
  return fetch('/catalog-data/' + endpoint + search, options)
}
