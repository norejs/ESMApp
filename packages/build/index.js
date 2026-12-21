import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build, loadConfigFromFile } from 'vite'
import { checkManifest } from '@norejs/esmapp/app'
import { protocolMajor, validId, validPath } from '@norejs/esmapp-contract'

const templates = new Map([
  ['starter', new URL('./template/', import.meta.url)],
  ['catalog', new URL('./template-catalog/', import.meta.url)],
])
const readJSON = async path => JSON.parse(await readFile(path, 'utf8'))
const outputAt = root => resolve(root, 'dist/app')

export function defineApp(config) {
  return config
}

export function defineESMApp(config) {
  return defineApp(config)
}

function projectFile(root, value) {
  const file = resolve(root, value)
  if (!file.startsWith(root + sep)) throw new TypeError('Application entry must be inside the project')
  return file
}

export async function initApp(destination, { template = 'starter', appId, renderMode = 'hydrate', force = false } = {}) {
  const root = resolve(destination)
  const name = root.split(sep).at(-1)
  if (!validId(name)) throw new TypeError('Use an application directory name with letters, digits, - or _')
  if (!templates.has(template)) throw new TypeError('Unknown ESMApp template: ' + template)
  if (!['hydrate', 'replace'].includes(renderMode)) throw new TypeError('Unknown ESMApp render mode: ' + renderMode)
  const applicationId = appId ?? name
  if (!validId(applicationId)) throw new TypeError('Use an appId with letters, digits, - or _')
  try {
    await mkdir(root)
  } catch (error) {
    if (!force || error.code !== 'EEXIST') throw error
    await rm(root, { recursive: true, force: true })
    await mkdir(root)
  }
  await cp(templates.get(template), root, { recursive: true })
  const config = resolve(root, 'esmapp.config.ts')
  await writeFile(config, (await readFile(config, 'utf8')).replace('APP_ID', applicationId).replace("renderMode: 'hydrate'", `renderMode: '${renderMode}'`))
  const packageFile = resolve(root, 'package.json')
  const pkg = await readJSON(packageFile)
  pkg.name = name.toLowerCase()
  await writeFile(packageFile, JSON.stringify(pkg, null, 2) + '\n')
  await writeFile(resolve(root, '.gitignore'), 'node_modules/\ndist/\n')
  return root
}

const generated = `
import { readFile } from 'node:fs/promises'
import { createApp } from '@norejs/esmapp/app'
import * as application from './render.mjs'
export const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'))
export function createHandler({ base }) {
  const app = createApp({
    ...application, manifest, base,
    readAsset: async name => {
      try {
        return await readFile(new URL('../browser/' + name, import.meta.url))
      } catch (error) {
        if (error.code === 'ENOENT') return null
        throw error
      }
    },
    standalone: application.createStandalone?.({ base, manifest }),
  })
  return app
}
`

async function verifyOutput(output) {
  const manifest = await readJSON(resolve(output, 'manifest.json'))
  const assets = checkManifest(manifest)
  const references = [manifest.serverEntry, 'server/render.mjs', 'server/start.mjs', ...[...assets].map(asset => 'browser/' + asset)]
  for (const file of references) {
    if (!validPath(file) || !(await lstat(resolve(output, file))).isFile()) throw new TypeError('Missing or unsafe output: ' + file)
  }
  const current = (await readdir(resolve(output, 'browser'), { recursive: true })).map(file => file.split(sep).join('/'))
  for (const file of current) {
    const stat = await lstat(resolve(output, 'browser', file))
    if (!stat.isDirectory() && !assets.has(file)) throw new TypeError('Unlisted browser output: ' + file)
  }
  return manifest
}

function outputFiles(result) {
  const outputs = Array.isArray(result) ? result : [result]
  return outputs.flatMap(part => part.output.map(item => item.fileName))
}

const sourceExtensions = new Set(['.js', '.jsx', '.ts', '.tsx', '.css', '.html'])

function unsafeResourceReference(text) {
  return /(?:src|href)\s*=\s*["']\//i.test(text)
    || /(?:src|href)\s*=\s*["'](?![a-z][a-z0-9+.-]*:|\/\/|#|\/|data:)[^"']+\.(?:css|js|mjs|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|wasm)(?:[?#"']|$)/i.test(text)
    || /(?:src|href)\s*[:=]\s*["']\/[^"']+\.(?:css|js|mjs|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|wasm)(?:[?#"']|$)/i.test(text)
    || /url\(\s*["']?\//.test(text)
    || /url\(\s*["']?(?![a-z][a-z0-9+.-]*:|\/\/|data:)[^)'"\s]+\.(?:css|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|wasm)(?:[?#)'"\s]|$)/i.test(text)
    || /\b(?:fetch|new\s+URL|WebSocket|EventSource)\(\s*["']\//.test(text)
}

function unsafeBrowserResourceReference(text) {
  return /(?:src|href)\s*=\s*["']\//i.test(text)
    || /(?:src|href)\s*[:=]\s*["']\/[^"']+\.(?:css|js|mjs|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|wasm)(?:[?#"']|$)/i.test(text)
    || /url\(\s*["']?\//.test(text)
}

async function checkSourceReferences(root) {
  const files = await readdir(root, { recursive: true })
  for (const relative of files) {
    const path = String(relative)
    if (path.split(sep).some(part => ['node_modules', 'dist', '.git'].includes(part))) continue
    const extension = path.slice(path.lastIndexOf('.')).toLowerCase()
    if (!sourceExtensions.has(extension)) continue
    const file = resolve(root, path)
    const text = await readFile(file, 'utf8')
    if (unsafeResourceReference(text) && (extension === '.css' || extension === '.html' || /\.(?:jsx?|tsx?)$/.test(extension))) {
      throw new TypeError('Root-relative resource reference in ' + path + '. Use a build import or context.asset().')
    }
  }
}

async function checkBrowserReferences(output, assets) {
  for (const asset of assets) {
    if (!/\.(?:css|mjs|js)$/.test(asset)) continue
    const text = await readFile(resolve(output, 'browser', asset), 'utf8')
    if (unsafeBrowserResourceReference(text)) throw new TypeError('Root-relative resource reference in browser/' + asset)
  }
}

export async function buildApp(directory = process.cwd()) {
  const root = resolve(directory)
  const loaded = await loadConfigFromFile({ command: 'build', mode: 'production' }, resolve(root, 'esmapp.config.ts'), root)
  const config = loaded?.config
  if (!validId(config?.appId) || typeof config.serverEntry !== 'string' || typeof config.clientEntry !== 'string'
    || (config.renderMode !== undefined && !['hydrate', 'replace'].includes(config.renderMode))) {
    throw new TypeError('Expected appId, serverEntry and clientEntry in esmapp.config.ts')
  }
  const pkg = await readJSON(resolve(root, 'package.json'))
  await checkSourceReferences(root)
  const appVersion = config.appVersion ?? pkg.version
  const output = outputAt(root)
  await mkdir(dirname(output), { recursive: true })
  const stage = await mkdtemp(resolve(dirname(output), '.esmapp-'))
  const fileNames = {
    chunkFileNames: 'chunks/[name]-[hash].mjs',
    assetFileNames: '[name]-[hash][extname]',
  }
  const common = {
    root, configFile: false, base: './', publicDir: false,
    logLevel: 'warn',
  }
  try {
    const serverEntry = projectFile(root, config.serverEntry)
    const browserBoundary = {
      name: 'esmapp-browser-boundary', enforce: 'pre',
      load(id) {
        const path = id.split('?')[0]
        if (path === serverEntry || /\.server\.[mc]?[jt]sx?$/.test(path)) {
          this.error('Server-only application module imported into the browser build: ' + path)
        }
      },
    }
    const browser = await build({
      ...common, plugins: [browserBoundary, ...(config.clientPlugins ?? [])],
      define: { 'import.meta.env.ESMAPP_RENDER_MODE': JSON.stringify(config.renderMode ?? 'hydrate') },
      build: {
        outDir: resolve(stage, 'browser'), assetsInlineLimit: 0,
        cssCodeSplit: false,
        rollupOptions: {
          input: projectFile(root, config.clientEntry), preserveEntrySignatures: 'strict',
          output: { ...fileNames, entryFileNames: 'entry-[hash].mjs' },
        },
      },
    })
    const assets = outputFiles(browser)
    const clientEntry = assets.find(file => /^entry-.+\.mjs$/.test(file))
    const styles = assets.filter(file => file.endsWith('.css'))
    await build({
      ...common, plugins: [...(config.serverPlugins ?? [])],
      build: {
        outDir: resolve(stage, 'server'), ssr: serverEntry, assetsInlineLimit: 0,
        rollupOptions: { output: { ...fileNames, entryFileNames: 'render.mjs' } },
      },
    })
    const manifest = { protocolMajor, appId: config.appId, appVersion, renderMode: config.renderMode ?? 'hydrate', serverEntry: 'server/index.mjs', clientEntry, styles, assets }
    await writeFile(resolve(stage, 'server/index.mjs'), generated)
    await writeFile(resolve(stage, 'server/start.mjs'), [
      "import { startApp } from '@norejs/esmapp/node'",
      "import { createHandler } from './index.mjs'",
      'await startApp(createHandler, process.argv.slice(2))', '',
    ].join('\n'))
    await writeFile(resolve(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
    await verifyOutput(stage)
    await checkBrowserReferences(stage, assets)
    const previous = stage + '-previous'
    let hasPrevious = false
    try {
      await rename(output, previous)
      hasPrevious = true
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    try {
      await rename(stage, output)
    } catch (error) {
      if (hasPrevious) await rename(previous, output)
      throw error
    }
    if (hasPrevious) await rm(previous, { recursive: true })
    return manifest
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

export function checkApp(directory = process.cwd()) {
  return checkSourceReferences(resolve(directory)).then(async () => {
    const output = outputAt(directory)
    const manifest = await verifyOutput(output)
    await checkBrowserReferences(output, manifest.assets)
    return manifest
  })
}

export async function loadApp(directory = process.cwd()) {
  const manifest = await checkApp(directory)
  return import(pathToFileURL(resolve(outputAt(directory), manifest.serverEntry)).href)
}
