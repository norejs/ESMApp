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

export function esmappSandboxPlugin(options = {}) {
  return {
    name: 'esmapp-sandbox-global-virtualization',
    enforce: 'post',
    transform(code, id) {
      if (!shouldTransform(id, options)) return null
      const result = rewriteSandboxGlobals(code, { id, globals: options.globals ?? defaultGlobals })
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
  instanceId = 'default',
} = {}) {
  const cache = new Map()
  const bindWindowMethod = createMethodBinder()
  const bindDocumentMethod = createMethodBinder()
  const windowProxy = policy.window === 'proxy'
    ? new Proxy(rawWindow, {
      get(target, key) {
        if (key === 'fetch') return getFetch(target)
        if (key === 'localStorage') return getStorage(target)
        if (key === 'sessionStorage') return getSessionStorage(target)
        if (key === 'history') return getHistory(target)
        return bindWindowMethod(Reflect.get(target, key, target), target)
      },
      set(target, key, value) { return Reflect.set(target, key, value, target) },
    })
    : rawWindow
  const documentProxy = policy.document === 'proxy' && rawDocument
    ? new Proxy(rawDocument, {
      get(target, key) { return bindDocumentMethod(Reflect.get(target, key, target), target) },
      set(target, key, value) { return Reflect.set(target, key, value, target) },
    })
    : rawDocument
  function getWindow(raw = rawWindow) { return raw === rawWindow ? windowProxy : raw }
  function getDocument(raw = rawDocument) { return raw === rawDocument ? documentProxy : raw }
  function getGlobalThis(raw = rawGlobalThis) { return policy.globalThis === 'proxy' ? { ...raw, window: windowProxy, document: documentProxy } : raw }
  function getFetch(raw = rawWindow) {
    if (policy.fetch) return policy.fetch
    const value = raw?.fetch
    return typeof value === 'function' ? bindIfFunction(value, raw) : value
  }
  function getStorage(raw = rawWindow) {
    if (!cache.has('localStorage')) cache.set('localStorage', policy.storagePrefix ? createStorage(raw?.localStorage, `${policy.storagePrefix}:${instanceId}:`) : raw?.localStorage)
    return cache.get('localStorage')
  }
  function getSessionStorage(raw = rawWindow) {
    if (!cache.has('sessionStorage')) cache.set('sessionStorage', policy.sessionStoragePrefix ? createStorage(raw?.sessionStorage, `${policy.sessionStoragePrefix}:${instanceId}:`) : raw?.sessionStorage)
    return cache.get('sessionStorage')
  }
  function getHistory(raw = rawWindow) { return policy.history ?? raw?.history }
  function getSetTimeout(raw = rawWindow) { return policy.setTimeout ?? raw?.setTimeout?.bind(raw) }
  function getClearTimeout(raw = rawWindow) { return policy.clearTimeout ?? raw?.clearTimeout?.bind(raw) }
  const runtime = { instanceId, rawGlobalThis, rawWindow, rawDocument, getWindow, getDocument, getGlobalThis, getFetch, getStorage, getSessionStorage, getHistory, getSetTimeout, getClearTimeout }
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
