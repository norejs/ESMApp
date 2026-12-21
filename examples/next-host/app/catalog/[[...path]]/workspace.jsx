'use client'
import { useMemo, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { ESMAppOverlayHost, ESMAppProvider } from '@norejs/esmapp/esmapp-react'
import { NextESMApp } from '@norejs/esmapp/next-react'

export default function Workspace({ plan, base }) {
  const pathname = usePathname()
  const search = useSearchParams()
  const [theme, setTheme] = useState('light')
  const context = useMemo(() => ({ locale: 'en', theme }), [theme])
  return <ESMAppProvider
    context={context}
    transport={transport}
    onStatus={status => console.info('[ESMApp workspace]', status)}
    onDiagnostic={diagnostic => console.error('[ESMApp workspace diagnostic]', diagnostic)}
  >
    <div className={'workspace-theme workspace-theme-' + theme}>
      <div className="workspace-toolbar" data-host-path={pathname} data-host-query={search.toString()}>
        <span>Catalog workspace</span>
        <button type="button" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}>Toggle theme</button>
      </div>
      <ESMAppOverlayHost />
      <NextESMApp plan={plan} app="catalog" base={base} />
    </div>
  </ESMAppProvider>
}

function transport(url, options) {
  const { pathname, search } = new URL(url)
  const endpoint = pathname.match(/\/api\/(products(?:\/[0-9]+)?)$/)?.[1]
  if (!endpoint) throw new TypeError('Unsupported catalog API path')
  return fetch('/catalog-data/' + endpoint + search, options)
}
