import { parse } from '@babel/parser'
import traverseModule from '@babel/traverse'
import generateModule from '@babel/generator'
import * as t from '@babel/types'

const traverse = traverseModule.default ?? traverseModule
const generate = generateModule.default ?? generateModule
const runtimeName = '__esmappSandboxRuntime'
const defaultGlobals = Object.freeze(['window', 'document', 'globalThis', 'fetch', 'localStorage', 'sessionStorage', 'history'])
const extensions = /\.(?:[cm]?[jt]sx?)$/i

function parseOptions(id = '') {
  const plugins = ['importMeta', 'topLevelAwait', 'dynamicImport']
  if (/\.tsx?$/i.test(id)) plugins.push('typescript', 'jsx')
  else if (/\.jsx?$/i.test(id)) plugins.push('jsx')
  else if (/\.mts$/i.test(id)) plugins.push('typescript')
  return { sourceType: 'unambiguous', plugins }
}

function shouldTransform(id, { include = [], exclude = [] } = {}) {
  if (!extensions.test(id) || /[\\/]node_modules[\\/]/.test(id)) return false
  const matches = (patterns, value) => patterns.length === 0 || patterns.some(pattern => {
    if (typeof pattern === 'function') return pattern(value)
    if (pattern instanceof RegExp) return pattern.test(value)
    return value.includes(String(pattern))
  })
  return matches(include, id) && !exclude.some(pattern => {
    if (typeof pattern === 'function') return pattern(id)
    if (pattern instanceof RegExp) return pattern.test(id)
    return id.includes(String(pattern))
  })
}

function runtimeCall(name, raw) {
  return t.callExpression(
    t.memberExpression(t.identifier(runtimeName), t.identifier(name)),
    [t.memberExpression(t.identifier(runtimeName), t.identifier(raw))],
  )
}

export function rewriteSandboxGlobals(source, { id = 'sandbox.js', globals = defaultGlobals } = {}) {
  const ast = parse(source, parseOptions(id))
  const allowed = new Set(globals)
  let changed = false
  traverse(ast, {
    ReferencedIdentifier(path) {
      const name = path.node.name
      if (!allowed.has(name) || path.scope.getBinding(name)) return
      const calls = {
        window: runtimeCall('getWindow', 'rawWindow'),
        document: runtimeCall('getDocument', 'rawDocument'),
        globalThis: runtimeCall('getGlobalThis', 'rawGlobalThis'),
        fetch: runtimeCall('getFetch', 'rawWindow'),
        localStorage: runtimeCall('getStorage', 'rawWindow'),
        sessionStorage: runtimeCall('getSessionStorage', 'rawWindow'),
        history: runtimeCall('getHistory', 'rawWindow'),
      }
      path.replaceWith(calls[name])
      changed = true
      path.skip()
    },
  })
  if (!changed) return { code: source, map: null, changed: false }
  const generated = generate(ast, { sourceMaps: true, sourceFileName: id }, source)
  const prelude = `const ${runtimeName} = globalThis.__esmappSandboxRuntime;\n`
  return { code: prelude + generated.code, map: generated.map, changed: true }
}

export function esmappSandboxPlugin(pluginOptions = {}) {
  return {
    name: 'esmapp-sandbox-global-virtualization',
    enforce: 'post',
    transform(code, id, transformOptions) {
      if (transformOptions?.ssr) return null
      if (!shouldTransform(id, pluginOptions)) return null
      const result = rewriteSandboxGlobals(code, { id, globals: pluginOptions.globals ?? defaultGlobals })
      return result.changed ? result : null
    },
  }
}

function bindIfFunction(value, receiver) {
  if (typeof value !== 'function') return value
  return value.bind(receiver)
}

function createMethodBinder() {
  const methods = new Map()
  return (value, receiver) => {
    if (typeof value !== 'function') return value
    if (!methods.has(value)) methods.set(value, value.bind(receiver))
    return methods.get(value)
  }
}

function createStorage(rawStorage, prefix) {
  if (!prefix) return rawStorage
  return {
    get length() { return rawStorage.length },
    key(index) { return rawStorage.key(index) },
    getItem(key) { return rawStorage.getItem(prefix + key) },
    setItem(key, value) { return rawStorage.setItem(prefix + key, value) },
    removeItem(key) { return rawStorage.removeItem(prefix + key) },
    clear() {
      for (let index = rawStorage.length - 1; index >= 0; index--) {
        const key = rawStorage.key(index)
        if (key?.startsWith(prefix)) rawStorage.removeItem(key)
      }
    },
  }
}

export function createSandboxRuntime({
  rawGlobalThis = globalThis,
  rawWindow = rawGlobalThis?.window ?? rawGlobalThis,
  rawDocument = rawWindow?.document,
  policy = {},
  appId = 'unknown',
  instanceId = 'default',
  root,
  overlayRoot,
} = {}) {
  const cache = new Map()
  const fetchCache = new WeakMap()
  const historyCache = new WeakMap()
  const bindWindowMethod = createMethodBinder()
  const bindDocumentMethod = createMethodBinder()
  const context = Object.freeze({ appId, instanceId, root, overlayRoot, rawGlobalThis, rawWindow, rawDocument })
  const windowPolicy = policy.window && typeof policy.window === 'object' ? policy.window : null
  const documentPolicy = policy.document && typeof policy.document === 'object' ? policy.document : null
  let globalThisProxy = rawGlobalThis
  const windowProxy = (policy.window === 'proxy' || windowPolicy)
    ? new Proxy(rawWindow, {
      get(target, key) {
        if (key === 'window' || key === 'self') return windowProxy
        if (key === 'globalThis') return globalThisProxy
        if (key === 'document') return getDocument(target.document)
        if (key === 'fetch') return getFetch(target)
        if (key === 'localStorage') return getStorage(target)
        if (key === 'sessionStorage') return getSessionStorage(target)
        if (key === 'history') return getHistory(target)
        const next = () => bindWindowMethod(Reflect.get(target, key, target), target)
        return windowPolicy?.get ? windowPolicy.get({ key, value: next(), next, context }) : next()
      },
      set(target, key, value) {
        const next = () => Reflect.set(target, key, value, target)
        return windowPolicy?.set ? windowPolicy.set({ key, value, previous: Reflect.get(target, key, target), next, context }) : next()
      },
    })
    : rawWindow
  const documentProxy = (policy.document === 'proxy' || documentPolicy) && rawDocument
    ? new Proxy(rawDocument, {
      get(target, key) {
        const next = () => bindDocumentMethod(Reflect.get(target, key, target), target)
        return documentPolicy?.get ? documentPolicy.get({ key, value: next(), next, context }) : next()
      },
      set(target, key, value) {
        const next = () => Reflect.set(target, key, value, target)
        return documentPolicy?.set ? documentPolicy.set({ key, value, previous: Reflect.get(target, key, target), next, context }) : next()
      },
    })
    : rawDocument
  if (policy.globalThis === 'proxy' && rawGlobalThis) {
    globalThisProxy = new Proxy(rawGlobalThis, {
      get(target, key) {
        if (key === 'window' || key === 'self') return windowProxy
        if (key === 'document') return documentProxy
        return Reflect.get(target, key, target)
      },
      set(target, key, value) { return Reflect.set(target, key, value, target) },
    })
  }
  function getWindow(raw = rawWindow) { return raw === rawWindow ? windowProxy : raw }
  function getDocument(raw = rawDocument) { return raw === rawDocument ? documentProxy : raw }
  function getGlobalThis(raw = rawGlobalThis) { return raw === rawGlobalThis ? globalThisProxy : raw }
  function getFetch(raw = rawWindow) {
    const rawFetch = raw?.fetch
    const fallback = (input, init) => typeof rawFetch === 'function' ? rawFetch.call(raw, input, init) : rawFetch
    if (typeof policy.fetch === 'function') return policy.fetch
    if (policy.fetch?.handle) {
      const cached = fetchCache.get(raw)
      if (cached) return cached
      const wrapped = (input, init) => policy.fetch.handle({ input, init, context, next: (nextInput = input, nextInit = init) => fallback(nextInput, nextInit) })
      fetchCache.set(raw, wrapped)
      return wrapped
    }
    return typeof rawFetch === 'function' ? bindIfFunction(rawFetch, raw) : rawFetch
  }
  function getStorage(raw = rawWindow) {
    if (!cache.has('localStorage')) {
      const namespace = policy.storage?.namespace?.({ kind: 'local', context }) ?? policy.storagePrefix
      cache.set('localStorage', namespace ? createStorage(raw?.localStorage, `${namespace}:${instanceId}:`) : raw?.localStorage)
    }
    return cache.get('localStorage')
  }
  function getSessionStorage(raw = rawWindow) {
    if (!cache.has('sessionStorage')) {
      const namespace = policy.storage?.namespace?.({ kind: 'session', context }) ?? policy.sessionStoragePrefix
      cache.set('sessionStorage', namespace ? createStorage(raw?.sessionStorage, `${namespace}:${instanceId}:`) : raw?.sessionStorage)
    }
    return cache.get('sessionStorage')
  }
  function getHistory(raw = rawWindow) {
    if (!policy.history || !raw?.history) return policy.history ?? raw?.history
    if (!policy.history.push && !policy.history.replace) return policy.history
    if (historyCache.has(raw)) return historyCache.get(raw)
    const wrapped = new Proxy(raw.history, {
      get(target, property) {
        if (property === 'pushState' && policy.history.push) return (state, title, url) => policy.history.push({ state, title, url, context, next: () => target.pushState.call(target, state, title, url) })
        if (property === 'replaceState' && policy.history.replace) return (state, title, url) => policy.history.replace({ state, title, url, context, next: () => target.replaceState.call(target, state, title, url) })
        return bindWindowMethod(Reflect.get(target, property, target), target)
      },
    })
    historyCache.set(raw, wrapped)
    return wrapped
  }
  function getSetTimeout(raw = rawWindow) { return policy.setTimeout ?? raw?.setTimeout?.bind(raw) }
  function getClearTimeout(raw = rawWindow) { return policy.clearTimeout ?? raw?.clearTimeout?.bind(raw) }
  const runtime = { appId, instanceId, root, overlayRoot, rawGlobalThis, rawWindow, rawDocument, getWindow, getDocument, getGlobalThis, getFetch, getStorage, getSessionStorage, getHistory, getSetTimeout, getClearTimeout }
  return Object.freeze(runtime)
}

export function installSandboxRuntime(runtime, target = globalThis) {
  if (!runtime || typeof runtime.getWindow !== 'function') throw new TypeError('Expected an ESMApp sandbox runtime')
  const previous = target.__esmappSandboxRuntime
  target.__esmappSandboxRuntime = runtime
  return () => {
    if (target.__esmappSandboxRuntime === runtime) {
      if (previous === undefined) delete target.__esmappSandboxRuntime
      else target.__esmappSandboxRuntime = previous
    }
  }
}
