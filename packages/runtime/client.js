import { mountHref, parseAddress, validPath } from '@norejs/esmapp-contract'

const mounted = new WeakMap()

export function createPathnameNavigation(base, browser = window, copyState = state => state) {
  const listeners = new Set()
  const read = () => {
    const { pathname, search, hash } = browser.location
    if (base === '/') return parseAddress(pathname + search + hash)
    if (pathname !== base && !pathname.startsWith(base + '/')) return null
    return parseAddress((pathname.slice(base.length) || '/') + search + hash)
  }
  let current = read()
  if (!current) throw new TypeError('Current URL is outside the mount path')
  let currentHref = mountHref(base, current)
  function entryFor(href, action) {
    const marker = browser.history.state?.__esmappEntry
    return marker?.base === base && marker.href === href
      ? { action, key: marker.key, state: marker.state }
      : { action, key: 'default', state: null }
  }
  let entry = entryFor(currentHref, 'POP')
  const publish = (action = 'POP') => {
    const next = read()
    if (!next) return
    const href = mountHref(base, next)
    const nextEntry = entryFor(href, action)
    if (href === currentHref && entry.key === nextEntry.key) return
    entry = nextEntry
    current = next
    currentHref = href
    for (const listener of listeners) listener()
  }
  const replay = () => publish()
  browser.addEventListener('popstate', replay)
  browser.addEventListener('hashchange', replay)
  return {
    getSnapshot: () => current,
    href: address => mountHref(base, address),
    getEntry: () => entry,
    sync: replay,
    go(delta) { browser.history.go(delta) },
    commit(address, { replace, state = null }) {
      const href = mountHref(base, address)
      if (href === currentHref && state === null && entry.state === null) return
      const history = browser.history
      // Preserve the host router's metadata. Mark both ends of a child push
      // so Back still identifies the original list after a detail reload.
      const marked = (url, item) => ({
        ...copyState(history.state), __esmappNavigation: true,
        __esmappEntry: { base, href: url, key: item.key, state: item.state },
      })
      if (!replace && history.state?.__esmappEntry?.href !== currentHref) {
        history.replaceState(marked(currentHref, entry), '')
      }
      const next = marked(href, { key: Math.random().toString(36).slice(2), state })
      if (replace) history.replaceState(next, '', href)
      else history.pushState(next, '', href)
      publish(replace ? 'REPLACE' : 'PUSH')
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispose() {
      browser.removeEventListener('popstate', replay)
      browser.removeEventListener('hashchange', replay)
      listeners.clear()
    },
  }
}

function resourceURL(base, path, queryAllowed) {
  if (typeof path !== 'string' || path.includes('#')) throw new TypeError('Expected a scoped resource path')
  const name = path.split('?')[0]
  if (!validPath(name) || (!queryAllowed && path !== name)) throw new TypeError('Expected a scoped resource path')
  const url = new URL(path, base)
  if (!url.href.startsWith(base)) throw new TypeError('Resource outside application scope')
  return url.href
}

function stylesheet(document, href, instanceId, signal) {
  const existing = [...document.querySelectorAll('link[data-esmapp-style]')].find(link => {
    return link.dataset.esmappStyle === instanceId && link.href === href && link.rel === 'stylesheet'
  })
  const link = existing ?? document.createElement('link')
  const ready = new Promise((resolve, reject) => {
    if (link.sheet) {
      resolve()
      return
    }
    function cleanup() {
      link.removeEventListener('load', load)
      link.removeEventListener('error', error)
      signal.removeEventListener('abort', abort)
    }
    function load() { cleanup(); resolve() }
    function error() { cleanup(); reject(new Error('ESMApp stylesheet failed to load')) }
    function abort() { cleanup(); reject(signal.reason) }
    link.addEventListener('load', load, { once: true })
    link.addEventListener('error', error, { once: true })
    signal.addEventListener('abort', abort, { once: true })
    if (!existing) {
      link.rel = 'stylesheet'
      link.crossOrigin = 'anonymous'
      link.href = href
      link.dataset.esmappStyle = instanceId
      document.head.append(link)
    }
  })
  return { ready, dispose: () => { if (!existing) link.remove() } }
}

function interruptible(promise, signal) {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

function withStage(error, stage) {
  if (error && (typeof error === 'object' || typeof error === 'function')) {
    try { error.esmappStage = stage; return error } catch { /* use a wrapper below */ }
  }
  const wrapped = new Error(String(error), { cause: error })
  wrapped.esmappStage = stage
  return wrapped
}

export function validateActivationHandle(value) {
  const invalid = !value || typeof value !== 'object' || typeof value.then === 'function'
    || typeof value.dispose !== 'function' || typeof value.ready?.then !== 'function'
  if (invalid) {
    const error = new TypeError('activate() must synchronously return { ready, dispose }')
    error.code = 'ESMAPP_ACTIVATION_INVALID'
    error.esmappStage = 'activation'
    throw error
  }
  return value
}

export class ESMAppRequestError extends Error {
  constructor(code, message, { url, status, appId, appVersion, requestId }) {
    super(message)
    this.name = 'ESMAppRequestError'
    this.code = code
    this.url = url
    this.status = status
    this.appId = appId
    this.appVersion = appVersion
    this.requestId = requestId
  }
}

export function mountFragment({
  plan, root, overlayRoot, navigation, transport = fetch, hostContext, onStatus, onDiagnostic,
  onError = console.error, timeoutMs = 10_000,
}) {
  const { fragment, browser, identifierPrefix } = plan
  if (root.dataset.esmappInstance !== fragment.target.instanceId || !root.isConnected
    || (overlayRoot && (overlayRoot === root || overlayRoot.ownerDocument !== root.ownerDocument))
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1) throw new TypeError('Invalid ESMApp workspace')
  if (mounted.has(root)) throw new TypeError('ESMApp workspace already mounted')

  const lifetime = new AbortController()
  const signal = lifetime.signal
  const timeout = setTimeout(() => handle.dispose(new Error('ESMApp activation timed out')), timeoutMs)
  const styles = []
  let activation
  let failureStage = 'module'
  let failed = false
  let readySent = false
  const embeddedHostContext = Object.hasOwn(fragment, 'hostContext')
    ? { getSnapshot: () => fragment.hostContext, subscribe: () => () => {} }
    : undefined
  const contextStore = hostContext ?? embeddedHostContext
  const handle = {
    ready: null,
    dispose(reason, { notify = true } = {}) {
      if (signal.aborted) return
      lifetime.abort(reason)
      clearTimeout(timeout)
      mounted.delete(root)
      try {
        activation?.dispose()
      } finally {
        for (const style of styles) style.dispose()
      }
      if (notify) onStatus?.({ phase: 'disposed', code: reason?.code })
    },
  }
  mounted.set(root, handle)
  onStatus?.({ phase: 'loading' })
  const detached = () => !root.isConnected || mounted.get(root) !== handle
  const current = () => {
    signal.throwIfAborted()
    if (detached()) throw new DOMException('ESMApp workspace was removed', 'AbortError')
  }
  handle.ready = (async () => {
    try {
      for (const url of new Set(browser.styles)) {
        styles.push(stylesheet(root.ownerDocument, url, fragment.target.instanceId, signal))
      }
      const [module] = await interruptible(Promise.all([
        import(/* @vite-ignore */ /* webpackIgnore: true */ /* turbopackIgnore: true */ browser.entry)
          .catch(error => { throw withStage(error, 'module') }),
        ...styles.map(style => style.ready.catch(error => {
          throw withStage(error, 'stylesheet')
        })),
      ]), signal)
      current()
      if (typeof module.activate !== 'function') throw new TypeError('ESMApp entry does not export activate')
      const expectedRenderMode = fragment.renderMode ?? 'hydrate'
      if (module.renderMode !== undefined && module.renderMode !== expectedRenderMode) {
        const error = new TypeError(`ESMApp entry render mode ${module.renderMode} does not match ${expectedRenderMode}`)
        error.code = 'ESMAPP_RENDER_MODE_MISMATCH'
        error.esmappStage = 'activation'
        throw error
      }
      failureStage = 'activation'
      const request = (path, options = {}) => {
        current()
        const url = resourceURL(browser.apiBase, path, true)
        return transport(url, {
          ...options, redirect: 'error',
          signal: options.signal ? AbortSignal.any([signal, options.signal]) : signal,
        })
      }
      const requestJSON = async (path, options = {}) => {
        const url = resourceURL(browser.apiBase, path, true)
        const reportRequestError = error => {
          onDiagnostic?.({ stage: 'request', code: error.code, recoverable: error.code === 'ESMAPP_REQUEST_FAILED',
            retry: 'same-plan', url: error.url, status: error.status, cause: error })
          return error
        }
        let response
        try {
          response = await request(path, options)
        } catch (error) {
          if (signal.aborted || detached() || options.signal?.aborted) throw error
          throw reportRequestError(new ESMAppRequestError('ESMAPP_REQUEST_FAILED', 'ESMApp request failed', {
            url, appId: fragment.target.appId, appVersion: fragment.appVersion,
            requestId: fragment.target.requestId,
          }))
        }
        current()
        if (!response.ok) {
          throw reportRequestError(new ESMAppRequestError('ESMAPP_REQUEST_FAILED', `ESMApp request failed with HTTP ${response.status}`, {
            url: response.url || url, status: response.status, appId: fragment.target.appId,
            appVersion: fragment.appVersion, requestId: fragment.target.requestId,
          }))
        }
        try {
          return await response.json()
        } catch (error) {
          if (signal.aborted || detached() || options.signal?.aborted) throw error
          throw reportRequestError(new ESMAppRequestError('ESMAPP_RESPONSE_INVALID', 'ESMApp response is not valid JSON', {
            url: response.url || url, status: response.status, appId: fragment.target.appId,
            appVersion: fragment.appVersion, requestId: fragment.target.requestId,
          }))
        }
      }
      activation = validateActivationHandle(module.activate({
        root, overlayRoot, target: fragment.target, snapshot: fragment.snapshot,
        hostContext: contextStore?.getSnapshot?.() ?? null,
        getHostContext: () => contextStore?.getSnapshot?.() ?? null,
        subscribeHostContext: contextStore?.subscribe ?? (() => () => {}), identifierPrefix, signal,
        location: {
          getSnapshot: () => navigation.getSnapshot(), subscribe: callback => navigation.subscribe(callback),
          getEntry: navigation.getEntry && (() => navigation.getEntry()),
        },
        go: navigation.go && (delta => { current(); navigation.go(delta) }),
        navigate(address, options = {}) { current(); navigation.commit(address, { ...options, replace: options.replace ?? false }) },
        href: address => navigation.href(address),
        asset: path => resourceURL(browser.assetBase, path, false),
        request,
        requestJSON,
        renderMode: fragment.renderMode ?? 'hydrate',
        reportError(error, options = {}) {
          if (signal.aborted || detached()) return
          const stage = options.stage ?? 'activation'
          onDiagnostic?.({ stage, code: error?.code ?? 'ESMAPP_APPLICATION_ERROR', recoverable: options.recoverable ?? false,
            retry: options.retry ?? 'same-plan', cause: error })
          onError(error)
        },
      }))
      await interruptible(Promise.resolve(activation.ready), signal)
      current()
      clearTimeout(timeout)
      if (!readySent) {
        readySent = true
        onStatus?.({ phase: 'ready' })
      }
    } catch (error) {
      // A host commit may detach the DOM before React runs passive cleanup.
      // A late load or activation completion belongs to the retired instance.
      if (!signal.aborted && detached()) handle.dispose()
      if (signal.aborted) throw signal.reason
      if (!failed) {
        failed = true
        const stage = error?.esmappStage ?? failureStage
        onDiagnostic?.({ stage, code: error?.code ?? 'ESMAPP_ACTIVATION_FAILED', recoverable: stage === 'stylesheet', retry: 'refetch', cause: error })
        onStatus?.({ phase: 'failed', code: error?.code })
      }
      handle.dispose(error, { notify: false })
      throw error
    }
  })()
  return handle
}

export function bootFragment({ plan, base, root, overlayRoot, status, transport, navigation: providedNavigation,
  hostContext, onStatus, onDiagnostic, onError = console.error }) {
  const navigation = providedNavigation ?? createPathnameNavigation(base, root.ownerDocument.defaultView)
  const report = error => {
    status.hidden = false
    onError(error)
  }
  let mount
  try {
    mount = mountFragment({ plan, root, overlayRoot, navigation, transport, hostContext, onStatus, onDiagnostic, onError: report })
  } catch (error) {
    if (!providedNavigation) navigation.dispose()
    report(error)
    return () => {}
  }
  mount.ready.then(() => {
    root.dataset.esmappReady = 'true'
  }, error => {
    if (error?.name !== 'AbortError') report(error)
  })
  return () => {
    mount.dispose()
    if (!providedNavigation) navigation.dispose()
    delete root.dataset.esmappReady
  }
}
