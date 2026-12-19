'use client'
import { FragmentMount } from '@norejs/esmapp/react'

export default function Workspace({ plan, base }) {
  return <FragmentMount plan={plan} base={base} transport={transport}/>
}

function transport(url, options) {
  const { pathname, search } = new URL(url)
  const endpoint = pathname.match(/\/api\/(products(?:\/[0-9]+)?)$/)?.[1]
  if (!endpoint) throw new TypeError('Unsupported catalog API path')
  return fetch('/catalog-data/' + endpoint + search, options)
}
