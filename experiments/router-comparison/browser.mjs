import { activate } from 'comparison-engine'

const boot = JSON.parse(document.querySelector('#workspaces').textContent)
const probe = { requests: [], errors: [], seedReads: [], roots: {}, disposed: [], serverHTML: {} }
window.probe = probe

function readHostAddress() {
  return location.pathname.slice(boot.base.length) + location.search + location.hash
}

for (const snapshot of boot.instances) {
  const { id } = snapshot
  const root = document.getElementById(id)
  const original = root.firstElementChild
  probe.serverHTML[id] = root.innerHTML
  const lifetime = new AbortController()
  let mounted
  let current = snapshot.address
  const apiURL = productId => '/api/' + id + '/' + encodeURIComponent(productId)
  const api = {
    options: {
      identifierPrefix: id,
      onRecoverableError(error) { probe.errors.push(error.message) },
    },
    read(productId, signal) {
      probe.requests.push(['GET', id, productId])
      return fetch(apiURL(productId), { signal: AbortSignal.any([signal, lifetime.signal]) })
        .then(response => response.json())
    },
    countInitialLoader() { probe.seedReads.push(id) },
    host: {
      ready() {
        root.dataset.ready = 'true'
        root.dataset.reused = String(root.firstElementChild === original)
      },
      href: address => boot.base + address,
      navigate(address) {
        if (id !== 'left') return
        history.pushState(null, '', boot.base + address)
        applyHostAddress()
      },
      async save(productId, stock) {
        probe.requests.push(['PUT', id, productId])
        const response = await fetch(apiURL(productId), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stock: Number(stock) }),
          signal: lifetime.signal,
        })
        if (response.ok) await mounted.reload()
      },
    },
  }
  function applyHostAddress() {
    const next = readHostAddress()
    if (next === current) return
    const onlyHashChanged = current.split('#')[0] === next.split('#')[0]
    current = next
    if (!onlyHashChanged) mounted.apply(next)
  }
  mounted = await activate(root, snapshot, api)
  if (id === 'left') window.addEventListener('popstate', applyHostAddress)
  probe.roots[id] = {
    dispose() {
      lifetime.abort()
      if (id === 'left') window.removeEventListener('popstate', applyHostAddress)
      mounted.dispose()
      probe.disposed.push(id)
    },
  }
}
