'use client'

import { createElement, useEffect, useRef, useState } from 'react'
import { bootFragment } from './client.js'

// The opaque HTML belongs to the child after activation. Keep this as a
// separate component from loading status so React does not rewrite child DOM.
function Workspace({ plan, workspaceRef }) {
  const initial = useRef({ __html: plan.fragment.html })
  return createElement('div', {
    ref: workspaceRef, 'data-esmapp-instance': plan.fragment.target.instanceId,
    dangerouslySetInnerHTML: initial.current,
    suppressHydrationWarning: true,
  })
}

function Instance({ plan, base, transport }) {
  const root = useRef(null)
  const overlays = useRef(null)
  const status = useRef(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const workspace = root.current
    const html = plan.fragment.html
    status.current.hidden = true
    const dispose = bootFragment({ plan, base, root: workspace, status: status.current, overlayRoot: overlays.current, transport })
    return () => {
      dispose()
      // React Strict Mode may immediately run setup again using this node.
      workspace.innerHTML = html
    }
  }, [plan, base, transport, attempt])
  return createElement('section', null,
    createElement(Workspace, { workspaceRef: root, plan }),
    createElement('div', { ref: overlays }),
    createElement('p', { ref: status, hidden: true, role: 'alert' },
      'The workspace could not start. ',
      createElement('button', { type: 'button', onClick: () => retry(value => value + 1) }, 'Retry activation'),
      ' ', createElement('a', { href: '' }, 'Reload workspace')),
  )
}

export function FragmentMount(props) {
  const { target, appVersion } = props.plan.fragment
  const key = JSON.stringify([target, appVersion, props.plan.browser.entry])
  return createElement(Instance, { ...props, key })
}
